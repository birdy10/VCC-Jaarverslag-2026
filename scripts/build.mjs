// Builds the single-file page: src/index.html + src/stats.js + data/season-<year>.json
//   dist/vcc-season-facts-<year>.html   page body for publishing as an Artifact
//   dist/vcc-season-facts-<year>.local.html   same page with a full HTML shell, to open locally
//   dist/site/index.html   with --site <workflow url>: the GitHub Pages copy, linking to the refresh workflow
//     --refresh-url <web app url>: the refresh-service web app behind the page's "Fetch latest results" button
// Usage: node scripts/build.mjs [seasonYear] [--site <workflow url> [--refresh-url <url>]]   (default 2026)

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ARGS = process.argv.slice(2);
const year = ARGS.find(a => /^\d{4}$/.test(a)) || '2026';
const siteIdx = ARGS.indexOf('--site');
const site = siteIdx >= 0 ? ARGS[siteIdx + 1] : null;
const refreshIdx = ARGS.indexOf('--refresh-url');
const refreshUrl = refreshIdx >= 0 ? ARGS[refreshIdx + 1] : '';

const [tpl, stats, data] = await Promise.all([
  fs.readFile(path.join(ROOT, 'src', 'index.html'), 'utf8'),
  fs.readFile(path.join(ROOT, 'src', 'stats.js'), 'utf8'),
  fs.readFile(path.join(ROOT, 'data', `season-${year}.json`), 'utf8'),
]);

// Captains' fixes and the admins' names, both kept in the repository (written by refresh-service/Code.gs).
const readJson = async (file, empty) => { try { return JSON.parse(await fs.readFile(path.join(ROOT, 'data', file), 'utf8')); } catch { return empty; } };
const fixes = {
  fixes: (await readJson(`fixes-${year}.json`, { fixes: [] })).fixes || [],
  admins: (await readJson('admins.json', { admins: [] })).admins || [],
};

// Jaarverslag dashboard: the hand-kept status file + row counts of the exported tables (run export-tables.mjs first).
const jvStatus = await readJson(`jv-status-${year}.json`, null);
const jvExport = await readJson(`jaarverslag-${year}.json`, { tables: [] });
const jvCounts = { generated: jvExport.generated || null, team: {}, stand: {}, special: {} };
for (const t of jvExport.tables || []) {
  let m;
  if ((m = /^(.+)-(bat|bowl|field)$/.exec(t.key))) (jvCounts.team[m[1]] ||= {})[m[2]] = (t.rows || []).length;
  else if ((m = /^stand-(\d+)-\d+$/.exec(t.key))) jvCounts.stand[m[1]] = (jvCounts.stand[m[1]] || 0) + 1;
  else if (t.key.startsWith('special-')) jvCounts.special[t.key] = (t.groups || []).reduce((n, g) => n + (g.rows || []).length, 0);
}
const jv = { status: jvStatus, counts: jvCounts, beker: await readJson(`beker-${year}.json`, null), milestones: await readJson(`milestones-${year}.json`, null), records: await readJson(`records-${year}.json`, null), wagon: await readJson('wagon-index.json', []) };
// Jaarverslag document tab: the report fragment (node scripts/build-jaarverslag.mjs --embed). Missing file = empty tab.
let jvDoc = '';
try { jvDoc = await fs.readFile(path.join(ROOT, 'data', `jaarverslag-${year}-doc.html`), 'utf8'); } catch {}

// Keep "</script>" inside the JSON from closing the script tag.
const safe = s => s.replace(/<\/(script)/gi, '<\\/$1');
const historyJson = await readJson('history.json', null).then(h => (h ? JSON.stringify(h) : ''));
const page = tpl
  .replace('/*__STATS__*/', () => stats)
  .replace('/*__DATA__*/null', () => safe(data))
  .replace('/*__FIXES__*/null', () => safe(JSON.stringify(fixes)))
  .replace('/*__JV__*/null', () => safe(JSON.stringify(jv)))
  .replace('/*__HISTORY__*/', () => safe(historyJson))
  .replace('<!--__DOC__-->', () => safe(jvDoc))
  .replace(/VCC Season Facts 2026/g, `VCC Season Facts ${year}`);

await fs.mkdir(path.join(ROOT, 'dist'), { recursive: true });
const base = path.join(ROOT, 'dist', `vcc-season-facts-${year}`);
await fs.writeFile(`${base}.html`, page);
const shell = (head = '') =>
  `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">${head}</head><body>\n${page}\n</body></html>\n`;
await fs.writeFile(`${base}.local.html`, shell());
await fs.cp(path.join(ROOT, 'data', 'wagon'), path.join(ROOT, 'dist', 'wagon'), { recursive: true }).catch(() => {});
console.log(`Built ${path.relative(ROOT, base)}.html (${(page.length / 1024).toFixed(0)} KB) and .local.html`);

if (site) {
  await fs.mkdir(path.join(ROOT, 'dist', 'site'), { recursive: true });
  await fs.writeFile(path.join(ROOT, 'dist', 'site', 'index.html'),
    shell(`<script>window.VCC_SITE = ${JSON.stringify({ actions: site, refresh: refreshUrl || null }).replace(/</g, '\\u003c')};</script>`));
  // The help video and its poster sit next to the page.
  await fs.cp(path.join(ROOT, 'media'), path.join(ROOT, 'dist', 'site', 'media'), { recursive: true });
  await fs.cp(path.join(ROOT, 'data', 'wagon'), path.join(ROOT, 'dist', 'site', 'wagon'), { recursive: true }).catch(() => {});
  console.log('Built dist/site/index.html');
}
