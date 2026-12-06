// Joop van Tuijl Beker (best progressing): avg of the target season minus avg of the three seasons before it.
// Rules: >= 5 innings batted in EACH of the four seasons; avg = runs / dismissals; players with no dismissals in a period excluded;
// Youth table counts youth-team innings only, Senior & Women all other teams. Ryan Klein's two profiles are one player.
// Usage: node scripts/build-beker.mjs [year]  ->  data/beker-<year>.json
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const V = createRequire(import.meta.url)('../src/stats.js');
const year = +(process.argv[2] || 2026);
const MERGE = { 11299375: 11298676 };
// The four seasons' rows per player, split by table.
const per = { senior: {}, youth: {} }, names = {};
for (let y = year - 3; y <= year; y++) {
  const file = path.join(ROOT, 'data', `season-${y}.json`);
  if (!fs.existsSync(file)) { console.error('missing', file); process.exit(1); }
  const S = V.prepare(JSON.parse(fs.readFileSync(file, 'utf8')));
  for (const b of S.rows.bat) {
    if (b.side !== 'v') continue;
    const pid = MERGE[b.pid] || b.pid;
    const grp = b.m.teamObj.group === 'Youth' ? 'youth' : 'senior';
    const e = ((per[grp][pid] ||= {})[y] ||= { inns: 0, runs: 0, outs: 0 });
    e.inns++; e.runs += b.runs || 0; if (b.out) e.outs++;
    names[pid] = S.fullName(b.pid);
  }
}
const table = grp => Object.entries(per[grp]).map(([pid, ys]) => {
  const yrs = Object.keys(ys).map(Number);
  const all = []; for (let y = year - 3; y <= year; y++) all.push(ys[y]);
  if (all.some(e => !e || e.inns < 5)) return null;
  const prev = all.slice(0, 3).reduce((a, e) => ({ inns: a.inns + e.inns, runs: a.runs + e.runs, outs: a.outs + e.outs }), { inns: 0, runs: 0, outs: 0 });
  const cur = all[3];
  if (!prev.outs || !cur.outs) return null;
  const a0 = prev.runs / prev.outs, a1 = cur.runs / cur.outs;
  return { pid: +pid, name: names[pid], prevInns: prev.inns, prevRuns: prev.runs, prevAvg: +a0.toFixed(2), inns: cur.inns, runs: cur.runs, avg: +a1.toFixed(2), diff: +(a1 - a0).toFixed(2) };
}).filter(Boolean).sort((a, b) => b.diff - a.diff).slice(0, 10);
const out = { year, from: year - 3, senior: table('senior'), youth: table('youth') };
fs.writeFileSync(path.join(ROOT, 'data', `beker-${year}.json`), JSON.stringify(out, null, 1));
for (const k of ['senior', 'youth']) console.log(k, out[k].slice(0, 4).map(r => `${r.name} ${r.diff} (${r.prevInns}/${r.inns})`).join(' | '));
