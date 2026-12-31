// Builds a TEST version of the jaarverslag: dist/jaarverslag-2026-test/index.html (A4 print layout, print quality comes later)
//   - section order and names: data/jv-status-2026.json (seeded from 'Schema input 2025.xlsx', unchanged)
//   - table layouts follow the 'Format ...' sheets of the schema (columns, Name = Achternaam, Voornaam, asterisk column, TOTAL rows)
//   - 2026 stats: data/jaarverslag-2026.json (node scripts/export-tables.mjs 2026) + 'all teams' totals computed here
//   - all-time lists: data/jaarverslag-cumulative-2025.json (python -I scripts/jaarverslag-prep.py) -> through 2025 only
//   - photos of the 2025 report and the cartoons: media/jaarverslag/ (prep script / downloaded), copied next to the HTML
//   - 2026 texts: media/jaarverslag/copy2026/<section>.md (python -I scripts/jaarverslag-copy-prep.py); local only, the embed holds back the paragraphs in HOLD
// Everything that is missing is flagged inside the document and listed at the end.
//
// Usage: node scripts/build-jaarverslag.mjs [year]            -> dist/jaarverslag-<year>-test/ (private version with photos + cartoons)
//        node scripts/build-jaarverslag.mjs [year] --embed    -> data/jaarverslag-<year>-doc.html (chosen 2026 photos only, from media/jv<year>/; build.mjs puts it in the Jaarverslag tab)
//        node scripts/build-jaarverslag.mjs [year] --proof    -> dist/jv-media/drukproef/ (clean print proof: chosen 2026 photos, no issue boxes, no cartoons or 2025 placeholders)
//   Publishing photos + proof: node scripts/jv-publish.mjs (branch jv-media, see there)

import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { loadRemap, applyRemap, loadSplit, applySplit } from './jv-remap.mjs';
import { photoModules, photoFloat, photoHero, printCheck, FRAMES } from './print-layout/photo-modules.mjs'; // copy of the print-layout skill (scripts/print-layout/)

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const V = require(path.join(ROOT, 'src', 'stats.js'));
const EMBED = process.argv.includes('--embed'); // fragment for the Season Facts page (public): chosen 2026 photos only, no cartoons or 2025 photos
const PROOF = !EMBED && process.argv.includes('--proof'); // public print proof: the report as it will be printed, without the issue boxes
const YEAR = process.argv.slice(2).find(a => /^\d{4}$/.test(a)) || '2026';
const rd = async f => JSON.parse(await fs.readFile(path.join(ROOT, f), 'utf8'));
const JV = await rd(`data/jaarverslag-${YEAR}.json`);
const STATUS = await rd(`data/jv-status-${YEAR}.json`);
const CUM = await rd('data/jaarverslag-cumulative-2025.json');
const data = await rd(`data/season-${YEAR}.json`);
const MILES = await rd(`data/milestones-${YEAR}.json`);
const BEKER = await rd(`data/beker-${YEAR}.json`);
const REC = await rd(`data/records-${YEAR}.json`);
// the same jaarverslag-only corrections in the records file (built for the website): rows of the remapped teams get the right name
{
  const label = Object.fromEntries(data.teams.map(t => [t.id, t.label])), REMAP0 = loadRemap(ROOT, YEAR);
  const walk = (o, team) => {
    if (Array.isArray(o)) { o.forEach(x => walk(x, team)); return; }
    if (!o || typeof o !== 'object') return;
    const tm = o.team ?? team;
    for (const [k, v] of Object.entries(o)) {
      if (typeof v !== 'string') { walk(v, tm); continue; }
      for (const r of REMAP0) if (r.teams.some(t => label[t] === tm)) o[k] = o[k].split(data.players[r.from][1]).join(data.players[r.to][1]);
    }
  };
  walk(REC);
}
let fixes = [];
try { fixes = (await rd(`data/fixes-${YEAR}.json`)).fixes || []; } catch {}
const fixCount = V.applyFixes(data, fixes);
const REMAP = loadRemap(ROOT, YEAR);
console.log(`Jaarverslag corrections (jv-remap): ${applySplit(data, loadSplit(ROOT, YEAR))} derby split, ${applyRemap(data, REMAP)} player changes`);
const S = V.prepare(data);

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const dots = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const f2 = x => (x == null || x === '' ? '' : Number(x).toFixed(2));

// ---------------------------------------------------------------- media
const PHOTO = n => `img/photos2025/image${n}.jpeg`;
const photoFile = { 1: 'jpeg', 6: 'png', 7: 'png' };
const photoExt = n => (photoFile[n] || 'jpeg');
const photoSrc = n => `img/photos2025/image${n}.${photoExt(n)}`;
// photos of the 2025 report -> the section they sit in (In memoriam portraits are left out on purpose)
const PHOTOS = {
  'stand-sen': [3], 'stand-jun': [4], voorwoord: [8], 'jeugd-intro': [9], u17a: [10], u9: [11], flamingo: [12, 13],
  vcc1: [14, 15, 16], vcc4: [17], 'bijz-field': [18], p75: [19], 'p-record': [20, 21], 'all-bat': [22],
  int1: [24, 25, 26], int2: [27, 28, 29], int3: [30, 31, 32],
};
// cartoons: shown after the section
const CARTOONS = {
  voorwoord: { id: 'CS584863', file: 'CS584863.png', by: 'Mark Lynch' },
  'stand-sen': { id: 'CS350262', file: 'CS350262.jpg', by: 'Mike Flanagan' },
  'mijl-field': { id: 'CS563482', file: 'CS563482.jpg', by: 'Jack', tall: true },
  flamingo: { id: 'CS301429', file: 'CS301429.jpg', by: 'Mark Lynch' },
  p75: { id: 'CS583862', file: 'CS583862.jpg', by: 'Mark Lynch' },
  'tot-bowl': { id: 'CS374580', file: 'CS374580.jpg', by: 'Jim Naylor', tall: true },
};

