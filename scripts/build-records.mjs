// Records & bekers for a season -> data/records-<year>.json
//   partnerships >75, record partnerships since 1932 (new records), All Time Greats (batten / bowlen / fielden,
//   with a NEW flag for players who moved in), the bekers (Opening, Bowling, Fielding, Wicketkeepers) and a stumpings check.
// Scope as in the manual work: Senior men's competitions without T20 and friendlies/pre-season.
// Needs: data/milestones-base-2025.json (python -I scripts/milestones-prep.py), data/record-partnerships-2025.json (python -I scripts/records-prep.py)
// Usage: node scripts/build-records.mjs [year]
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const V = createRequire(import.meta.url)('../src/stats.js');
const year = +(process.argv[2] || 2026);
const rd = f => JSON.parse(fs.readFileSync(path.join(ROOT, 'data', f), 'utf8'));
const MERGE = { 11299375: 11298676 };
const senior = t => t.group === 'Senior' && !/T20|Pre-season/i.test(t.grade);
const load = y => { const d = rd(`season-${y}.json`); if (y === year) { try { V.applyFixes(d, rd(`fixes-${y}.json`).fixes || []); } catch {} } return { d, S: V.prepare(d) }; };
const { d: D, S } = load(year);
const nm = pid => S.fullName(pid);
const out = { year, generated: new Date().toISOString().slice(0, 10) };
const fmtDate = ms => { const x = new Date(ms); return `${x.getDate()}-${x.getMonth() + 1}-${x.getFullYear()}`; };

// ---- partnerships > 75 (the table the jaarverslag export already holds) ---------------------------------------
{
  const jv = rd(`jaarverslag-${year}.json`), t = (jv.tables || []).find(x => x.key === 'special-p75');
  out.p75 = [];
  for (const g of (t && t.groups) || []) for (const r of g.rows) out.p75.push({ team: g.title || g.team || g.name || '', ...r });
}

// ---- record partnerships since 1932: which 2026 stands beat a record -----------------------------------------------
{
  const rec = rd('record-partnerships-2025.json').teams;
  const alias = { 'VCC ZA 1': 'VCC Zami1', 'VCC ZA 2': 'VCC Zami2' };
  out.recordTable = rec;
  out.newRecords = [];
  for (const p of S.rows.pship) {
    if (p.side !== 'v' || !senior(p.m.teamObj)) continue;
    const label = alias[p.m.teamObj.label] || p.m.teamObj.label;
    const list = rec[label]; if (!list) continue;
    const best = Math.max(0, ...list.filter(r => r.wkt === p.wkt).map(r => r.runs));
    if (p.runs > best) out.newRecords.push({ team: label, wkt: p.wkt, runs: p.runs, unbroken: !!p.unbroken, old: best, date: fmtDate(p.m.date), opp: p.m.oppClub, a: nm(p.a), b: nm(p.b) });
  }
  out.newRecords.sort((a, b) => a.team.localeCompare(b.team) || a.wkt - b.wkt);
}

