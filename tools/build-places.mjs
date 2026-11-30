// Builds frontend/src/data/places.json: the named towns, villages and landmarks drawn on the map and
// offered in "Find a place". OpenStreetMap is very thin around Otukpo (three named places within 15 km),
// so GeoNames settlements fill the gaps. Both are open data: OSM (ODbL), GeoNames (CC BY 4.0).
//
// Usage:
//   1. OSM:      curl --data-urlencode "data@tools/places-overpass.txt" https://overpass-api.de/api/interpreter -o osm.json
//   2. GeoNames: download https://download.geonames.org/export/dump/NG.zip and unzip NG.txt
//   3. Overture (optional, landmarks): python tools/overture-landmarks.py overture.json   (needs duckdb)
//   4. node tools/build-places.mjs osm.json NG.txt [overture.json]
//
// Output rows are compact arrays: [name, lat, lng, kind, address?]. Kinds: city, town, village, hamlet,
// and landmark kinds (clinic, hospital, school, church, mosque, police, market, ...).
// Overture Maps places (CDLA-Permissive-2.0) add the churches, hotels, banks and filling stations people
// give directions by; OSM has almost none of these in Otukpo.
import fs from 'node:fs';

const [osmPath, geonamesPath, overturePath] = process.argv.slice(2);
if (!osmPath || !geonamesPath) { console.error('usage: node tools/build-places.mjs osm.json NG.txt'); process.exit(1); }
const AREA = { south: 6.55, north: 8.2, west: 7.45, east: 8.75 }; // same box as the offline map and SERVICE_AREA
const inArea = p => p.lat >= AREA.south && p.lat <= AREA.north && p.lng >= AREA.west && p.lng <= AREA.east;
const km = (a, b) => { const r = Math.PI / 180, v = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lng - a.lng) * r / 2) ** 2; return 12742 * Math.asin(Math.sqrt(v)); };
const tidy = name => name.replace(/\s+/g, ' ').trim();

const places = [];
const SETTLEMENTS = new Set(['city', 'town', 'village', 'hamlet']);
const add = (name, lat, lng, kind, source, address) => {
  name = tidy(name || '');
  if (!name || !Number.isFinite(lat) || !Number.isFinite(lng) || !inArea({ lat, lng })) return;
  // The same place from two sources, or listed twice in one: keep the first (OSM is added first).
  // Landmarks with a common name (e.g. two TotalEnergies stations) are only merged when very close.
  const key = name.toLowerCase().replace(/[^a-z]/g, '');
  const near = SETTLEMENTS.has(kind) || source === "overture" ? 3 : 1;
  if (places.some(p => p.key === key && km(p, { lat, lng }) < near)) return;
  places.push({ name, lat: +lat.toFixed(5), lng: +lng.toFixed(5), kind, source, key, address: address ? tidy(address) : undefined });
};

// ---- OpenStreetMap ----
const OSM_PLACE = { city: 'city', town: 'town', village: 'village', hamlet: 'hamlet', suburb: 'hamlet', neighbourhood: 'hamlet', quarter: 'hamlet', isolated_dwelling: 'hamlet' };
const osmKind = t => {
  if (t.place) return OSM_PLACE[t.place];
  if (t.amenity === 'place_of_worship') return t.religion === 'muslim' ? 'mosque' : 'church';
  if (['hospital'].includes(t.amenity) || t.healthcare === 'hospital') return 'hospital';
  if (['clinic', 'doctors', 'pharmacy'].includes(t.amenity) || t.healthcare) return 'clinic';
  if (['school', 'college', 'university'].includes(t.amenity)) return 'school';
  if (t.amenity === 'police') return 'police';
  if (t.amenity === 'marketplace') return 'market';
  if (t.amenity === 'fuel') return 'fuel';
  if (['drinking_water', 'water_point'].includes(t.amenity)) return 'water';
  if (['townhall', 'courthouse', 'community_centre', 'post_office', 'fire_station', 'library'].includes(t.amenity) || t.office === 'government') return 'office';
  if (t.amenity === 'bus_station') return 'park';
  if (t.leisure === 'stadium') return 'stadium';
  if (t.tourism) return 'hotel';
  if (t.amenity === 'bank') return 'bank';
  return null;
};
const osm = JSON.parse(fs.readFileSync(osmPath, 'utf8'));
const order = { city: 0, town: 1, village: 2, hamlet: 3 };
osm.elements.sort((a, b) => (order[OSM_PLACE[a.tags.place]] ?? 9) - (order[OSM_PLACE[b.tags.place]] ?? 9));
for (const e of osm.elements) {
  const kind = osmKind(e.tags); if (!kind) continue;
  const p = e.center || e;
  add(e.tags['name:en'] || e.tags.name, p.lat, p.lon, kind, 'osm');
}
const fromOsm = places.length;