// ---------------------------------------------------------------- name helper (same rule as export-tables.mjs)
const LOWER_PARTICLE = /^(van|de|der|den|het|te|ter|ten|'t|op|in)$/;
const UPPER_PARTICLE = /^(Van|De|Der|Den|Ter|Ten|Te|Le|La|Du|Da|Del|Dos)$/;
function listName(pid) {
  const p = data.players[pid];
  if (p && p[2]) return p[2];
  const full = S.fullName(pid);
  const w = full.split(' ');
  if (w.length < 2) return full;
  let i = w.length - 1;
  while (i > 1 && UPPER_PARTICLE.test(w[i - 1])) i--;
  let j = i;
  while (j > 1 && LOWER_PARTICLE.test(w[j - 1])) j--;
  const first = w.slice(0, j), particles = w.slice(j, i), surname = w.slice(i).join(' ');
  return `${surname}${particles.length ? ' ' + particles.join(' ') : ''}, ${first.join(' ')}`;
}

// ---------------------------------------------------------------- 'all teams' tables (competition teams, friendlies left out)
const isFriendly = t => /Friendl/i.test(t.grade);
const allTeams = data.teams.filter(t => !isFriendly(t) && S.matches.some(m => m.team === t.id && m.played));
const allIds = new Set(allTeams.map(t => t.id));
const R = V.apply(S, { teams: allIds, result: 'all', venue: 'all', toss: 'all', side: 'v' });
const aBat = V.batting(R.bat, R.apps).sort((a, b) => b.runs - a.runs || (b.avg ?? -1) - (a.avg ?? -1));
const aBowl = V.bowling(R.bowl).sort((a, b) => b.wkts - a.wkts || (a.econ ?? 1e9) - (b.econ ?? 1e9) || a.runs - b.runs);
const aFld = V.fielding(R.field);
const ctwk = new Map();
for (const m of S.matches.filter(m => allIds.has(m.team) && m.played)) for (const inn of m.innings) if (inn.side === 'o') for (const f of inn.field) ctwk.set(f[0], (ctwk.get(f[0]) || 0) + (f[2] || 0));
const apps = new Map();
R.apps.forEach(a => { if (!apps.has(a.pid)) apps.set(a.pid, new Set()); apps.get(a.pid).add(a.m.id); });
const M = pid => (apps.get(pid) || new Set()).size;
const ALL = {
  bat: { rows: aBat.map((b, i) => ({ rank: i + 1, name: listName(b.pid), matches: M(b.pid), inn: b.inns, no: b.no, runs: b.runs, hs: `${b.hs}${b.hsNo ? '*' : ''}`, avg: f2(b.avg), sr: f2(b.sr) })), totals: { runs: aBat.reduce((s, b) => s + b.runs, 0) } },
  bowl: { rows: aBowl.map((b, i) => ({ rank: i + 1, name: listName(b.pid), oversWhole: Math.floor(b.balls / 6), b: b.balls % 6 || '', balls: b.balls, runs: b.runs, wkts: b.wkts, avg: f2(b.avg), econ: f2(b.econ) })), totals: null },
  fld: { rows: aFld.filter(f => f.tot > 0).sort((a, b) => b.tot - a.tot || b.ct - a.ct).map((f, i) => ({ rank: i + 1, name: listName(f.pid), m: M(f.pid), ct: f.ct - Math.min(f.ct, ctwk.get(f.pid) || 0), ctwk: Math.min(f.ct, ctwk.get(f.pid) || 0), st: f.st, ro: f.ro, tot: f.tot })) }, // Ct = catches as a fielder, so Ct + Ct-wk + St + Ro = Tot, as in the 2025 report (Harold, 30 Dec)
};
ALL.bowl.totals = { balls: aBowl.reduce((s, b) => s + b.balls, 0), runs: aBowl.reduce((s, b) => s + b.runs, 0), wkts: aBowl.reduce((s, b) => s + b.wkts, 0) };
ALL.fld.totals = ['ct', 'ctwk', 'st', 'ro', 'tot'].reduce((o, k) => (o[k] = ALL.fld.rows.reduce((s, r) => s + r[k], 0), o), {});

// ---------------------------------------------------------------- table renderers (layout of the 'Format ...' sheets)
// totals go in a footer row, each number under its own column (Harold, 30 Dec)
// no initials after (or inside) player names (Harold, 30 Dec): 'Leede de, Babette JA' -> 'Leede de, Babette', 'Noah R Croes' -> 'Noah Croes'
const noInit = n => { const s = String(n ?? ''); if (s.includes(',')) { const [a, b] = s.split(/,\s*/, 2); return a + ', ' + b.split(' ').filter((w, i) => !(i > 0 && /^[A-Z]{1,3}$/.test(w))).join(' '); } return s.split(' ').filter((w, i, all) => !(i > 0 && i < all.length - 1 && /^[A-Z]{1,2}$/.test(w))).join(' '); };
// club names: 'Combinatie' -> 'Combi', and 'Hilversum' -> "H'sum" when the name is still long
const club = n => { let s = String(n).replace(/Combinatie/g, 'Combi'); if (s.length > 28) s = s.replace(/Hilversum/g, 'H\u2019sum'); return s; };
const table = (cls, head, body, foot = null) => `<table class="st ${cls}"><thead><tr>${head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${body}</tbody>${foot && (body.match(/<tr/g) || []).length > 1 ? `<tfoot>${tr(foot)}</tfoot>` : ''}</table>`;
const tr = (cells, cls = '') => `<tr${cls ? ` class="${cls}"` : ''}>${cells.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`;
const star = hs => { const s = String(hs); return s.endsWith('*') ? [s.slice(0, -1), '*'] : [s, '']; };

function batTable(rows, totalRuns) {
  const body = rows.map(r => { const [h, a] = star(r.hs); return tr([r.rank, noInit(r.name), r.matches, r.inn, r.no, r.runs, h, a, r.avg, r.sr]); }).join('');
  return table('bat', ['', 'Name', 'matches', 'inn', 'no', 'runs', 'hs', '', 'avg', 'sr'], body, ['', 'Totaal', '', '', '', dots(totalRuns), '', '', '', '']);
}
function bowlTable(rows, t) {
  const body = rows.map(r => tr([r.rank, noInit(r.name), r.oversWhole, r.b, r.runs, r.wkts, r.avg, r.balls, r.econ])).join('');
  return table('bowl', ['', 'Name', 'overs', 'b', 'runs', 'wkts', 'avg', 'balls', 'econ'], body, ['', 'Totaal', dots(Math.floor(t.balls / 6)), t.balls % 6 || '', dots(t.runs), dots(t.wkts), '', dots(t.balls), '']);
}
function fldTable(rows, t) {
  const body = rows.map(r => tr([r.rank, noInit(r.name), r.m, r.ct, r.ctwk, r.st, r.ro, r.tot])).join('');
  return table('fld', ['', 'Name', 'M', 'Ct', 'Ct-wk', 'St', 'Ro', 'Tot'], body, ['', 'Totaal', '', dots(t.ct), dots(t.ctwk ?? 0), dots(t.st), dots(t.ro), dots(t.tot)]);
}
function standTable(t) {
  const body = t.rows.map(r => tr([r.rank, club(r.club), r.played, r.points, r.nrr], r.isVcc ? 'vcc' : '')).join('');
  return `<h5 class="tt">${esc(t.title)}</h5>` + table('stand', ['', 'Club', 'Wedstrijden', 'Punten', 'NRR'], body);
}
function specialTable(t, kind) {
  const cols = kind === 'p75'
    ? ['Date', 'Opponent', 'Runs', 'Wkt', 'From–to', 'Batters']
    : ['Date', 'Opponent', 'Name', kind === '5w' ? 'Figures' : kind === '3d' ? 'Dismissals' : 'Score'];
  const cls = kind === 'p75' ? 'sp p75' : 'sp';
  return t.groups.map(g => {
    const body = g.rows.map(r => kind === 'p75'
      ? tr([r.date, r.opponent, r.runs, r.wkt, `${r.from}–${r.to}`, `${r.by} ${r.byScore} & ${r.and} ${r.andScore}`])
      : tr([r.date, r.opponent, r.name, r.score])).join('');
    return `<h5 class="tt">${esc(g.team)} <small>${esc(g.grade)}</small></h5>` + table(cls, cols, body);
  }).join('');
}
function cumBat(rows, n, hasMax) {
  const body = rows.slice(0, n).map((r, i) => { const [h, a] = star(r.hs); return tr([i + 1, r.name, dots(r.runs ?? 0), h, a, r.inn ?? '', r.no ?? '', f2(r.avg), r.ct ?? '', r.st ?? '']); }).join('');
  return table('bat cum', ['', 'Name', 'runs', 'hs', '', 'inn', 'no', 'avg', 'ct', 'st'], body);
}
function cumBowl(rows, n) {
  const body = rows.slice(0, n).map((r, i) => tr([i + 1, r.name, dots(r.overs ?? 0), r.b ?? '', dots(r.runs ?? 0), r.wkts ?? '', f2(r.avg), dots(r.balls ?? 0), f2(r.econ)])).join('');
  return table('bowl cum', ['', 'Name', 'overs', 'b', 'runs', 'wkts', 'avg', 'balls', 'econ'], body);
}

// ---------------------------------------------------------------- team lookups
const byKey = Object.fromEntries(JV.tables.map(t => [t.key, t]));
const teamById = Object.fromEntries(JV.teams.map(t => [t.id, t]));
const standingsFor = teamId => JV.tables.filter(t => t.kind === 'standings' && t.key.startsWith(`stand-${teamId.split('-')[0]}-`) && t.rows.some(r => r.isVcc));
const isJuniorTitle = t => /^U\d+/.test(t);
const finalStandings = JV.tables.filter(t => t.kind === 'standings' && t.rows.some(r => r.isVcc) && !/Cup|Lionesses|Friend/i.test(t.title));

// ---------------------------------------------------------------- sections
const gaps = [];           // {id, name, part, items:[...]}
const used = new Set();
const ALERTS = { kopij: 'Kopij', foto: 'Foto’s', tabel: 'Tabellen', controle: 'Controleren', besluit: 'Te beslissen', opmerking: 'Opmerking' };
const hash = t => { let h = 5381; for (const c of t) h = ((h * 33) ^ c.codePointAt(0)) >>> 0; return h.toString(36); }; // a changed text is a new issue
// where a remark comes from (shown as a small label after it)
const SRC = { mail: 'Mail Josje', doc: 'Document', schema: 'Opzet 2025', claude: 'Claude', auto: 'Automatisch' };
const SRCT = {
  mail: 'Uit de mail van Josje (Mail aan teams input / mail aan Harold)',
  doc: 'Staat zo in het originele document',
  schema: 'Uit de opzet van 2025 (Schema input 2025.xlsx)',
  claude: 'Eigen lezing van Claude: tekst vergeleken met de scorekaarten, de Drive-map of de opzet; kan fout zijn',
  auto: 'Automatisch door het bouwscript: wat nog ontbreekt in de Drive-map, de data of de fotokeuze',
};
const norm = i => (typeof i === 'string' ? { t: i, src: 'auto' } : i);
const list1 = v => (v ? (Array.isArray(v) ? v : [v]) : []).map(norm);
const tx = v => (v && typeof v === 'object' ? v.t : v);
const ISSUES = []; // the same points as data (dist/jv-issues-<year>.json), for the review artifact
function missingBox(sec, items) {
  // one coloured box per kind; the Jaarverslag tab adds the filters and the done / later / ignore buttons (renderAlerts in src/index.html)
  const by = Object.fromEntries(Object.keys(ALERTS).map(k => [k, []]));
  for (const i of items.map(norm)) by[i.kind || (/^Kopij/.test(i.t) ? 'kopij' : /^Foto/.test(i.t) ? 'foto' : 'tabel')].push(i);
  for (const c of list1(sec.check)) by[/^(Foto|Geen enkele foto|Josje krijgt)/.test(c.t) ? 'foto' : 'controle'].push(c);
  by.besluit.push(...list1(sec.decide));
  by.opmerking.push(...list1(sec.note));
  const lis = Object.entries(by).filter(([, l]) => l.length).map(([k, l]) => [k, l.map(i => {
    const key = `${sec.id}:${k}:${hash(i.t)}`;
    const d = (STATUS.defaults || []).find(d => i.t.startsWith(d.match) && !(d.except || []).includes(sec.id));
    ISSUES.push({ key, sec: sec.id, secName: sec.name, part: sec.part, kind: k, kindName: ALERTS[k], text: i.t, src: i.src, srcName: SRC[i.src], links: i.links || [], def: d ? d.st : null });
    const links = (i.links || []).map(([l, u]) => `<a class="lk" href="${esc(u)}" target="_blank" rel="noopener">${esc(l)}</a>`).join('');
    return `<li data-key="${key}" data-src="${i.src}"${d ? ` data-def="${d.st}" data-defby="${esc(d.by || '')}"` : ''}><span>${esc(i.t)}</span> <small class="src s-${i.src}" title="${esc(SRCT[i.src])}">${SRC[i.src]}</small>${links}</li>`;
  }).join('')]);
  if (PROOF) return '';
  return lis.map(([k, l]) => `<aside class="gap a-${k}" data-kind="${k}"><b>${ALERTS[k]}</b><ul>${l}</ul></aside>`).join('');
}
// 2026 photos: imported by jaarverslag-photos.py, chosen in photo-picker.mjs; private version only
const P26 = path.join(ROOT, 'media', 'jaarverslag', `photos${YEAR}`);
const optJson = async f => { try { return JSON.parse(await fs.readFile(f, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } };
const PICKS = (await optJson(path.join(P26, 'selection.json'))) || {};
const CANDS = {}, MAN = {}; // photos available per section (manifest of jaarverslag-photos.py)
for (const p of (await optJson(path.join(P26, 'manifest.json'))) || []) { CANDS[p.sec] = (CANDS[p.sec] || 0) + 1; MAN[p.id] = p; }
const PREP = (await optJson(path.join(P26, 'prep.json'))) || {};
const ROTS = (await optJson(path.join(P26, 'rotations.json'))) || {};
// photo layout by hand (layout.json): full = across the text width instead of floated; hero = [uncropped photo, photos stacked beside it]
const LAYOUT = (await optJson(path.join(P26, 'layout.json'))) || {}, FULL = new Set(LAYOUT.full || []), HERO = LAYOUT.hero || [];
const CROPS = (await optJson(path.join(P26, 'crops.json'))) || {}; // hand-set crops from the photo picker: { id: { x, y, z } } (position in %, zoom) // manual turns; 0 = checked by hand, upright (photo-prep's guess is wrong) // photo-prep: focal points, size of the web file, rotation check
const GRID = await fs.readFile(path.join(ROOT, 'scripts', 'print-layout', 'print-grid.css'), 'utf8');
const used26 = new Set();
const PICKER = 'http://localhost:5179/'; // scripts/photo-picker.mjs, on Harold's computer
const src26 = id => EMBED ? `media/jv${YEAR}/${id}.jpg` : `img/photos2026/${id}.jpg`;
const photoObj = (id, cap, p = {}) => {
  const m = MAN[id] || {}, q = PREP[id] || {};
  const c = CROPS[id] || {};
  return { id, name: m.name, src: src26(id), w: q.w || m.w, h: q.h || m.h, cap, fx: q.fx, fy: q.fy, fxManual: c.x ?? p.fx, fyManual: c.y ?? p.fy, zoom: c.z || 1, box: q.faces ? q.box : null, rotate: id in ROTS ? 0 : q.rotate,
    ow: m.w, oh: m.h }; // original pixel size (manifest, after any manual turn)
};
const DOCIDS = new Set(), DOCPH = {}, DOCFL = {}; // photos the documents place themselves (filled while reading the texts)
const extraPicks = id => (PICKS[id] || []).filter(p => !DOCIDS.has(p.id)); // picker photos that are not in the document already
const photoList = id => extraPicks(id).map(p => photoObj(p.id, p.cap, p));
const picks = id => {
  const l = extraPicks(id);
  l.forEach(p => used26.add(p.id));
  const html = photoModules(photoList(id), { esc });
  const more = EMBED && CANDS[id] ? `<p class="pick"><a href="${PICKER}#${id}" target="_blank" rel="noopener">Andere foto’s kiezen</a> <span>${(DOCPH[id] || []).length ? `${DOCPH[id].length} uit het document + ` : ''}${l.length} van ${CANDS[id]} extra gekozen &middot; werkt alleen op de computer met de fotokiezer (node scripts/photo-picker.mjs)</span></p>` : '';
  return { mods: html ? html.split(/(?=<figure class="pm )/) : [], more };
};
const figs = (id, extraNote = '') => PROOF ? '' : (PHOTOS[id] || []).map(n => {
  if (EMBED) return `<figure class="ph holder"><div>Foto uit het jaarverslag 2025 (placeholder)</div><figcaption>Foto’s staan alleen in de privé-versie van deze test; hier niet getoond</figcaption></figure>`;
  used.add(n);
  return `<figure class="ph"><img src="${photoSrc(n)}" alt=""><figcaption>Afbeelding uit jaarverslag 2025 &ndash; placeholder, geen 2026-materiaal${extraNote}</figcaption></figure>`;
}).join('');
const cartoon = id => {
  const c = CARTOONS[id];
  if (!c || PROOF) return '';
  if (EMBED) return `<figure class="cartoon holder"><div>Cartoon (${esc(c.by)}, CartoonStock ${c.id})</div><figcaption>Cartoon staat alleen in de privé-versie (licentie nodig voor publicatie)</figcaption></figure>`;
  return `<figure class="cartoon${c.tall ? ' tall' : ''}"><img src="img/cartoons/${c.file}" alt=""><figcaption>Cartoon: ${esc(c.by)} via CartoonStock (${c.id}) &ndash; voorbeeldversie met watermerk; voor druk is een licentie nodig</figcaption></figure>`;
};

// ---------------------------------------------------------------- 2026 texts
const COPY_DIR = path.join(ROOT, 'media', 'jaarverslag', `copy${YEAR}`);
const HOLD = []; // personal details: paragraphs matching these patterns stay out of the public embed
// bold only for a speaker label at the start of a line ('Bas:'), not for names or terms in the text (Harold, 30 Dec)
const unbold = l => l.replace(/\*\*([^*]+)\*\*/g, (m, t, i) => i === 0 && /:\s*$/.test(t) ? m : t);
const inline = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[^*])\*([^*]+)\*(?!\*)/g, '$1<i>$2</i>');
// [[stats:<team id>:<bat|bowl|leaders|best>|caption]] = a team's statistics where the author placed them (U13 Oranje's PDF had screenshots of them):
// same columns as in the document, computed from the season data with the captains' fixes applied, so the numbers follow the Matchcentre.
// Partnerships: the ball-by-ball stands are also used when their only flag is that both batters left at once (two retirements at the same score).
const PCACHE = await rd('data/pships.json');
const f1 = x => (x == null ? '–' : x.toFixed(1));
const rowH = cells => `<tr>${cells.map(c => `<td>${c}</td>`).join('')}</tr>`;
const tabH = (cls, head, rows) => `<table class="st ds ${cls}"><thead><tr>${head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(rowH).join('')}</tbody></table>`;
const ord = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
function docStats(tid, kind, cap) {
  const R = V.apply(S, { teams: new Set([tid]), result: 'all', venue: 'all', toss: 'all', side: 'v' });
  if (!R.matches.length) throw new Error(`[[stats:${tid}]]: no played matches`);
  const nm = pid => esc(listName(pid));
  // partnerships: surname and first given name only, so both batters fit on one line (Harold, 30 Dec): 'Iqbal, Arham Muzamal' -> 'Iqbal, Arham'
  const snm = pid => { const n = listName(pid); return esc(n.includes(',') ? n.replace(/,\s*(\S+).*$/, ', $1') : n); };
  const vs = m => `<small class="vs">v ${esc(m.opp)}, round ${esc(m.round)}</small>`;
  const top = (arr, n = 5) => arr.slice(0, n);
  const bat = V.batting(R.bat, R.apps).sort((a, b) => b.runs - a.runs || (b.avg ?? -1) - (a.avg ?? -1));
  const bowl = V.bowling(R.bowl).sort((a, b) => b.wkts - a.wkts || (a.avg ?? 1e9) - (b.avg ?? 1e9) || a.runs - b.runs);
  const fld = V.fielding(R.field).sort((a, b) => b.tot - a.tot || b.ct - a.ct);
  const hs = b => `${b.hs}${b.hsNo ? '*' : ''}`;
  const h = (t, x, wide) => `<div${wide ? ' class="w"' : ''}><h6 class="ds">${esc(t)}</h6>${x}</div>`;
  let html;
  if (kind === 'bat') html = tabH('dbat', ['', 'Name', 'M', 'Inn', 'NO', 'R', 'HS', 'Avg', 'SR', '50s', '100s', '4s', '6s', '0s'],
    bat.map((b, i) => [i + 1, nm(b.pid), b.mat, b.inns, b.no, b.runs, hs(b), f1(b.avg), f1(b.sr), b.fifties, b.hundreds, b.fours, b.sixes, b.ducks]));
  else if (kind === 'bowl') html = tabH('dbowl', ['', 'Name', 'Inn', 'O', 'M', 'R', 'W', 'Best', 'Avg', 'Econ', 'SR', 'Wd'],
    bowl.map((b, i) => [i + 1, nm(b.pid), b.spells, b.overs, b.maidens, b.runs, b.wkts, b.best, f1(b.avg), b.econ == null ? '–' : b.econ.toFixed(2), f1(b.sr), b.wides]));
  else if (kind === 'leaders') html = `<div class="dgrid">`
    + h('Most runs', tabH('', ['', 'Name', 'M', 'Inn', 'NO', 'R', 'HS', 'Avg', 'SR', '50/100', '6s'], top(bat).map((b, i) => [i + 1, nm(b.pid), b.mat, b.inns, b.no, b.runs, hs(b), f1(b.avg), f1(b.sr), `${b.fifties}/${b.hundreds}`, b.sixes])), 1)
    + h('Most wickets', tabH('', ['', 'Name', 'O', 'M', 'R', 'W', 'Best', 'Avg', 'Econ'], top(bowl).map((b, i) => [i + 1, nm(b.pid), b.overs, b.maidens, b.runs, b.wkts, b.best, f1(b.avg), b.econ.toFixed(2)])), 1)
    + h('Most dismissals in the field', tabH('', ['', 'Name', 'Ct', 'St', 'RO', 'Tot'], top(fld).map((f, i) => [i + 1, nm(f.pid), f.ct, f.st, f.ro, f.tot])))
    + h('Most sixes', tabH('', ['', 'Name', '6s', '4s', 'Inn'], top([...bat].sort((a, b) => b.sixes - a.sixes || b.fours - a.fours)).map((b, i) => [i + 1, nm(b.pid), b.sixes, b.fours, b.inns])))
    + `</div>`;
  else if (kind === 'best') {
    const ps = [];
    for (const inn of new Set(R.pship.map(p => p.inn))) {
      const m = R.pship.find(p => p.inn === inn).m, c = PCACHE[`${m.id}|${inn.order}`];
      const both = c && !c.ok && c.st && c.flags.length && c.flags.every(x => /both batters changed without a wicket/.test(x));
      if (both) c.st.forEach(s => ps.push({ m, wkt: s[0], runs: s[1], a: s[2], b: s[3], unbroken: !!s[4], retired: !!s[5], approx: false }));
      else ps.push(...R.pship.filter(p => p.inn === inn));
    }
    const hi = top([...R.bat].sort((a, b) => b.runs - a.runs || a.out - b.out));
    const bb = top([...R.bowl].sort((a, b) => b.wkts - a.wkts || a.runs - b.runs));
    const fm = top(V.fieldingByMatch(R.field).sort((a, b) => b.tot - a.tot || b.ct - a.ct));
    html = `<div class="dgrid">`
      + h('Highest scores', tabH('', ['', 'Name', 'R', 'B', '6s', 'SR'], hi.map((b, i) => [i + 1, nm(b.pid) + vs(b.m), `${b.runs}${b.out ? '' : '*'}`, b.balls ?? '', b.sixes, f1(b.sr)])))
      + h('Best bowling', tabH('', ['', 'Name', 'O', 'M', 'Fig', 'Econ'], bb.map((b, i) => [i + 1, nm(b.pid) + vs(b.m), b.overs, b.maidens, `${b.wkts}-${b.runs}`, b.econ == null ? '' : b.econ.toFixed(2)])))
      + h('Biggest partnerships', tabH('', ['', 'Batters', 'Wkt', 'R'], top(ps.sort((a, b) => b.runs - a.runs)).map((p, i) => [i + 1, `${snm(p.a)} &amp; ${snm(p.b)}${vs(p.m)}`, ord(p.wkt), `${p.approx ? '~' : ''}${p.runs}${p.unbroken || p.retired ? '*' : ''}`])))
      + h('Most dismissals in a match', tabH('', ['', 'Name', 'Ct', 'St', 'RO', 'Tot'], fm.map((f, i) => [i + 1, nm(f.pid) + vs(f.m), f.ct, f.st, f.ro, f.tot])))
      + `</div>` + (ps.some(p => p.approx) ? '<p class="dnote">~ Een batter ging retired tijdens de stand; de scorekaart zegt niet bij welke score. * Niet gebroken (geen wicket).</p>' : '<p class="dnote">* Niet gebroken (geen wicket).</p>');
  } else throw new Error(`[[stats:${tid}:${kind}]]: unknown kind`);
  return `<div class="dstats"><h5 class="tt">${esc(cap)}</h5>${html}</div>`;
}
function docTable(lines) {
  const rows = lines.map(l => l.replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim()));
  const [h, ...b] = rows;
  return `<div class="dtab"><table class="st doc${b.length ? '' : ' strip'}"><thead><tr>${h.map(c => `<th>${inline(c)}</th>`).join('')}</tr></thead>${b.length ? `<tbody>${b.map(r => `<tr>${r.map(c => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody>` : ''}</table></div>`;
}
// [[img:id]] / [[img:id|caption]] = photo at its place in the document; consecutive photos form one module; '[Picture N] caption' after it = its caption
// [[tab:id|caption]] = image of a table from the document: full column width, never cropped
function mdHtml(md, sid) {
  const out = [];
  let buf = [];
  // the document's photos become tokens: renderSection puts them in the text (floated, text wraps) or groups them when there is no text left
  const flush = () => { for (const o of buf) { (DOCFL[sid] ||= []).push(o); out.push(`\u0001${DOCFL[sid].length - 1}\u0001`); } buf = []; };
  for (const p of md.trim().split(/\n{2,}/)) {
    let m;
    if ((m = /^\[\[(img|tab):([0-9a-f]{12})(?:\|(.*))?\]\]$/s.exec(p))) {
      const o = photoObj(m[2], m[3] || '');
      used26.add(m[2]); DOCIDS.add(m[2]); (DOCPH[sid] ||= []).push(o);
      if (m[1] === 'tab') { flush(); out.push(`<figure class="pm full"><img src="${esc(o.src)}" alt="${esc(o.cap)}" data-ow="${o.ow || ''}" data-id="${o.id}"><figcaption>${esc(o.cap)}</figcaption></figure>`); }
      else buf.push(o);
      continue;
    }
    if ((m = /^\[\[stats:([\w-]+):(\w+)\|(.*)\]\]$/.exec(p))) { flush(); out.push(docStats(m[1], m[2], m[3])); continue; }
    // [[cols|Heading|a;b|a;b||Heading|line]] = blocks side by side (the Voorwerk lists, so the page fits on one A4)
    if ((m = /^\[\[cols\|(.*)\]\]$/s.exec(p))) { flush(); const bl = m[1].split('||').map(b => b.split('|')); out.push(`<div class="cols c${bl.length}">${bl.map(([hd, ...ls]) => `<div><h5 class="tt">${esc(hd)}</h5>${ls.every(l => l.includes(';')) ? `<table class="kv">${ls.map(l => `<tr>${l.split(';').map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</table>` : ls.map(l => `<p>${inline(l)}</p>`).join('')}</div>`).join('')}</div>`); continue; }
    if ((m = /^\[Picture \d+\]\s*(.*)$/s.exec(p))) { if (buf.length) buf[buf.length - 1].cap = m[1].replace(/\*/g, ''); continue; }
    flush();
    if (EMBED && HOLD.some(h => h.test(p))) { out.push('<p class="held">[Alinea volgt: nog niet in deze openbare versie]</p>'); continue; }
    const lines = p.split('\n').filter(Boolean);
    if (lines.every(l => l.startsWith('|'))) out.push(docTable(lines));
    else if (lines.every(l => /^- /.test(l))) out.push(`<ul>${lines.map(l => `<li>${inline(unbold(l.slice(2)))}</li>`).join('')}</ul>`);
    else if (lines.length === 1 && /^(\*\*[^*]+\*\*\s*)+$/.test(p) && p.replace(/\*/g, '').length <= 90) out.push(`<h4 class="ch">${esc(p.replace(/\*\*/g, ''))}</h4>`);
    else out.push(`<p>${lines.map(l => inline(unbold(l))).join('<br>')}</p>`);
  }
  flush();
  return groupShort(out).join('');
}
// a run of short lines (the end of the Voorwoord) is not printed as six lines at the same distance (Harold, 30 Dec):
// a short question and its short answer, or a short line and a one- or two-word line after it, share one paragraph;
// the author's name under a text gets a little space above it
function groupShort(out) {
  const txt = x => x.replace(/<[^>]+>/g, '');
  const isP = x => /^<p>/.test(x) && !/<p class/.test(x);
  for (let i = out.length - 2; i >= 0; i--) {
    const a = out[i], b = out[i + 1];
    if (!isP(a) || !isP(b)) continue;
    const ta = txt(a), tb = txt(b.split('<br>')[0]);
    // short 'Label: value' lines (Manager:, Coach:, Teamcaptain:) and the short title line above them stay together (Harold, 30 Dec)
    const lab = t => t.length < 70 && /^[\p{L} ()/-]{2,24}:\s*\S/u.test(t);
    if (lab(tb) && (lab(ta) || ta.length < 40 && !/[.!?]$/.test(ta))) { out.splice(i, 2, a.replace(/<\/p>$/, '') + '<br>' + b.replace(/^<p>/, '')); continue; }
    if (ta.length < 60 && tb.length < 60 && (/\?$/.test(ta) || tb.trim().split(/\s+/).length <= 2 && !/^[A-Z][a-z]+ [A-Z]/.test(tb))) out.splice(i, 2, a.replace(/<\/p>$/, '') + '<br>' + b.replace(/^<p>/, ''));
  }
  return out.map(x => isP(x) && !/<i>/.test(x) && /[a-z]/.test(txt(x)) && /^[A-Z][\p{L}’'-]+( (de|van|der|den|ten|te|[A-Z][\p{L}’'-]+)){1,3}$/u.test(txt(x)) ? x.replace(/^<p>/, '<p class="by">') : x);
}
async function readCopy(sec) {
  let html = '';
  for (const c of sec.texts || []) {
    const md = await fs.readFile(path.join(COPY_DIR, `${c.file}.md`), 'utf8'); // a listed text that is missing must stop the build
    html += `${c.label ? `<h4 class="team">${esc(c.label)}</h4>` : ''}<div class="copy">${mdHtml(md, sec.id)}</div>`;
  }
  return html;
}
const COPYTXT = Object.fromEntries(await Promise.all(STATUS.sections.map(async s => [s.id, await readCopy(s)])));

// ---------------------------------------------------------------- records, milestones, bekers (same data as the Records & bekers tab)
const simple = (cls, head, rows) => table(`sp ${cls}`, head, rows.map(r => tr(r)).join(''));
function milesTable(cat) {
  const rows = MILES.rows.filter(r => r.cat === cat);
  return rows.length ? table('miles', ['', 'Name', 'Mijlpaal', 'Totaal t/m 2026'], rows.map((r, i) => tr([i + 1, noInit(r.name) + (r.sec === 'dames' ? ' (Dames)' : ''), dots(r.milestone), dots(r.after)])).join('')) : '<p class="none">Geen mijlpalen in 2026.</p>';
}
const atgBat = rows => table('bat atg', ['', 'Name', 'runs', 'hs', '', 'inn', 'no', 'avg', 'ct', 'st', 'laatste jaar'], rows.map(r => tr([r.rank, noInit(r.name), dots(r.runs), ...star(r.hs ?? ''), r.inn, r.no, f2(r.avg), r.ct, r.st, r.lastPlayed ?? ''])).join(''));
const damesNote = '<p class="dnote">Dames: seizoenen vanaf 1982, zonder T20. Een leeg vak betekent dat de oude jaarverslagen dit cijfer niet voor elk seizoen geven.</p>';
const atgBowl = rows => table('bowl atg', ['', 'Name', 'overs', 'runs', 'wkts', 'avg', 'econ', 'laatste jaar'], rows.map(r => tr([r.rank, noInit(r.name), r.overs, dots(r.runsB ?? ''), r.wkts, f2(r.bavg), f2(r.econ), r.lastPlayed ?? ''])).join(''));
// dates as 18-7-2026 everywhere (the record file has 16.05.93); two-digit years after 26 are 19xx (the club started in 1932)
const dmy = d => { const m = /^(\d{1,2})\.(\d{1,2})\.(\d{2}|\d{4})$/.exec(String(d ?? '')); if (!m) return d ?? ''; const y = m[3].length === 4 ? m[3] : (+m[3] > 26 ? '19' : '20') + m[3]; return `${+m[1]}-${+m[2]}-${y}`; };
// a new record stand of 2026: score at the start and the end of the stand, and each batter's score in that innings
function standDetail(n) {
  const id = Number(/match\/134453-(\d+)/.exec(n.url || '')?.[1]);
  const all = S.rows.pship.filter(p => p.m.id === id && p.side === 'v');
  const p = all.find(x => x.wkt === n.wkt && x.runs === n.runs);
  if (!p) return {};
  const from = all.filter(x => x.inn === p.inn && x.wkt < p.wkt).reduce((s, x) => s + x.runs, 0);
  const sc = pid => S.rows.bat.find(b => b.m.id === id && b.inn === p.inn && b.pid === pid);
  const a = sc(n.pa), b = sc(n.pb);
  return { from, to: from + p.runs, ar: a ? a.runs : '', ao: a ? !a.out : false, br: b ? b.runs : '', bo: b ? !b.out : false };
}
const recordTables = () => Object.entries(REC.recordTable).map(([team, rows]) => `<h5 class="tt">${esc(team)}</h5>` + simple('rec', ['Wkt', 'Runs', 'Batters', 'Opponent', 'League', 'Date', 'From-to'],
  rows.map(r0 => {
    const n = (REC.newRecords || []).find(x => x.team === team && x.wkt === r0.wkt);
    return n ? { ...r0, wkt: `${n.wkt} (nieuw)`, runs: n.runs, notout: n.unbroken, a: n.a, b: n.b, ar: '', br: '', ao: false, bo: false, opp: n.opp, league: n.league, date: n.date, from: '', to: '', ...standDetail(n) } : r0;
  }).map(r => [r.wkt, `${r.runs}${r.notout ? '*' : ''}`, `${r.a} ${r.ar ?? ''}${r.ao ? '*' : ''} & ${r.b} ${r.br ?? ''}${r.bo ? '*' : ''}`, r.opp, r.league || '', dmy(r.date), r.to === '' || r.to == null || r.from == null ? '' : `${r.from}-${r.to}`]))).join('');
function bekerTables() {
  const prog = rows => table('beker', ['', 'Name', 'inn', 'runs', 'avg 2026', 'avg 2023-25', 'verschil'], rows.slice(0, 5).map((r, i) => tr([i + 1, noInit(r.name), r.inns, r.runs, f2(r.avg), f2(r.prevAvg), `+${f2(r.diff)}`])).join(''));
  const top = (h, rows, f) => table('beker', ['', 'Name', ...h], rows.slice(0, 5).map(r => tr([r.rank, noInit(r.name), ...f(r)])).join(''));
  return `<h5 class="tt">Joop van Thuijl Beker: senioren</h5>${prog(BEKER.senior)}<h5 class="tt">Joop van Thuijl Beker: jeugd</h5>${prog(BEKER.youth)}`
    + `<h5 class="tt">Openingsbokaal</h5>${top(['inn', 'hs', 'runs'], REC.opening, r => [r.n, r.hs, r.runs])}`
    + `<h5 class="tt">Bowlingbeker</h5>${top(['wkts', 'runs', 'avg'], REC.bowling, r => [r.wkts, r.runs, f2(r.avg)])}`
    + `<h5 class="tt">Fieldingbeker</h5>${top(['ct'], REC.fielding, r => [r.ct])}`
    + `<h5 class="tt">Wicketkeepersbeker</h5>${top(['ct-wk', 'st', 'tot'], REC.keeper, r => [r.ctwk, r.st, r.tot])}`;
}

function teamBlock(tid, docStand) {
  const t = teamById[tid];
  if (!t) return '';
  const bat = byKey[`${tid}-bat`], bowl = byKey[`${tid}-bowl`], fld = byKey[`${tid}-field`];
  const head = `<h4 class="team">${esc(t.label)} <small>${esc(t.grade)}</small></h4>`;
  if (!bat) return head + `<p class="none">Geen gespeelde wedstrijden in de Matchcentre-data.</p>`;
  // the document has its own standings table (U11-2, U15-1): that one is used, not the Matchcentre one (Harold, 30 Dec)
  // the team heading stays on one page with its standings (Harold, 30 Dec)
  const st = docStand ? '' : standingsFor(tid).map(standTable).join('');
  return (st ? `<div class="stgrp">${head}${st}</div>` : head)
    + `<h5 class="tt">Batting</h5>` + batTable(bat.rows, bat.totals.runs)
    + `<h5 class="tt">Bowling</h5>` + bowlTable(bowl.rows, bowl.totals)
    + `<h5 class="tt">Fielding</h5>` + fldTable(fld.rows, fld.totals);
}

// photos in the text (Harold, 29 Dec): a landscape photo before the first paragraph opens the text across the full width;
// every other photo floats left / right (alternating) before a paragraph, so the text wraps around it.
// The document's photos stay at their place; photos after the last paragraph and the extra picks are spread over the paragraphs.
function layoutText(copy, docs, extra, leadFromExtra) {
  const pieces = copy.split(/(?=<p>)/);
  const isText = x => x.startsWith('<p>') && x.replace(/<[^>]+>/g, '').length > 120;
  const at = new Map(), loose = []; // piece index -> photos to float before it
  let lead = null;
  pieces.forEach((x, i) => x.replace(/\u0001(\d+)\u0001/g, (_, n) => {
    const o = docs[+n];
    if (!lead && i === 0) { lead = o; return ''; }
    const j = pieces.findIndex((y, k) => k > i && isText(y));
    if (j < 0 || at.has(j)) loose.push(o); else at.set(j, [o]);
    return '';
  }));
  for (let i = 0; i < pieces.length; i++) pieces[i] = pieces[i].replace(/\u0001\d+\u0001/g, '');
  // a float needs about 900 characters of text beside it (a 3:2 photo at half width is ~13 lines high); with less text
  // the photos would stack up with white gaps, so photos that do not fit go into one group at the end of the text
  const len = pieces.map(x => x.replace(/<[^>]+>/g, '').length), GAP = 900, TAIL = 600; // TAIL = text needed after a float
  const total = len.reduce((x, y) => x + y, 0);
  let c = 0;
  const cum = len.map(l => (c += l) - l);
  const rest = [...extra];
  let since = GAP;
  const keep = new Map();
  pieces.forEach((x, i) => {
    if (at.has(i)) { if (since >= GAP && total - cum[i] >= TAIL) { keep.set(i, at.get(i)); since = 0; } else loose.push(...at.get(i)); }
    since += len[i];
  });
  rest.unshift(...loose);
  if (!lead && leadFromExtra && rest.length) lead = rest.shift();
  at.clear(); keep.forEach((v, k) => at.set(k, v));
  // free places for the other photos: text paragraphs at least GAP characters after the previous float and before the next
  const want = Math.min(rest.length, Math.max(0, Math.floor(total / GAP) - at.size));
  const target = [...Array(want)].map((_, k) => (k + .5) * total / want);
  for (const t of target) {
    const cand = pieces.map((x, i) => i).filter(i => i > 0 && isText(pieces[i]) && !at.has(i) && total - cum[i] >= TAIL && [...at.keys()].every(k => Math.abs(cum[k] - cum[i]) >= GAP));
    if (!cand.length) break;
    const i = cand.reduce((b0, i0) => Math.abs(cum[i0] - t) < Math.abs(cum[b0] - t) ? i0 : b0);
    at.set(i, [rest.shift()]);
  }
  // one photo left over: into the text after all, before the text paragraph furthest from the other floats
  if (rest.length === 1 && !FULL.has(rest[0].id)) {
    const cand = pieces.map((x, i) => i).filter(i => i > 0 && isText(pieces[i]) && !at.has(i) && total - cum[i] >= TAIL / 2);
    if (cand.length) { const d = i => Math.min(Infinity, ...[...at.keys()].map(k => Math.abs(cum[k] - cum[i]))); at.set(cand.reduce((b0, i0) => d(i0) > d(b0) ? i0 : b0), [rest.shift()]); }
  }
  let side = 0;
  // full width only when the photo is sharp enough for 180 mm (200 ppi); otherwise it floats at half width like the others
  const wideLead = lead && lead.w / lead.h >= 1.15 && (lead.ow || lead.w) / (180 / 25.4) >= 200;
  if (lead && !wideLead) { const j = pieces.findIndex(isText); if (j >= 0 && !at.has(j)) { at.set(j, [lead]); lead = null; } }
  const leadHtml = lead ? photoModules([lead], { esc }) : '';
  // the opening photo goes after the text's own heading lines (label, title), before its first paragraph
  const out = pieces.map((x, i) => (at.get(i) || []).map(o => FULL.has(o.id) ? photoModules([o], { esc }) : photoFloat(o, side++ % 2 ? 'l' : 'r', { esc })).join('') + x);
  if (leadHtml) { const j = out.findIndex((x, i) => i > 0 && pieces[i].startsWith('<p>')); if (j > 0) out[j] = leadHtml + out[j]; else out[0] += leadHtml; }
  return out.join('') + endPhotos(rest);
}
// the photos after the text: a hero group from layout.json as one module, the rest in the usual modules
function endPhotos(rest) {
  let html = '';
  for (const g of HERO) { const ps = g.map(id => rest.find(o => o.id === id)).filter(Boolean); if (ps.length === g.length) { html += photoHero(ps, { esc }); rest = rest.filter(o => !g.includes(o.id)); } }
  return (rest.length ? photoModules(rest, { esc }) : '') + html;
}

function renderSection(sec) {
  const items = [];
  let body = '';
  const copyOpen = sec.copy === 'open' || sec.copy === 'asked';
  // copyBy = asked / author for 2026; copyBy25 = who delivered it for the 2025 report (schema)
  if (copyOpen) items.push(`Kopij 2026: nog niet ontvangen \u00b7 ${sec.copyBy ? `${sec.copy === 'asked' ? 'gevraagd aan' : 'bij'} ${sec.copyBy}` : 'nog niemand gevraagd'}${sec.copyBy25 ? ` (in 2025: ${sec.copyBy25})` : ''}`);
  const hasPhoto = (PHOTOS[sec.id] || []).length > 0;
  if (sec.photos) items.push({ t: `Foto’s 2026: ${sec.photos} ontvangen; definitieve keuze nog maken`, src: 'auto', links: [['Fotokiezer', `${PICKER}#${sec.id}`]] });
  else if (sec.copy !== 'na' && sec.id !== 'memoriam') items.push(hasPhoto ? 'Foto’s 2026: nog aanleveren (hieronder staan 2025-foto’s als placeholder)' : 'Foto’s 2026: nog aanleveren');
  if (sec.id === 'memoriam') items.push('Foto’s: bewust geen placeholder (portretten uit 2025 horen hier niet)');
  for (const x of printCheck([...(DOCPH[sec.id] || []), ...photoList(sec.id)])) items.push({ t: `Foto’s 2026: ‘${x.photo.name}’ is te klein voor druk (${x.ppi} ppi op ${x.wmm} mm breed; past tot ${x.maxMm} mm): vraag het origineel op${DOCIDS.has(x.photo.id) ? ' (de foto staat zo in het document)' : ' of kies een andere'}`, src: 'auto', links: [['Foto bekijken in de fotokiezer', `${PICKER}#${sec.id}`]] });

  // photos in the text (Harold, 29 Dec): the section opens with one photo across the full width when it is landscape;
  // every other photo floats left / right (alternating) before a paragraph, so the text wraps around it.
  // The document's photos stay at their place; photos after the last paragraph and the extra picks are spread over the paragraphs.
  const extra = photoList(sec.id).filter(o => o.id !== sec.opener); extraPicks(sec.id).forEach(p => used26.add(p.id));
  const pk = { mods: [], more: picks(sec.id).more };
  const docs = DOCFL[sec.id] || [];
  // each text of the section on its own (U13 has two teams): its photos stay with it; the extra picks go with the first text
  const segs = (COPYTXT[sec.id] || '').split(/(?=<h4 class="team">)/);
  let copy = segs.map((seg, si) => layoutText(seg, docs, si === 0 ? extra : [], !docs.length)).join('');
  if (!COPYTXT[sec.id] && extra.length) pk.mods = [photoModules(extra, { esc })];
  body += copy;
  if (sec.standings) {
    const junior = sec.group === 'Junior';
    // seniors: the 50-over Topklasse and Hoofdklasse first, then T20 and the lower classes; the women's competitions after Zami (Harold, 29 Dec)
    const rank = t => /^Topklasse Men/.test(t.title) ? 0 : /^Hoofdklasse Men/.test(t.title) ? 1 : /Women/.test(t.title) ? 3 : 2;
    const list = finalStandings.filter(t => isJuniorTitle(t.title) === junior).map((t, i) => [t, i]).sort((a, b) => (junior ? 0 : rank(a[0]) - rank(b[0])) || a[1] - b[1]).map(x => x[0]);
    body += list.map(standTable).join('');
    items.push({ src: 'schema', t: junior ? 'Eindstand-regel (finale/play-off) nog met de hand toevoegen' : 'Play-off-opmerking, kampioen/degradant nog met de hand toevoegen; standen zijn de reguliere ronde (voor play-offs)' });
  } else if (sec.teams && sec.teams.length) {
    const docStand = /Standings after league phase/.test(COPYTXT[sec.id] || '');
    body += sec.teams.map(t => teamBlock(t, docStand)).join('');
  } else if (sec.special) {
    const t = byKey[sec.special];
    const kind = sec.special.replace('special-', '');
    body += t ? specialTable(t, kind) : '';
  } else if (sec.id === 'all-bat') {
    body += `<h5 class="tt">Batting &ndash; alle competitieteams ${YEAR}</h5>` + batTable(ALL.bat.rows, ALL.bat.totals.runs);
    body += `<h5 class="tt">Fielding &ndash; alle competitieteams ${YEAR}</h5>` + fldTable(ALL.fld.rows, ALL.fld.totals);
    items.push('Practice-wedstrijden/vriendschappelijke wedstrijden zijn niet meegeteld (alleen competitie en beker)');
  } else if (sec.id === 'all-bowl') {
    body += `<h5 class="tt">Bowling &ndash; alle competitieteams ${YEAR}</h5>` + bowlTable(ALL.bowl.rows, ALL.bowl.totals);
  } else if (sec.id.startsWith('mijl-')) {
    body += milesTable({ 'mijl-bat': 'runs', 'mijl-bowl': 'wkts', 'mijl-field': 'ct' }[sec.id]);
  } else if (sec.id === 'p-record') {
    body += recordTables();
  } else if (sec.id === 'bekers') {
    body += bekerTables();
    items.push('Winnaars nog te bevestigen: dit zijn de ranglijsten uit de data, geen toekenning');
  } else if (sec.id === 'atg-bat') {
    body += `<h5 class="tt">All Time Greats batten &ndash; Heren, Top 25 (t/m 2026)</h5>` + atgBat(REC.atg.bat.slice(0, 25));
    body += `<h5 class="tt">All Time batten &ndash; Dames, Top 10 (t/m 2026)</h5>` + atgBat(REC.atgDames.bat.slice(0, 10)) + damesNote;
  } else if (sec.id === 'tot-bat') {
    body += `<h5 class="tt">Totaalstaat batten en fielden &ndash; Heren, Top 100 (t/m 2025)</h5>` + cumBat(CUM.gents_bat, 100);
    items.push('Tabel is de stand t/m 2025: het seizoen 2026 is nog niet opgeteld');
  } else if (sec.id === 'atg-bowl') {
    body += `<h5 class="tt">All Time Greats bowlen &ndash; Heren, Top 25 (t/m 2026)</h5>` + atgBowl(REC.atg.bowl.slice(0, 25));
    body += `<h5 class="tt">All Time bowlen &ndash; Dames, Top 10 (t/m 2026)</h5>` + atgBowl(REC.atgDames.bowl.slice(0, 10)) + damesNote;
  } else if (sec.id === 'tot-bowl') {
    body += `<h5 class="tt">Totaalstaat bowlen &ndash; Heren, Top 100 (t/m 2025)</h5>` + cumBowl(CUM.gents_bowl, 100);
    items.push('Tabel is de stand t/m 2025: het seizoen 2026 is nog niet opgeteld');
  } else if (sec.tables === 'cumulative') {
    items.push('Tabel: nodig is de totaalstand incl. 2026 (cumulatieve historie + 2026 optellen)');
  } else if (sec.tables === 'manual') {
    items.push('Tabel/gegevens komen niet uit de Matchcentre: aan te leveren door de eigenaar');
  } else if (sec.tables === 'build') {
    items.push('Tabel nog te bouwen');
  }

  gaps.push({ id: sec.id, name: sec.name, part: sec.part, copyBy: sec.copyBy, copyBy25: sec.copyBy25, items, note: sec.note, decide: sec.decide, copy: sec.copy, tables: sec.tables });
  const h = `<h3 id="s-${sec.id}">${esc(sec.name)}</h3>` + (PROOF ? '' : `<p class="was">Pagina in ’25-verslag: ${sec.page25 ?? '–'} &middot; kopij 2026: ${esc(sec.copyBy || 'onbekend')}${sec.copyBy25 ? ` &middot; kopij 2025: ${esc(sec.copyBy25)}` : ''}${sec.tablesBy ? ` &middot; tabellen: ${esc(sec.tablesBy)}` : ''}${(sec.docs || []).map(([l, u]) => ` &middot; <a href="${esc(u)}" target="_blank" rel="noopener">${esc(l)}</a>`).join('')}</p>`);
  // a full page before the section (the ETPL poster before interview 2, Harold 29 Dec); <!--MARKS--> = crop marks of the print variant
  let opener = '';
  if (sec.opener) {
    used26.add(sec.opener);
    opener = PROOF ? `<div class="popen"><div class="pin"><img src="${src26(sec.opener)}" alt="" data-ow="${(MAN[sec.opener] || {}).w || ''}"></div><!--MARKS--></div>`
      : `<figure class="pm opener"><img src="${src26(sec.opener)}" alt=""><figcaption>Paginagrote foto v\u00f3\u00f3r dit interview</figcaption></figure>`;
  }
  return `${opener}<section class="sec${COPYTXT[sec.id] ? ' tx' : ''}" data-id="${sec.id}">${h}${sec.photos ? '' : figs(sec.id)}${missingBox(sec, items)}${pk.mods.join('')}${pk.more}${body}</section>${cartoon(sec.id)}`;
}

// ---------------------------------------------------------------- document
const genDate = new Date(data.fetchedAt || JV.generated || Date.now()).toISOString().slice(0, 10);
let parts = '', lastPart = null, partNo = 0, toc = '';
for (const sec of STATUS.sections) {
  if (sec.part !== lastPart) {
    partNo++;
    parts += `<div class="part" id="p-${partNo}"><span>${partNo}</span><h2>${esc(sec.part)}</h2></div>`;
    lastPart = sec.part;
  }
  parts += renderSection(sec);
}
// toc built separately (simple, robust)
toc = '';
{
  let lp = null, partIdx = 0;
  for (const sec of STATUS.sections) {
    if (sec.part !== lp) { if (lp !== null) toc += '</ul></li>'; partIdx++; toc += `<li class="tp"><a href="#p-${partIdx}">${esc(sec.part)}</a><ul>`; lp = sec.part; }
    const g = gaps.find(x => x.id === sec.id);
    toc += `<li><a href="#s-${sec.id}">${esc(sec.name)}</a>${g && g.items.length ? ' <i class="dot" title="onderdelen ontbreken"></i>' : ''}</li>`;
  }
  toc += '</ul></li>';
}

const gapRows = gaps.map(g => {
  const st = [];
  const copy = g.copy === 'na' ? '&ndash;' : (g.copy === 'open' || g.copy === 'asked') ? `<b class="bad">${g.copy === 'asked' ? 'gevraagd' : 'open'}</b>${g.copyBy ? ` (${esc(g.copyBy)})` : ''}` : `${esc(g.copy)}${g.copyBy ? ` (${esc(g.copyBy)})` : ''}`;
  const tab = g.tables === 'na' ? '&ndash;' : g.tables === 'auto' ? 'uit Matchcentre' : g.tables === 'build' ? 'berekend (test)' : `<b class="bad">${esc(g.tables)}</b>`;
  const cumTab = ['tot-bat', 'tot-bowl'].includes(g.id) ? 'stand t/m 2025' : null;
  return `<tr><td>${esc(g.part)}</td><td>${esc(g.name)}</td><td>${copy}</td><td>${g.copy === 'na' ? '&ndash;' : esc(g.copyBy25 || '')}</td><td>${cumTab ? `<b class="warn">${cumTab}</b>` : tab}</td><td>${list1(g.decide).length ? list1(g.decide).map(x => esc(x.t)).join('<br>') : list1(g.note).map(x => esc(x.t)).join('<br>')}</td></tr>`;
}).join('');

const css = (PROOF ? GRID : GRID.replace(/@page :first[^}]*}/, '')) + `
@page{size:A4;margin:18mm 15mm 20mm;@bottom-right{content:counter(page);font:9pt Arial;color:#666}}
*{box-sizing:border-box}
html{font-family:'Open Sans',Arial,sans-serif;color:#1b2430;font-size:10.5pt;line-height:1.45}
body{margin:0;background:#e9edf2}
.page{max-width:210mm;margin:0 auto;background:#fff;padding:0 15mm}
h1,h2,h3,h4,h5{font-family:Montserrat,'Roboto Slab',Arial,sans-serif;color:#003366;margin:0}
.cover{background:#003366;color:#fff;min-height:297mm;margin:0 -15mm;padding:22mm 18mm;display:flex;flex-direction:column;page-break-after:always}
.cover .logo{width:30mm;height:30mm;background:#fff;border-radius:50%;padding:3mm}
.cover h1{color:#fff;font-size:44pt;letter-spacing:2px;margin:14mm 0 0;font-weight:800}
.cover h1 b{color:#CC0000;background:#fff;padding:0 6px}
.cover .sub{font-size:14pt;margin:3mm 0 12mm;opacity:.9}
.cover img.hero{width:100%;height:95mm;object-fit:cover;border:3px solid #fff}
.cover .cap{font-size:8.5pt;opacity:.75;margin-top:2mm}
.cover .test{margin-top:auto;border:2px dashed #fff;padding:4mm 5mm;font-size:10pt}
.cover .test b{color:#ffd24a}
.toc{page-break-after:always;padding-top:14mm}
.toc h2{font-size:22pt;border-bottom:3px solid #CC0000;padding-bottom:2mm;margin-bottom:5mm}
.toc ul{list-style:none;margin:0;padding:0}.toc li.tp{margin-top:3mm;font-weight:700;font-family:Montserrat,Arial,sans-serif;font-size:10.5pt}
.toc li.tp ul{font-weight:400;font-family:inherit;font-size:9.5pt;margin-left:5mm}.toc a{color:#003366;text-decoration:none}
.dot{display:inline-block;width:7px;height:7px;background:#CC0000;border-radius:50%;margin-left:4px}
.legend{font-size:9pt;color:#555;margin-top:6mm}
.part{page-break-before:always;margin:0 -15mm;background:#003366;color:#fff;padding:10mm 15mm;display:flex;align-items:center;gap:6mm}
.part span{font:800 34pt Montserrat,Arial;color:#CC0000;background:#fff;width:20mm;height:20mm;display:flex;align-items:center;justify-content:center}
.part h2{color:#fff;font-size:22pt}
.sec{margin-top:7mm}
.sec h3{font-size:16pt;border-bottom:2px solid #003366;padding-bottom:1mm}
.was{font-size:8.5pt;color:#777;margin:1mm 0 3mm}
h4.team{font-size:12.5pt;margin:7mm 0 1mm;border-left:5px solid #CC0000;padding-left:3mm;page-break-after:avoid}
h4.team small,h5.tt small{font-weight:400;color:#555;font-size:9pt}
h5.tt{font-size:10pt;margin:4mm 0 1.5mm;color:#003366;page-break-after:avoid}
.none{font-style:italic;color:#777}
.a-kopij{--c:#CC0000;--b:#fff3f3}.a-foto{--c:#1763a6;--b:#eff6fd}.a-tabel{--c:#0b766b;--b:#edf8f6}.a-controle{--c:#a65300;--b:#fff6ea}.a-besluit{--c:#6b3fa0;--b:#f6f1fc}.a-opmerking{--c:#566273;--b:#f4f6f8}
.gap{border:1px solid var(--c);border-left-width:5px;background:var(--b);border-radius:3px;padding:2mm 4mm;margin:2mm 0;font-size:9pt;page-break-inside:avoid}
.gap b{color:var(--c);font-family:Montserrat,Arial,sans-serif}.gap ul{margin:1mm 0 0;padding-left:5mm}
figure{margin:4mm 0;page-break-inside:avoid}
figure.ph img{width:100%;max-height:105mm;object-fit:cover;display:block}
ul{margin:2mm 0;padding-left:6mm}
.copy{margin:3mm 0 6mm}.copy p{margin:0 0 2.5mm}h4.ch{font-size:11.5pt;margin:4mm 0 1.5mm}.held{color:#777;font-style:italic;border-left:3px solid #CC0000;padding-left:3mm}
figcaption{font-size:8pt;color:#777;margin-top:1mm;font-style:italic}
figure.cartoon{text-align:center;margin:8mm 0;padding:5mm;border:1px solid #ccd5e0;background:#fafcff;page-break-inside:avoid}
figure.cartoon img{max-width:125mm;max-height:100mm;width:auto;height:auto}
figure.cartoon.tall img{max-height:120mm}
table.st{border-collapse:collapse;width:100%;font:10pt 'Microsoft Sans Serif',Tahoma,Arial,sans-serif;margin:0 0 1mm}
table.st th{font:italic 9pt 'Century Gothic',Montserrat,Arial,sans-serif;text-align:center;vertical-align:bottom;border-bottom:1.5px solid #003366;padding:1px 4px;color:#003366}
table.st td{text-align:center;padding:1px 4px;border-bottom:.5px solid #dfe5ec}
table.st td:first-child{font:italic 9.5pt 'Century Gothic',Arial,sans-serif;text-align:right;width:8mm;color:#003366}
table.st td:nth-child(2){text-align:left}
table.st th:nth-child(2){text-align:left}
table.st.sp td:nth-child(3),table.st.sp td:nth-child(6){text-align:left}
table.st.sp td:first-child{font:inherit;text-align:left;width:auto;color:inherit}
table.st.bat:not(.cum):not(.atg) td:nth-child(8),table.st.bat:is(.cum,.atg) td:nth-child(5){text-align:left;padding-left:0}
table.st.bat:not(.cum):not(.atg) td:nth-child(7),table.st.bat:is(.cum,.atg) td:nth-child(4){text-align:right;padding-right:0}
table.st.stand tr.vcc td{font-weight:700;background:#eef3f9}
table.st.stand tr.vcc td:first-child{font-style:italic}
tr{page-break-inside:avoid}
p.tot{margin:3mm 0 4mm;font:10pt 'Microsoft Sans Serif',Tahoma,Arial,sans-serif}p.tot i{font:italic 9.5pt 'Century Gothic',Arial,sans-serif;color:#003366}
.end{page-break-before:always}.end h2{font-size:20pt;border-bottom:3px solid #CC0000;margin-bottom:4mm}
.end table{width:100%;border-collapse:collapse;font-size:8.5pt}.end th{background:#003366;color:#fff;text-align:left;padding:2px 5px}.end td{padding:2px 5px;border-bottom:.5px solid #dfe5ec;vertical-align:top}
.bad{color:#CC0000}.warn{color:#b26a00}
.method{font-size:9pt;margin:3mm 0 5mm}
.dtab{margin:2mm 0 4mm}table.st.doc td:first-child{font:inherit;text-align:left;width:auto;color:inherit}table.st.doc th{text-align:left}
table.st.strip th{font:700 10pt Montserrat,Arial,sans-serif;color:#003366;border:0;border-top:2px solid #CC0000;padding:2mm 3mm;text-align:center}
figure.pm.full img{width:100%;height:auto;display:block}
.dstats{margin:3mm 0 4mm;clear:both}.dgrid{display:grid;grid-template-columns:1fr 1fr;gap:2mm 6mm}.dgrid>div{break-inside:avoid}.dgrid>div.w{grid-column:1/-1}h6.ds{font:700 8.5pt Montserrat,Arial,sans-serif;text-transform:uppercase;letter-spacing:.04em;color:#CC0000;margin:2mm 0 1mm}
table.st.ds{font-size:9pt}table.st.ds th,table.st.ds td{padding:1.1mm 4px;line-height:1.25}table.st.ds small.vs{line-height:1.2}table.st.dbat,table.st.dbowl{font-size:8.5pt}table.st.dbat th,table.st.dbowl th{font-size:8pt}table.st.ds small.vs{display:block;font-size:7.5pt;color:#777;white-space:nowrap}.dgrid table.st.ds td:nth-child(2){white-space:normal}.dnote{font-size:8pt;color:#666;margin:1mm 0 0}
small.src{font-size:7.5pt;border-radius:8px;padding:0 6px;background:#fff;border:1px solid #b9c4d3;color:#445063;white-space:nowrap}
small.s-mail{border-color:#1763a6;color:#1763a6}small.s-doc{border-color:#0b766b;color:#0b766b}small.s-schema{border-color:#6b3fa0;color:#6b3fa0}small.s-claude{border-color:#a65300;color:#a65300}
a.lk{font-size:8pt;margin-left:6px;color:#1763a6}.was a{color:#1763a6}.method li{margin-bottom:1mm}
@media print{body{background:#fff}.page{max-width:none;padding:0}.cover,.part{margin:0 -15mm}}
/* photos in the text: floated, the text wraps around them */
figure.pf{clear:both;margin:1mm 0 3mm}figure.pf-r{float:right;margin-left:5mm}figure.pf-l{float:left;margin-right:5mm}
figure.pf .pm-g{display:block;position:relative;width:100%}figure.pf .pm-c{position:absolute;inset:0}
.copy::after{content:'';display:block;clear:both}
.dtab,.dstats,table.st,h4.team,h4.ch,h5.tt,.cols{clear:both}
figure.opener{text-align:center}figure.opener img{max-width:100%;max-height:200mm}
/* Voorwerk: lists side by side */
.cols{display:grid;gap:1mm 7mm;margin:1mm 0 2mm}.cols.c2{grid-template-columns:1fr 1fr}.cols.c3{grid-template-columns:1fr 1.7fr 1fr}
.cols p{margin:0 0 1mm;font-size:9.5pt}.cols h5.tt{margin-top:2.5mm}
table.kv{border-collapse:collapse;font-size:9.5pt;width:100%}table.kv td{padding:0 3mm .7mm 0;vertical-align:top}table.kv td:first-child{white-space:nowrap}
section[data-id=algemeen] .copy p{margin-bottom:1.6mm}section[data-id=algemeen] h4.ch{margin:3mm 0 1mm;font-size:10.5pt}
/* tables only as wide as they need (Harold, 30 Dec); the same widths per kind of table, so columns line up from table to table */
table.st:not(.ds):not(.doc){width:auto;table-layout:auto}
table.st:not(.ds):not(.doc) th{width:15mm}
table.st:not(.ds):not(.doc):not(.sp) th:first-child{width:8mm}
table.st:not(.ds):not(.doc):not(.sp) th:nth-child(2){width:60mm}
table.st td{white-space:nowrap}
table.st.stand th:nth-child(3){width:24mm}
table.st.bat:not(.atg):not(.cum) th:nth-child(7),table.st.bat:is(.cum,.atg) th:nth-child(4){width:10mm}table.st.bat:not(.cum):not(.atg) th:nth-child(8),table.st.bat:is(.cum,.atg) th:nth-child(5){width:5mm}
table.st.beker th:nth-child(n+3){width:22mm;white-space:nowrap}table.st.miles th:nth-child(n+3){width:30mm}table.st.atg th:last-child{width:22mm}
table.st.sp:not(.rec):not(.p75) th:nth-child(1){width:24mm}table.st.sp:not(.rec):not(.p75) th:nth-child(2){width:40mm}table.st.sp:not(.rec):not(.p75) th:nth-child(3){width:60mm}table.st.sp:not(.rec):not(.p75) th:nth-child(4){width:20mm}
table.st.sp:not(.rec):not(.p75) td:nth-child(-n+3),table.st.sp:not(.rec):not(.p75) th:nth-child(-n+3){text-align:left}
table.st.sp:not(.rec):not(.p75) td:nth-child(1),table.st.sp:not(.rec):not(.p75) th:nth-child(1){text-align:right;padding-right:4mm}
table.st.sp.rec:not(.ds):not(.doc){width:174mm;table-layout:fixed;font-size:9pt}table.st.sp.rec:not(.ds):not(.doc) th:nth-child(1){width:15mm}table.st.sp.rec:not(.ds):not(.doc) th:nth-child(2){width:10mm}table.st.sp.rec:not(.ds):not(.doc) th:nth-child(3){width:59mm}table.st.sp.rec:not(.ds):not(.doc) th:nth-child(4){width:26mm}table.st.sp.rec:not(.ds):not(.doc) th:nth-child(5){width:31mm}table.st.sp.rec:not(.ds):not(.doc) th:nth-child(6){width:17mm}table.st.sp.rec:not(.ds):not(.doc) th:nth-child(7){width:16mm}table.st.rec td:nth-child(3){white-space:normal}
table.st.rec td:nth-child(1){font:inherit;text-align:left;color:inherit}table.st.rec td:nth-child(3),table.st.rec td:nth-child(4),table.st.rec td:nth-child(5),table.st.rec td:nth-child(7),table.st.rec th:nth-child(3),table.st.rec th:nth-child(4),table.st.rec th:nth-child(5),table.st.rec th:nth-child(7),table.st.rec th:nth-child(1){text-align:left}
table.st.rec td:nth-child(6),table.st.rec th:nth-child(6){text-align:right;padding-right:3mm}
table.st.p75 th:nth-child(1){width:22mm}table.st.p75 th:nth-child(2){width:30mm}table.st.p75 th:nth-child(3),table.st.p75 th:nth-child(4){width:12mm}table.st.p75 th:nth-child(5){width:20mm}table.st.p75 th:nth-child(6){width:80mm}
table.st.p75 td:nth-child(1),table.st.p75 th:nth-child(1){text-align:right;padding-right:4mm}table.st.p75 td:nth-child(2),table.st.p75 th:nth-child(2),table.st.p75 td:nth-child(6),table.st.p75 th:nth-child(6){text-align:left}
table.st tfoot td{font-weight:700;border-bottom:0;border-top:0;padding-top:1.5mm}
/* Harold, 30 Dec: no lines under section headings or in tables; team tables (batting, bowling, fielding) as wide as the text so their
   right sides line up with each other and with the document's own tables; all standings tables equally wide */
.sec h3{border-bottom:0;padding-bottom:0}
/* Harold, 30 Dec: tables above each other line up: every batting, bowling and fielding table (team, all teams, All Time Greats,
   Totaalstaat) is as wide as the text with the same rank and name columns, so the first number column and the last column line up */
table.st:is(.bat,.bowl,.fld):not(.ds):not(.doc){width:100%;table-layout:fixed}
table.st:where(.bat,.bowl,.fld):not(.ds):not(.doc) th{width:auto}
table.st:is(.bat,.bowl,.fld):not(.ds):not(.doc) th:nth-child(1){width:8mm}
table.st:is(.bat,.bowl,.fld):not(.ds):not(.doc) th:nth-child(2){width:62mm}
table.st.atg:not(.ds):not(.doc) th:last-child{width:22mm;white-space:nowrap}
table.st.stand{width:135mm}table.st.stand th:nth-child(2){width:auto}
.stgrp{break-inside:avoid}
/* no widows or orphans; every text section starts on a new page (not right after a part banner) */
p{orphans:3;widows:3}.copy p.by{margin-top:3mm}
@media print{.sec.tx{break-before:page}.part+.sec.tx{break-before:auto}}
`;
// three table designs with fewer lines (Harold, 29 Dec): <html class="tb-a|tb-b|tb-c">; ?tb=a in the address bar of the proof, or the switch at the bottom right
const TBC = `table.st th{background:#003366;color:#fff;border:0;font:600 8.5pt Montserrat,Arial,sans-serif;font-style:normal;padding:1mm 4px}table.st td{border-bottom:0}table.st tbody tr:last-child td{border-bottom:0}table.st tfoot td{border-top:0}`;
const scope = (cls, css) => css.replace(/(^|})\s*([^{}]+)\{/g, (m, a, sel) => `${a}${sel.split(',').map(x => `.${cls} ${x.trim()}`).join(',')}{`);
const TBCSS = scope('tb-c', TBC + `table.st td:first-child{color:#CC0000;font-style:normal;font-weight:700}table.st.stand tr.vcc td{background:#fdecec}`)
  + scope('tb-c1', TBC + `table.st td:first-child{color:#003366;font-style:normal}table.st.stand tr.vcc td{background:#e4ecf6;font-weight:700}`)
  + scope('tb-c2', TBC + `table.st td:first-child{color:#7f8da0;font-style:normal}table.st tbody tr:nth-child(even) td{background:#f3f6fa}table.st.stand tr.vcc td{background:#dbe6f3;font-weight:700}`)
  + scope('tb-c3', TBC.replace('background:#003366;color:#fff', 'background:#e3e9f1;color:#003366') + `table.st td:first-child{color:#003366;font-style:normal}table.st.stand tr.vcc td{background:none;font-weight:700;box-shadow:none}table.st.stand tr.vcc td:first-child{box-shadow:inset 3px 0 0 #003366}`)
  + `#tbsw{position:fixed;right:12px;bottom:12px;background:#fff;border:1px solid #b9c4d3;border-radius:8px;padding:6px 8px;font:12px Arial;box-shadow:0 2px 6px #0003;z-index:9}#tbsw button{font:inherit;margin-left:4px;border:1px solid #003366;background:#fff;color:#003366;border-radius:10px;padding:1px 9px;cursor:pointer}#tbsw button[aria-pressed=true]{background:#003366;color:#fff}
@media print{#tbsw{display:none}}`;
const TBDEF = 'c2'; // the design the PDFs use until Harold picks one
// no widow lines under a float (Harold, 30 Dec): when only one or two lines of the text run on below a floated photo, the photo's
// frame is made that much taller (at most 25%), so those lines sit beside it. Runs in the browser after the fonts are in, before printing.
const FLOATFIX = `<script>document.fonts.ready.then(()=>{for(const f of document.querySelectorAll('figure.pf')){const g=f.querySelector('.pm-g');if(!g)continue;
const fb=f.getBoundingClientRect().bottom+parseFloat(getComputedStyle(f).marginBottom),tops=new Set();let lh=0;
for(let e=f.nextElementSibling;e&&e.tagName==='P';e=e.nextElementSibling){lh=parseFloat(getComputedStyle(e).lineHeight)||lh;const r=document.createRange();r.selectNodeContents(e);for(const x of r.getClientRects())if(x.height>0&&x.top>=fb-1)tops.add(Math.round(x.top))}
const n=tops.size;if(n<1||n>2||!lh)continue;const b=g.getBoundingClientRect(),h=b.height+n*lh+2;if(h/b.height>1.25)continue;g.style.aspectRatio=String(b.width/h);g.dataset.grown=n}})</script>`;
const TBSWITCH = `<div id="tbsw">Tabelontwerp:<button data-t="c">C</button><button data-t="c1">C1</button><button data-t="c2">C2</button><button data-t="c3">C3</button></div><script>(()=>{const set=t=>{document.documentElement.className=t?'tb-'+t:'';document.querySelectorAll('#tbsw button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.t===t)))};set(new URLSearchParams(location.search).get('tb')||'${TBDEF}');document.getElementById('tbsw').onclick=e=>{const b=e.target.closest('button');if(b)set(b.dataset.t)}})()</script>`;