// ---- All Time Greats ---------------------------------------------------------------------------------------------------------
{
  const base = rd('milestones-base-2025.json').gents;
  const merged = new Map(); let anon = 0;
  for (const e of base) {
    const id = e.id ? (MERGE[e.id] || e.id) : `x${anon++}`, t = merged.get(id);
    if (!t) { merged.set(id, { ...e, id: e.id ? id : null, key: id }); continue; }
    for (const k of ['runs', 'ct', 'st', 'wkts', 'inn', 'no', 'runs_b', 'balls']) t[k] += e[k];
    t.hs = Math.max(t.hs, e.hs); t.y25 = t.y25 || e.y25; t.printY = t.printY || e.printY;
  }
  const active26 = new Set(S.rows.apps.filter(a => a.side === 'v').map(a => MERGE[a.pid] || a.pid));
  const all = [...merged.values()];
  // Active in the manual lists = 'Print' Y in the Master tab. 2026: also needs an appearance this season (a Y player without a link counts as active).
  const inactive = (e, ys) => !e.printY || (ys === 2026 && !!e.id && !active26.has(e.id));
  out.atgNote = { activeNoLink: all.filter(e => e.printY && !e.id).map(e => e.name) };
  const hsTxt = h => (h ? `${Math.floor(h + 0.001)}${Math.abs(h - Math.floor(h + 0.001)) > 0.05 ? '*' : ''}` : '');
  const mk = {
    bat: { key: e => e.runs, sort: (a, b) => b.runs - a.runs, min: e => e.runs > 0 },
    bowl: { key: e => e.wkts, sort: (a, b) => b.wkts - a.wkts || (a.runs_b / a.wkts) - (b.runs_b / b.wkts), min: e => e.wkts > 0 },
    field: { key: e => e.ct + e.st, sort: (a, b) => (b.ct + b.st) - (a.ct + a.st) || b.ct - a.ct, min: e => e.ct + e.st > 0 },
  };
  out.atg = {};
  for (const [cat, f] of Object.entries(mk)) {
    const top = ys => all.filter(e => f.min(e) && inactive(e, ys)).sort(f.sort).slice(0, 25);
    const prev = top(2025), cur = top(2026);
    const prevRank = new Map(prev.map((e, i) => [e.key, i + 1]));
    out.atg[cat] = cur.map((e, i) => ({
      rank: i + 1, prevRank: prevRank.get(e.key) || null, isNew: !prevRank.has(e.key), name: e.name, id: e.id, years: e.first ? `${e.first}-${e.last}` : '',
      runs: e.runs, hs: hsTxt(e.hs), inn: e.inn, no: e.no, avg: e.inn - e.no > 0 ? +(e.runs / (e.inn - e.no)).toFixed(2) : null, ct: e.ct, st: e.st,
      wkts: e.wkts, runsB: e.runs_b, overs: `${Math.floor(e.balls / 6)}.${e.balls % 6}`, bavg: e.wkts ? +(e.runs_b / e.wkts).toFixed(2) : null, econ: e.balls ? +(e.runs_b / (e.balls / 6)).toFixed(2) : null,
    }));
  }
}

// ---- bekers (senior men, no T20) ---------------------------------------------------------------------------------------------
{
  const vs = r => r.side === 'v' && senior(r.m.teamObj);
  // Openingsbokaal: highest score as opener (positions 1 and 2), at least 5 innings as opener
  const op = new Map();
  for (const b of S.rows.bat.filter(r => vs(r) && r.pos <= 2)) {
    const pid = MERGE[b.pid] || b.pid, e = op.get(pid) || { pid, n: 0, hs: -1, hsNo: false, runs: 0 };
    e.n++; e.runs += b.runs || 0;
    const sc = (b.runs || 0) + (b.out ? 0 : 0.5);
    if (sc > e.hs + (e.hsNo ? 0.5 : 0) - 0 && (b.runs > e.hs || (b.runs === e.hs && !b.out))) { e.hs = b.runs; e.hsNo = !b.out; }
    op.set(pid, e);
  }
  out.opening = [...op.values()].filter(e => e.n >= 5).sort((a, b) => b.hs - a.hs || b.n - a.n).slice(0, 10)
    .map((e, i) => ({ rank: i + 1, name: nm(e.pid), n: e.n, hs: `${e.hs}${e.hsNo ? '*' : ''}`, runs: e.runs }));
  // note: the highest opening score of the year in T20 competitions
  const t20 = S.rows.bat.filter(r => r.side === 'v' && r.pos <= 2 && /T20/i.test(r.m.teamObj.grade) && r.m.teamObj.group !== 'Youth').sort((a, b) => b.runs - a.runs)[0];
  out.openingT20 = t20 ? { name: nm(t20.pid), runs: `${t20.runs}${t20.out ? '' : '*'}`, balls: t20.balls, opp: t20.m.oppClub, date: fmtDate(t20.m.date), grade: t20.m.teamObj.grade } : null;
  // Bowlingbeker: most wickets
  const bw = new Map();
  for (const b of S.rows.bowl.filter(vs)) { const pid = MERGE[b.pid] || b.pid, e = bw.get(pid) || { pid, runs: 0, wkts: 0, balls: 0 }; e.runs += b.runs; e.wkts += b.wkts; e.balls += b.balls; bw.set(pid, e); }
  out.bowling = [...bw.values()].filter(e => e.wkts > 0).sort((a, b) => b.wkts - a.wkts || a.runs / a.wkts - b.runs / b.wkts).slice(0, 8)
    .map((e, i) => ({ rank: i + 1, name: nm(e.pid), runs: e.runs, wkts: e.wkts, avg: +(e.runs / e.wkts).toFixed(2) }));
  // Fieldingbeker: most catches (as a fielder or keeper, from the dismissals)
  const fl = new Map();
  for (const f of S.rows.field.filter(vs)) { const pid = MERGE[f.pid] || f.pid; fl.set(pid, (fl.get(pid) || 0) + (f.ct || 0)); }
  out.fielding = [...fl].filter(([, c]) => c > 0).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([pid, ct], i) => ({ rank: i + 1, name: nm(pid), ct }));
  // Wicketkeepersbeker: wicketkeeper catches + stumpings from the fielding records of the API (they flag the keeper)
  const wk = new Map();
  for (const m of D.matches) {
    const team = D.teams.find(t => t.id === m.team); if (!team || !senior(team)) continue;
    for (const inn of m.innings || []) if (inn.side === 'o') for (const f of inn.field || []) {
      const pid = MERGE[f[0]] || f[0], e = wk.get(pid) || { pid, ctwk: 0, st: 0, matches: new Set() };
      e.ctwk += f[2] || 0; e.st += f[3] || 0; if ((f[2] || 0) + (f[3] || 0) > 0) e.matches.add(m.id); wk.set(pid, e);
    }
  }
  out.keeper = [...wk.values()].filter(e => e.ctwk + e.st > 0).sort((a, b) => (b.ctwk + b.st) - (a.ctwk + a.st) || b.st - a.st).slice(0, 8)
    .map((e, i) => ({ rank: i + 1, name: nm(e.pid), ctwk: e.ctwk, st: e.st, tot: e.ctwk + e.st, matches: e.matches.size }));
}

