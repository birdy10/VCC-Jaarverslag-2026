// Road routes from VCC's ground (Sportpark Westvliet) to every ground in data/venues.json, for the travel map and the kilometres.
// OSRM demo server (router.project-osrm.org, OpenStreetMap data): one request per new ground, a second apart.
//   data/routes.json  { "<venue>": [road km one way, encoded polyline (precision 5, simplified to ~15 m)] }
// Incremental: a ground is routed once. Usage: node scripts/build-routes.mjs [--all]
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HOME = 'Sportpark Westvliet';
const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'venues.json'), 'utf8'));
const RF = path.join(ROOT, 'data', 'routes.json');
const R = fs.existsSync(RF) && !process.argv.includes('--all') ? JSON.parse(fs.readFileSync(RF, 'utf8')) : {};
// Douglas-Peucker on [lng, lat]
function simplify(pts, tol) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1; const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop(); let dmax = 0, idx = -1; const [x1, y1] = pts[a], [x2, y2] = pts[b], dx = x2 - x1, dy = y2 - y1, L = dx * dx + dy * dy;
    for (let i = a + 1; i < b; i++) { const [x, y] = pts[i]; let t = L ? ((x - x1) * dx + (y - y1) * dy) / L : 0; t = Math.max(0, Math.min(1, t)); const d = Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy)); if (d > dmax) { dmax = d; idx = i; } }
    if (dmax > tol) { keep[idx] = 1; stack.push([a, idx], [idx, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
function encode(pts) { // Google polyline, [lat, lng]
  let out = '', pl = 0, pn = 0;
  const enc = v => { v = v < 0 ? ~(v << 1) : v << 1; let s = ''; while (v >= 0x20) { s += String.fromCharCode((0x20 | (v & 0x1f)) + 63); v >>= 5; } return s + String.fromCharCode(v + 63); };
  for (const [lng, lat] of pts) { const a = Math.round(lat * 1e5), b = Math.round(lng * 1e5); out += enc(a - pl) + enc(b - pn); pl = a; pn = b; }
  return out;
}
const home = V[HOME]; let n = 0, fail = [];
for (const [name, ll] of Object.entries(V)) {
  if (name === HOME || R[name]) continue;
  const url = `https://router.project-osrm.org/route/v1/driving/${home[1]},${home[0]};${ll[1]},${ll[0]}?overview=full&geometries=geojson`;
  try {
    const j = await (await fetch(url, { headers: { 'User-Agent': 'cricket-club-stats/1.0' } })).json();
    const r = j.routes?.[0]; if (!r) throw new Error(j.code);
    R[name] = [Math.round(r.distance / 100) / 10, encode(simplify(r.geometry.coordinates, 0.00015))]; n++;
  } catch (e) { fail.push(name); }
  await new Promise(r => setTimeout(r, 1100));
}
fs.writeFileSync(RF, JSON.stringify(R));
console.log(`routes: ${n} new, ${Object.keys(R).length} grounds routed${fail.length ? `, failed: ${fail.join(', ')}` : ''}`);
