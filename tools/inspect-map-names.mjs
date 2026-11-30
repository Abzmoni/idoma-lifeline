// Lists the named places, POIs and roads inside the bundled offline map file, so we can see
// what the map data can label and build a searchable gazetteer from it.
// Usage: node tools/inspect-map-names.mjs [zoom]
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
const require = createRequire(new URL('../frontend/package.json', import.meta.url));
const pmMod = await import(pathToFileURL(require.resolve('pmtiles')));
const vtMod = await import(pathToFileURL(require.resolve('@mapbox/vector-tile')));
const pbfMod = await import(pathToFileURL(require.resolve('pbf')));

const PMTiles = pmMod.PMTiles || pmMod.default?.PMTiles, VectorTile = vtMod.VectorTile || vtMod.default?.VectorTile, Pbf = pbfMod.default?.default || pbfMod.default || pbfMod;
const file = new URL('../frontend/public/map/idoma-20261125.pmtiles', import.meta.url);
const fd = fs.openSync(file, 'r');
const source = { getKey: () => 'idoma', getBytes: async (offset, length) => { const b = Buffer.alloc(length); fs.readSync(fd, b, 0, length, offset); return { data: b.buffer.slice(b.byteOffset, b.byteOffset + length) }; } };
const pm = new PMTiles(source);
const z = Number(process.argv[2] || 14);
const [west, south, east, north] = [7.45, 6.55, 8.75, 8.2];
const tx = lng => Math.floor((lng + 180) / 360 * 2 ** z);
const ty = lat => { const r = lat * Math.PI / 180; return Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * 2 ** z); };
const counts = {}, seen = new Map();
for (let x = tx(west); x <= tx(east); x++) for (let y = ty(north); y <= ty(south); y++) {
  const tile = await pm.getZxy(z, x, y); if (!tile) continue;
  const vt = new VectorTile(new Pbf(new Uint8Array(tile.data)));
  for (const name of Object.keys(vt.layers)) {
    const layer = vt.layers[name];
    for (let i = 0; i < layer.length; i++) {
      const f = layer.feature(i); const p = f.properties;
      if (!p.name) continue;
      const key = `${name}|${p.kind}|${p.kind_detail || ''}`;
      counts[key] = (counts[key] || 0) + 1;
      if (name === 'places' || name === 'pois') {
        const g = f.toGeoJSON(x, y, z).geometry; if (g.type !== 'Point') continue;
        seen.set(name + p.name + p.kind, { layer: name, name: p.name, kind: p.kind, detail: p.kind_detail, lng: +g.coordinates[0].toFixed(5), lat: +g.coordinates[1].toFixed(5), pop: p.population, min_zoom: p.min_zoom });
      }
    }
  }
}
console.log(Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([k, n]) => n + '\t' + k).join('\n'));
fs.writeFileSync(process.argv[3] || 'map-names.json', JSON.stringify([...seen.values()], null, 1));
console.log('points', seen.size);
