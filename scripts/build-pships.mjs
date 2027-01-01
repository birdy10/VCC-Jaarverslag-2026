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
// A player can have another id in the balls than on the card (substitute, double profile): linked when exactly one on each side has the same runs.
function stands(balls, inn) {
  const card = new Map((inn.bat || []).map(r => [r[0], r])), how = pid => card.get(pid)?.[6];
  const br = new Map(); for (const b of balls) for (const [p, r] of [[b.batter_id, b.runs_bat || 0], [b.batter_id_ns, 0]]) if (p) br.set(p, (br.get(p) || 0) + r);
  const oddB = [...br].filter(([p]) => !card.has(p)), oddC = [...card.values()].filter(r => r[6] !== 15 && !br.has(r[0])), link = new Map();
  for (const [p, r] of oddB) { const c = oddC.filter(x => (x[2] || 0) === r); if (c.length === 1 && oddB.filter(x => x[1] === r).length === 1) link.set(p, c[0][0]); }
  const id = p => link.get(p) || p; balls = balls.map(b => ({ ...b, batter_id: id(b.batter_id), batter_id_ns: id(b.batter_id_ns), dismissed_batter_id: id(b.dismissed_batter_id) }));
  const own = (inn.bat || []).reduce((s, r) => s + (r[2] || 0), 0) + ((inn.x && inn.x[0]) || 0);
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
      // a run out the scorer did not enter with the ball: the card has him out at exactly this score
      if (gone.length === 1 && !RET.has(how(gone[0])) && how(gone[0]) !== 1 && card.get(gone[0])?.[8] === tot) { wk++; close(false, false); }
      else for (const g of gone) { ret.push([g, pr.get(g) || 0, tot, over(prev || b)]); seenAfter.set(g, i); }
      close(false, true); // nothing left to close after the run out above
    }
    if (!cur) cur = { wkt: wk + 1, start: tot, a: Math.min(a, ns), b: Math.max(a, ns) };
    tot += (b.runs_bat || 0) + (b.runs_extra || 0); pr.set(a, (pr.get(a) || 0) + (b.runs_bat || 0));
    if (b.dismissed_batter_id) {
      const nx = balls.slice(i + 1).find(z => z.batter_id && z.batter_id_ns), stay = nx && cur ? [nx.batter_id, nx.batter_id_ns].filter(z => z === cur.a || z === cur.b).length : 1;
      if (cur && ![cur.a, cur.b].includes(b.dismissed_batter_id) && (card.has(b.dismissed_batter_id) || stay !== 1)) flags.push(`${over(b)}: dismissed batter ${b.dismissed_batter_id} was not at the crease`);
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
  if (tot !== inn.runs && tot !== own) flags.push(`total: balls ${tot} v card ${inn.runs}${flags.some(f => f.startsWith('runs')) ? '' : ' (bonus/penalty runs, batters agree)'}`);
  const hard = flags.filter(f => !/bonus\/penalty/.test(f));
  return { st: out.filter(s => s[1] > 0 || !s[4]), ret, flags, ok: !hard.length };
}

