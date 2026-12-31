// Builds the new dashboard (v2) next to the classic page, which stays at the site root:
//   dist/site/v2/index.html          the page (with --site), data inlined: stats engine, current season, fixes, Jaarverslag data, history, wagon index
//   dist/site/v2/data/season-*.json  the other seasons, loaded when picked
//   dist/site/v2/wagon-agg.json      aggregated wagon wheels per club / team and season
//   (match wagon files are shared with the classic page: dist/site/wagon/<id>.json)
//   dist/v2.local.html               same page to open locally (other seasons and wagon wheels need the website)
// Usage: node scripts/build-v2.mjs [seasonYear] [--site]
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ARGS = process.argv.slice(2);
const year = ARGS.find(a => /^\d{4}$/.test(a)) || '2026';
const site = ARGS.includes('--site');
const read = f => fs.readFile(path.join(ROOT, f), 'utf8');
const readJson = async (f, empty) => { try { return JSON.parse(await read(path.join('data', f))); } catch { return empty; } };
const safe = s => s.replace(/<\/(script)/gi, '<\\/$1');

const [tpl, stats, app, wagon, classic, data] = await Promise.all([read('src/v2.html'), read('src/stats.js'), read('src/v2.js'), read('src/v2-wagon.js'), read('src/v2-classic.js'), read(`data/season-${year}.json`)]);
const fixes = (await readJson(`fixes-${year}.json`, { fixes: [] })).fixes || [];
const jv = { beker: await readJson(`beker-${year}.json`, null), milestones: await readJson(`milestones-${year}.json`, null), records: await readJson(`records-${year}.json`, null) };
const history = await readJson('history.json', null), widx = await readJson('wagon-index.json', []);
// Travel map: grounds (scripts/build-venues.mjs) and road routes from Westvliet (scripts/build-routes.mjs)
const venues = await readJson('venues.json', {}), routes = await readJson('routes.json', {}), iso = await readJson('isochrones.json', null); // + drive-time contours (scripts/build-isochrones.mjs)
const years = (await fs.readdir(path.join(ROOT, 'data'))).map(f => /^season-(\d{4})\.json$/.exec(f)).filter(Boolean).map(m => +m[1]).sort();
// Partnership checks: innings with a retirement where the ball-by-ball does not fit the scorecard (scripts/build-pships.mjs)
const pcache = await readJson('pships.json', {}), pflags = [];
for (const y of years) {
  const d = JSON.parse(await read(`data/season-${y}.json`)), tn = new Map(d.teams.map(t => [t.id, t.name || t.label || '']));
  const nm = id => (d.players[id] && (d.players[id][1] || d.players[id][0])) || (id < 0 ? 'an unknown player' : `player ${id}`);
  for (const m of d.matches) for (const inn of m.innings || []) {
    const c = pcache[`${m.id}|${inn.order}`]; if (!c || c.ok || !c.flags) continue;
    pflags.push([y, m.id, inn.order, inn.side, m.date, m.opp, m.oppClub, c.flags.map(f => f.replace(/-?\d{6,}/g, x => nm(+x)))]);
  }
}

// All-time players: league per team season (through 2020 from the yearbooks, after that from the Matchcentre) and the known seasons of old careers.
// data/careers-extra.json comes from scripts/build-spelers.py in the archive project.
const careers = await readJson('careers-extra.json', { years: {}, kl: {} });
if (history) {
  const NORM = { 'Topklasse Men': 'Topklasse', 'Hoofdklasse Men': 'Hoofdklasse', "Inspire Women's Topklasse": 'Topklasse', 'Eerste Klasse': '1e klasse', 'Tweede Klasse': '2e klasse', 'Derde Klasse': '3e klasse', 'Vierde Klasse': '4e klasse', 'Vrouwen Hoofdklasse': 'Hoofdklasse' };
  const label = new Map(history.matches.filter(m => m[3] < 2 && !(m[4] & 7)).map(m => [m[0], history.teams[m[2]]]));
  for (const y of years.filter(y => y > 2020)) {
    const d = JSON.parse(await read(`data/season-${y}.json`)), grade = new Map(d.teams.map(t => [t.id, t.grade || ''])), cnt = {};
    for (const m of d.matches) { const t = label.get(m.id), g = grade.get(m.team); if (t && g && !/Slotdag|T20/.test(g)) { cnt[t] ??= {}; cnt[t][g] = (cnt[t][g] || 0) + 1; } }
    for (const t in cnt) { const g = Object.entries(cnt[t]).sort((a, b) => b[1] - a[1])[0][0]; careers.kl[`${y}|${t}`] = NORM[g] || g; }
  }
}

const page = tpl
  .replace('/*__STATS__*/', () => stats)
  .replace('/*__WAGON__*/', () => wagon)
  .replace('/*__CLASSIC__*/', () => classic)
  .replace('/*__APP__*/', () => app)
  .replace('/*__BOOT__*/null', () => safe(JSON.stringify({ year: +year, years, fixes, jv, wagon: widx, pflags, venues, routes, iso, careers })))
  .replace('/*__DATA__*/', () => safe(data))
  .replace('/*__HISTORY__*/', () => safe(history ? JSON.stringify(history) : ''));

await fs.mkdir(path.join(ROOT, 'dist'), { recursive: true });
await fs.writeFile(path.join(ROOT, 'dist', 'v2.local.html'), page);
console.log(`Built dist/v2.local.html (${(page.length / 1024).toFixed(0)} KB)`);
if (site) {
  const out = path.join(ROOT, 'dist', 'site', 'v2');
  await fs.mkdir(path.join(out, 'data'), { recursive: true });
  await fs.writeFile(path.join(out, 'index.html'), page);
  for (const y of years) if (y !== +year) await fs.copyFile(path.join(ROOT, 'data', `season-${y}.json`), path.join(out, 'data', `season-${y}.json`));
  await fs.copyFile(path.join(ROOT, 'data', 'wagon-agg.json'), path.join(out, 'wagon-agg.json')).catch(() => {});
  console.log('Built dist/site/v2/');
}