// ---- GeoNames ---- (tab-separated, see readme.txt in the dump)
const GEO_KIND = { PPLC: 'city', PPLA: 'city', PPLA2: 'town', PPLA3: 'town', PPL: 'village', PPLX: 'hamlet', PPLL: 'hamlet',
  SCH: 'school', UNIV: 'school', HSP: 'hospital', HSPC: 'clinic', CH: 'church', MSQE: 'mosque', MKT: 'market', PSTP: 'police', AIRP: 'office' };
const rows = fs.readFileSync(geonamesPath, 'utf8').split('\n').map(line => line.split('\t'));
rows.sort((a, b) => ({ PPLA: 0, PPLA2: 1, PPLA3: 1 }[a[7]] ?? 5) - ({ PPLA: 0, PPLA2: 1, PPLA3: 1 }[b[7]] ?? 5));
for (const r of rows) {
  if (r.length < 8 || !['P', 'S'].includes(r[6])) continue;
  const kind = GEO_KIND[r[7]]; if (!kind) continue;
  add(r[1], Number(r[4]), Number(r[5]), kind, 'geonames');
}

// ---- Overture Maps places ---- (landmarks only; rows from tools/overture-landmarks.py)
const OVERTURE_KIND = [
  [/muslim_place_of_worship|mosque/, 'mosque'], [/place_of_worship|religious_organization|church/, 'church'],
  [/^hospital$/, 'hospital'], [/health|medical|clinic|dental|diagnostic|pharmacy|perinatal/, 'clinic'],
  [/school|college|university|education|place_of_learning|campus|preschool|library|research_institute/, 'school'],
  [/police|military/, 'police'], [/gas_station/, 'fuel'], [/bank|financial/, 'bank'],
  [/hotel|lodging|resort|lounge/, 'hotel'], [/government|community_and_government|civic|social_or_community/, 'office'],
  [/stadium|sport/, 'stadium'], [/shopping|market|convenience|food_and_beverage_store|supermarket/, 'market'],
  [/train_station|public_transit|airport/, 'park'], [/historic_site|cultural|amusement|^park$/, 'office'],
];
// Names arrive as typed by owners: "St Mary's Parish Otukpo, Benue State." -> "St Mary's Parish Otukpo".
const cleanName = name => {
  let n = tidy(name).replace(/[.,;]+$/, '');
  if (n.length > 36 && n.includes(',')) n = n.split(',')[0];
  n = n.replace(/[,.]?\s*(Benue|Benue State|Benue State,? Nigeria|Nigeria)$/i, '').replace(/,\s*(Otukpo|Oturkpo)$/i, '').trim();
  if (n === n.toLowerCase() || n === n.toUpperCase()) n = n.toLowerCase().replace(/\b[a-z]/g, c => c.toUpperCase());
  return n.length > 44 ? n.slice(0, 42).trim() + '…' : n;
};
let fromOverture = 0;
const settlementKeys = new Set(places.filter(p => SETTLEMENTS.has(p.kind)).map(p => p.key));
// A record whose name says it is in another town ("... School Ugbokolo" pinned in Otukpo) is geocoded wrongly.
const misplaced = (name, p) => name.split(/[\s,()-]+/).filter(w => w.length >= 4).some(word => {
  const same = places.filter(s => SETTLEMENTS.has(s.kind) && s.rank !== 'x' && s.key === word.toLowerCase().replace(/[^a-z]/g, ''));
  return same.length > 0 && Math.min(...same.map(s => km(s, p))) > 10;
});
const STREET = /\d|street|road|\brd\b|\bway\b|\bwy\b|avenue|close|crescent|lane|opposite|\boff\b|along|behind|beside|junction|roundabout|by /i;
// Keep an address only if it helps find the place: a number, a street, or "opposite / beside ..." directions.
const cleanAddress = (address, name) => {
  if (!address) return undefined;
  let a = tidy(address).replace(/[,.]?\s*(Otukpo|Oturkpo)?[,.]?\s*(Benue|Benue State)?[,.]?\s*(Nigeria)?\.?$/i, '').replace(/[.,\s]+$/, '');
  if (!a || !STREET.test(a) || a.toLowerCase() === name.toLowerCase()) return undefined;
  a = a.replace(/\bRd\b\.?/gi, 'Road').replace(/\bWy\b\.?/gi, 'Way').replace(/\bSt\b\.?(?=\s*$|,)/g, 'Street');
  // Title-case only street words typed in lower case ("ochalefu street" -> "Ochalefu Street"); all-caps too.
  a = a.replace(/(OTUKPO)+/g, ', Otukpo ').replace(/\b[A-Z]{4,}\b/g, w => w[0] + w.slice(1).toLowerCase()).replace(/\s+,/g, ',').replace(/\s+/g, ' ').trim();
  if (a === a.toUpperCase()) a = a.toLowerCase();
  a = a.replace(/\b([a-z])([a-z]*)(?=\s+(street|road|way|avenue|close|crescent|lane)\b)/g, (_, c, rest) => c.toUpperCase() + rest).replace(/\b(street|road|way|avenue|close|crescent|lane)\b/g, w => w[0].toUpperCase() + w.slice(1));
  if (a === a.toLowerCase()) a = a.replace(/\b[a-z]/g, c => c.toUpperCase());
  return a.length > 90 ? a.slice(0, 88).trim() + '…' : a;
};
if (overturePath) {
  const before = places.length;
  // Overture often lists one place twice, kilometres apart: the higher-confidence pin is kept.
  for (const p of JSON.parse(fs.readFileSync(overturePath, "utf8")).sort((a, b) => b.confidence - a.confidence)) {
    if (!p.name || p.confidence < 0.6 || (p.st && p.st !== 'open')) continue;
    const kind = OVERTURE_KIND.find(([re]) => re.test(p.cat || p.tax || ''))?.[1];
    if (!kind) continue;
    // Pages for groups and programmes are not places you can see: keep organisations only if named as a building.
    if (/religious_organization|civic_organization/.test(p.cat || '') && !/church|chapel|cathedral|parish|mosque|assembly|tabernacle|temple/i.test(p.name)) continue;
    const name = cleanName(p.name), key = name.toLowerCase().replace(/[^a-z]/g, '');
    if (settlementKeys.has(key)) continue; // e.g. a government page called just "Otukpo"
    if (misplaced(name, p)) continue;
    add(name, p.lat, p.lng, kind, 'overture', cleanAddress(p.addr, name));
  }
  fromOverture = places.length - before;
}

const out = places.map(p => p.address ? [p.name, p.lat, p.lng, p.kind, p.address] : [p.name, p.lat, p.lng, p.kind]);
const target = new URL('../frontend/src/data/places.json', import.meta.url);
fs.mkdirSync(new URL('.', target), { recursive: true });
fs.writeFileSync(target, JSON.stringify(out).replace(/\],\[/g, '],\n['));
const kinds = {}; places.forEach(p => { kinds[p.kind] = (kinds[p.kind] || 0) + 1; });
console.log(`${out.length} places (${fromOsm} OpenStreetMap, ${out.length - fromOsm - fromOverture} GeoNames, ${fromOverture} Overture)`, kinds);
