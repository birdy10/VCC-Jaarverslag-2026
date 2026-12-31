// Builds the review page for Harold (a private claude.ai artifact): the Jaarverslag document with a reply box and
// status buttons under every point, and a photo chooser per section. Replies and photo choices go to the artifact's
// database; Claude reads them back (db_list) and applies them (jv-status notes, selection.json).
//   node scripts/build-jaarverslag.mjs 2026 --embed && node scripts/jv-review-artifact.mjs 2026
//   -> dist/jv-review/ (index.html, doc.html, data.json, t/<id>.jpg thumbnails); publish with publish_files
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const YEAR = process.argv.slice(2).find(a => /^\d{4}$/.test(a)) || '2026';
const OUT = path.join(ROOT, 'dist', 'jv-review');
const P26 = path.join(ROOT, 'media', 'jaarverslag', `photos${YEAR}`);
const rd = async f => JSON.parse(await fs.readFile(f, 'utf8'));
const LIVE = 'https://birdy10.github.io/VCC-Jaarverslag-2026/';

const issues = await rd(path.join(ROOT, 'dist', `jv-issues-${YEAR}.json`));
const man = await rd(path.join(P26, 'manifest.json'));
const sel = await rd(path.join(P26, 'selection.json'));
let doc = await fs.readFile(path.join(ROOT, 'data', `jaarverslag-${YEAR}-doc.html`), 'utf8');
const docIds = new Set([...doc.matchAll(/media\/jv\d{4}\/([0-9a-f]{12})\.jpg/g)].map(m => m[1]));
doc = doc.replace(/media\/jv\d{4}\/([0-9a-f]{12})\.jpg/g, 't/$1.jpg')
  .replace(/href="drukproef\//g, `href="${LIVE}drukproef/`)
  .replace(/<p class="pick">.*?<\/p>/g, ''); // the local picker link: the review page has its own chooser

// photos per section: every candidate, which ones the document itself places, which ones are picked
const secs = {};
for (const p of man) (secs[p.sec] ||= []).push({ id: p.id, name: p.name, w: p.w, h: p.h, doc: !!p.doc, group: p.group });
const inDoc = {}; // section -> ids placed by the document text (from the copy files)
for (const f of await fs.readdir(path.join(ROOT, 'media', 'jaarverslag', `copy${YEAR}`))) {
  if (!f.endsWith('.md')) continue;
  const t = await fs.readFile(path.join(ROOT, 'media', 'jaarverslag', `copy${YEAR}`, f), 'utf8');
  const sec = f.replace(/\.md$/, '').replace(/^u13\.\d$/, 'u13');
  for (const m of t.matchAll(/\[\[(?:img|tab):([0-9a-f]{12})/g)) (inDoc[sec] ||= []).push(m[1]);
}
const picks = Object.fromEntries(Object.entries(sel).map(([k, l]) => [k, l.map(p => ({ id: p.id, cap: p.cap || '' }))]));

// questions for the Jaarverslag team (data/jv-team-questions.json): open ones get their own view
const team = JSON.parse(await fs.readFile(path.join(ROOT, 'data', 'jv-team-questions.json'), 'utf8')).questions;
const openQ = team.filter(q => q.status === 'open'); // shown in their own view, answers in db collection 'team'
const solved = team.filter(q => q.status === 'solved').map(q => ({ q: q.q, answer: q.answer }));

await fs.rm(OUT, { recursive: true, force: true });
await fs.mkdir(path.join(OUT, 't'), { recursive: true });
for (const p of man) await fs.copyFile(path.join(P26, 'thumb', `${p.id}.jpg`), path.join(OUT, 't', `${p.id}.jpg`));
await fs.writeFile(path.join(OUT, 'doc.html'), doc);
await fs.writeFile(path.join(OUT, 'data.json'), JSON.stringify({ year: YEAR, generated: issues.generated, src: issues.src, srcTitle: issues.srcTitle, issues: issues.issues, secs, inDoc, picks, solved, team: openQ }));
await fs.copyFile(path.join(ROOT, 'scripts', 'jv-review', 'index.html'), path.join(OUT, 'index.html'));
console.log(`dist/jv-review: ${issues.issues.length} points, ${man.length} thumbnails, ${docIds.size} photos in the document`);
