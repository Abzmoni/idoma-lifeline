import L from 'leaflet';
import RAW from './data/places.json';
import { distanceKm, bearingDeg, compassPoint } from './routing';

// Towns, villages and landmarks drawn on the map and searchable offline (built by tools/build-places.mjs
// from OpenStreetMap, GeoNames and Overture Maps). OSM alone names only three places within 15 km of Otukpo.
// Landmarks (churches, hotels, banks, filling stations...) carry a street address when the owner gave one.
const RANK = { city: 0, town: 1, village: 2, hamlet: 3 };
export const SETTLEMENT = kind => kind in RANK;
// Zoom from which each kind may be labelled; labels that would overlap are skipped, biggest places first.
const MIN_ZOOM = { city: 6, town: 9, village: 11, hamlet: 13 };
// The landmarks people most need, or most often give directions by, appear one zoom level earlier.
const KEY_LANDMARK = new Set(['library', 'hospital', 'clinic', 'police', 'market', 'fuel', 'mosque']);
const landmarkZoom = kind => KEY_LANDMARK.has(kind) ? 13 : 14;
const fold = s => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');

// Keep local additions outside the generated gazetteer. The GRA campus and NVIT
// have street addresses, but no confirmed gate coordinates. Their shared bounds
// frame the neighbourhood only and must never become a route or location fix.
const graView = [[7.180, 8.134], [7.193, 8.149]];
const otukpo = [
  // https://www.itf.gov.ng/ftp/2017%20COMPLIANCE.pdf p.760 (former Double K)
  { id: 'fuhso-gra', name: 'FUHSO GRA Campus', kind: 'campus', view: graView,
    address: 'Old Double K, Old Otobi Road, GRA',
    aliases: ['FUSHO', 'FUSHO GRA Campus', 'FUHSO Campus', 'GRA Campus', 'GRA FUHSO Campus', 'GRA FUSHO Campus', 'FUSHO Campus', 'FUHSO GRA Campus Old Double K', 'GRA FUSHO Campus Old Double K', 'GRA Otukpo', 'Otukpo GRA', 'Double K', 'Double K GRA', 'Old Double K', 'Old Double K Resort', 'Federal University of Health Sciences Otukpo'] },
  // https://www.linkedin.com/posts/nvitech_new-vision-institute-of-technology-nvit-activity-7090521389165641728-75u3
  { id: 'nvit', name: 'NVIT Otukpo', kind: 'school', view: graView,
    address: '6 King David Avenue, off Old Otobi Road, GRA',
    aliases: ['NVIT', 'New Vision Institute of Technology', 'King David Street'] },
  // https://nigeria.worldplaces.me/view-place/59456893-benue-state-library-otukpo-division.html
  { id: 'otukpo-library', name: 'Benue State Library', kind: 'library', lat: 7.19303, lng: 8.13787,
    aliases: ['Otukpo Library', 'Benue State Library Otukpo Division'] },
  // https://nigeria.worldplaces.me/view-place/82556056-golden-palms-resort.html
  { id: 'golden-palms', name: 'Golden Palms Resort', kind: 'hotel', minZoom: 13, lat: 7.18402, lng: 8.14227,
    aliases: ['Golden Palm Resort', 'Golden Palms Otukpo'] },
];

export const PLACES = RAW.map(([name, lat, lng, kind, address], i) => ({ id: 'place-' + i, name, lat, lng, kind, address }))
  .concat(otukpo)
  .map(place => ({ ...place, key: fold(place.name), addressKey: fold(place.address || ''),
    aliasKeys: place.aliases?.map(fold), rank: RANK[place.kind] ?? (KEY_LANDMARK.has(place.kind) ? 4 : 5) }))
  .sort((a, b) => a.rank - b.rank);
const SETTLEMENTS = PLACES.filter(p => SETTLEMENT(p.kind));

const escapeHtml = s => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Draw place names as a layer of their own, above the base map and below resource pins.
// onPick(place) runs when a name is tapped.
export function addPlaceLabels(map, onPick) {
  if (!map.getPane('placeLabels')) { const pane = map.createPane('placeLabels'); pane.style.zIndex = 450; }
  const layer = L.layerGroup().addTo(map);
  const draw = () => {
    layer.clearLayers();
    const z = map.getZoom(), view = map.getBounds().pad(0.05), taken = [];
    // A neighbourhood caption, never a selectable point or a location fix.
    const gra = L.latLngBounds(graView).getCenter();
    const size = map.getSize();
    if (z >= 13 && z <= 15 && view.contains(gra)) {
      const at = map.latLngToContainerPoint(gra);
      const width = 166, height = 24;
      const left = Math.max(4, Math.min(at.x - width / 2, size.x - width - 4));
      if (at.x >= 0 && at.x <= size.x) {
        const icon = L.divIcon({ className: 'gra-area-label', html: 'GRA · FUHSO / NVIT area',
          iconSize: [width, height], iconAnchor: [at.x - left, height / 2] });
        L.marker(gra, { icon, pane: 'placeLabels', interactive: false, keyboard: false }).addTo(layer);
        taken.push([left, at.y - height / 2, left + width, at.y + height / 2]);
      }
    }
    let shown = 0;
    for (const place of PLACES) {
      if (place.view || z < (place.minZoom ?? MIN_ZOOM[place.kind] ?? landmarkZoom(place.kind)) || !view.contains([place.lat, place.lng])) continue;
      const at = map.latLngToContainerPoint([place.lat, place.lng]);
      const big = place.rank <= 1, height = big ? 22 : 18;
      const width = 14 + place.name.length * (big ? 9.6 : 7.2);
      const top = at.y - height / 2 - 2, bottom = at.y + height / 2 + 2;
      // Try the other side of the dot before dropping a crowded landmark.
      const boxes = [[at.x - 6, top, at.x + width, bottom], [at.x - width, top, at.x + 6, bottom]];
      if (at.x + width > size.x && at.x > width) boxes.reverse();
      const box = boxes.find(candidate => (big || (candidate[0] >= 0 && candidate[2] <= size.x)) && !taken.some(b => candidate[0] < b[2] && candidate[2] > b[0] && top < b[3] && bottom > b[1]));
      if (!box) continue;
      taken.push(box);
      const side = box[0] < at.x - 6 ? ' label-left' : '';
      const icon = L.divIcon({ className: `place-label place-${place.kind}${side}`, html: `<i></i><span>${escapeHtml(place.name)}</span>`, iconSize: null, iconAnchor: [5, 5] });
      L.marker([place.lat, place.lng], { icon, pane: 'placeLabels', title: place.name, keyboard: false, riseOnHover: true })
        .on('click', () => onPick?.(place)).addTo(layer);
      if (++shown >= 180) break;
    }
  };
  map.on('moveend zoomend resize', draw);
  draw();
  return { redraw: draw, remove: () => { map.off('moveend zoomend resize', draw); layer.remove(); } };
}

