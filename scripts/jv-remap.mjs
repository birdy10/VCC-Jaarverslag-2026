// Jaarverslag-only player corrections (data/jv-remap-<year>.json): a player booked under someone else's name in ResultsVault,
// in the matches of the given teams. Changes the season data in place, before V.prepare. The website keeps the ResultsVault data.
import fs from 'node:fs';
import path from 'node:path';
const file = (root, year) => { try { return JSON.parse(fs.readFileSync(path.join(root, 'data', `jv-remap-${year}.json`), 'utf8')); } catch { return {}; } };
export function loadRemap(root, year) { return file(root, year).remap || []; }
export function loadSplit(root, year) { return file(root, year).split || []; }
// A match between two VCC teams stored once: one copy per team, each with that team's players on the VCC side ('v').
export function applySplit(data, split) {
  let n = 0;
  for (const s of split) {
    const i = data.matches.findIndex(m => m.id === s.match && m.team === s.stored);
    if (i < 0) continue;
    const src = data.matches[i], copies = [];
    for (const [team, o] of Object.entries(s.as)) {
      const m = JSON.parse(JSON.stringify(src));
      m.team = team; m.opp = o.opp;
      if (o.swap) {
        for (const inn of m.innings) inn.side = inn.side === 'v' ? 'o' : 'v';
        m.result = { W: 'L', L: 'W' }[m.result] || m.result;
        if (m.toss) m.toss = m.toss === 'v' ? 'o' : 'v';
      }
      copies.push(m);
    }
    data.matches.splice(i, 1, ...copies); n++;
  }
  return n;
}
export function applyRemap(data, remap) {
  let n = 0;
  for (const r of remap) {
    const teams = new Set(r.teams), sw = p => (p === r.from ? (n++, r.to) : p);
    for (const m of data.matches) {
      if (!teams.has(m.team)) continue;
      for (const inn of m.innings || []) {
        // VCC batting innings: batters and dnb; VCC fielding innings: bowlers, fielders, and the bowler/fielder of each dismissal
        for (const b of inn.bat || []) { b[0] = sw(b[0]); b[10] = sw(b[10]); b[11] = sw(b[11]); }
        for (const w of inn.bowl || []) w[0] = sw(w[0]);
        for (const f of inn.field || []) f[0] = sw(f[0]);
        if (inn.dnb) inn.dnb = inn.dnb.map(sw);
        for (const s of inn.ps || []) { s[2] = sw(s[2]); s[3] = sw(s[3]); }
        for (const s of inn.pr || []) s[0] = sw(s[0]);
      }
    }
  }
  return n;
}
