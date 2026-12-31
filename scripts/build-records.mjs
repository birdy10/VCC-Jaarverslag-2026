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
const gg = t => String(t ?? '').replace(/Gr(oen|\.)[ -]?Geel/gi, 'Groen-Geel').replace(/TAC[^A-Za-z0-9 ]?\s?'?90/g, "TAC '90"); // always Groen-Geel and TAC '90
const NOT_ACTIVE = new Set(['David Dormits', 'David Hardy', 'Michiel Paulson', 'Mark van Outeren', 'Pieter Pijper', 'D.J. Karthik', 'Chris Seisun']); // confirmed by Harold
const out = { year, generated: new Date().toISOString().slice(0, 10) };
const fmtDate = ms => { const x = new Date(ms); return `${x.getDate()}-${x.getMonth() + 1}-${x.getFullYear()}`; };

// ---- partnerships > 75 (the table the jaarverslag export already holds) ---------------------------------------
{
  const jv = rd(`jaarverslag-${year}.json`), t = (jv.tables || []).find(x => x.key === 'special-p75');
  out.p75 = [];
  for (const g of (t && t.groups) || []) for (const r of g.rows) out.p75.push({ team: g.title || g.team || g.name || '', ...r, opponent: gg(r.opponent) });
}

// ---- Bijzondere prestaties (50+ runs, 5+ wickets, 3+ dismissals), from the jaarverslag export ------------------------------
{
  const jv = rd(`jaarverslag-${year}.json`);
  out.special = {};
  for (const [k, key] of [['bat', 'special-50'], ['bowl', 'special-5w'], ['field', 'special-3d']]) {
    const t = (jv.tables || []).find(x => x.key === key); out.special[k] = [];
    for (const g of (t && t.groups) || []) for (const r of g.rows) out.special[k].push({ team: g.team, grade: g.grade, date: r.date, opponent: gg(r.opponent), name: r.name, score: r.score });
  }
}

// ---- record partnerships since 1932: which 2026 stands beat a record -----------------------------------------------
{
  const rec = rd('record-partnerships-2025.json').teams;
  const leagues = new Map(rd('record-leagues.json').rows.map(l => [`${l.team}|${l.wkt}|${l.date}`, l.league])); // from the 'Eindstanden' of each yearbook
  for (const [t, l] of Object.entries(rec)) for (const r of l) r.league = leagues.get(`${t}|${r.wkt}|${r.date}`) || '';
  const alias = { 'VCC ZA 1': 'VCC Zami1', 'VCC ZA 2': 'VCC Zami2' };
  // full names: 'M.Vroom' -> 'Mike Vroom' when initials + surname match exactly one known player (base workbooks + this season)
  // one candidate per Matchcentre id (the workbook name and the Matchcentre name of one player are the same person, e.g. Mo / Mohammad Qadar)
  const byId = new Map();
  for (const e of [...rd('milestones-base-2025.json').gents, ...rd('milestones-base-2025.json').dames.filter(e => e.id)]) byId.set(MERGE[e.id] || e.id || e.name, e.name);
  for (const a of S.rows.apps) byId.set(MERGE[a.pid] || a.pid, nm(a.pid));
  const known = new Set(byId.values());
  const sfx = n => /jr\.?$/i.test(n.trim()) ? 'jr' : /sr\.?$/i.test(n.trim()) ? 'sr' : '';
  const surname = n => n.replace(/(jr|sr)\.?$/i, '').trim().split(/[\s.]+/).filter(Boolean).pop().toLowerCase().replace(/[^a-z]/g, '');
  const cands = [...known].filter(n => /\s/.test(n) && !/^[A-Z]\.\s/.test(n)).map(n => ({ n, sur: surname(n), first: n.trim().split(/\s+/)[0].toLowerCase(), sfx: sfx(n) }));
  out.nameResolve = { resolved: 0, kept: [] };
  const idOf = new Map([...byId].map(([i, n]) => [n, i]));
  // confirmed by Harold (sheet 'Names to complete')
  const FIXED = { 'K.Jackson': 'Kenny Jackson', 'T.de Leede': 'Tim de Leede', 'A.Zaidi': 'Abbass Zaidi', 'G. Beekhof jr.': 'Guus Beekhof jr.', 'B.Crichton': 'Brett Crichton', 'E.J.Rohlfs': 'Ernst-Jan Rohlfs', 'E.Rohlfs': 'Ernst Rohlfs', 'S.Butt': 'Saqib Butt', 'A.Nijhuis': 'Lex Nijhuis', 'W.Khan': 'Waqar Khan', 'W.Hargan': 'Billy Hargan', 'R.v.Oorschot': 'René van Oorschot', 'J.P.Moran': 'Peter Moran', 'R.Butt': 'Rizwan Butt', 'J.M.v.Thuijl': 'Jan Melle van Thuijl', 'K.Khan': 'Kanwez Khan' };
  const full = raw => {
    if (FIXED[String(raw || '').trim()]) return FIXED[String(raw).trim()];
    const m = /^((?:[A-Z][a-z]?\.)+)\s*(.+)$/.exec(String(raw || '').trim()); if (!m) return raw;
    const pre = m[1].split('.')[0].toLowerCase(), sur = surname(m[2]), sf = sfx(m[2]);
    const hit = cands.filter(c => c.sur === sur && c.first.startsWith(pre) && c.sfx === sf);
    if (hit.length === 1) { out.nameResolve.resolved++; return hit[0].n; }
    out.nameResolve.kept.push(raw + (hit.length ? ' (ambiguous: ' + hit.map(h => h.n).join(', ') + ')' : '')); return raw;
  };
  for (const l of Object.values(rec)) for (const r of l) { r.a = full(r.a); r.b = full(r.b); }
  for (const l of Object.values(rec)) for (const r of l) { r.opp = gg(r.opp); if (r.runs == null && r.from != null && r.to != null) r.runs = r.to - r.from; }
  out.recordTable = rec;
  // check on the manual table: runs must equal to - from
  out.recordCheck = [];
  for (const [t, l] of Object.entries(rec)) for (const r of l) if (r.from != null && r.to != null && r.runs !== r.to - r.from) out.recordCheck.push(`${t} wkt ${r.wkt} (${r.date}): runs ${r.runs} but ${r.from} to ${r.to}`);
  // best per wicket over all teams
  out.recordsAll = [];
  for (let w = 1; w <= 10; w++) {
    let best = null;
    for (const [t, l] of Object.entries(rec)) for (const r of l) if (r.wkt === w && (!best || r.runs > best.runs)) best = { team: t, ...r };
    if (best) out.recordsAll.push(best);
  }
  out.newRecords = [];
  for (const p of S.rows.pship) {
    if (p.side !== 'v' || !senior(p.m.teamObj)) continue;
    const label = alias[p.m.teamObj.label] || p.m.teamObj.label;
    const list = rec[label]; if (!list) continue;
    const best = Math.max(0, ...list.filter(r => r.wkt === p.wkt).map(r => r.runs));
    if (p.runs > best) out.newRecords.push({ team: label, wkt: p.wkt, runs: p.runs, unbroken: !!p.unbroken, approx: !!p.approx, old: best, date: fmtDate(p.m.date), opp: gg(p.m.oppClub), league: p.m.teamObj.grade, pa: p.a, pb: p.b, a: nm(p.a), b: nm(p.b), url: `https://matchcentre.kncb.nl/match/134453-${p.m.id}/` });
  }
  out.newRecords.sort((a, b) => a.team.localeCompare(b.team) || a.wkt - b.wkt);
  // near misses, to show nothing was overlooked: the best 2026 stand per team and wicket against its record
  out.bestOfYear = [];
  for (const [label, l] of Object.entries(rec)) for (const r of l) {
    const al = Object.entries(alias).find(([, v]) => v === label)?.[0] || label;
    const c = S.rows.pship.filter(p => p.side === 'v' && senior(p.m.teamObj) && p.m.teamObj.label === al && p.wkt === r.wkt).sort((a, b) => b.runs - a.runs)[0];
    if (c) out.bestOfYear.push({ team: label, wkt: r.wkt, record: r.runs, best2026: c.runs, approx: !!c.approx });
  }
  // overall: did a 2026 stand beat the best of all teams?
  out.newRecordsAll = out.newRecords.filter(n => { const a = out.recordsAll.find(x => x.wkt === n.wkt); return a && n.runs > a.runs; });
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
  const comp = a => a.side === 'v' && !/Pre-season|Friendl/i.test(a.m.teamObj.grade); // real competition matches only
  const active26 = new Set(S.rows.apps.filter(comp).map(a => MERGE[a.pid] || a.pid));
  const S25 = V.prepare(rd('season-2025.json'));
  const active25 = new Set(S25.rows.apps.filter(comp).map(a => MERGE[a.pid] || a.pid));
  const LAST = rd('last-played.json').players; // real last year of players who stopped before 2004 (the workbook has one lump row 2004)
  const lastPlayed = e => (e.id && active26.has(e.id) ? 2026 : e.id && active25.has(e.id) ? 2025 : e.last === 2004 && LAST[e.name] ? LAST[e.name] : e.last);
  const all = [...merged.values()];
  // Inactive = no appearance in that season (the manual 'Print' flag is not reliable: it still lists players who stopped years ago).
  // NEW = inactive now but still played in 2025, so they move into the ranks this year.
  const inactive = (e, ys) => (NOT_ACTIVE.has(e.name) ? true : ys === 2026 ? !(e.id && active26.has(e.id)) : !(e.y25 || (e.id && active25.has(e.id))));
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
      rank: i + 1, prevRank: prevRank.get(e.key) || null, isNew: !prevRank.has(e.key), name: e.name, id: e.id, lastPlayed: lastPlayed(e),
      runs: e.runs, hs: hsTxt(e.hs), inn: e.inn, no: e.no, avg: e.inn - e.no > 0 ? +(e.runs / (e.inn - e.no)).toFixed(2) : null, ct: e.ct, st: e.st,
      wkts: e.wkts, runsB: e.runs_b, overs: `${Math.floor(e.balls / 6)}.${e.balls % 6}`, bavg: e.wkts ? +(e.runs_b / e.wkts).toFixed(2) : null, econ: e.balls ? +(e.runs_b / (e.balls / 6)).toFixed(2) : null,
    }));
  }
}

