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
// Travel map: grounds (scripts/build-venues.mjs) and the province outlines (cartomap.github.io/nl, CBS / Kadaster, CC BY 4.0)
const venues = await readJson('venues.json', {}), nlGeo = await readJson('nl-provinces.geojson', { features: [] });
const nl = nlGeo.features.map(f => [f.properties.statnaam, (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).flatMap(poly => poly.map(ring => ring.flat()))]);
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


const page = tpl
  .replace('/*__STATS__*/', () => stats)
  .replace('/*__WAGON__*/', () => wagon)
  .replace('/*__CLASSIC__*/', () => classic)
  .replace('/*__APP__*/', () => app)
  .replace('/*__BOOT__*/null', () => safe(JSON.stringify({ year: +year, years, fixes, jv, wagon: widx, pflags, venues, nl })))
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
