// Career milestones passed in a season: cumulative totals through the previous year (data/milestones-base-2025.json,
// from the manual workbooks) + this season's rows from the Matchcentre data. Round numbers: every 1,000 runs,
// every 50 wickets, every 50 catches. A player is listed once per category, at the highest round number passed.
// Scope as in the manual work: Senior (men) without T20 competitions and friendlies; Women without T20 and friendlies.
// Usage: node scripts/build-milestones.mjs [year]  ->  data/milestones-<year>.json   (python -I scripts/milestones-prep.py first)
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const V = createRequire(import.meta.url)('../src/stats.js');
const year = +(process.argv[2] || 2026);
const base = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'milestones-base-2025.json'), 'utf8'));
const S = V.prepare(JSON.parse(fs.readFileSync(path.join(ROOT, 'data', `season-${year}.json`), 'utf8')));
const MERGE = { 11299375: 11298676 };
const SCOPES = {
  gents: t => t.group === 'Senior' && !/T20|Pre-season/i.test(t.grade),
  dames: t => t.group === 'Women' && !/T20/i.test(t.grade),
};
const STEP = { runs: 1000, wkts: 50, ct: 50 };
const LABEL = { runs: 'Batten', wkts: 'Bowlen', ct: 'Fielden' };
const out = { year, step: STEP, rows: [], unmatched: [] };
for (const [sec, scope] of Object.entries(SCOPES)) {
  const cur = {}; // pid -> {runs, wkts, ct, name}
  const add = (pid, k, v) => { pid = MERGE[pid] || pid; const e = (cur[pid] ||= { runs: 0, wkts: 0, ct: 0, name: S.fullName(pid) }); e[k] += v; };
  for (const b of S.rows.bat) if (b.side === 'v' && scope(b.m.teamObj)) add(b.pid, 'runs', b.runs || 0);
  for (const b of S.rows.bowl) if (b.side === 'v' && scope(b.m.teamObj)) add(b.pid, 'wkts', b.wkts || 0);
  for (const f of S.rows.field) if (f.side === 'v' && scope(f.m.teamObj)) add(f.pid, 'ct', f.ct || 0);
  // Several manual rows can belong to one Matchcentre id (and Ryan Klein's two ids are one player): add them up.
  const byId = new Map();
  for (const e of base[sec].filter(e => e.id)) {
    const id = MERGE[e.id] || e.id, t = byId.get(id);
    if (!t) byId.set(id, { ...e, id }); else for (const k of ['runs', 'wkts', 'ct', 'st']) t[k] += e[k];
  }
  for (const [pid, c] of Object.entries(cur)) {
    const b = byId.get(+pid) || { runs: 0, wkts: 0, ct: 0, name: c.name };
    if (!byId.has(+pid) && sec === 'gents') {
      // A 2026 player without a link to the manual lists: flag a possible match on an unlinked historic entry.
      const last = c.name.split(' ').pop().toLowerCase(), ini = c.name[0].toLowerCase();
      const hit = base[sec].filter(e => !e.id && e.name && e.name.split(' ').pop().toLowerCase() === last && e.name[0].toLowerCase() === ini && (e.runs + e.wkts + e.ct) > 0);
      if (hit.length) out.unmatched.push({ pid: +pid, name: c.name, possible: hit.map(h => `${h.name} (${h.runs} runs, ${h.wkts} wkts, ${h.ct} ct)`) });
    }
    for (const k of ['runs', 'wkts', 'ct']) {
      const before = b[k], after = b[k] + c[k], step = STEP[k], m = Math.floor(after / step) * step;
      if (m > 0 && before < m) out.rows.push({ sec, cat: k, id: +pid, name: b.name || c.name, milestone: m, before, after });
    }
  }
}
out.rows.sort((a, b) => b.milestone - a.milestone || b.after - a.after || a.name.localeCompare(b.name));
fs.writeFileSync(path.join(ROOT, 'data', `milestones-${year}.json`), JSON.stringify(out, null, 1));
const n = {}; for (const r of out.rows) n[r.sec + '/' + r.cat] = (n[r.sec + '/' + r.cat] || 0) + 1;
console.log(n, 'unmatched candidates', out.unmatched.length);