function endNotes() {
  return `<li><b>Bron 2026-cijfers:</b> KNCB Matchcentre, opgehaald ${genDate}${fixCount ? `; ${fixCount} correcties van aanvoerders zijn meegeteld (nog niet overal in ResultsVault aangepast)` : ''}. Open datakwesties staan op de Season Facts-pagina.</li>
<li><b>Alle-tijden-lijsten:</b> mijlpalen en All Time Greats zijn inclusief 2026. Alleen de totaalstaten Top 100 zijn nog de stand t/m 2025.</li>
<li><b>Teamverslagen:</b> letterlijk overgenomen uit de Drive-map (december 2026), met de foto’s en tabellen op de plek waar ze in het document staan (foto’s in de beste resolutie die in de Drive-map staat). De Matchcentre-tabellen staan daaronder.</li>
<li><b>Foto’s:</b> de 2026-foto’s zijn ontvangen en staan (voor zover gekozen) alleen in de privé-versie. Getoonde foto’s komen uit het jaarverslag 2025. In memoriam-portretten zijn niet hergebruikt.</li>
<li><b>Cartoons:</b> voorbeeldversies (laag-resolutie, met watermerk) van CartoonStock; voor publicatie is een licentie per cartoon nodig.</li>
<li><b>Lay-out:</b> kolommen en opmaak volgen het schema (Format-tabbladen); lettertypen Century Gothic / Microsoft Sans Serif vallen terug op een ander lettertype als ze op het systeem ontbreken.</li>`;
}