// ---- check: Babette de Leede's stumpings since 2020, all competitions ----------------------------------------------------
{
  const id = 11193419, per = [];
  for (let y = 2020; y <= year; y++) {
    const file = path.join(ROOT, 'data', `season-${y}.json`); if (!fs.existsSync(file)) continue;
    const { d, S: Sy } = y === year ? { d: D, S } : load(y);
    const dis = Sy.rows.field.filter(f => f.side === 'v' && f.pid === id).reduce((s, f) => s + (f.st || 0), 0);
    let api = 0, wkCt = 0; const by = {};
    for (const m of d.matches) for (const inn of m.innings || []) if (inn.side === 'o') for (const f of inn.field || []) if (f[0] === id) {
      api += f[3] || 0; wkCt += f[2] || 0; const g = d.teams.find(t => t.id === m.team)?.grade || '?'; by[g] = (by[g] || 0) + (f[3] || 0);
    }
    per.push({ year: y, fromDismissals: dis, fromFieldingRecords: api, keeperCatches: wkCt, byGrade: Object.fromEntries(Object.entries(by).filter(([, v]) => v)) });
  }
  const dames = rd('milestones-base-2025.json').dames.find(e => e.id === id);
  out.babette = { per, totalDismissals: per.reduce((s, x) => s + x.fromDismissals, 0), totalFieldingRecords: per.reduce((s, x) => s + x.fromFieldingRecords, 0), manualDamesTab2021to2025: dames ? dames.st : null };
}
fs.writeFileSync(path.join(ROOT, 'data', `records-${year}.json`), JSON.stringify(out, null, 1));
console.log('p75', out.p75.length, '| new records', out.newRecords.length, '| atg', Object.fromEntries(Object.entries(out.atg).map(([k, v]) => [k, v.filter(x => x.isNew).length + ' new'])));
console.log('opening', out.opening.slice(0, 3).map(x => x.name + ' ' + x.hs).join(', '), '| bowling', out.bowling[0]?.name, out.bowling[0]?.wkts, '| fielding', out.fielding[0]?.name, out.fielding[0]?.ct, '| keeper', out.keeper[0]?.name, out.keeper[0]?.tot);
console.log('babette', JSON.stringify(out.babette).slice(0, 600));