// Search by name, forgiving spacing, hyphens and case. Whole-word starts first, then bigger places, then nearer ones.
// A street name finds the landmarks on that street ("Ajene Street" -> Dunamis Church, 6 Ajene Street).
export function searchPlaces(query, near, limit = 8) {
  const q = fold(query || '');
  if (q.length < 2) return [];
  const words = (query || '').toLowerCase().split(/[\s-]+/).filter(Boolean);
  return PLACES.map(place => {
    if (place.aliasKeys?.includes(q)) return { place, score: 3 };
    if (place.aliasKeys?.some(alias => alias.startsWith(q))) return { place, score: 14 };
    if (!place.key.includes(q) && !place.addressKey.includes(q)) return null;
    const proximity = near && !place.view ? distanceKm(near, place) / 1000 : 0;
    if (!place.key.includes(q)) return { place, score: 30 + proximity };
    const starts = place.key.startsWith(q) || words.some(w => place.name.toLowerCase().split(/[\s-]+/).some(part => part.startsWith(w)));
    return { place, score: (place.key === q ? 0 : starts ? 1 : 2) * 10 + Math.min(place.rank, 4) + proximity };
  }).filter(Boolean).sort((a, b) => a.score - b.score).slice(0, limit).map(r => r.place);
}

export function nearestPlace(point, { exclude, townsOnly } = {}) {
  let best = null, bestKm = Infinity;
  for (const place of SETTLEMENTS) {
    if ((exclude && place.key === exclude) || (townsOnly && place.rank > 1)) continue;
    const km = distanceKm(point, place);
    // A town a little further away is a better reference than a hamlet next door.
    const weighted = km - (place.rank <= 1 ? 1 : 0);
    if (weighted < bestKm) { best = place; bestKm = weighted; }
  }
  if (!best) return null;
  const km = distanceKm(point, best);
  return { place: best, km, dir: compassPoint(bearingDeg(best, point)) };
}

// Settlements a route passes through or close by, in travel order: the names someone can ask for on the way.
export function placesAlongRoute(points, { maxKm = 0.8, limit = 8 } = {}) {
  if (!points?.length || points.length < 2) return [];
  const lats = points.map(p => p.lat), lngs = points.map(p => p.lng), pad = maxKm / 100;
  const box = [Math.min(...lats) - pad, Math.max(...lats) + pad, Math.min(...lngs) - pad, Math.max(...lngs) + pad];
  const start = points[0], end = points[points.length - 1];
  const cos = Math.cos(start.lat * Math.PI / 180), xy = p => [p.lng * cos * 111.32, p.lat * 110.57];
  const path = points.map(xy);
  const found = [];
  for (const place of SETTLEMENTS) {
    if (place.lat < box[0] || place.lat > box[1] || place.lng < box[2] || place.lng > box[3]) continue;
    if (distanceKm(place, start) < 1 || distanceKm(place, end) < 1) continue;
    const [px, py] = xy(place);
    let best = Infinity, along = 0;
    for (let i = 1; i < path.length; i++) {
      const [sx, sy] = path[i - 1], [ex, ey] = path[i], dx = ex - sx, dy = ey - sy;
      const t = dx || dy ? Math.max(0, Math.min(1, ((px - sx) * dx + (py - sy) * dy) / (dx * dx + dy * dy))) : 0;
      const d = Math.hypot(px - sx - t * dx, py - sy - t * dy);
      if (d < best) { best = d; along = i - 1 + t; }
    }
    if (best <= maxKm) found.push({ place, along });
  }
  found.sort((a, b) => a.along - b.along);
  const unique = found.filter((f, i) => found.findIndex(g => g.place.key === f.place.key) === i);
  if (unique.length <= limit) return unique.map(f => f.place);
  // Too many to read: keep the towns, then spread the villages evenly along the way.
  const towns = unique.filter(f => f.place.rank <= 1), rest = unique.filter(f => f.place.rank > 1);
  const room = Math.max(0, limit - towns.length), step = rest.length / (room || 1);
  const picked = [...towns.slice(0, limit), ...Array.from({ length: room }, (_, i) => rest[Math.floor(i * step)])];
  return picked.sort((a, b) => a.along - b.along).map(f => f.place);
}
