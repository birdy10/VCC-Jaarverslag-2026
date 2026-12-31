// Full VCC history 2020-<year> for the History tab -> data/history.json
// One row per player per match (VCC side): [matchIdx, playerIdx, inn, notOut, runs, balls, hs, hsNotOut, wkts, runsConceded, ballsBowled, bestW, bestR, ct, st, ro, fours, sixes]
// Usage: node scripts/build-history.mjs [lastYear]
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const V = createRequire(import.meta.url)('../src/stats.js');
const last = +(process.argv[2] || 2026), MERGE = { 11299375: 11298676 };
const GROUP = { Senior: 0, Women: 1, Youth: 2 }; // everything else = 3 (cups & friendlies)
const names = new Map(), teams = [], teamIdx = new Map(), matches = [], rows = [];
const pidx = new Map(), players = [];
const P = (pid, nm) => { if (!pidx.has(pid)) { pidx.set(pid, players.length); players.push([pid, nm]); } else players[pidx.get(pid)][1] = nm; return pidx.get(pid); };
for (let y = 2020; y <= last; y++) {
  const f = path.join(ROOT, 'data', `season-${y}.json`); if (!fs.existsSync(f)) continue;
  const d = JSON.parse(fs.readFileSync(f, 'utf8'));
  if (y === last) { try { V.applyFixes(d, JSON.parse(fs.readFileSync(path.join(ROOT, 'data', `fixes-${y}.json`), 'utf8')).fixes || []); } catch {} }
  d.teams.forEach(t => Object.assign(t, V.canonTeam(t))); // one name per team across seasons
  const S = V.prepare(d), per = new Map(), mIdx = new Map();
  const get = (m, pid) => { pid = MERGE[pid] || pid; if (!(pid > 0)) return null; const k = m.id + '|' + pid; let e = per.get(k); if (!e) { e = { m, pid, i: 0, no: 0, runs: 0, balls: 0, hs: -1, hsno: 0, w: 0, bruns: 0, bballs: 0, bw: 0, br: 0, ct: 0, st: 0, ro: 0, f4: 0, f6: 0 }; per.set(k, e); } return e; };
  for (const a of S.rows.apps) if (a.side === 'v') get(a.m, a.pid);
  for (const b of S.rows.bat) if (b.side === 'v' && b.inns) { const e = get(b.m, b.pid); if (!e) continue; e.i++; if (!b.out) e.no++; e.runs += b.runs || 0; e.balls += b.balls || 0; e.f4 += b.fours || 0; e.f6 += b.sixes || 0; if ((b.runs || 0) > e.hs) { e.hs = b.runs || 0; e.hsno = b.out ? 0 : 1; } }
  for (const w of S.rows.bowl) if (w.side === 'v') { const e = get(w.m, w.pid); if (!e) continue; e.w += w.wkts || 0; e.bruns += w.runs || 0; e.bballs += w.balls || 0; if ((w.wkts || 0) > e.bw || ((w.wkts || 0) === e.bw && e.bw > 0 && (w.runs || 0) < e.br)) { e.bw = w.wkts || 0; e.br = w.runs || 0; } else if (e.bw === 0 && e.br === 0 && w.balls) e.br = w.runs || 0; }
  for (const f of S.rows.field) if (f.side === 'v') { const e = get(f.m, f.pid); if (!e) continue; e.ct += f.ct || 0; e.st += f.st || 0; e.ro += f.ro || 0; }
  const ms = [...new Map([...per.values()].map(e => [e.m.id, e.m])).values()];
  for (const m of ms) {
    const t = m.teamObj, lab = t.label; if (!teamIdx.has(lab)) { teamIdx.set(lab, teams.length); teams.push(lab); }
    const fl = (/T20/i.test(t.grade) ? 1 : 0) | (/Pre-season|Friendl/i.test(t.grade) ? 2 : 0);
    mIdx.set(m.id, matches.length); matches.push([m.id, m.date, teamIdx.get(lab), t.group in GROUP ? GROUP[t.group] : 3, fl, m.result || '', y]);
  }
  for (const e of per.values()) rows.push([mIdx.get(e.m.id), P(e.pid, S.fullName(e.pid)), e.i, e.no, e.runs, e.balls, e.hs < 0 ? 0 : e.hs, e.hsno, e.w, e.bruns, e.bballs, e.bw, e.br, e.ct, e.st, e.ro, e.f4, e.f6]);
}
// Seasons before 2020, and 2020 for the teams the Matchcentre lacks: season totals from the manual workbook (data/history-old.json). One pseudo-match per team and season (flag 4 = season total, no match data).
// Women: seasons from the yearbooks 1982-2020 (data/history-dames.json, scripts/history-dames-prep.py), group 1.
const oldRows = (f, grp) => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'data', f), 'utf8')).rows.map(e => ({ ...e, grp })); } catch (err) { console.log('no', f, err.message); return []; } };
{
  // Men through 2004: the career totals split into seasons 1934-2004 from the yearbooks (data/history-seasons.json, scripts/build-seasons.py in the archive project).
  // Year 2004.5 = the rest of a career total through 2004 that has no season of its own. Totals per player and team are the same as in history-old.json.
  const seasons = oldRows('history-seasons.json', 0);
  const old = [...oldRows('history-old.json', 0).filter(e => !seasons.length || e.year !== 2004), ...seasons, ...oldRows('history-dames.json', 1)], pm = new Map();
  for (const e of old) {
    e.team = { 'VCC Zami': 'VCC Zami 1' }[e.team] || e.team; // the one Zami team before 2020 = VCC Zami 1 now
    if (!teamIdx.has(e.team)) { teamIdx.set(e.team, teams.length); teams.push(e.team); }
    const k = e.year + '|' + e.team; if (!pm.has(k)) { pm.set(k, matches.length); matches.push([-(e.year * 100 + teamIdx.get(e.team)), e.year === 2004.5 ? Date.UTC(2004, 11, 31) : Date.UTC(e.year, 8, 30), teamIdx.get(e.team), e.grp, 4, '', e.year]); }
    let pid = e.id ? (MERGE[e.id] || e.id) : e.key;
    if (!pidx.has(pid)) { pidx.set(pid, players.length); players.push([pid, e.name]); }
    rows.push([pm.get(k), pidx.get(pid), e.inn, e.no, e.runs, 0, e.hs, e.hsno, e.w, e.bruns, e.bballs, 0, 0, e.ct, e.st, 0, 0, 0]);
  }
}
// sort matches by date and re-index rows
const order = matches.map((m, i) => i).sort((a, b) => matches[a][1] - matches[b][1] || a - b), remap = new Map(order.map((o, n) => [o, n]));
const M2 = order.map(o => matches[o]); rows.forEach(r => { r[0] = remap.get(r[0]); }); rows.sort((a, b) => a[0] - b[0]);
fs.writeFileSync(path.join(ROOT, 'data/history.json'), JSON.stringify({ players, teams, matches: M2, rows }));
console.log('players', players.length, 'teams', teams.length, 'matches', M2.length, 'rows', rows.length, Math.round(fs.statSync(path.join(ROOT, 'data/history.json')).size / 1024) + 'KB');
