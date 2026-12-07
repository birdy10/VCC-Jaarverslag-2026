// Exact partnerships from ball-by-ball for innings where a batter retired without a fall-of-wicket score
// (e.g. 'retired not out' at 199: the scorecard never says when he left, the balls show who stood at each end).
// Every ball carries batter_id and batter_id_ns, so each change of the pair at the crease ends a stand.
//   data/pships.json      cache: "<matchId>|<innings order>" -> { st: [[wkt, runs, pidA, pidB, unbroken, retired]] } or { skip: reason }
//   data/season-<y>.json  each such innings gets inn.ps = st (stats.js uses it instead of the fall-of-wicket guess)
// Incremental: an innings is fetched once. Checked: the ball total must equal the scorecard total, else skipped.
// Usage: node scripts/build-pships.mjs [lastYear] [--first 2020]
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = fs.readFileSync(path.join(ROOT, 'scripts', 'fetch-data.mjs'), 'utf8');
const SECRET = /SHARED_SECRET\s*=\s*(['"`])(.*?)\1/.exec(src)?.[2];
const tok = () => { const c = crypto.createCipheriv('des-ede3-ecb', Buffer.from(SECRET, 'latin1'), null); return Buffer.concat([c.update(Math.round(Date.now() / 1000 - 60).toString(), 'latin1'), c.final()]).toString('base64'); };
const A = process.argv.slice(2), last = +(A.find(a => /^\d{4}$/.test(a)) || 2026), fi = A.indexOf('--first'), first = fi >= 0 ? +A[fi + 1] : 2020;
const CF = path.join(ROOT, 'data', 'pships.json');
const cache = fs.existsSync(CF) ? JSON.parse(fs.readFileSync(CF, 'utf8')) : {};
const get = async url => { for (let a = 0; a < 3; a++) { try { const r = await fetch(url, { headers: { 'X-IAS-API-REQUEST': tok() } }); if (r.status === 200) return await r.json(); } catch {} await new Promise(r => setTimeout(r, 800)); } return null; };
const RET = new Set([13, 14]);

function stands(balls, inn) {
  let tot = 0, wk = 0, cur = null; const out = [];
  const close = (unbroken, retired) => { if (cur) out.push([cur.wkt, tot - cur.start, cur.a, cur.b, unbroken ? 1 : 0, retired ? 1 : 0]); cur = null; };
  for (const b of balls) {
    const a = b.batter_id, ns = b.batter_id_ns;
    if (!a || !ns) continue;
    if (cur && !(new Set([cur.a, cur.b]).has(a) && new Set([cur.a, cur.b]).has(ns))) close(false, true); // pair changed without a wicket on the previous ball: a retirement
    if (!cur) cur = { wkt: wk + 1, start: tot, a: Math.min(a, ns), b: Math.max(a, ns) };
    tot += (b.runs_bat || 0) + (b.runs_extra || 0);
    if (b.dismissed_batter_id) { wk++; close(false, false); }
  }
  close(true, false);
  // Youth scoring adds bonus/penalty runs that are not on any ball; the stands still hold when every batter's runs match the card.
  if (tot !== inn.runs) {
    const br = new Map(); for (const b of balls) if (b.batter_id) br.set(b.batter_id, (br.get(b.batter_id) || 0) + (b.runs_bat || 0));
    const same = (inn.bat || []).every(r => r[6] === 15 || (br.get(r[0]) || 0) === (r[2] || 0));
    if (!same) return { skip: `balls ${tot} v card ${inn.runs}` };
  }
  return { st: out.filter(s => s[1] > 0 || !s[4]) };
}

let fetched = 0, patched = 0;
for (let y = first; y <= last; y++) {
  const f = path.join(ROOT, 'data', `season-${y}.json`); if (!fs.existsSync(f)) continue;
  const d = JSON.parse(fs.readFileSync(f, 'utf8'));
  for (const m of d.matches) for (const inn of m.innings || []) {
    if (!(inn.bat || []).some(b => RET.has(b[6]) && b[8] == null) || inn.runs == null) continue;
    const key = `${m.id}|${inn.order}`;
    if (!cache[key] || (y === last && cache[key].skip === 'no balls') || (process.argv.includes('--retry') && /^balls/.test(cache[key].skip || ''))) {
      const md = await get(`https://api.resultsvault.co.uk/rv/134453/matches/${m.id}/?apiid=1002&strmflg=3`);
      const t = md && (md.MatchTeams || []).find(t => (inn.order === 1) === !!t.batted_first);
      const balls = t && await get(`https://api.resultsvault.co.uk/rv/134453/matches/${m.id}/?apiid=1002&action=getballs&sportid=1&resultid=${t.result_id}&inningsnumber=1`);
      cache[key] = !md ? null : !Array.isArray(balls) || !balls.length ? { skip: 'no balls' } : stands(balls, inn);
      if (!cache[key]) { delete cache[key]; continue; }
      if (++fetched % 20 === 0) { fs.writeFileSync(CF, JSON.stringify(cache)); console.log(y, fetched, 'fetched'); }
    }
    // sanity: every batter in a stand is on the card, and not more stands than wickets and retirements explain; 0-run swaps dropped
    const st = cache[key].st && cache[key].st.filter(s => s[1] > 0 || !s[5]), onCard = new Set((inn.bat || []).map(b => b[0]));
    const ok = st && st.every(s => onCard.has(s[2]) && onCard.has(s[3])) && st.length <= (inn.wkts || 0) + 2 * (inn.bat || []).filter(b => RET.has(b[6])).length + 1; // a retired batter may come back
    if (ok) { inn.ps = st; patched++; } else delete inn.ps;
  }
  fs.writeFileSync(f, JSON.stringify(d));
}
fs.writeFileSync(CF, JSON.stringify(cache));
const v = Object.values(cache);
console.log(`pships: ${fetched} fetched, ${patched} innings patched | cache ${v.length}: ${v.filter(x => x.st).length} exact, ${v.filter(x => x.skip === 'no balls').length} without balls, ${v.filter(x => x.skip && x.skip !== 'no balls').length} totals differ`);