// Lasting record of every wrong fall of wickets (the Matchcentre can't be corrected any more): data/fow-corrections.json
const FF = path.join(ROOT, 'data', 'fow-corrections.json'), FOW = JSON.parse(fs.readFileSync(FF, 'utf8'));
function record(y, d, wrong) {
  const c = structuredClone(d); ST.prepare(c); const r = structuredClone(d); for (const m of r.matches) for (const i of m.innings || []) { delete i.ps; delete i.pr; } ST.prepare(r);
  const nm = p => (d.players[p] && (d.players[p][1] || d.players[p][0])) || `player ${p}`, txt = t => t.replace(/\{(-?\d+)\}/g, (_, p) => nm(+p));
  r.matches.forEach((m, mi) => (m.innings || []).forEach((i, ii) => {
    const key = `${m.id}|${i.order}`, now = c.matches[mi].innings[ii], h = FOW.hand[key]; if (!wrong.has(key) && !h) return;
    const src = d.matches[mi].innings[ii], exact = Array.isArray(src.ps);
    FOW.log[key] = {
      season: y, matchId: m.id, date: new Date(m.date).toLocaleDateString('sv-SE', { timeZone: 'Europe/Amsterdam' }), team: m.teamObj?.label || '', opponent: m.opp, innings: i.order, batting: i.side === 'v' ? 'VCC' : m.opp, total: `${i.runs}/${i.wkts}`, extras: i.x?.[0] ?? null,
      entered: src.bat.filter(b => b[8] != null).sort((a, b) => a[8] - b[8] || (a[9] || 0) - (b[9] || 0)).map(b => ({ score: b[8], player: nm(b[0]), id: b[0], runs: FOW.scores?.[key]?.was[b[0]]?.[0] ?? (b[2] || 0) })),
      wrong: i.sbad ? i.sbad.map(txt) : [`${i.sdrop} stand${i.sdrop === 1 ? '' : 's'} with more runs than the two batters and the extras together (a batter retired, the card does not say when)`],
      used: h ? 'checked by hand' : exact ? 'ball-by-ball' : now.sbad ? 'nothing: no stands for this innings' : `the card without ${now.sdrop} impossible stand${now.sdrop === 1 ? '' : 's'}`,
      ...(exact ? { stands: src.ps.map(s => ({ wicket: s[0], runs: s[1], batters: [nm(s[2]), nm(s[3])], unbroken: !!s[4], retired: !!s[5] })) } : {}),
      note: h?.note || '', remark: FOW.log[key]?.remark || '',
    };
  }));
}
let fetched = 0, patched = 0;
for (let y = first; y <= last; y++) {
  const f = path.join(ROOT, 'data', `season-${y}.json`); if (!fs.existsSync(f)) continue;
  const d = JSON.parse(fs.readFileSync(f, 'utf8'));
  // batting scores that were wrong on the card (fow-corrections.json, scores): [runs, balls, fours, sixes]
  for (const m of d.matches) for (const inn of m.innings || []) { const fix = FOW.scores?.[`${m.id}|${inn.order}`]; if (fix) for (const r of inn.bat || []) { const v = fix.now[r[0]]; if (v) r.splice(2, 4, ...v); } }
  const wrong = wrongFow(d);
  for (const m of d.matches) for (const inn of m.innings || []) {
    const key = `${m.id}|${inn.order}`, hand = FOW.hand[key];
    if (hand) { inn.ps = hand.stands; inn.pr = []; inn.pn = hand.note; patched++; continue; }
    if (!((inn.bat || []).some(b => RET.has(b[6]) && b[8] == null) || wrong.has(key)) || inn.runs == null) continue;
    if (!cache[key] || (y === last && cache[key].skip === 'no balls') || process.argv.includes('--all') || (process.argv.includes('--flagged') && cache[key].flags && !cache[key].ok) || (process.argv.includes('--retry') && /^balls/.test(cache[key].skip || ''))) {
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
  for (const m of d.matches) for (const inn of m.innings || []) { const k = `${m.id}|${inn.order}`; if (cache[k] && !cache[k].ok && (FOW.hand[k] || (!wrong.has(k) && !(inn.bat || []).some(b => RET.has(b[6]) && b[8] == null)))) delete cache[k]; } // no longer a problem
  record(y, d, wrong);
}
fs.writeFileSync(FF, JSON.stringify(FOW, null, 1));
fs.writeFileSync(CF, JSON.stringify(cache));
const v = Object.values(cache);
console.log(`pships: ${fetched} fetched, ${patched} innings patched | cache ${v.length}: ${v.filter(x => x.ok).length} exact, ${v.filter(x => x.skip === 'no balls').length} without balls, ${v.filter(x => x.flags && !x.ok).length} flagged`);
