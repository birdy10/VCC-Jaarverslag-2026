// Drive-time contours from VCC's ground (Sportpark Westvliet) for the travel map: 30, 45, 60, 75, 90, 120, 150, 180 minutes by road.
// OSRM demo server (router.project-osrm.org, OpenStreetMap data, no traffic): the table service gives the driving time
// from Westvliet to a grid of points over the Netherlands (~4 km apart, 99 points a request, a second apart). Points
// more than 2.5 km from a road (sea, lakes) have no time. The contours are drawn with marching squares and smoothed.
//   data/isochrones.json  { step, levels: [{ min, lines: [encoded polyline, …] }] }   (raw grid kept in cache/iso-grid.json)
// Roads change slowly: run once (it skips when the file exists). Usage: node scripts/build-isochrones.mjs [--force] [--refetch]
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'data', 'isochrones.json');
if (fs.existsSync(OUT) && !process.argv.includes('--force')) { console.log('isochrones: exists, skipped (--force to rebuild)'); process.exit(0); }
const home = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'venues.json'), 'utf8'))['Sportpark Westvliet'];
const LAT0 = 50.70, LAT1 = 53.60, LNG0 = 3.30, LNG1 = 7.30, DLAT = 0.036, DLNG = 0.058; // ~4 km cells
const NY = Math.round((LAT1 - LAT0) / DLAT) + 1, NX = Math.round((LNG1 - LNG0) / DLNG) + 1;
const pts = []; for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) pts.push([LAT0 + j * DLAT, LNG0 + i * DLNG]);
const GF = path.join(ROOT, 'cache', 'iso-grid.json'), cached = fs.existsSync(GF) && !process.argv.includes('--refetch') ? JSON.parse(fs.readFileSync(GF, 'utf8')) : null;
const G = new Float64Array(pts.length).fill(NaN);
const sleep = ms => new Promise(r => setTimeout(r, ms));
if (cached && cached.length === pts.length) cached.forEach((v, i) => { G[i] = v == null ? NaN : v; });
else for (let k = 0; k < pts.length; k += 99) {
  const chunk = pts.slice(k, k + 99), coords = [home, ...chunk].map(([la, ln]) => `${ln.toFixed(5)},${la.toFixed(5)}`).join(';');
  for (let tries = 0; tries < 4; tries++) {
    try {
      const j = await (await fetch(`https://router.project-osrm.org/table/v1/driving/${coords}?sources=0&annotations=duration`, { headers: { 'User-Agent': 'cricket-club-stats/1.0' } })).json();
      if (j.code !== 'Ok') throw new Error(j.code);
      chunk.forEach((_, i) => { const d = j.durations[0][i + 1], snap = j.destinations[i + 1].distance; if (d != null && snap < 2500) G[k + i] = d / 60; });
      break;
    } catch (e) { await sleep(3000 * (tries + 1)); if (tries === 3) console.warn(`chunk ${k}: ${e.message}`); }
  }
  await sleep(1100);
}
if (!cached) { fs.mkdirSync(path.dirname(GF), { recursive: true }); fs.writeFileSync(GF, JSON.stringify([...G].map(v => isNaN(v) ? null : Math.round(v * 10) / 10))); }
// smooth the grid (a point's time also depends on the small road it snaps to): 3 passes over the known neighbours
for (let pass = 0; pass < 3; pass++) { const c = Float64Array.from(G); for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { if (isNaN(c[j * NX + i])) continue; let s = 0, w = 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const x = i + di, y = j + dj; if (x < 0 || y < 0 || x >= NX || y >= NY) continue; const v = c[y * NX + x]; if (isNaN(v)) continue; const ww = di || dj ? (di && dj ? 1 : 2) : 4; s += v * ww; w += ww; } G[j * NX + i] = s / w; } }
const known = [...G].filter(v => !isNaN(v)); console.log(`grid ${NX}×${NY}, ${known.length} points with a time, max ${Math.round(Math.max(...known))} min`);
// marching squares: segments per level, joined into lines
const at = (i, j) => G[j * NX + i], ll = (x, y) => [LAT0 + y * DLAT, LNG0 + x * DLNG];
function contour(lv) {
  const segs = [];
  for (let j = 0; j < NY - 1; j++) for (let i = 0; i < NX - 1; i++) {
    const v = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]; if (v.some(isNaN)) continue;
    const c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], cut = [];
    for (let e = 0; e < 4; e++) { const a = v[e], b = v[(e + 1) % 4]; if ((a < lv) !== (b < lv)) { const t = (lv - a) / (b - a), p = c[e], q = c[(e + 1) % 4]; cut.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } }
    if (cut.length === 2) segs.push(cut); else if (cut.length === 4) { const mid = v.reduce((s, x) => s + x, 0) / 4; segs.push(...(mid < lv ? [[cut[0], cut[3]], [cut[1], cut[2]]] : [[cut[0], cut[1]], [cut[2], cut[3]]])); }
  }
  const key = p => `${p[0].toFixed(4)},${p[1].toFixed(4)}`, ends = new Map(), used = new Uint8Array(segs.length);
  segs.forEach((s, n) => s.forEach(p => { const k = key(p); (ends.get(k) || ends.set(k, []).get(k)).push(n); }));
  const lines = [];
  for (let n = 0; n < segs.length; n++) {
    if (used[n]) continue; used[n] = 1; const line = [...segs[n]];
    for (const dir of [1, 0]) for (;;) { // grow at the end, then at the start
      const tip = dir ? line[line.length - 1] : line[0], nx = (ends.get(key(tip)) || []).find(m => !used[m]); if (nx == null) break;
      used[nx] = 1; const s = segs[nx], o = key(s[0]) === key(tip) ? s[1] : s[0]; dir ? line.push(o) : line.unshift(o);
    }
    const xs = line.map(p => p[0]), ys = line.map(p => p[1]); if (Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) > 3) lines.push(line); // drop small loops (< ~12 km)
  }
  return lines;
}
const chaikin = (l, n = 2) => { for (let r = 0; r < n; r++) { const out = [l[0]]; for (let i = 0; i < l.length - 1; i++) { const [a, b] = [l[i], l[i + 1]]; out.push([a[0] * .75 + b[0] * .25, a[1] * .75 + b[1] * .25], [a[0] * .25 + b[0] * .75, a[1] * .25 + b[1] * .75]); } out.push(l[l.length - 1]); l = out; } return l; };
function encode(pts) { // Google polyline, [lat, lng]
  let out = '', pl = 0, pn = 0;
  const enc = v => { v = v < 0 ? ~(v << 1) : v << 1; let s = ''; while (v >= 0x20) { s += String.fromCharCode((0x20 | (v & 0x1f)) + 63); v >>= 5; } return s + String.fromCharCode(v + 63); };
  for (const [lat, lng] of pts) { const a = Math.round(lat * 1e4) * 10, b = Math.round(lng * 1e4) * 10; out += enc(a - pl) + enc(b - pn); pl = a; pn = b; }
  return out;
}
// every 15 min up to 1½ h, then every 30 min up to 3 h (covers the Netherlands)
const STEP = 15, levels = [];
for (let m = 30; m <= Math.min(180, Math.max(...known)); m += m < 90 ? STEP : 30) levels.push({ min: m, lines: contour(m).map(l => encode(chaikin(l).map(([x, y]) => ll(x, y)))) });
fs.writeFileSync(OUT, JSON.stringify({ step: STEP, levels }));
console.log(`isochrones: ${levels.map(l => `${l.min}′ ${l.lines.length}`).join(' · ')} → ${Math.round(fs.statSync(OUT).size / 1024)} KB`);