// ---- All Time Greats dames: players without an appearance in 2026; NEW = played in 2025 but not in 2026.
// partBat / partBowl / noBalls: old yearbooks without innings, runs or overs for some seasons -> those columns stay empty ------------------------------
{
  const base = rd('milestones-base-2025.json').dames;
  const act = Sx => new Set(Sx.rows.apps.filter(a => a.side === 'v' && !/Pre-season|Friendl/i.test(a.m.teamObj.grade)).map(a => a.pid));
  const a26 = act(S), a25 = act(V.prepare(rd('season-2025.json')));
  const hsTxt = h => (h ? `${Math.floor(h + 0.001)}${Math.abs(h - Math.floor(h + 0.001)) > 0.05 ? '*' : ''}` : '');
  const mk = {
    bat: { sort: (a, b) => b.runs - a.runs, min: e => e.runs > 0 },
    bowl: { sort: (a, b) => b.wkts - a.wkts || a.runs_b / a.wkts - b.runs_b / b.wkts, min: e => e.wkts > 0 },
    field: { sort: (a, b) => (b.ct + b.st) - (a.ct + a.st) || b.ct - a.ct, min: e => e.ct + e.st > 0 },
  };
  out.atgDames = {};
  for (const [cat, f] of Object.entries(mk)) {
    const list = ys => base.filter(e => f.min(e) && !(ys === 2026 ? a26.has(e.id) : a25.has(e.id))).sort(f.sort);
    const prev = list(2025), cur = list(2026).slice(0, 25), pr = new Map(prev.map((e, i) => [e.id || e.name, i + 1]));
    out.atgDames[cat] = cur.map((e, i) => ({ rank: i + 1, prevRank: pr.get(e.id || e.name) || null, isNew: !pr.has(e.id || e.name), name: e.name, id: e.id, lastPlayed: a25.has(e.id) ? 2025 : e.last,
      runs: e.runs, hs: hsTxt(e.hs), inn: e.partBat ? null : e.inn, no: e.partBat ? null : e.no, avg: !e.partBat && e.inn - e.no > 0 ? +(e.runs / (e.inn - e.no)).toFixed(2) : null, ct: e.ct, st: e.st,
      wkts: e.wkts, runsB: e.partBowl ? null : e.runs_b, overs: e.noBalls ? '' : `${Math.floor(e.balls / 6)}.${e.balls % 6}`, bavg: !e.partBowl && e.wkts ? +(e.runs_b / e.wkts).toFixed(2) : null, econ: !e.noBalls && e.balls ? +(e.runs_b / (e.balls / 6)).toFixed(2) : null }));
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
    .map((e, i) => ({ rank: i + 1, pid: e.pid, name: nm(e.pid), n: e.n, hs: `${e.hs}${e.hsNo ? '*' : ''}`, runs: e.runs }));
  // note: the highest opening score of the year in T20 competitions
  const t20 = S.rows.bat.filter(r => r.side === 'v' && r.pos <= 2 && /T20/i.test(r.m.teamObj.grade) && r.m.teamObj.group === 'Senior').sort((a, b) => b.runs - a.runs)[0];
  out.openingT20 = t20 ? { name: nm(t20.pid), runs: `${t20.runs}${t20.out ? '' : '*'}`, balls: t20.balls, opp: gg(t20.m.oppClub), date: fmtDate(t20.m.date), grade: t20.m.teamObj.grade } : null;
  // Bowlingbeker: most wickets
  const bw = new Map();
  for (const b of S.rows.bowl.filter(vs)) { const pid = MERGE[b.pid] || b.pid, e = bw.get(pid) || { pid, runs: 0, wkts: 0, balls: 0 }; e.runs += b.runs; e.wkts += b.wkts; e.balls += b.balls; bw.set(pid, e); }
  out.bowling = [...bw.values()].filter(e => e.wkts > 0).sort((a, b) => b.wkts - a.wkts || a.runs / a.wkts - b.runs / b.wkts).slice(0, 8)
    .map((e, i) => ({ rank: i + 1, pid: e.pid, name: nm(e.pid), runs: e.runs, wkts: e.wkts, avg: +(e.runs / e.wkts).toFixed(2) }));
  // Fieldingbeker: most catches (as a fielder or keeper, from the dismissals)
  // catches as a fielder only: all catches from the dismissals minus the wicketkeeper catches the API flags
  const fl = new Map(), wkc = new Map();
  for (const m of D.matches) {
    const team = D.teams.find(t => t.id === m.team); if (!team || !senior(team)) continue;
    for (const inn of m.innings || []) if (inn.side === 'o') for (const f of inn.field || []) wkc.set(MERGE[f[0]] || f[0], (wkc.get(MERGE[f[0]] || f[0]) || 0) + (f[2] || 0));
  }
  for (const f of S.rows.field.filter(vs)) { const pid = MERGE[f.pid] || f.pid; fl.set(pid, (fl.get(pid) || 0) + (f.ct || 0)); }
  out.fielding = [...fl].map(([pid, c]) => [pid, c - (wkc.get(pid) || 0)]).filter(([, c]) => c > 0).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([pid, ct], i) => ({ rank: i + 1, pid, name: nm(pid), ct }));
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
    .map((e, i) => ({ rank: i + 1, pid: e.pid, name: nm(e.pid), ctwk: e.ctwk, st: e.st, tot: e.ctwk + e.st, matches: e.matches.size }));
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
console.log('record check', out.recordCheck.length, '| overall new', out.newRecordsAll.length, '| dames atg', Object.fromEntries(Object.entries(out.atgDames).map(([k, v]) => [k, v.length])));
console.log('p75', out.p75.length, '| new records', out.newRecords.length, '| atg', Object.fromEntries(Object.entries(out.atg).map(([k, v]) => [k, v.filter(x => x.isNew).length + ' new'])));
console.log('opening', out.opening.slice(0, 3).map(x => x.name + ' ' + x.hs).join(', '), '| bowling', out.bowling[0]?.name, out.bowling[0]?.wkts, '| fielding', out.fielding[0]?.name, out.fielding[0]?.ct, '| keeper', out.keeper[0]?.name, out.keeper[0]?.tot);
console.log('babette', JSON.stringify(out.babette).slice(0, 600));
