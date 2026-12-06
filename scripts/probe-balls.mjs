// Scan matches for wagon-wheel fields (ball_spot_x/y, shot_angle, shot_length) in the getballs endpoint.
// Usage: node scripts/probe-balls.mjs [year ...]   -> data/wagonwheel-matches.json
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { fileURLToPath } from 'node:url';
const src = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'fetch-data.mjs'), 'utf8');
const SECRET = /SHARED_SECRET\s*=\s*(['"`])(.*?)\1/.exec(src)?.[2];
const tok = () => { const c = crypto.createCipheriv('des-ede3-ecb', Buffer.from(SECRET, 'latin1'), null); return Buffer.concat([c.update(Math.round(Date.now() / 1000 - 60).toString(), 'latin1'), c.final()]).toString('base64'); };
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const years = process.argv.slice(2).map(Number); if (!years.length) years.push(2026);
const get = async url => { const r = await fetch(url, { headers: { 'X-IAS-API-REQUEST': tok() } }); const t = await r.text(); try { return { s: r.status, j: JSON.parse(t) }; } catch { return { s: r.status, j: null }; } };
const out = JSON.parse(fs.existsSync(path.join(ROOT, 'data/wagonwheel-matches.json')) ? fs.readFileSync(path.join(ROOT, 'data/wagonwheel-matches.json'), 'utf8') : '{"checked":{},"hits":[]}');
let n = 0;
for (const y of years) {
  const dir = path.join(ROOT, 'cache', String(y)); if (!fs.existsSync(dir)) continue;
  for (const f of fs.readdirSync(dir)) {
    const id = f.replace('.json', ''); if (out.checked[id]) continue;
    const d = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); const mts = d.MatchTeams || [];
    let balls = 0, spot = 0, shot = 0, st = null;
    for (const [i, t] of mts.entries()) {
      const r = await get(`https://api.resultsvault.co.uk/rv/134453/matches/${id}/?apiid=1002&action=getballs&sportid=1&resultid=${t.result_id}&inningsnumber=${t.batted_first ? 1 : 2}`);
      st = r.s; const arr = Array.isArray(r.j) ? r.j : (r.j && (r.j.balls || r.j.Balls || r.j.data)) || [];
      for (const b of arr) { balls++; if (b.ball_spot_x != null || b.ball_spot_y != null) spot++; if (b.shot_angle != null || b.shot_length != null) shot++; }
    }
    out.checked[id] = { y, st, balls, spot, shot };
    if (spot || shot) out.hits.push({ id, y, home: d.home_name, away: d.away_name, date: d.date1, balls, spot, shot });
    if (++n % 25 === 0) { fs.writeFileSync(path.join(ROOT, 'data/wagonwheel-matches.json'), JSON.stringify(out)); console.log(n, 'checked, hits', out.hits.length); }
  }
}
fs.writeFileSync(path.join(ROOT, 'data/wagonwheel-matches.json'), JSON.stringify(out));
console.log('done', n, 'hits', out.hits.length);