// ---------------------------------------------------------------- embed fragment (Jaarverslag tab of the Season Facts page; lives in a shadow root)
if (EMBED) {
  const embedCss = `
:host{display:block;font-family:'Open Sans',Arial,sans-serif;color:#1b2430;font-size:10.5pt;line-height:1.45}
.jvdoc{background:#fff;border:1px solid #d5dce6;border-radius:10px;padding:0 22px 26px;overflow:clip}
[hidden]{display:none!important}
.abar{position:sticky;z-index:5;background:#fff;margin:0 -22px;padding:8px 22px;border-bottom:1px solid #d5dce6;display:flex;flex-wrap:wrap;gap:6px 18px;font-size:9pt}
.abar>div{display:flex;flex-wrap:wrap;gap:5px;align-items:center}.abar .lb{color:#566273;margin-right:2px}
.abar button,.st-b button{font:inherit;cursor:pointer;border-radius:12px;border:1px solid var(--c,#003366);background:#fff;color:var(--c,#003366);padding:2px 9px}
.abar button[aria-pressed=true]{background:var(--c,#003366);color:#fff}.abar button[aria-pressed=false]{opacity:.6;text-decoration:line-through}
.abar button:focus-visible,.st-b button:focus-visible{outline:2px solid #003366;outline-offset:2px}
.gap li{margin:3px 0}.gap li[data-st]>span{opacity:.6}.gap li[data-st=done]>span{text-decoration:line-through}
.st-b{display:inline-flex;gap:4px;margin-left:8px;vertical-align:middle}.st-b button{font-size:8pt;padding:0 7px;border-color:#b9c4d3;color:#445063}
.st-b button[aria-pressed=true]{background:var(--c);border-color:var(--c);color:#fff}
.st-b button[data-note]{border-style:dashed}.abar .lv{--c:#1b2430}
.abar [data-reset]{margin-left:6px;--c:#CC0000}.abar [data-reset][aria-pressed]{background:#fff;color:#CC0000;text-decoration:none;opacity:1}.abar .anone{flex-basis:100%;margin:2px 0 0;color:#CC0000;font-weight:600}
.gap .nt{margin:3px 0 4px;padding:4px 7px;background:#fff;border:1px solid #d5dce6;border-radius:4px;font-size:9pt;color:#1b2430}
.gap .nt textarea{display:block;width:100%;font:inherit;padding:4px 6px;border:1px solid #b9c4d3;border-radius:4px;margin-bottom:4px}
.gap .nt button{font:inherit;font-size:8.5pt;cursor:pointer;border:1px solid #003366;background:#003366;color:#fff;border-radius:10px;padding:1px 10px;margin-right:4px}.gap .nt button[data-ncancel]{background:#fff;color:#003366}
.gap li.flash{outline:3px solid #f5b400;outline-offset:2px;border-radius:3px}
.alist{margin:10px 0 4px;font-size:9pt;border:1px solid #d5dce6;border-radius:8px;padding:8px 10px;max-height:60vh;overflow:auto;background:#fbfcfe}
.alist .lh{margin:0 0 6px;color:#566273}.alist table{width:100%;border-collapse:collapse}.alist th{position:sticky;top:-8px;background:#003366;color:#fff;text-align:left;padding:3px 6px;font-weight:600}
.alist td{padding:3px 6px;border-bottom:1px solid #e3e8ef;vertical-align:top}.alist tr[data-st=done] td:nth-child(3){text-decoration:line-through;opacity:.65}
.alist .go{font:inherit;cursor:pointer;border:0;background:none;color:#1763a6;text-decoration:underline;padding:0;text-align:left}
.alist.end-list{max-height:none;margin:0 0 14px}.alist .st-b{margin:0;flex-wrap:wrap}.alist .nt:empty{display:none}.alist .nt{margin:0 0 3px;font-size:8.5pt}
.alist .nt textarea{display:block;width:100%;min-width:180px;font:inherit;padding:3px 5px;border:1px solid #b9c4d3;border-radius:4px;margin-bottom:3px}
.alist .nt button,.alist .nb{font:inherit;font-size:8pt;cursor:pointer;border:1px dashed #b9c4d3;background:#fff;color:#445063;border-radius:10px;padding:0 7px;margin-right:3px}.alist .nt button[data-nsave]{background:#003366;color:#fff;border:1px solid #003366}
.alist tr[data-st=ignore] td,.alist tr[data-st=later] td{opacity:.75}.alist a.lk{white-space:nowrap}
.jvdoc .banner .legend-src{font-size:8.5pt;margin:8px 0 0;opacity:1}.legend-src small{margin-right:4px}
.alist .kd{display:inline-block;white-space:nowrap;border-radius:10px;padding:0 7px;color:#fff;background:var(--c)}
.jvdoc .banner{background:#003366;color:#fff;margin:0 -22px;padding:20px 22px}
.jvdoc .banner h1{color:#fff;font-size:26pt;margin:0}.jvdoc .banner h1 b{color:#CC0000;background:#fff;padding:0 6px}
.jvdoc .banner p{margin:6px 0 0;font-size:9.5pt;opacity:.92}
.jvdoc .banner .proof{opacity:1;display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;margin-top:10px}.jvdoc .banner .proof a{background:#fff;color:#003366;font-weight:700;text-decoration:none;border-radius:6px;padding:4px 12px}.jvdoc .banner .proof a:focus-visible{outline:2px solid #ffd24a;outline-offset:2px}.jvdoc .banner .proof span{opacity:.85}
p.pick{font-size:9pt;margin:-2mm 0 4mm;color:#566273}p.pick a{color:#1763a6;font-weight:600}
.part{margin:0 -22px;page-break-before:auto;padding:14px 22px}
.part span{width:14mm;height:14mm;font-size:22pt}.part h2{font-size:16pt}
.sec,.part{scroll-margin-top:60px}
.sec h3{scroll-margin-top:60px}
figure.holder{border:1px dashed #b9c4d3;background:#f3f6fa;text-align:center;padding:14px;margin:12px 0}
figure.holder div{color:#5b6b80;font-size:10pt}
figure.cartoon.holder{padding:14px}
.dot{width:7px;height:7px}
.end{page-break-before:auto;margin-top:26px}
table.st th,table.st td{white-space:nowrap}
.jvdoc .scroll{overflow-x:auto}
`;
  const holderFix = html0 => html0.replace(/<table /g, '<div class="scroll"><table ').replace(/<\/table>/g, '</table></div>');
  const frag = `<style>${css}${embedCss}${TBCSS}</style><div class="jvdoc tb-${TBDEF}"><div class="banner"><h1>JAARVERSLAG <b>${YEAR}</b></h1><p>Testversie van ${genDate}: alle beschikbare 2026-cijfers, de ontvangen teamverslagen en interviews, de gekozen 2026-foto\u2019s, en wat nog ontbreekt (gekleurde kaders per soort en overzicht achterin). Cartoons en 2025-foto\u2019s staan alleen in de priv\u00e9-versie.</p><p class="proof"><a href="drukproef/" target="_blank" rel="noopener">Drukproef bekijken</a> <a href="drukproef/jaarverslag-${YEAR}-drukproef.pdf" target="_blank" rel="noopener">Drukproef als PDF</a> <a href="drukproef/jaarverslag-${YEAR}-drukproef-afloop.pdf" target="_blank" rel="noopener">PDF met afloop (3 mm)</a> <a href="drukproef/jaarverslag-${YEAR}-drukproef-snijtekens.pdf" target="_blank" rel="noopener">PDF met afloop en snijtekens</a> <span>A4, zoals het naar de drukker gaat, zonder de kaders</span></p><p class="legend-src">Bron van elk punt: ${Object.keys(SRC).map(k => `<small class="src s-${k}" title="${esc(SRCT[k])}">${SRC[k]}</small>${{ mail: 'mail van Josje', doc: 'staat in het document', schema: 'opzet 2025', claude: 'eigen lezing Claude (kan fout zijn)', auto: 'controle door het script' }[k]}`).join(' &middot; ')}</p></div>${holderFix(parts)}${holderFix(`<div class="end" id="e-end"><h2>Wat ontbreekt nog &ndash; overzicht</h2><ul class="method">${endNotes()}</ul><h3>Per onderdeel</h3><table><thead><tr><th>Deel</th><th>Onderdeel</th><th>Kopij 2026</th><th>Kopij 2025</th><th>Tabellen</th><th>Opmerking / te beslissen</th></tr></thead><tbody>${gapRows}</tbody></table></div>`)}</div>`;
  const file = path.join(ROOT, 'data', `jaarverslag-${YEAR}-doc.html`);
  await fs.writeFile(file, frag);
  await fs.mkdir(path.join(ROOT, 'dist'), { recursive: true });
  await fs.writeFile(path.join(ROOT, 'dist', `jv-embed-photos-${YEAR}.json`), JSON.stringify([...used26]));
  await fs.writeFile(path.join(ROOT, 'dist', `jv-issues-${YEAR}.json`), JSON.stringify({ generated: genDate, src: SRC, srcTitle: SRCT, issues: ISSUES }, null, 1));
  console.log(`Wrote ${path.relative(ROOT, file)} (${(frag.length / 1024).toFixed(0)} KB), ${gaps.filter(g => g.items.length).length} sections with gaps`);
  process.exit(0);
}

