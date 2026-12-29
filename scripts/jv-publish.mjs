// Publishes the chosen jaarverslag photos and the print proof on the public page.
//   1. builds the private report, the print proof (dist/jv-media/drukproef/) and the embed (data/jaarverslag-<year>-doc.html)
//   2. makes the proof PDF with Chrome (headless)
//   3. puts the chosen photos (media/jv<year>/) and the proof on the branch jv-media as ONE new commit (force push):
//      photos that are no longer chosen disappear from that branch; main never holds a photo
//   4. commits the embed + status file and pushes main; the workflow copies jv-media into the Pages site
// Usage: node scripts/jv-publish.mjs [year] [--no-push]
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const YEAR = process.argv.slice(2).find(a => /^\d{4}$/.test(a)) || '2026';
const PUSH = !process.argv.includes('--no-push');
const OUT = path.join(ROOT, 'dist', 'jv-media');
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'];
const run = (cmd, args, opt = {}) => execFileSync(cmd, args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...opt });
const log = (...a) => console.log(...a);

log(run(process.execPath, ['scripts/export-tables.mjs', YEAR]).trim().split('\n').pop()); // fresh 2026 tables (data/jaarverslag-<year>.json)
for (const flag of [[], ['--proof'], ['--embed']]) log(run(process.execPath, ['scripts/build-jaarverslag.mjs', YEAR, ...flag]).trim().split('\n')[0]);

// chosen photos that the public page shows
const ids = JSON.parse(await fs.readFile(path.join(ROOT, 'dist', `jv-embed-photos-${YEAR}.json`), 'utf8'));
const MED = path.join(OUT, 'media', `jv${YEAR}`);
await fs.rm(path.join(OUT, 'media'), { recursive: true, force: true });
await fs.mkdir(MED, { recursive: true });
for (const id of ids) await fs.copyFile(path.join(ROOT, 'media', 'jaarverslag', `photos${YEAR}`, 'web', `${id}.jpg`), path.join(MED, `${id}.jpg`));
log(`${ids.length} photos for the public page`);

// proof PDF
let chrome = null;
for (const c of CHROME) { try { await fs.access(c); chrome = c; break; } catch {} }
if (!chrome) throw new Error('Chrome/Edge not found: no PDF');
// three PDFs: A4 to read, with 3 mm bleed for the printer, and with bleed + crop marks (see VARIANTS in build-jaarverslag.mjs)
for (const [html, name] of [['index.html', 'drukproef'], ['druk-afloop.html', 'drukproef-afloop'], ['druk-snijtekens.html', 'drukproef-snijtekens']]) {
  const pdf = path.join(OUT, 'drukproef', `jaarverslag-${YEAR}-${name}.pdf`);
  const url = 'file:///' + path.join(OUT, 'drukproef', html).replace(/\\/g, '/');
  run(chrome, ['--headless', '--disable-gpu', '--no-pdf-header-footer', '--virtual-time-budget=20000', `--print-to-pdf=${pdf}`, url], { timeout: 180000 });
  const st = await fs.stat(pdf);
  if (st.size < 100000) throw new Error('PDF looks empty: ' + st.size + ' bytes');
  log(`${path.basename(pdf)} ${(st.size / 1048576).toFixed(1)} MB`);
}

if (!PUSH) { log('Not pushed (--no-push). Proof:', path.join(OUT, 'drukproef', 'index.html')); process.exit(0); }

// branch jv-media: one commit with exactly what is in dist/jv-media
const idx = path.join(ROOT, 'dist', '.jv-media-index');
await fs.rm(idx, { force: true });
const env = { ...process.env, GIT_INDEX_FILE: idx };
const git = (args, opt = {}) => run('git', args, opt).trim();
git(['--work-tree', OUT, 'add', '-A', '-f', '--', '.'], { env, cwd: OUT });
const tree = git(['write-tree'], { env });
const commit = git(['commit-tree', tree, '-m', `Jaarverslag ${YEAR}: chosen photos and print proof`], { env });
git(['push', '--force', 'origin', `${commit}:refs/heads/jv-media`]);
await fs.rm(idx, { force: true });
log('Pushed branch jv-media');

// main: the embed and the status file
git(['add', `data/jaarverslag-${YEAR}-doc.html`, `data/jv-status-${YEAR}.json`]);
if (git(['diff', '--cached', '--name-only'])) git(['commit', '-m', `Jaarverslag ${YEAR}: photos and print proof updated`]);
git(['pull', '--rebase', '--autostash', 'origin', 'main']);
git(['push', 'origin', 'HEAD:main']);
log('Pushed main: the page is live in about two minutes');
