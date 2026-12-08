// Grounds on the map: venue name -> [lat, lng] from the Matchcentre match lists (every grade VCC plays in).
// The season files only keep the venue name; the lists carry venue_lat / venue_long.
//   data/venues.json  { "<venue name>": [lat, lng] }   (a name without coordinates stays out)
// Incremental: a season's grades are read only while one of its VCC venues is still unknown (the last season: every run).
// Usage: node scripts/build-venues.mjs [lastYear] [--first 2020]
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = fs.readFileSync(path.join(ROOT, 'scripts', 'fetch-data.mjs'), 'utf8');
const SECRET = /SHARED_SECRET\s*=\s*(['"`])(.*?)\1/.exec(src)?.[2];
const tok = () => { const c = crypto.createCipheriv('des-ede3-ecb', Buffer.from(SECRET, 'latin1'), null); return Buffer.concat([c.update(Math.round(Date.now() / 1000 - 60).toString(), 'latin1'), c.final()]).toString('base64'); };
const get = async url => { for (let a = 0; a < 3; a++) { try { const r = await fetch(url, { headers: { 'X-IAS-API-REQUEST': tok() } }); if (r.status === 200) return await r.json(); } catch {} await new Promise(r => setTimeout(r, 800)); } return null; };
const API = 'https://api.resultsvault.co.uk/rv/134453';
const A = process.argv.slice(2), last = +(A.find(a => /^\d{4}$/.test(a)) || 2026), fi = A.indexOf('--first'), first = fi >= 0 ? +A[fi + 1] : 2020;
const VF = path.join(ROOT, 'data', 'venues.json');
const V = fs.existsSync(VF) ? JSON.parse(fs.readFileSync(VF, 'utf8')) : {};
const rename = s => s.replace(/Groen Geel/g, 'Groen-Geel'); // as fetch-data.mjs
const seasons = await get(`${API}/seasons/?apiid=1002`);
let fetched = 0;
for (let y = first; y <= last; y++) {
  const f = path.join(ROOT, 'data', `season-${y}.json`); if (!fs.existsSync(f)) continue;
  const d = JSON.parse(fs.readFileSync(f, 'utf8')), need = new Set(d.matches.map(m => m.venue).filter(v => v && !V[v]));
  if (!need.size && y !== last) continue;
  const sid = seasons?.find(s => s.season_text.trim() === String(y))?.season_id; if (!sid) continue;
  for (const gid of new Set(d.teams.map(t => t.gradeId))) {
    const L = await get(`${API}/matches/?apiid=1002&seasonid=${sid}&gradeid=${gid}&action=ors&maxrecs=1000&strmflg=1`); fetched++;
    for (const m of Array.isArray(L) ? L : []) {
      const n = rename((m.venue_name || '').trim()), lat = +m.venue_lat, lng = +m.venue_long;
      if (n && lat > 50 && lat < 54 && lng > 3 && lng < 8) V[n] = [Math.round(lat * 1e4) / 1e4, Math.round(lng * 1e4) / 1e4];
    }
  }
}
// Coordinates the Matchcentre has wrong (checked by hand): 'Sportpark West' (HCC) sits in Maastricht in the API, the indoor
// 'Sporthal Sport Campus' near Utrecht; both are in The Hague (HCC at Klein Zwitserland, the hall at Sportcampus Zuiderpark).
const FIX = { 'Sportpark West': [52.0985, 4.2775], 'Sporthal Sport Campus': [52.0598, 4.2905] };
for (const [n, ll] of Object.entries(FIX)) if (V[n]) V[n] = ll;
fs.writeFileSync(VF, JSON.stringify(V, null, 0));
const all = new Set(); for (let y = first; y <= last; y++) { const f = path.join(ROOT, 'data', `season-${y}.json`); if (fs.existsSync(f)) JSON.parse(fs.readFileSync(f, 'utf8')).matches.forEach(m => m.venue && all.add(m.venue)); }
const miss = [...all].filter(v => !V[v]);
console.log(`venues: ${fetched} lists read, ${Object.keys(V).length} grounds with coordinates; VCC venues without: ${miss.length}${miss.length ? ' (' + miss.slice(0, 8).join(', ') + ')' : ''}`);