const coverPick = (PICKS.cover || [])[0];
if (coverPick) used26.add(coverPick.id);
// print variants of the proof (Harold, 29 Dec): A4 to read; with 3 mm bleed (afloop) for the printer; with bleed + crop marks (snijtekens).
// B = bleed, K = slug with the crop marks. Pages are trim + 2B + 2K; the text margins stay 18 / 15 / 20 mm from the trim.
// Chrome clips content to the page area, so the page has no side margins: the side margins are padding of .page and the
// blue banners reach into the bleed. Full pages (cover, opener) have no margins at all and draw their own crop marks.
const VARIANTS = [{ file: 'index.html', B: 0, K: 0 }, { file: 'druk-afloop.html', B: 3, K: 0 }, { file: 'druk-snijtekens.html', B: 3, K: 10 }];
const svgUrl = (w, h, d) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${w}mm' height='${h}mm' viewBox='0 0 ${w} ${h}'><path d='${d}' stroke='#000' stroke-width='0.25' fill='none'/></svg>`)}")`;
function marksSvg(B, K) { // crop marks around the bleed box of a full page (absolute, full paper size)
  if (!K) return '';
  const W = 210 + 2 * (B + K), H = 297 + 2 * (B + K), t = K + B, g = K - 1;
  const d = [[t, 0, t, g], [0, t, g, t], [W - t, 0, W - t, g], [W, t, W - g, t], [t, H, t, H - g], [0, H - t, g, H - t], [W - t, H, W - t, H - g], [W, H - t, W - g, H - t]].map(([a, b, c, e]) => `M${a} ${b}L${c} ${e}`).join('');
  return `<svg class="marks" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><path d="${d}" stroke="#000" stroke-width="0.25" fill="none"/></svg>`;
}
function proofCss(B, K) {
  const O = B + K, W = 210 + 2 * O, H = 297 + 2 * O, side = 15 + O, w = K + B + 1, t = K + B, g = K - 1;
  const box = (pos, d) => K ? `background:${svgUrl(w, w, d)} no-repeat ${pos}/${w}mm ${w}mm;` : '';
  const mk = {
    tl: box('left top', `M${t} 0V${g}M0 ${t}H${g}`), tr: box('right top', `M1 0V${g}M${w} ${t}H${w - g}`),
    bl: box('left bottom', `M${t} ${w}V${w - g}M0 1H${g}`), br: box('right bottom', `M1 ${w}V${w - g}M${w} 1H${w - g}`),
  };
  return `
@page{size:${W}mm ${H}mm;margin:${18 + O}mm 0 ${20 + O}mm;
 @bottom-right{content:counter(page);font:9pt Arial;color:#666;padding-right:${side}mm;padding-bottom:${12 + O}mm;vertical-align:bottom;width:50%;${mk.br}}
 ${K ? `@top-left{content:'';width:50%;${mk.tl}}@top-right{content:'';width:50%;${mk.tr}}@bottom-left{content:'';width:50%;${mk.bl}}` : ''}}
@page full{margin:0;@bottom-right{content:none;background:none}@top-left{content:none;background:none}@top-right{content:none;background:none}@bottom-left{content:none;background:none}}
@page:first{margin:0}
.pcover,.popen{page:full;position:relative;break-before:page;break-after:page;width:${W}mm;height:${H - 0.4}mm;background:#fff;overflow:hidden}
.pcover{break-before:auto}
.pin{position:absolute;inset:${K}mm;background:#003366;overflow:hidden}.pin img{width:100%;height:100%;object-fit:cover;display:block}
svg.marks{position:absolute;inset:0;width:100%;height:100%}
.pnote{font-size:8.5pt;color:#777;margin-top:8mm}
@media print{.page{padding:0 ${side}mm}.pcover,.popen{margin:0 0 0 -${side}mm}.part{margin:0 -${15 + B}mm;padding-left:${15 + B}mm;padding-right:${15 + B}mm}}
@media screen{.pcover,.popen{margin:0 -15mm;width:auto;height:auto;aspect-ratio:${210 + 2 * B}/${297 + 2 * B}}.pin{inset:0}svg.marks{display:none}}`;
}
// the print proof leaves out sections that are only a heading (no text, table or photo yet) and their line in the contents;
// they come back by themselves once their text arrives (Harold, 30 Dec)
const hideEmpty = h => {
  const gone = [];
  h = h.replace(/<section class="sec[^"]*" data-id="([^"]+)"><h3 id="s-[^"]+">[^<]*<\/h3><\/section>/g, (m, id) => { gone.push(id); return ''; });
  for (const id of gone) h = h.replace(new RegExp(`<li><a href="#s-${id}">[^<]*</a></li>`), '');
  return h.replace(/<li class="tp"><a href="#p-\d+">[^<]*<\/a><ul><\/ul><\/li>/g, '');
};
const proofHtml = ({ B, K }) => `<!DOCTYPE html><html lang="nl" class="tb-${TBDEF}"><head><meta charset="utf-8"><title>Jaarverslag ${YEAR} &ndash; drukproef${K ? ' met snijtekens' : B ? ' met afloop' : ''}</title><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}${proofCss(B, K)}${TBCSS}</style></head><body><div class="page">
<div class="pcover"><div class="pin">${coverPick ? `<img src="img/photos2026/${coverPick.id}.jpg" data-ow="${(MAN[coverPick.id] || {}).w || ''}" alt="Omslag jaarverslag ${YEAR}">` : ''}</div>${marksSvg(B, K)}</div>
<div class="toc"><h2>Inhoud</h2><ul>${toc.replace(/ <i class="dot"[^>]*><\/i>/g, '')}</ul><p class="pnote">Drukproef van ${genDate} (concept). Onderdelen zonder kopij zijn nog leeg; foto\u2019s: zoals nu gekozen.</p></div>
${parts.replace(/<!--MARKS-->/g, marksSvg(B, K))}
</div>${TBSWITCH}${FLOATFIX}</body></html>`;
const html = PROOF ? hideEmpty(proofHtml(VARIANTS[0])) : `<!DOCTYPE html><html lang="nl"><head><meta charset="utf-8"><title>Jaarverslag ${YEAR} &ndash; testversie</title><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style></head><body><div class="page">
<div class="cover">
 <img class="logo" src="img/photos2025/image2.jpeg" alt="VCC">
 <h1>JAARVERSLAG <b>${YEAR}</b></h1>
 <div class="sub">Voorburg Cricket Club &middot; sinds 1932 &middot; #LetsBatTogether</div>
 ${coverPick ? `<img class="hero" style="height:auto;max-height:150mm;object-fit:contain" src="img/photos2026/${coverPick.id}.jpg" alt=""><div class="cap">Omslag ${YEAR}: Mark Steffelaar</div>` : `<img class="hero" src="${photoSrc(1)}" alt=""><div class="cap">Omslagfoto: placeholder uit het jaarverslag 2025 (werkzaamheden aan het veld)</div>`}
 <div class="test"><b>TESTVERSIE</b> &ndash; samengesteld op ${genDate} uit alles wat nu beschikbaar is: Matchcentre-statistieken 2026${fixCount ? ` (inclusief ${fixCount} aanvoerders-correcties)` : ''}, de stand t/m 2025 van de Gents/Dames-historie, foto’s uit het jaarverslag 2025 en cartoons. Wat ontbreekt staat per onderdeel in een rood kader en achterin in het overzicht. Drukkwaliteit volgt later.</div>
</div>
<div class="toc"><h2>Inhoud</h2><ul>${toc}</ul><p class="legend"><i class="dot" style="margin:0 4px 0 0"></i> = bij dit onderdeel ontbreekt (nog) iets; zie het rode kader en het overzicht achterin.</p></div>
${parts}
<div class="end" id="e-end"><h2>Wat ontbreekt nog &ndash; overzicht</h2>
<ul class="method">
${endNotes()}</ul>
<table><thead><tr><th>Deel</th><th>Onderdeel</th><th>Kopij 2026</th><th>Kopij 2025</th><th>Tabellen</th><th>Opmerking / te beslissen</th></tr></thead><tbody>${gapRows}</tbody></table></div>
</div></body></html>`;

// ---------------------------------------------------------------- write + copy media
const OUT = PROOF ? path.join(ROOT, 'dist', 'jv-media', 'drukproef') : path.join(ROOT, 'dist', `jaarverslag-${YEAR}-test`);
if (PROOF) await fs.rm(OUT, { recursive: true, force: true });
await fs.mkdir(path.join(OUT, 'img', 'photos2025'), { recursive: true });
if (PROOF) await fs.copyFile(path.join(ROOT, 'media', 'jaarverslag', 'photos2025', 'image2.jpeg'), path.join(OUT, 'img', 'photos2025', 'image2.jpeg')); // club logo only
else {
  await fs.mkdir(path.join(OUT, 'img', 'cartoons'), { recursive: true });
  for (const f of await fs.readdir(path.join(ROOT, 'media', 'jaarverslag', 'photos2025'))) await fs.copyFile(path.join(ROOT, 'media', 'jaarverslag', 'photos2025', f), path.join(OUT, 'img', 'photos2025', f));
  for (const f of await fs.readdir(path.join(ROOT, 'media', 'jaarverslag', 'cartoons'))) await fs.copyFile(path.join(ROOT, 'media', 'jaarverslag', 'cartoons', f), path.join(OUT, 'img', 'cartoons', f));
}
const OUT26 = path.join(OUT, 'img', 'photos2026');
await fs.rm(OUT26, { recursive: true, force: true }); await fs.mkdir(OUT26, { recursive: true });
for (const id of used26) await fs.copyFile(path.join(P26, 'web', `${id}.jpg`), path.join(OUT26, `${id}.jpg`));
await fs.writeFile(path.join(OUT, 'index.html'), html);
if (PROOF) for (const v of VARIANTS.slice(1)) await fs.writeFile(path.join(OUT, v.file), hideEmpty(proofHtml(v)));
await fs.writeFile(path.join(P26, 'frames.json'), JSON.stringify(FRAMES)); // the frame each photo has in the report, for the picker's crop dialog
console.log(`${used26.size} photos of ${YEAR} placed`);
console.log(`Wrote ${path.relative(ROOT, path.join(OUT, 'index.html'))}: ${STATUS.sections.length} sections, ${gaps.filter(g => g.items.length).length} with gaps, ${used.size} photos, ${Object.keys(CARTOONS).length} cartoons`);
console.log(`all-teams: ${ALL.bat.rows.length} batters (${ALL.bat.totals.runs} runs), ${ALL.bowl.rows.length} bowlers, ${ALL.fld.rows.length} fielders`);
