// Exact partnerships from ball-by-ball for innings where a batter retired without a fall-of-wicket score
// (e.g. 'retired not out' at 199: the scorecard never says when he left, the balls show who stood at each end).
// Every ball carries batter_id and batter_id_ns, so each change of the pair at the crease ends a stand.
//   data/pships.json      cache: "<matchId>|<innings order>" -> { st: [[wkt, runs, pidA, pidB, unbroken, retired]], ret: [[pid, own runs, team score, over]], flags: [], ok } or { skip: reason }
//   data/season-<y>.json  each clean innings gets inn.ps = st and inn.pr = ret (stats.js uses them instead of the fall-of-wicket guess); flagged innings keep the guess
// Incremental: an innings is fetched once. Checked: the ball total must equal the scorecard total, else skipped.
// Usage: node scripts/build-pships.mjs [lastYear] [--first 2020] [--all: fetch every innings again]
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { fileURLToPath } from 'node:url'; import { createRequire } from 'node:module';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = fs.readFileSync(path.join(ROOT, 'scripts', 'fetch-data.mjs'), 'utf8');
const SECRET = /SHARED_SECRET\s*=\s*(['"`])(.*?)\1/.exec(src)?.[2];
const tok = () => { const c = crypto.createCipheriv('des-ede3-ecb', Buffer.from(SECRET, 'latin1'), null); return Buffer.concat([c.update(Math.round(Date.now() / 1000 - 60).toString(), 'latin1'), c.final()]).toString('base64'); };
const A = process.argv.slice(2), last = +(A.find(a => /^\d{4}$/.test(a)) || 2026), fi = A.indexOf('--first'), first = fi >= 0 ? +A[fi + 1] : 2020;
const CF = path.join(ROOT, 'data', 'pships.json');
const cache = fs.existsSync(CF) ? JSON.parse(fs.readFileSync(CF, 'utf8')) : {};
const get = async url => { for (let a = 0; a < 3; a++) { try { const r = await fetch(url, { headers: { 'X-IAS-API-REQUEST': tok() } }); if (r.status === 200) return await r.json(); } catch {} await new Promise(r => setTimeout(r, 800)); } return null; };
const RET = new Set([13, 14]);
// Also tried: innings whose fall of wickets can't be right (stats.js standIssues), e.g. wicket numbers typed as scores (match 6076233)
const ST = createRequire(import.meta.url)('../src/stats.js');
function wrongFow(d) { const c = structuredClone(d); for (const m of c.matches) for (const i of m.innings || []) { delete i.ps; delete i.pr; } ST.prepare(c); return new Set(c.matches.flatMap(m => (m.innings || []).filter(i => i.sbad || i.sdrop).map(i => `${m.id}|${i.order}`))); }

// Strict: every pair change without a wicket must be a batter the scorecard calls retired (rtno / retired hurt, or one who
// came back later); every batter's runs from the balls must equal the card; dismissals must fit the card. Anything else is a flag.
function stands(balls, inn) {
  const card = new Map((inn.bat || []).map(r => [r[0], r])), how = pid => card.get(pid)?.[6];
  let tot = 0, wk = 0, cur = null; const out = [], ret = [], flags = [], pr = new Map(), seenAfter = new Map();
  const over = b => (b.ball_no >= 6 ? `${b.over_no + 1}.0` : `${b.over_no}.${b.ball_no}`);
  const close = (unbroken, retired) => { if (cur) out.push([cur.wkt, tot - cur.start, cur.a, cur.b, unbroken ? 1 : 0, retired ? 1 : 0]); cur = null; };
  let prev = null;
  balls.forEach((b, i) => {
    const a = b.batter_id, ns = b.batter_id_ns;
    if (!a || !ns) return;
    if (cur && !(new Set([cur.a, cur.b]).has(a) && new Set([cur.a, cur.b]).has(ns))) {
      const now = new Set([a, ns]), gone = [cur.a, cur.b].filter(x => !now.has(x));
      if (gone.length !== 1) flags.push(`${over(b)}: both batters changed without a wicket`);
      for (const g of gone) { ret.push([g, pr.get(g) || 0, tot, over(prev || b)]); seenAfter.set(g, i); }
      close(false, true);
    }
    if (!cur) cur = { wkt: wk + 1, start: tot, a: Math.min(a, ns), b: Math.max(a, ns) };
    tot += (b.runs_bat || 0) + (b.runs_extra || 0); pr.set(a, (pr.get(a) || 0) + (b.runs_bat || 0));
    if (b.dismissed_batter_id) {
      if (cur && ![cur.a, cur.b].includes(b.dismissed_batter_id)) flags.push(`${over(b)}: dismissed batter ${b.dismissed_batter_id} was not at the crease`);
      wk++; close(false, false);
    }
    prev = b;
  });
  close(true, false);
  // a batter who left without a wicket: the card must say retired, or the batter came back later
  const came = new Set(); balls.forEach((b, i) => { for (const [g, at] of seenAfter) if (i > at && (b.batter_id === g || b.batter_id_ns === g)) came.add(g); });
  for (const [g, runs, score, ov] of ret) if (!RET.has(how(g)) && !came.has(g)) flags.push(`${ov}: ${g} left on ${runs} at ${score} without a wicket, card says "${card.get(g)?.[7] || 'not on card'}"`);
  for (const [pid, r] of card) if (r[6] !== 15 && (pr.get(pid) || 0) !== (r[2] || 0)) flags.push(`runs ${pid}: balls ${pr.get(pid) || 0} v card ${r[2] || 0}`);
  if (wk !== (inn.wkts || 0) && wk !== (inn.wkts || 0) + (inn.bat || []).filter(r => r[6] === 13).length) flags.push(`wickets: balls ${wk} v card ${inn.wkts}`);
  if (tot !== inn.runs) flags.push(`total: balls ${tot} v card ${inn.runs}${flags.some(f => f.startsWith('runs')) ? '' : ' (bonus/penalty runs, batters agree)'}`);
  const hard = flags.filter(f => !/bonus\/penalty/.test(f));
  return { st: out.filter(s => s[1] > 0 || !s[4]), ret, flags, ok: !hard.length };
}

let fetched = 0, patched = 0;
for (let y = first; y <= last; y++) {
  const f = path.join(ROOT, 'data', `season-${y}.json`); if (!fs.existsSync(f)) continue;
  const d = JSON.parse(fs.readFileSync(f, 'utf8'));
  const wrong = wrongFow(d);
  for (const m of d.matches) for (const inn of m.innings || []) {
    const key = `${m.id}|${inn.order}`;
    if (!((inn.bat || []).some(b => RET.has(b[6]) && b[8] == null) || wrong.has(key)) || inn.runs == null) continue;
    if (!cache[key] || (y === last && cache[key].skip === 'no balls') || process.argv.includes('--all') || (process.argv.includes('--retry') && /^balls/.test(cache[key].skip || ''))) {
      const md = await get(`https://api.resultsvault.co.uk/rv/134453/matches/${m.id}/?apiid=1002&strmflg=3`);
      const t = md && (md.MatchTeams || []).find(t => (inn.order === 1) === !!t.batted_first);
      const balls = t && await get(`https://api.resultsvault.co.uk/rv/134453/matches/${m.id}/?apiid=1002&action=getballs&sportid=1&resultid=${t.result_id}&inningsnumber=1`);
      cache[key] = !md ? null : !Array.isArray(balls) || !balls.length ? { skip: 'no balls' } : stands(balls, inn);
      if (!cache[key]) { delete cache[key]; continue; }
      if (++fetched % 20 === 0) { fs.writeFileSync(CF, JSON.stringify(cache)); console.log(y, fetched, 'fetched'); }
    }
    const c = cache[key];
    if (c.ok) { inn.ps = c.st; inn.pr = c.ret; patched++; } else { delete inn.ps; delete inn.pr; }
  }
  fs.writeFileSync(f, JSON.stringify(d));
}
fs.writeFileSync(CF, JSON.stringify(cache));
const v = Object.values(cache);
console.log(`pships: ${fetched} fetched, ${patched} innings patched | cache ${v.length}: ${v.filter(x => x.ok).length} exact, ${v.filter(x => x.skip === 'no balls').length} without balls, ${v.filter(x => x.flags && !x.ok).length} flagged`);
