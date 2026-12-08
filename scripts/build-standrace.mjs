// Standings race: how every table with a VCC team built up, match day by match day.
// The ladders only give the final table, so this reads every regular-round match of the grade (all clubs) and gives
// each result its points. Points per win / tie / no result are worked out from the final table (the set that fits
// best); bonus points from the match are added. The page ends the race on the official table (deductions etc.).
//   data/standrace.json   cache: "<year>|<gradeId>" -> grade listing reduced to [date, poolId, [name, entity, flag, bonus]x2, done]
//   data/season-<y>.json  each pool gets pool.race = { e: [entity id per table row], m: [[date, rowA, ptsA, rowB, ptsB]], fit: [W, T, NR, error], u: 'wins' when the table has no points }
// Incremental: a past season's grade is fetched once; the last season is fetched every run.
// Usage: node scripts/build-standrace.mjs [lastYear] [--first 2020] [--all]
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = fs.readFileSync(path.join(ROOT, 'scripts', 'fetch-data.mjs'), 'utf8');
const SECRET = /SHARED_SECRET\s*=\s*(['"`])(.*?)\1/.exec(src)?.[2];
const tok = () => { const c = crypto.createCipheriv('des-ede3-ecb', Buffer.from(SECRET, 'latin1'), null); return Buffer.concat([c.update(Math.round(Date.now() / 1000 - 60).toString(), 'latin1'), c.final()]).toString('base64'); };
const get = async url => { for (let a = 0; a < 3; a++) { try { const r = await fetch(url, { headers: { 'X-IAS-API-REQUEST': tok() } }); if (r.status === 200) return await r.json(); } catch {} await new Promise(r => setTimeout(r, 800)); } return null; };
const API = 'https://api.resultsvault.co.uk/rv/134453';
const A = process.argv.slice(2), last = +(A.find(a => /^\d{4}$/.test(a)) || 2026), fi = A.indexOf('--first'), first = fi >= 0 ? +A[fi + 1] : 2020;
const CF = path.join(ROOT, 'data', 'standrace.json');
const cache = fs.existsSync(CF) ? JSON.parse(fs.readFileSync(CF, 'utf8')) : {};
const rename = s => s.replace(/Groen Geel/g, 'Groen-Geel'); // as fetch-data.mjs
const msDate = s => (s ? Number(/Date\((-?\d+)/.exec(s)?.[1]) : null);
const isPlayoff = m => !/^\d+$/.test(String(m.round ?? '').trim());

const seasons = await get(`${API}/seasons/?apiid=1002`);
let fetched = 0, pools = 0, exact = 0;
for (let y = first; y <= last; y++) {
  const f = path.join(ROOT, 'data', `season-${y}.json`); if (!fs.existsSync(f)) continue;
  const sid = seasons?.find(s => s.season_text.trim() === String(y))?.season_id;
  const d = JSON.parse(fs.readFileSync(f, 'utf8'));
  for (const sd of d.standings || []) {
    const key = `${y}|${sd.gradeId}`;
    if (sid && (!cache[key] || y === last || A.includes('--all'))) {
      const L = await get(`${API}/matches/?apiid=1002&seasonid=${sid}&gradeid=${sd.gradeId}&action=ors&maxrecs=1000&strmflg=1`);
      if (Array.isArray(L)) {
        fetched++;
        cache[key] = L.filter(m => !isPlayoff(m) && (m.MatchTeams || []).length === 2).map(m => {
          const T = m.MatchTeams, bonus = t => +(t.is_home ? m.home_bonus_points : m.away_bonus_points) || 0;
          const done = T.some(t => t.result_flag) || !!(m.leader_text || '').trim();
          return [msDate(m.date1), m.pool_id, ...T.map(t => [rename(t.team_name.trim()), t.entity_id, t.result_flag || 0, bonus(t)]), done ? 1 : 0];
        });
      }
    }
    const ms = (cache[key] || []).filter(m => m[4]);
    for (const p of sd.pools) {
      const idx = new Map(p.rows.map((r, i) => [r.team, i]));
      const mine = ms.filter(m => idx.has(m[2][0]) && idx.has(m[3][0])).sort((a, b) => a[0] - b[0]);
      if (!mine.length) { delete p.race; continue; }
      // results per row: wins, ties (flag 3), no result (flag 0), bonus
      const c = p.rows.map(() => ({ w: 0, t: 0, n: 0, b: 0 }));
      for (const m of mine) for (const s of [m[2], m[3]]) { const e = c[idx.get(s[0])]; if (s[2] === 2) e.w++; else if (s[2] === 3) e.t++; else if (s[2] === 0) e.n++; e.b += s[3]; }
      // older tables have no points (ranked otherwise): race on wins then
      const noPts = p.rows.every(r => r.pts == null);
      let best = noPts ? { W: 1, T: 0, N: 0, err: 0 } : null;
      if (!noPts) for (let W = 1; W <= 6; W++) for (let T = 0; T <= W; T++) for (let N = 0; N <= W; N++) {
        const err = p.rows.reduce((s, r, i) => s + Math.abs((r.pts ?? 0) - (W * c[i].w + T * c[i].t + N * c[i].n + c[i].b)), 0);
        if (!best || err < best.err) best = { W, T, N, err };
      }
      const pt = s => (s[2] === 2 ? best.W : s[2] === 3 ? best.T : s[2] === 0 ? best.N : 0) + (noPts ? 0 : s[3]);
      const ent = p.rows.map(r => { for (const m of mine) for (const s of [m[2], m[3]]) if (s[0] === r.team) return s[1]; return 0; });
      p.race = { e: ent, m: mine.map(m => [m[0], idx.get(m[2][0]), pt(m[2]), idx.get(m[3][0]), pt(m[3])]), fit: [best.W, best.T, best.N, best.err], ...(noPts ? { u: 'wins' } : {}) };
      pools++; if (!best.err) exact++;
    }
  }
  fs.writeFileSync(f, JSON.stringify(d));
}
fs.writeFileSync(CF, JSON.stringify(cache));
console.log(`standings race: ${fetched} grades fetched, ${pools} tables (${exact} add up exactly to the final points)`);
