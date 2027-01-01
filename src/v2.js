// VCC Stats v2: club, team, player and match pages with cross links. Hash routes: #/club #/team/<label> #/player/<name-slug>-<pid> #/match/<id> #/records/<card>, filters in the query (?y=2025&team=VCC%201&res=W)
// #/players #/matches #/records. Global controls: season and competitions (scope). Engines: stats.js (season data) and history.json.
const ENTRY_URL = location.href; // the link the visitor came in on, before the router rewrites the hash (visit tracking)
const B = window.VCC2, V = window.VCCStats;
const WAGON_BASE = '../wagon/';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const fmtD = ms => { if (!ms) return '—'; const d = new Date(ms); return `${String(d.getDate()).padStart(2, '0')} ${MON[d.getMonth()]} ${d.getFullYear()}`; };
const fmtDs = ms => { if (!ms) return '—'; const d = new Date(ms); return `${String(d.getDate()).padStart(2, '0')} ${MON[d.getMonth()]}`; };
const nf = (v, dp = 0) => (v == null || !isFinite(v) ? '—' : dp ? v.toFixed(dp) : Math.round(v).toLocaleString('en-GB'));
const pct = (a, b) => (b ? (a / b) * 100 : null);
const initials = n => String(n || '?').split(/\s+/).filter(Boolean).map(w => w[0]).slice(0, 2).join('').toUpperCase();
const enc = encodeURIComponent;

// ---- state ------------------------------------------------------------------------------------
const saved = (() => { try { return JSON.parse(localStorage.getItem('vcc2') || '{}'); } catch { return {}; } })();
// Global match filters (the filter bar): they apply to every stats page.
const FDEF = { result: 'all', venue: 'all', toss: 'all', side: 'v', months: [], opps: [], teams: [] };
const st = { year: saved.year === 0 || (saved.year >= 1932 && saved.year <= B.year) ? saved.year : B.year, scope: saved.scope || 'all', hand: saved.hand || 'R', f: Object.assign({}, FDEF, saved.f || {}) };
// Choices inside the season statistics (top 5/10, milestone thresholds, sort orders), shared by all pages.
const CDEF = { top: 10, mixMin: 100, ms: { runs: 50, pship: 75, catches: 3, wkts: 5, total: 200, econ: 3, sruns: 250, swkts: 15 }, squadCounts: 'no', sorts: {}, limits: {}, side: 'v', names: 'full' };
const cst = Object.assign(JSON.parse(JSON.stringify(CDEF)), saved.c || {});
const ui = {}; // page-local choices (tabs, filters), keyed per page
const save = () => { try { localStorage.setItem('vcc2', JSON.stringify({ year: st.year, scope: st.scope, hand: st.hand, f: st.f, c: { top: cst.top, mixMin: cst.mixMin, ms: cst.ms, squadCounts: cst.squadCounts } })); } catch {} };

// ---- URL: the filters live in the query of the hash, so a copied link shows the same view -------------------------------
// y season · c competitions · team · res result · gr ground · bat VCC batted · by performances by · m months (1-12) · opp opponents
// s section of the page ("On this page"), so a link opens at that section
let secId = null, tocLock = 0; // tocLock: until then, scrolling does not rewrite s
const QMAP = [['res', 'result'], ['gr', 'venue'], ['bat', 'toss'], ['by', 'side']];
function qs() {
  const p = new URLSearchParams();
  if (st.year !== B.year) p.set('y', st.year || 'all');
  if (st.scope !== 'all') p.set('c', st.scope);
  if (st.f.teams.length) p.set('team', st.f.teams.join('~'));
  for (const [q, k] of QMAP) if (st.f[k] !== FDEF[k]) p.set(q, st.f[k]);
  if (st.f.months.length) p.set('m', st.f.months.map(x => +x + 1).join(','));
  if (st.f.opps.length) p.set('opp', st.f.opps.join('~'));
  if (secId) p.set('s', secId);
  const t = p.toString().replace(/\+/g, '%20').replace(/%2C/gi, ','); return t ? '?' + t : '';
}
function readQuery(q) { // the URL wins over what was saved
  const p = new URLSearchParams(q);
  st.year = p.get('y') === 'all' ? 0 : +p.get('y') >= 1932 && +p.get('y') <= B.year ? Math.floor(+p.get('y')) : B.year;
  st.scope = p.get('c') in SCOPE ? p.get('c') : 'all';
  st.f = JSON.parse(JSON.stringify(FDEF));
  for (const [qk, k] of QMAP) if (p.get(qk)) st.f[k] = p.get(qk);
  if (p.get('team')) st.f.teams = p.get('team').split('~').filter(Boolean);
  if (p.get('m')) st.f.months = p.get('m').split(',').map(x => +x - 1).filter(x => x >= 0 && x < 12);
  if (p.get('opp')) st.f.opps = p.get('opp').split('~').filter(Boolean);
}
const hashPath = () => location.hash.replace(/^#\/?/, '').split('?')[0];
const syncUrl = () => { const h = '#/' + hashPath() + qs(); if (location.hash !== h) history.replaceState(null, '', h); };
const slug = n => String(n || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
function nameOf(pid) {
  for (const y of Object.keys(SEAS).sort().reverse()) { const n = SEAS[y].fullName(pid); if (n && n !== 'Unknown') return n; }
  const h = typeof hist === 'function' ? hist() : null, i = h && h.pIdx.get(pid); return i != null ? h.players[i][1] : '';
}
// One page per player. Players without a Matchcentre number have a key (VCC-1407): #/player/<name>~<key>
const pBase = pid => { const num = typeof pid === 'number', i = num || !H ? -1 : H.pIdx.get(pid), n = slug(num ? nameOf(pid) : i >= 0 ? H.players[i][1] : ''); return `#/player/${n}${num ? (n ? '-' : '') : '~'}${num ? pid : enc(pid)}`; };
const pH = pid => pBase(pid) + qs();
const pAll = pid => { const y = st.year; st.year = 0; const u = pH(pid); st.year = y; return u; }; // the whole career, other filters kept

// ---- seasons --------------------------------------------------------------------------------------
// st.year 0 = all seasons: every season file merged into one (team ids get the year in front, they repeat between seasons).
const SEAS = {}, RAW = {};
const prep = (d, y) => { if (y === B.year) { try { V.applyFixes(d, B.fixes || []); } catch {} } d.teams.forEach(t => Object.assign(t, V.canonTeam(t))); return V.prepare(d); };
RAW[B.year] = $('#d-season').textContent;
SEAS[B.year] = prep(JSON.parse(RAW[B.year]), B.year);
async function rawSeason(y) {
  if (RAW[y]) return RAW[y];
  const r = await fetch(`data/season-${y}.json`); if (!r.ok) throw new Error('season ' + y);
  return (RAW[y] = await r.text());
}
async function season(y) {
  if (SEAS[y]) return SEAS[y];
  if (y === 0) {
    const all = { season: 0, teams: [], matches: [], players: {}, standings: [] };
    for (const yy of B.years) {
      const d = JSON.parse(await rawSeason(yy));
      if (yy === B.year) { try { V.applyFixes(d, B.fixes || []); } catch {} }
      for (const t of d.teams) { Object.assign(t, V.canonTeam(t)); t.id = `${yy}-${t.id}`; all.teams.push(t); }
      for (const m of d.matches) { m.team = `${yy}-${m.team}`; all.matches.push(m); }
      Object.assign(all.players, d.players);
    }
    const have = new Set(all.teams.map(t => t.label)); all.teams.push(...oldTeams(0).filter(t => !have.has(t.label))); // teams from before the scorecards
    return (SEAS[0] = V.prepare(all));
  }
  if (oldY(y)) return (SEAS[y] = V.prepare({ season: y, teams: oldTeams(y), matches: [], players: {}, standings: [] })); // totals only: see 'seasons before the scorecards'
  if (!B.years.includes(y)) return null;
  SEAS[y] = prep(JSON.parse(await rawSeason(y)), y); noteClubs(SEAS[y]); return SEAS[y];
}
const yT = () => (st.year ? String(st.year) : `${hist() ? H.years[0] : B.years[0]}–${B.year}`); // title text
const yS = () => (st.year ? String(st.year) : `${B.years[0]}–${B.year}`); // the same for what needs scorecards
const yK = () => st.year || 'all'; // wagon-agg key
const yOk = y => !st.year || y === st.year;
const trySeason = y => (y && !B.years.includes(y) ? Promise.resolve(null) : season(y).catch(() => null)); // seasons with scorecards only
// Club logos (ResultsVault): the opponent's entity id from the match, else a lettered logo from the name.
const CLUBID = new Map();
const noteClubs = S => { for (const m of S.data.matches) if (m.clubs && m.clubs[1] && m.oppClub) CLUBID.set(m.oppClub.toLowerCase(), m.clubs[1]); };
const clubLogo = (name, size = 18) => { if (!name) return ''; const id = CLUBID.get(String(name).toLowerCase()) || CLUBID.get(String(name).replace(/\s+\d+$/, '').toLowerCase()); return `<img class="clogo" loading="lazy" width="${size}" height="${size}" alt="" src="https://api.resultsvault.co.uk/logo.ashx?txt=${enc(name)}&width=60&mode=2${id ? `&entityid=${id}` : ''}">`; };
noteClubs(SEAS[B.year]);
const oppCell = m => `<span class="opp">${clubLogo(m.oppClub)}${esc(m.opp)}</span>`;

// Competitions: the Jaarverslag scope = senior men and women, no T20, no pre-season or friendlies.
const SCOPE = {
  all: () => true,
  jv: t => (t.group === 'Senior' || t.group === 'Women') && !/T20|Pre-season|Friendl/i.test(t.grade),
  senior: t => t.group === 'Senior',
  women: t => t.group === 'Women',
  youth: t => t.group === 'Youth',
};
const SCOPE_LABEL = { all: 'All competitions', jv: 'Jaarverslag scope', senior: 'Senior men', women: 'Women', youth: 'Youth' };
const inScope = t => SCOPE[st.scope](t);
const inSel = t => inScope(t) && (!st.f.teams.length || st.f.teams.includes(t.label)); // competitions + the team filter
const F = (S, extra = {}) => { const o = Object.assign({
  teams: new Set(S.data.teams.filter(t => extra.teamOk ? extra.teamOk(t) : inSel(t)).map(t => t.id)),
  result: st.f.result, venue: st.f.venue, toss: st.f.toss, side: st.f.side,
  months: st.f.months.length ? new Set(st.f.months.map(Number)) : null, opponents: st.f.opps.length ? new Set(st.f.opps) : null, player: null,
}, extra); if (o.teams && !o.teams.size) o.teams.add('-'); return o; }; // no team left = no matches (the engine reads an empty set as all teams)
const fActive = () => JSON.stringify(st.f) !== JSON.stringify(FDEF);
// The classic season statistics (src/v2-classic.js) for one selection. extra: teamOk, player, noByTeam, skipTiles.
function clUse(S, extra = {}) {
  const f = F(S, extra);
  CL.use(S, Object.assign(cst, { side: st.f.side, player: extra.player || null, noByTeam: !!extra.noByTeam, skipTiles: extra.skipTiles || null }), [...f.teams], () => F(S, extra));
}
const clSec = (id, title, html) => (html ? `<section class="sec cl" id="${id}" data-toc="${esc(title)}">${html}</section>` : '');
const apply = (S, extra) => V.apply(S, F(S, extra));
const teamLabels = (S, ok = inSel) => {
  const m = new Map();
  for (const t of S.data.teams) if (ok(t)) { const e = m.get(t.label) || { label: t.label, group: t.group, sort: t.sort ?? 99, grades: [] }; e.grades.push(t); e.sort = Math.min(e.sort, t.sort ?? 99); m.set(t.label, e); }
  const G = { Senior: 0, Women: 1, Youth: 2 };
  return [...m.values()].sort((a, b) => (G[a.group] ?? 3) - (G[b.group] ?? 3) || a.sort - b.sort || a.label.localeCompare(b.label, 'nl', { numeric: true }));
};

// ---- history (every match since 2020 + season totals before) -------------------------------------
let H = null;
function hist() {
  if (H) return H;
  const el = $('#d-history'); if (!el || !el.textContent.trim()) return null;
  H = JSON.parse(el.textContent);
  // 'VCC Women (rest ≤2000)' = figures through 2000 without a known season: the women's team, year 2000.5 (like 2004.5 for the men)
  H.teams.forEach((t, i) => { const m = /^(.*) \(rest ≤(\d{4})\)$/.exec(t), to = m ? H.teams.indexOf(m[1]) : -1; if (to >= 0) H.matches.forEach(x => { if (x[2] === i) { x[2] = to; x[6] = +m[2] + 0.5; } }); });
  H.byP = new Map(); H.rows.forEach(r => { const a = H.byP.get(r[1]); a ? a.push(r) : H.byP.set(r[1], [r]); });
  H.pIdx = new Map(H.players.map((p, i) => [p[0], i]));
  H.years = [...new Set(H.matches.map(m => m[6]))].filter(y => !(y % 1)).sort((a, b) => a - b); // x.5 = figures without a known season: in career totals, never shown as a season
  return H;
}
// history match: [id, date, teamIdx, group(0 senior,1 women,2 youth,3 other), flags(1 T20, 2 pre-season, 4 season total), result, year]
const HSC = { all: () => true, jv: m => m[3] < 2 && !(m[4] & 3), senior: m => m[3] === 0, women: m => m[3] === 1, youth: m => m[3] === 2 };
const hY = y => String(Math.floor(y));
const NOTEAM = 'Team unknown'; // season known for all teams together only (1965-1979)
// a season with match data and manual season totals (2020: VCC 1 from the Matchcentre, the other teams manual): count + a marker
const hPart = (old, m, v) => (old ? (m ? `${v}<sup class="sub" data-tip="Matchcentre matches only: other teams' season only as manual totals">+</sup>` : '—') : v);
function hAgg(rows, ok) {
  const t = { m: 0, old: 0, nr: 0, nw: 0, i: 0, no: 0, runs: 0, rb: 0, balls: 0, hs: -1, hsno: 0, f50: 0, f100: 0, f4: 0, f6: 0, w4: 0, w5: 0, w: 0, bruns: 0, bballs: 0, bw: 0, br: 0, ct: 0, st: 0, ro: 0 };
  for (const r of rows) {
    const m = H.matches[r[0]]; if (!ok(m)) continue;
    const old = m[4] & 4; old ? t.old++ : t.m++;
    t.i += r[2]; t.no += r[3]; t.runs += r[4]; t.balls += r[5]; if (old && !r[2]) t.nr += r[4]; if (old && !r[9]) t.nw += r[8]; if (!old) t.rb += r[4]; // nr, nw = totals printed without innings or runs conceded: not in the averages
    if ((r[2] || r[6]) && (r[6] > t.hs || (r[6] === t.hs && r[7]))) { t.hs = r[6]; t.hsno = r[7]; }
    if (!old) { if (r[6] >= 100) t.f100++; else if (r[6] >= 50) t.f50++; if (r[11] > t.bw || (r[11] === t.bw && r[11] > 0 && r[12] < t.br)) { t.bw = r[11]; t.br = r[12]; } }
    t.w += r[8]; t.bruns += r[9]; t.bballs += r[10]; t.ct += r[13]; t.st += r[14]; t.ro += r[15]; t.f4 += r[16]; t.f6 += r[17]; if (!old) { if (r[8] >= 5) t.w5++; else if (r[8] === 4) t.w4++; }
  }
  t.avg = t.i - t.no > 0 ? (t.runs - t.nr) / (t.i - t.no) : null; t.sr = t.balls ? t.rb / t.balls * 100 : null;
  t.bavg = t.w > t.nw ? t.bruns / (t.w - t.nw) : null; t.econ = t.bballs ? t.bruns / (t.bballs / 6) : null;
  return t;
}
function hGroup(ok) { // per season totals for a set of matches (club or team)
  const per = new Map();
  for (const r of H.rows) {
    const m = H.matches[r[0]]; if (m[6] % 1 || !ok(m)) continue;
    let e = per.get(m[6]); if (!e) per.set(m[6], e = { y: m[6], ms: new Set(), w: 0, l: 0, old: false, runs: 0, wk: 0, ct: 0, f50: 0, f100: 0, pl: new Map() });
    if (m[4] & 4) e.old = true; else if (!e.ms.has(r[0])) { e.ms.add(r[0]); if (m[5] === 'W') e.w++; else if (m[5] === 'L') e.l++; }
    e.runs += r[4]; e.wk += r[8]; e.ct += r[13] + r[14]; if (!(m[4] & 4)) { if (r[6] >= 100) e.f100++; else if (r[6] >= 50) e.f50++; }
    const p = e.pl.get(r[1]) || [0, 0]; p[0] += r[4]; p[1] += r[8]; e.pl.set(r[1], p);
  }
  for (const e of per.values()) {
    e.m = e.ms.size; let tb = null, tw = null;
    for (const [p, v] of e.pl) { if (!tb || v[0] > tb[1]) tb = [p, v[0]]; if (!tw || v[1] > tw[1]) tw = [p, v[1]]; }
    e.topBat = tb && tb[1] ? tb : null; e.topBowl = tw && tw[1] ? tw : null;
  }
  return [...per.values()].sort((a, b) => b.y - a.y);
}
const hHref = pi => pH(H.players[pi][0]);
const hName = pi => { const u = hHref(pi), n = esc(H.players[pi][1]); return u ? `<a href="${u}">${n}</a>` : n; };

// ---- seasons before the scorecards ----------------------------------------------------------------
// The Matchcentre has scorecards since B.years[0] (2020, not every team). Before that, and for the other teams of that year, there are
// season totals per player (history.json). Without match filters every page counts those too, so 'All seasons' is the whole club history.
const oldY = y => y > 0 && y < B.years[0];
const mixY = () => !st.year || st.year <= B.years[0]; // the chosen period has season totals
const mFilt = () => ['result', 'venue', 'toss', 'side'].some(k => st.f[k] !== FDEF[k]) || st.f.months.length > 0 || st.f.opps.length > 0; // filters that need scorecards
const GAPS = { 1932: 'the yearbook has no figures per player', 1933: 'the yearbook is missing', 1945: 'no figures per player found', 1962: 'the yearbook is missing', 1963: 'no figures per player found' };
const GAPT = { 1952: 'VCC 1', 1955: 'VCC 2', 1972: 'VCC 3', 1979: 'VCC 1 and VCC 2' };
function oldTeams(y) { // the teams of a season (0 = ever) as team objects
  const h = hist(), out = new Map(); if (!h) return [];
  for (const m of h.matches) if ((m[4] & 4) && (!y || m[6] === y)) { const l = h.teams[m[2]]; if (l !== NOTEAM && !out.has(l)) out.set(l, { id: 'h-' + l, label: l, teamName: l, group: ['Senior', 'Women', 'Youth', 'Other'][m[3]], sort: 99, grade: y ? klOf(m) : '', gradeId: null }); }
  return [...out.values()];
}
const hOk = (label = null) => { const sc = HSC[st.scope]; return m => sc(m) && (!st.year || m[6] === st.year) && (label ? H.teams[m[2]] === label : !st.f.teams.length || st.f.teams.includes(H.teams[m[2]])); };
function totAgg(ok) { // every player's figures in a set of matches and season totals
  const per = new Map(), ys = new Set(), T = { runs: 0, w: 0, ct: 0, st: 0 };
  for (const r of H.rows) { const m = H.matches[r[0]]; if (!ok(m)) continue; per.has(r[1]) ? per.get(r[1]).push(r) : per.set(r[1], [r]); if (Number.isInteger(m[6])) ys.add(m[6]); T.runs += r[4]; T.w += r[8]; T.ct += r[13]; T.st += r[14]; }
  T.ys = ys; T.per = [...per].map(([pi, rows]) => {
    const tm = new Map(), y = new Set(); for (const r of rows) { const m = H.matches[r[0]]; tm.set(m[2], (tm.get(m[2]) || 0) + (m[4] & 4 ? 10 : 1)); if (Number.isInteger(m[6])) y.add(m[6]); }
    return { pi, t: hAgg(rows, () => true), team: H.teams[[...tm].sort((a, b) => b[1] - a[1])[0][0]], ys: [...y].sort((a, b) => a - b) };
  });
  return T;
}
const span = ys => (!ys.length ? 'season unknown' : ys[0] === ys[ys.length - 1] ? String(ys[0]) : `${ys[0]}–${ys[ys.length - 1]}`);
const maxBy = (L, v) => L.reduce((a, e) => (v(e) > (a ? v(a) : 0) ? e : a), null);
// The club or one team in a period with season totals: tiles and sections.
function totView(label) {
  const T = totAgg(hOk(label)), L = T.per, hs = maxBy(L, e => e.t.hs + e.t.hsno / 2), ys = [...T.ys].sort((a, b) => a - b);
  const top = (v, sub) => CL.hbars(L.filter(e => v(e.t) > 0).sort((a, b) => v(b.t) - v(a.t)).slice(0, 15).map(e => ({ label: H.players[e.pi][1], labelHtml: hName(e.pi), value: v(e.t), valueText: `${nf(v(e.t))}${sub(e.t)}` })));
  const av = (x, l) => (x == null ? '' : ` · ${l} ${nf(x, 1)}`);
  const labels = label ? [] : [...new Set(H.matches.filter(hOk()).map(m => m[2]))].map(i => { const l = H.teams[i], A = totAgg(m => m[2] === i && hOk()(m)), yy = [...A.ys].sort((a, b) => a - b), m0 = H.matches.find(m => m[2] === i && hOk()(m)), b = maxBy(A.per, e => e.t.runs), w = maxBy(A.per, e => e.t.w); return { l, g: m0[3], A, yy, b, w, kl: st.year ? klTag(m0) : '' }; }).sort((a, b) => a.g - b.g || a.l.localeCompare(b.l, 'nl', { numeric: true }));
  const who = (e, k) => (e && e.t[k] ? `${hName(e.pi)} <span class="sub">${nf(e.t[k])}</span>` : '—');
  const P = L.slice().sort((a, b) => b.t.runs - a.t.runs || b.t.w - a.t.w);
  const note = st.year ? (GAPT[st.year] && (!label || GAPT[st.year].includes(label)) ? `The figures of ${GAPT[st.year]} are missing for ${st.year}. ` : '') + (!label && labels.some(x => x.l === NOTEAM) ? `For some players the yearbook of ${st.year} gives one total for all teams together: they are under '${NOTEAM}'. ` : '') : '';
  return { T, none: !L.length,
    kpis: [st.year ? kpi(label ? 'Class' : 'Teams', label ? (klTag(H.matches.find(hOk(label)) || [0, 0, 0, 0, 0, 0, 0]) || '—') : labels.filter(x => x.l !== NOTEAM).length) : kpi('Seasons', ys.length, `${span(ys)}`), kpi('Players', nf(L.length)), kpi('Runs', nf(T.runs), 'by batters, without extras'), kpi('Wickets', nf(T.w), 'by bowlers'), kpi('Catches', nf(T.ct), `${nf(T.st)} stumpings`), kpi('Highest score', hs && hs.t.hs > 0 ? hs.t.hs + (hs.t.hsno ? '*' : '') : '—', hs && hs.t.hs > 0 ? hName(hs.pi) : '')].join(''),
    html: `<p class="sub" style="margin:0 0 var(--gap)">${note}${st.year ? `For ${st.year} there are season totals per player${st.year === B.years[0] ? ' for most teams, and scorecards for some' : ', no scorecards'}.` : `All figures since ${H.years[0]}: season totals per player before ${B.years[0]}, every match after that.`}</p>`
      + (labels.length ? sec('all-teams', st.year ? 'Teams' : 'Teams of all time', `<div class="grid">${card('', table(['Team', st.year ? 'Class' : 'Seasons', 'Players:n', 'Runs:n', 'Wkts:n', 'Ct:n', 'Top scorer', 'Top wicket-taker'], labels.map(x => ({ ...(x.l === NOTEAM ? {} : { href: `#/team/${enc(x.l)}${qs()}`, cls: 'link' }), cells: [x.l === NOTEAM ? NOTEAM : `<a href="#/team/${enc(x.l)}${qs()}">${esc(x.l)}</a>`, st.year ? (x.kl || '—') : `${span(x.yy)} <span class="sub">(${x.yy.length})</span>`, nf(x.A.per.length), nf(x.A.runs), nf(x.A.w), nf(x.A.ct), who(x.b, 'runs'), who(x.w, 'w')] })), 12), 12)}</div>`) : '')
      + sec('all-leaders', st.year ? 'Leaders' : 'All-time leaders', `<div class="grid">${card('Most runs', top(t => t.runs, t => av(t.avg, 'avg')), 4, 'top 15')}${card('Most wickets', top(t => t.w, t => av(t.bavg, 'avg')), 4, 'top 15')}${card('Most catches & stumpings', top(t => t.ct + t.st, t => (t.st ? ` · ${t.st} st` : '')), 4, 'top 15')}</div>`)
      + sec('all-players', 'Every player', card('', table(['Player', ...(st.year ? [] : ['Years']), ...(label ? [] : ['Team']), 'Inn:n', 'NO:n', 'Runs:n', 'HS:n', 'Avg:n', 'Overs:n', 'Wkts:n', 'Avg:n', 'Ct:n', 'St:n'], P.map(e => ({ cells: [hName(e.pi), ...(st.year ? [] : [span(e.ys)]), ...(label ? [] : [`<span class="sub">${esc(e.team)}</span>`]), nf(e.t.i), nf(e.t.no), `<b>${nf(e.t.runs)}</b>`, e.t.hs > 0 ? e.t.hs + (e.t.hsno ? '*' : '') : '—', nf(e.t.avg, 1), ovs(e.t.bballs) || '—', `<b>${nf(e.t.w)}</b>`, nf(e.t.bavg, 1), nf(e.t.ct), nf(e.t.st)] })), 15))) };
}
const cardsFrom = n => (n ? `<h2 class="sgap">With scorecards · ${yS()} <span class="sub">${nf(n)} matches</span></h2>` : '');
const noFig = what => (GAPS[st.year] ? `No figures for ${st.year}: ${GAPS[st.year]}.` : what);
// matches, standings and travel need scorecards
const needCards = (crumbs, extra = '') => ({ crumbs, title: `${crumbs} ${st.year}`, fb: {}, n: 0, cards: true, html: card('', empty(`${noFig(`No matches are kept for ${st.year}: before ${B.years[0]} there are only season totals per player.`)}${GAPS[st.year] ? '' : ` See <a href="#/club${qs()}">the club</a> or <a href="#/players${qs()}">the players</a> in ${st.year}.`}`)) + extra });

// ---- small building blocks ----------------------------------------------------------------------
const pLink = (S, pid) => `<a href="${pH(pid)}">${esc(S.fullName(pid))}</a>`;
const tLink = label => `<a href="#/team/${enc(label)}">${esc(label)}</a>`;
const mLink = (m, txt) => `<a href="#/match/${m.id}">${txt}</a>`;
const resBadge = (m, small) => `<span class="res ${esc(m.result || 'N')}" data-tip="${esc(m.score || m.leader || '')}">${esc(m.result || '–')}</span>`;
const kpi = (label, value, d = '', tip = '') => `<div class="kpi"${tip ? ` data-tip="${esc(tip)}"` : ''}><div class="l">${label}</div><div class="v">${value}</div><div class="d">${d || '&nbsp;'}</div></div>`;
// delta vs a baseline: green = better. lower: lower is better. Base under 5 shows 'was n' in grey.
function delta(cur, prev, { lower = false, dp = 0, unit = '', word = 'vs last season' } = {}) {
  if (prev == null || cur == null || !isFinite(prev) || !isFinite(cur)) return '';
  if (!unit && Math.abs(prev) < 5 && !dp) return `<span class="flat">was ${nf(prev, dp)}</span> ${word}`;
  const d = cur - prev; if (Math.abs(d) < (dp ? 0.5 * 10 ** -dp : 0.5)) return `<span class="flat">=</span> ${word}`;
  const good = lower ? d < 0 : d > 0;
  return `<span class="${good ? 'up' : 'down'}">${d > 0 ? '▲' : '▼'} ${nf(Math.abs(d), dp)}${unit}</span> ${word}`;
}
const sec = (id, title, body, aside = '') => `<section class="sec" id="${id}" data-toc="${esc(title)}"><div class="sec-h">${esc(title)}${aside ? `<span style="font:500 12px var(--font);text-transform:none;letter-spacing:0;color:var(--faint)">${aside}</span>` : ''}</div>${body}</section>`;
const card = (title, body, span = 12, aside = '') => `<div class="c w${span}">${title ? `<h2><span>${title}</span>${aside ? `<span class="aside">${aside}</span>` : ''}</h2>` : ''}${body}</div>`;
const empty = txt => `<div class="empty">${txt}</div>`;
// Table with the first n rows visible and "Show all (N)" expanding in place. head: 'Runs:n' = numeric column.
function table(head, rows, n = 8, cls = '') {
  const th = head.map(h => { const [l, k] = String(h).split(':'); return `<th class="${k === 'n' ? 'n' : ''}">${l}</th>`; }).join('');
  const isN = head.map(h => String(h).endsWith(':n'));
  const tr = r => { const cells = Array.isArray(r) ? r : r.cells; return `<tr${r.cls ? ` class="${r.cls}"` : ''}${r.href ? ` data-href="${r.href}"` : ''}>${cells.map((c, i) => `<td class="${isN[i] ? 'n' : ''}">${c}</td>`).join('')}</tr>`; };
  if (!rows.length) return empty('Nothing here.');
  const a = rows.slice(0, n), b = rows.slice(n);
  return `<div class="more"><div class="tw"><table class="t ${cls}"><thead><tr>${th}</tr></thead><tbody>${a.map(tr).join('')}</tbody>${b.length ? `<tbody class="more-rest">${b.map(tr).join('')}</tbody>` : ''}</table></div>${b.length ? `<button class="btn more-btn" data-more>Show all (${rows.length})</button>` : ''}</div>`;
}
function list(items, n = 5) {
  if (!items.length) return empty('Nothing here.');
  const a = items.slice(0, n), b = items.slice(n);
  return `<div class="more">${a.join('')}${b.length ? `<div class="more-rest blk">${b.join('')}</div><button class="btn more-btn" data-more>Show all (${items.length})</button>` : ''}</div>`;
}
function grid(items, n = 8) {
  if (!items.length) return empty('No matches with shot data.');
  const a = items.slice(0, n), b = items.slice(n);
  return `<div class="more"><div class="wheels">${a.join('')}${b.length ? `<div class="more-rest grd">${b.join('')}</div>` : ''}</div>${b.length ? `<button class="btn more-btn" data-more>Show all (${items.length})</button>` : ''}</div>`;
}
const chips = (key, opts, cur) => `<div class="chips">${opts.map(([v, l]) => `<button class="chip" data-ui="${key}" data-v="${esc(v)}" aria-pressed="${String(cur) === String(v)}">${l}</button>`).join('')}</div>`;
const leaderRow = (i, S, pid, val, sub = '') => `<div class="lr"><span class="rk">${i + 1}</span><span class="av">${esc(initials(S.fullName(pid)))}</span><span class="grow">${pLink(S, pid)}${sub ? ` <span class="sub" style="font-size:12px">${sub}</span>` : ''}</span><span class="val">${val}</span></div>`;

// Season bars: one bar per season, the chosen season lit, the rest pale. data: [{y, v, tip}]
function seasonBars(data, sel, { h = 130, fmt = v => nf(v) } = {}) {
  if (!data.length) return empty('No data.');
  const W = 640, pad = 18, n = data.length, bw = (W - 2) / n, mx = Math.max(1, ...data.map(d => d.v || 0));
  const bars = data.map((d, i) => {
    const bh = (d.v || 0) / mx * (h - pad - 14), x = 1 + i * bw, on = d.y === sel;
    const lab = n <= 12 || i % 2 === (n - 1) % 2 ? `<text x="${x + bw / 2}" y="${h - 3}" text-anchor="middle" font-size="10.5" fill="${on ? '#003366' : '#8a96a8'}" font-weight="${on ? 700 : 500}">${d.y === 2004.5 ? '≤04' : "'" + String(d.y).slice(2)}</text>` : '';
    return `<g data-tip="${esc(`${hY(d.y)}: ${d.tip || fmt(d.v)}`)}"><rect x="${x + bw * .15}" y="${h - pad - bh}" width="${bw * .7}" height="${Math.max(bh, d.v ? 1.5 : 0)}" rx="3" fill="${on ? '#003366' : '#c9d8ea'}"/>${on ? `<text x="${x + bw / 2}" y="${h - pad - bh - 4}" text-anchor="middle" font-size="11" font-weight="700" fill="#003366">${fmt(d.v)}</text>` : ''}<rect x="${x}" y="0" width="${bw}" height="${h}" fill="transparent"/>${lab}</g>`;
  }).join('');
  return `<svg viewBox="0 0 ${W} ${h}" style="width:100%;height:auto;display:block" role="img">${bars}</svg>`;
}

// ---- more chart types: donut (shares), scatter (two measures per player), heatmap (team x month), race (cumulative lines) ----
function donut(parts, { center = '' } = {}) {
  const tot = parts.reduce((a, p) => a + p.value, 0); if (!tot) return empty('No data.');
  const R = 48, C = 2 * Math.PI * R; let off = 0;
  const segs = parts.map(p => { const len = p.value / tot * C; const el = `<circle cx="70" cy="70" r="${R}" fill="none" style="stroke:var(--${p.cls})" stroke-width="22" stroke-dasharray="${Math.max(0.5, len - 1.5).toFixed(2)} ${C.toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}" transform="rotate(-90 70 70)" data-tip="${esc(`${p.label}: ${p.value} (${Math.round(p.value / tot * 100)}%)`)}"/>`; off += len; return el; }).join('');
  return `<div class="donut"><svg viewBox="0 0 140 140" width="140" height="140" role="img">${segs}<text x="70" y="72" text-anchor="middle" class="dn-v">${tot}</text><text x="70" y="88" text-anchor="middle" class="dn-l">${esc(center)}</text></svg><ul class="legend dn-k">${parts.map(p => `<li><i class="${p.cls}"></i>${esc(p.label)} <b>${p.value}</b> ${Math.round(p.value / tot * 100)}%</li>`).join('')}</ul></div>`;
}
// pts: { x, y, r (size), label, href, tip }. better: corner where the good players sit ('ne' or 'sw').
function scatter(pts, { xl, yl, xf = v => nf(v), yf = v => nf(v), labels = 7, better = 'ne', W = 640, H = 300 } = {}) {
  if (pts.length < 3) return empty('Too few players for this chart.');
  const L = 46, R = 16, T = 14, Bm = 38;
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const px = (x1 - x0) * .07 || 1, py = (y1 - y0) * .1 || 1, xa = Math.max(0, x0 - px), xb = x1 + px, ya = Math.max(0, y0 - py), yb = y1 + py;
  const X = v => L + (v - xa) / (xb - xa) * (W - L - R), Y = v => T + (1 - (v - ya) / (yb - ya)) * (H - T - Bm);
  const tk = (a, b) => [0, 1, 2, 3, 4].map(i => a + (b - a) * i / 4);
  const grid = tk(xa, xb).map(v => `<line class="gl" x1="${X(v)}" x2="${X(v)}" y1="${T}" y2="${H - Bm}"/><text class="ax" x="${X(v)}" y="${H - Bm + 15}" text-anchor="middle">${xf(v)}</text>`).join('') + tk(ya, yb).map(v => `<line class="gl" x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}"/><text class="ax" x="${L - 6}" y="${Y(v) + 4}" text-anchor="end">${yf(v)}</text>`).join('');
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length, my = ys.reduce((a, b) => a + b, 0) / ys.length, rmax = Math.max(...pts.map(p => p.r || 1));
  const means = `<line class="mn" x1="${X(mx)}" x2="${X(mx)}" y1="${T}" y2="${H - Bm}"/><line class="mn" x1="${L}" x2="${W - R}" y1="${Y(my)}" y2="${Y(my)}"/>`;
  const rad = p => 4 + 11 * Math.sqrt((p.r || 1) / rmax);
  const dots = [...pts].sort((a, b) => (b.r || 0) - (a.r || 0)).map(p => `<a href="${p.href}"><circle cx="${X(p.x).toFixed(1)}" cy="${Y(p.y).toFixed(1)}" r="${rad(p).toFixed(1)}" fill="#1f5a96" fill-opacity=".45" stroke="#003366" stroke-width="1" data-tip="${esc(p.tip)}"/></a>`).join('');
  const boxes = [], lab = [...pts].sort((a, b) => (b.r || 0) - (a.r || 0)).slice(0, labels * 2).map(p => { // skip a label that would overlap one already placed
    const right = X(p.x) < W - 110, w = p.label.length * 6.2 + 4, x = X(p.x) + (right ? rad(p) + 3 : -rad(p) - 3 - w), y = Y(p.y) - 8;
    if (boxes.length >= labels || boxes.some(b => x < b[0] + b[2] && b[0] < x + w && y < b[1] + 13 && b[1] < y + 13)) return '';
    boxes.push([x, y, w]); return `<text class="lb" x="${(right ? x : x + w).toFixed(1)}" y="${(Y(p.y) + 4).toFixed(1)}" text-anchor="${right ? 'start' : 'end'}">${esc(p.label)}</text>`; }).join('');
  const corner = better === 'ne' ? `<text class="ax" x="${W - R - 4}" y="${T + 12}" text-anchor="end">better ↗</text>` : `<text class="ax" x="${L + 6}" y="${H - Bm - 6}">↙ better</text>`;
  return `<svg class="sc" viewBox="0 0 ${W} ${H}" role="img">${grid}${means}${dots}${lab}${corner}<text class="ax" x="${(L + W - R) / 2}" y="${H - 4}" text-anchor="middle">${esc(xl)}</text><text class="ax" transform="translate(12 ${(T + H - Bm) / 2}) rotate(-90)" text-anchor="middle">${esc(yl)}</text></svg><p class="sub" style="font-size:12px;margin:4px 0 0">Bubble size = ${esc(pts[0].rl || 'volume')}; dashed lines = the average. Click a bubble for the player.</p>`;
}
// rows: [{ html }], cols: [label], cell(i, j) -> { v (0..1 or null), txt, tip, href } or null
function heat(rows, cols, cell) {
  return `<div class="tw"><table class="hm"><thead><tr><th></th>${cols.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${rows.map((r, i) => `<tr><th>${r.html}</th>${cols.map((c, j) => { const x = cell(i, j); if (!x) return '<td></td>'; const bg = x.v == null ? '#eef1f6' : `rgba(0,51,102,${(0.1 + 0.8 * x.v).toFixed(2)})`; const fg = x.v != null && x.v > 0.5 ? '#fff' : 'var(--ink)'; return `<td style="background:${bg};color:${fg}" data-tip="${esc(x.tip)}">${x.href ? `<a href="${x.href}" style="color:inherit">${x.txt}</a>` : x.txt}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>`;
}
const PAL = ['#003366', '#4f8fd0', '#4CAF50', '#b7861b', '#CC0000', '#8a96a8'];
// series: [{ label, href, pts: [{ t (ms), y }] }] - cumulative lines over the season, names at the line ends
function race(series, { fmt = v => nf(v) } = {}) {
  const all = series.flatMap(s => s.pts); if (!all.length) return empty('No data.');
  const W = 1060, H = 300, L = 44, R = 170, T = 12, Bm = 24;
  const t0 = Math.min(...all.map(p => p.t)), t1 = Math.max(...all.map(p => p.t)), ymax = Math.max(1, ...all.map(p => p.y));
  const X = t => L + (t1 > t0 ? (t - t0) / (t1 - t0) : 0.5) * (W - L - R), Y = v => T + (1 - v / ymax) * (H - T - Bm);
  const months = []; for (let d = new Date(t0); d.getTime() <= t1; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) months.push(new Date(d.getFullYear(), d.getMonth(), 1).getTime());
  const grid = [0, .5, 1].map(f => `<line class="gl" x1="${L}" x2="${W - R}" y1="${Y(ymax * f)}" y2="${Y(ymax * f)}"/><text class="ax" x="${L - 6}" y="${Y(ymax * f) + 4}" text-anchor="end">${fmt(ymax * f)}</text>`).join('') + months.filter(m => m >= t0).map(m => `<text class="ax" x="${X(m)}" y="${H - 6}" text-anchor="middle">${MON[new Date(m).getMonth()]}</text>`).join('');
  const ends = series.map((s, i) => ({ s, i, y: Y(s.pts.length ? s.pts[s.pts.length - 1].y : 0) })).sort((a, b) => a.y - b.y);
  for (let k = 1; k < ends.length; k++) if (ends[k].y - ends[k - 1].y < 14) ends[k].y = ends[k - 1].y + 14;
  const lines = series.map((s, i) => { let d = `M${X(t0).toFixed(1)},${Y(0).toFixed(1)}`, prev = 0; for (const p of s.pts) { d += ` L${X(p.t).toFixed(1)},${Y(prev).toFixed(1)} L${X(p.t).toFixed(1)},${Y(p.y).toFixed(1)}`; prev = p.y; } d += ` L${(W - R).toFixed(1)},${Y(prev).toFixed(1)}`; return `<path d="${d}" fill="none" stroke="${PAL[i % PAL.length]}" stroke-width="${i === 0 ? 2.6 : 1.8}" stroke-linejoin="round"/>${s.pts.map(p => `<circle cx="${X(p.t).toFixed(1)}" cy="${Y(p.y).toFixed(1)}" r="5" fill="transparent" data-tip="${esc(`${s.label}: ${fmt(p.y)}${p.tip ? ' · ' + p.tip : ''}`)}"/>`).join('')}`; }).join('');
  const labs = ends.map(e => `<a href="${e.s.href}"><text x="${W - R + 6}" y="${e.y + 4}" font-size="12" font-weight="600" fill="${PAL[e.i % PAL.length]}">${esc(e.s.label)} ${fmt(e.s.pts.length ? e.s.pts[e.s.pts.length - 1].y : 0)}</text></a>`).join('');
  return `<svg class="sc" viewBox="0 0 ${W} ${H}" role="img">${grid}${lines}${labs}</svg>`;
}
// Charts about the players of a selection: avg v strike rate, economy v average, and the season race.
function playerCharts(S, r, { minInns = 5, minBalls = 60 } = {}) {
  const bat = V.batting(r.bat, r.apps).filter(b => b.inns >= minInns && b.avg != null && b.sr != null && b.runs > 0);
  const bowl = V.bowling(r.bowl).filter(b => b.balls >= minBalls && b.wkts >= 3 && b.avg != null);
  const sn = pid => S.name(pid);
  const sb = scatter(bat.map(b => ({ x: b.sr, y: b.avg, r: b.runs, rl: 'runs', label: sn(b.pid), href: `${pH(b.pid)}`, tip: `${S.fullName(b.pid)}\n${b.runs} runs · avg ${nf(b.avg, 1)} · SR ${nf(b.sr, 0)}` })), { xl: 'Strike rate (runs per 100 balls)', yl: 'Batting average' });
  const sw = scatter(bowl.map(b => ({ x: b.econ, y: b.avg, r: b.wkts, rl: 'wickets', label: sn(b.pid), href: `${pH(b.pid)}`, tip: `${S.fullName(b.pid)}\n${b.wkts} wkts · avg ${nf(b.avg, 1)} · econ ${nf(b.econ, 2)}` })), { xl: 'Economy (runs per over)', yl: 'Bowling average', xf: v => v.toFixed(1), better: 'sw' });
  const kind = ui.race === 'wkts' ? 'wkts' : 'runs';
  const rows = (kind === 'runs' ? r.bat.map(b => ({ pid: b.pid, t: b.m.date, v: b.runs, tip: `${b.runs}${b.out ? '' : '*'} v ${b.m.opp}` })) : r.bowl.map(b => ({ pid: b.pid, t: b.m.date, v: b.wkts, tip: `${b.wkts}-${b.runs} v ${b.m.opp}` })));
  const tot = new Map(); rows.forEach(x => tot.set(x.pid, (tot.get(x.pid) || 0) + x.v));
  const top = [...tot].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([pid]) => pid);
  const series = top.map(pid => { let c = 0; return { label: sn(pid), href: `${pH(pid)}`, pts: rows.filter(x => x.pid === pid).sort((a, b) => a.t - b.t).map(x => ({ t: x.t, y: (c += x.v), tip: x.tip })) }; });
  return `<div class="grid">${card('Average v strike rate', sb, 6, `batters with ${minInns}+ innings`)}${card('Economy v average', sw, 6, `bowlers with ${minBalls / 6}+ overs, 3+ wickets`)}${card('The season race', `<div style="margin-bottom:8px">${chips('race', [['runs', 'Runs'], ['wkts', 'Wickets']], kind)}</div>${race(series)}`, 12, 'top 5, cumulative')}</div>`;
}

// ---- wagon wheels -------------------------------------------------------------------------------
const WIDX = B.wagon || [];
const WGC = {};
async function loadWagon(id) {
  if (WGC[id]) return WGC[id];
  const r = await fetch(`${WAGON_BASE}${id}.json`); if (!r.ok) throw new Error('wagon ' + id);
  return (WGC[id] = await r.json());
}
let AGG = null;
const loadAgg = async () => AGG || (AGG = await fetch('wagon-agg.json').then(r => (r.ok ? r.json() : {})).catch(() => ({})));
const wwName = pid => { for (const y of Object.keys(SEAS)) { const n = SEAS[y].fullName(pid); if (n !== 'Unknown') return n; } for (const m of WIDX) { const p = m.players.find(x => x[0] === pid); if (p) return p[1]; } return 'Unknown'; };
// lines: [[angle, length, runs]]
function wheelSvg(lines, size = 0) {
  const S = 400, C = 200, R = 172, half = 26, O = [C, C - half], rad = a => a * Math.PI / 180, at = (a, r) => [C + r * Math.sin(rad(a)), C - r * Math.cos(rad(a))];
  const col = r => r >= 5 ? '#c0392b' : r === 4 ? '#2e8b57' : '#1f5a96';
  const ls = lines.filter(l => l[2] > 0).sort((a, b) => a[2] - b[2]), n = ls.length, base = Math.max(.09, Math.min(.85, 14 / Math.sqrt(Math.max(1, n)))), small = size && size < 200;
  const body = ls.map(([a, l, r]) => { const len = r >= 5 ? R + 14 : r === 4 ? R : Math.min(l, 60) / 60 * R, [x, y] = at(a, len); return `<path d="M${O[0]} ${O[1]}L${x.toFixed(0)} ${y.toFixed(0)}" stroke="${col(r)}" stroke-width="${r >= 4 ? (small ? 3 : 2) : (small ? 2.4 : 1.3)}" stroke-linecap="round" opacity="${(r >= 4 ? Math.min(.9, base * 1.8) : base).toFixed(2)}"/>`; }).join('');
  return `<svg viewBox="0 0 ${S} ${S}" ${size ? `width="${size}" height="${size}"` : 'style="width:100%;height:auto;max-width:420px;display:block;margin:0 auto"'} role="img" aria-label="Wagon wheel"><circle cx="${C}" cy="${C}" r="${R}" fill="#e9f3e7" stroke="#86ab86" stroke-width="${small ? 5 : 3}"/><circle cx="${C}" cy="${C}" r="${R * .5}" fill="none" stroke="#86ab86" stroke-width="${small ? 3 : 1.5}" stroke-dasharray="5 6" opacity=".7"/><rect x="${C - 11}" y="${C - half - 4}" width="22" height="${half * 2 + 8}" rx="3" fill="#d9c9a3" stroke="#b9a77a"/><g fill="none">${body}</g></svg>`;
}
// Shots and percentages stay where they were hit; left- or right-handed only changes which side is called off and leg.
function aggZones(Z) { // runs per 45° zone
  const S = 400, C = 200, R = 172, rad = a => a * Math.PI / 180, pt = (a, r) => [C + r * Math.sin(rad(a)), C - r * Math.cos(rad(a))];
  const mx = Math.max(1, ...Z), tot = Z.reduce((t, v) => t + v, 0), mix = f => { const a = [236, 241, 247], c = [0, 51, 102]; return `rgb(${a.map((v, i) => Math.round(v + (c[i] - v) * f)).join(',')})`; };
  const body = Z.map((v, i) => {
    const [x0, y0] = pt(i * 45, R), [x1, y1] = pt(i * 45 + 45, R), f = v / mx, [lx, ly] = pt(i * 45 + 22.5, R * .64);
    return `<path d="M${C} ${C}L${x0.toFixed(1)} ${y0.toFixed(1)}A${R} ${R} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)}Z" fill="${mix(f)}" stroke="#fff" stroke-width="3" data-tip="${v} runs${tot ? ` · ${Math.round(v / tot * 100)}%` : ''}"/><text pointer-events="none" x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="middle" dominant-baseline="middle" font-size="26" font-weight="700" font-family="Montserrat,Arial" fill="${f > .55 ? '#fff' : '#33415a'}">${tot && v ? Math.round(v / tot * 100) + '%' : ''}</text>`;
  }).join('');
  return `<svg viewBox="0 0 ${S} ${S}" style="width:100%;height:auto;max-width:420px;display:block;margin:0 auto" role="img" aria-label="Runs per scoring zone">${body}</svg>`;
}
const handBar = () => `<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:8px"><div class="legend"><span><i style="background:#1f5a96"></i>1-3</span><span><i style="background:#2e8b57"></i>Four</span><span><i style="background:#c0392b"></i>Six</span></div>${chips('hand', [['R', 'Right-handed'], ['L', 'Left-handed']], st.hand)}</div>`;
const sides = () => { const l = st.hand === 'L' ? 'Leg side' : 'Off side', r = st.hand === 'L' ? 'Off side' : 'Leg side'; return `<div style="display:flex;justify-content:space-between;font:700 11px var(--head);letter-spacing:.08em;text-transform:uppercase;color:var(--faint);margin-bottom:4px"><span>← ${l}</span><span>${r} →</span></div>`; };
function wagonPanel(lines, z, stats) {
  return `${handBar()}<div class="split"><div>${sides()}${wheelSvg(lines)}</div><div>${sides()}${aggZones(z)}</div></div><div class="kpis" style="margin:12px 0 0;grid-template-columns:repeat(4,minmax(0,1fr))">${stats.map(([l, v]) => `<div class="kpi" style="padding:10px 12px"><div class="l">${l}</div><div class="v" style="font-size:20px">${v}</div></div>`).join('')}</div>`;
}
// thumbnail: placeholder filled when it scrolls into view (hidden "show all" rows load when shown)
const thumb = (mid, pid, caption, href) => {
  const inner = `<div class="wsvg" style="width:100%;aspect-ratio:1;display:grid;place-items:center;color:var(--faint);font-size:12px">·</div><small>${caption}</small>`;
  return href ? `<a class="wh" href="${href}" data-wthumb="${mid}" data-wp="${pid || ''}">${inner}</a>` : `<button class="wh" type="button" data-ww="${pid}" data-wm="${mid}" data-wthumb="${mid}" data-wp="${pid}">${inner}</button>`;
};
const linesOf = (W, pid) => W.balls.filter(b => b.a != null && b.r > 0 && (!pid || b.p === pid)).map(b => [b.a, b.l, b.r]);
let thumbObs = null;
function wireThumbs() {
  if (thumbObs) thumbObs.disconnect();
  thumbObs = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return; const el = e.target; thumbObs.unobserve(el);
    loadWagon(el.dataset.wthumb).then(W => { el.querySelector('.wsvg').innerHTML = wheelSvg(linesOf(W, +el.dataset.wp || 0), 150).replace('width="150" height="150"', 'style="width:100%;height:auto"'); }).catch(() => { el.querySelector('.wsvg').textContent = 'Not available offline'; });
  }), { rootMargin: '200px' });
  document.querySelectorAll('[data-wthumb]').forEach(el => thumbObs.observe(el));
}
async function openWagon(pid, mid) {
  try { document.body.style.cursor = 'progress'; const W = await loadWagon(mid); WW.hand = st.hand; wagonOpen(pid, W); }
  catch { alert('The wagon wheel is loaded from the website; it does not work from a file on your computer.'); }
  finally { document.body.style.cursor = ''; }
}

// ---- numbers per season (club / team) -------------------------------------------------------------
function nums(S, extra) {
  const r = apply(S, extra), s = V.summary(r);
  const bat = V.batting(r.bat, r.apps), bowl = V.bowling(r.bowl), fld = V.fielding(r.field);
  return { r, s, bat, bowl, fld, f50: r.bat.filter(b => b.runs >= 50 && b.runs < 100).length, f100: r.bat.filter(b => b.runs >= 100).length, five: r.bowl.filter(b => b.wkts >= 5).length, players: new Set(r.apps.map(a => a.pid)).size, winp: pct(s.won, s.won + s.lost) };
}
const standingFor = (S, label) => {
  const out = [];
  for (const t of S.data.teams.filter(t => t.label === label)) {
    const sd = (S.data.standings || []).find(x => x.gradeId === t.gradeId); if (!sd) continue;
    // the table names the team as the grade does (teamName, e.g. 'VCC 4' for VCC U11 4); one VCC row in the whole grade is ours anyway
    const all = sd.pools.flatMap(p => p.rows.filter(r => r.vcc).map(r => [p, r]));
    const hit = all.filter(([, r]) => r.team === t.teamName || r.team === label), pick = hit.length ? hit : all.length === 1 ? all : [];
    for (const [p, row] of pick) out.push({ grade: t.grade, pool: p, row, of: p.rows.length, sd });
  }
  return out;
};

// ---- pages ----------------------------------------------------------------------------------------
// Results per team and month: the heatmap on the club page.
function teamMonthHeat(S, r) {
  const months = [...new Set(r.matches.map(m => m.month))].sort((a, b) => a - b);
  const teams = teamLabels(S).filter(T => r.matches.some(m => m.teamObj.label === T.label));
  return heat(teams.map(T => ({ html: tLink(T.label) })), months.map(i => MON[i]), (i, j) => {
    const ms = r.matches.filter(m => m.teamObj.label === teams[i].label && m.month === months[j]); if (!ms.length) return null;
    const w = ms.filter(m => m.result === 'W').length, l = ms.filter(m => m.result === 'L').length;
    return { v: w + l ? w / (w + l) : null, txt: `${w}–${l}`, tip: `${teams[i].label}, ${MON[months[j]]}: ${ms.length} matches, ${w} won, ${l} lost`, href: `#/team/${enc(teams[i].label)}` };
  });
}

// ---- bar chart race: running totals per player, the top 10 overtaking each other --------------------------------------------
// Season: one frame per match day from the filtered matches (per month for all seasons). Career: one frame per season from the
// history, which holds the manual season totals before 2020. Bars are keyed per player and move with translateY; one colour per player.
let RC = null, RCS = []; // RC: the race being drawn; RCS: every race on the page (a team page has two)
const RROW = 30, RTOP = 15;
function raceSection(S, r, { team } = {}) {
  const metric = ui.rcm || 'runs', period = ui.rcp || 'season', h = hist();
  const MET = { runs: 'Runs', wkts: 'Wickets', dis: 'Catches & stumpings' };
  let frames = [], who = new Map(), teamOf = new Map();
  if (period === 'season') {
    const ev = metric === 'runs' ? r.bat.map(b => [b.m, b.pid, b.runs]) : metric === 'wkts' ? r.bowl.map(b => [b.m, b.pid, b.wkts]) : r.field.map(f => [f.m, f.pid, f.ct + f.st]);
    const cnt = new Map(); for (const a of r.apps) { const e = cnt.get(a.pid) || new Map(); e.set(a.m.teamObj.label, (e.get(a.m.teamObj.label) || 0) + 1); cnt.set(a.pid, e); }
    for (const [pid, e] of cnt) teamOf.set(pid, [...e].sort((a, b) => b[1] - a[1])[0][0]);
    // one frame per match day; with all seasons one per month
    const key = ms => { const d = new Date(ms); return st.year ? fmtD(ms) : `${MON[d.getMonth()]} ${d.getFullYear()}`; };
    const byDay = new Map(); r.matches.slice().sort((a, b) => a.date - b.date).forEach(m => { const k = key(m.date); if (!byDay.has(k)) byDay.set(k, []); });
    for (const [m, pid, v] of ev) if (v) byDay.get(key(m.date)).push([pid, v]);
    const tot = new Map();
    for (const [d, list] of byDay) { for (const [pid, v] of list) tot.set(pid, (tot.get(pid) || 0) + v); frames.push({ big: st.year ? d.slice(0, 6) : d, small: yT(), vals: new Map(tot) }); }
    for (const pid of teamOf.keys()) who.set(pid, { name: S.fullName(pid), href: pH(pid) });
  } else if (h) {
    const ti = team ? h.teams.indexOf(team) : -1, ok = team ? m => m[2] === ti : HSC[st.scope];
    const col = { runs: r => r[4], wkts: r => r[8], dis: r => r[13] + r[14] }[metric];
    const byY = new Map(h.years.map(y => [y, []])), cnt = new Map();
    for (const rw of h.rows) { const m = h.matches[rw[0]]; if (!ok(m)) continue; const v = col(rw); if (v && !(m[6] % 1)) byY.get(m[6]).push([rw[1], v]); const e = cnt.get(rw[1]) || new Map(); e.set(m[2], (e.get(m[2]) || 0) + 1); cnt.set(rw[1], e); }
    for (const [pi, e] of cnt) teamOf.set(pi, h.teams[[...e].sort((a, b) => b[1] - a[1])[0][0]]);
    const tot = new Map();
    for (const y of h.years) { for (const [pi, v] of byY.get(y)) tot.set(pi, (tot.get(pi) || 0) + v); if (byY.get(y).length) frames.push({ big: hY(y), small: `since ${h.years[0]}`, vals: new Map(tot) }); }
    for (const pi of teamOf.keys()) { const p = h.players[pi]; who.set(pi, { name: p[1], href: typeof p[0] === 'number' ? pH(p[0]) : '' }); }
  }
  if (frames.length < 2) return card('', empty('Not enough matches for a race.'));
  // colours only for the teams that ever reach the top 10, so they stay distinct
  // every player who reaches the top 15 gets an own colour (in order of arrival), the team shows next to the name
  const seen = []; for (const f of frames) [...f.vals].sort((a, b) => b[1] - a[1]).slice(0, RTOP).forEach(([k]) => { if (!seen.includes(k)) seen.push(k); });
  const color = new Map(seen.map((k, i) => [k, RPAL[i % RPAL.length]]));
  RC = { frames, who, teamOf, color, idx: 0, timer: null, hide: new Set(), el: null }; RC.id = RCS.push(RC) - 1;
  const legend = '';
  const ctl = `<div class="rctl"><button class="rplay" data-race="play" data-rid="${RC.id}" aria-label="Play">▶</button><input type="range" min="0" max="${frames.length - 1}" value="0" data-race-scrub="${RC.id}" aria-label="Moment"><span class="sub rlab">${esc(frames[0].big)} – ${esc(frames[frames.length - 1].big)}</span></div>`;
  return card(`${MET[metric]} race`, `<div style="display:flex;gap:10px;flex-wrap:wrap;margin:-4px 0 10px">${chips('rcm', Object.entries(MET), metric)}${chips('rcp', [['season', st.year ? `Season ${st.year}` : 'All seasons'], ['career', h ? `Since ${h.years[0]}` : 'Career']], period)}</div>${legend}<div class="race" data-rid="${RC.id}" style="height:${RTOP * RROW + 6}px"><div class="rbig"><b></b><span></span></div></div>${ctl}`, 12, period === 'season' ? 'top 15 · follows the filters' : 'top 15 · career totals, incl. the club records before 2020');
}
const RPAL = ['#003366', '#CC0000', '#4CAF50', '#b7861b', '#4f8fd0', '#7a4fb0', '#e07a2f', '#2a9d8f', '#d4558a', '#1f5a96', '#a3c43b', '#8c2d19', '#5b6b7f', '#f0b429', '#00838f', '#9c6644', '#6d597a', '#e76f51', '#264653', '#b5179e'];
function raceDraw(i) {
  if (!RC) return; const box = document.querySelector(`.race[data-rid="${RC.id}"]`); if (!box) return stopRace();
  RC.idx = i; const f = RC.frames[i];
  const N = RC.n || RTOP, all = [...f.vals].filter(([k, v]) => (v > 0 || RC.zero) && !RC.hide.has(RC.teamOf.get(k))).sort((a, b) => b[1] - a[1] || (RC.order ? RC.order.get(a[0]) - RC.order.get(b[0]) : 0));
  const top = all.slice(0, N), max = top.length ? top[0][1] : 1, rank = new Map(top.map(([k], j) => [k, j]));
  for (const [k] of top) if (!box.querySelector(`[data-k="${k}"]`)) {
    const w = RC.who.get(k) || { name: '?' }, c = RC.color.get(isNaN(+k) ? k : +k) || RC.color.get(k) || '#8a96a8', tm = RC.teamOf.get(isNaN(+k) ? k : +k) || '';
    box.insertAdjacentHTML('beforeend', `<div class="rb" data-k="${k}" style="transform:translateY(${N * RROW}px);opacity:0"><span class="rn">${w.href ? `<a href="${w.href}">${esc(w.name)}</a>` : esc(w.name)}${tm ? `<small>${esc(tm)}</small>` : ''}</span><span class="rt"><i style="background:${c}">${w.img ? `<em style="background:#fff">${w.img}</em>` : `<em>${esc(initials(w.name))}</em>`}</i><b></b></span></div>`);
  }
  box.querySelectorAll('.rb').forEach(el => {
    const k = el.dataset.k, j = rank.get(isNaN(+k) ? k : +k) ?? rank.get(k);
    if (j == null) { el.style.transform = `translateY(${N * RROW}px)`; el.style.opacity = 0; return; }
    const v = f.vals.get(isNaN(+k) ? k : +k) ?? f.vals.get(k);
    el.style.transform = `translateY(${j * RROW}px)`; el.style.opacity = 1;
    el.querySelector('i').style.width = `${Math.max(2, (v / max) * 100)}%`; el.querySelector('b').textContent = nf(v);
  });
  box.querySelector('.rbig b').textContent = f.big; box.querySelector('.rbig span').textContent = f.sub ?? `Total: ${nf(all.reduce((s, x) => s + x[1], 0))}`;
  const sc = document.querySelector(`[data-race-scrub="${RC.id}"]`); if (sc) sc.value = i;
}
function stopRace() { for (const r of RCS) if (r.timer) { clearInterval(r.timer); r.timer = null; } document.querySelectorAll('.rplay[data-race]').forEach(b => { b.textContent = '▶'; b.setAttribute('aria-label', 'Play'); }); }
function raceCtl(btn) {
  if (btn.dataset.rid != null) RC = RCS[+btn.dataset.rid];
  if (!RC) return;
  if (btn.dataset.race === 'team') { const t = btn.dataset.v; RC.hide.has(t) ? RC.hide.delete(t) : RC.hide.add(t); btn.classList.toggle('off', RC.hide.has(t)); return raceDraw(RC.idx); }
  if (RC.timer) return stopRace();
  if (RC.idx >= RC.frames.length - 1) raceDraw(0);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  btn.textContent = '❚❚'; btn.setAttribute('aria-label', 'Pause');
  RC.timer = setInterval(() => { if (RC.idx >= RC.frames.length - 1) return stopRace(); raceDraw(RC.idx + 1); }, reduce ? 900 : Math.max(250, Math.min(700, 24000 / RC.frames.length)));
}
function raceScrub(i) { stopRace(); raceDraw(i); }

async function pageClub() {
  const S = await season(st.year), P = await trySeason(st.year - 1), N = nums(S), NP = P ? nums(P) : null;
  const V0 = hist() && mixY() && !mFilt() ? totView() : null;
  const k = V0 ? V0.kpis : [
    kpi('Matches', nf(N.s.played), NP && delta(N.s.played, NP.s.played)),
    kpi('Win %', N.winp == null ? '—' : nf(N.winp) + '%', NP && delta(N.winp, NP.winp, { unit: ' pts' }), `${N.s.won} won, ${N.s.lost} lost, ${N.s.other} other`),
    kpi('Runs', nf(N.s.runs), NP && delta(N.s.runs, NP.s.runs)),
    kpi('Wickets', nf(N.s.wkts), NP && delta(N.s.wkts, NP.s.wkts)),
    kpi('100s · 50s', `${N.f100} · ${N.f50}`, NP && delta(N.f100 + N.f50, NP.f100 + NP.f50, { word: 'scores of 50+ vs last season' })),
    kpi('Players', nf(N.players), NP && delta(N.players, NP.players)),
  ].join('');
  // teams
  const teams = teamLabels(S).map(T => {
    const n = nums(S, { teamOk: t => t.label === T.label && inScope(t) }); if (!n.s.played) return null;
    const pos = standingFor(S, T.label).map(x => `${x.row.rank}/${x.of}`).join(' · ');
    const tb = n.bat.sort((a, b) => b.runs - a.runs)[0], tw = n.bowl.sort((a, b) => b.wkts - a.wkts)[0];
    const ms = n.r.matches.slice().sort((a, b) => a.date - b.date).slice(-10);
    return { href: `#/team/${enc(T.label)}`, cls: 'link', cells: [tLink(T.label), `<span class="tag">${esc(T.group)}</span>`, n.s.played, n.s.won, n.s.lost, `${n.winp == null ? '—' : nf(n.winp) + '%'}<div class="bar"><i style="width:${n.winp || 0}%"></i></div>`, `<span class="form">${ms.map(m => `<span class="res ${esc(m.result || 'N')}" style="width:14px;height:14px;font-size:8px;border-radius:3px">${esc(m.result || '')}</span>`).join('')}</span>`, pos || '—', tb ? `${pLink(S, tb.pid)} <span class="sub">${tb.runs}</span>` : '—', tw && tw.wkts ? `${pLink(S, tw.pid)} <span class="sub">${tw.wkts}</span>` : '—'] };
  }).filter(Boolean);
  // results
  const ms = N.r.matches.slice().sort((a, b) => b.date - a.date);
  const results = table(['Date', 'Team', 'Opponent', '', 'Result'], ms.map(m => ({ href: `#/match/${m.id}`, cls: 'link', cells: [fmtDs(m.date), tLink(m.teamObj.label), oppCell(m), resBadge(m), `<span class="sub">${esc(m.score || m.leader || '')}</span>`] })), 6);
  // wagon
  const agg = await loadAgg(), A = agg[`c|${yK()}`];
  const teamWheels = teamLabels(S).map(T => ({ T, a: agg[`t|${T.label}|${yK()}`] })).filter(x => x.a).map(x => `<a class="wh" href="#/team/${enc(x.T.label)}"><div>${wheelSvg(x.a.s, 150).replace('width="150" height="150"', 'style="width:100%;height:auto"')}</div><small><b>${esc(x.T.label)}</b><br>${x.a.n} matches · ${nf(x.a.runs)} runs</small></a>`);
  const wagon = A ? `<div class="grid">${card('All VCC teams', wagonPanel(A.s, A.z, [['Matches', A.n], ['Scoring shots', nf(A.shots)], ['Fours', A.f4], ['Sixes', A.f6]]), 8, 'every team with shot data · no match filters')}${card('Per team', grid(teamWheels, 6), 4)}</div>` : card('', empty(`No shot data for ${st.year}.`));
  // history
  const h = hist(), hs = h ? hGroup(HSC[st.scope]) : [];
  const histHtml = h ? `<div class="grid">${card('Runs per season', seasonBars(hs.slice().reverse().map(e => ({ y: e.y, v: e.runs })), st.year), 6, `since ${hY(h.years.find(y => hs.some(e => e.y === y)) || h.years[0])}`)}${card('Win % per season', seasonBars(hs.filter(e => e.m).reverse().map(e => ({ y: e.y, v: pct(e.w, e.w + e.l) || 0, tip: `${e.w} won, ${e.l} lost` })), st.year, { fmt: v => nf(v) + '%' }), 6, 'since 2020')}${card('', table(['Season', 'Matches:n', 'Won:n', 'Lost:n', 'Runs:n', 'Wkts:n', '100s:n', '50s:n', 'Top scorer', 'Top wicket-taker'], hs.map(e => ({ cls: e.y === st.year ? 'vcc' : '', cells: [hY(e.y), hPart(e.old, e.m, e.m), hPart(e.old, e.m, e.w), hPart(e.old, e.m, e.l), nf(e.runs), nf(e.wk), hPart(e.old, e.m, e.f100), hPart(e.old, e.m, e.f50), e.topBat ? `${hName(e.topBat[0])} <span class="sub">${nf(e.topBat[1])}</span>` : '—', e.topBowl ? `${hName(e.topBowl[0])} <span class="sub">${e.topBowl[1]}</span>` : '—'] })), 8))}</div>` : '';
  clUse(S, { noByTeam: true });
  const r = N.r, none = !r.matches.length;
  return {
    crumbs: 'Club', title: `VCC ${yT()}`, meta: SCOPE_LABEL[st.scope], fb: {}, n: r.matches.length, zero: V0 ? V0.none : none,
    html: `<div class="kpis">${k}</div>` + (V0 ? (V0.none ? card('', empty(noFig('No figures fit these filters.'))) : V0.html + cardsFrom(r.matches.length)) : '') + (none ? (V0 ? '' : card('', empty(oldY(st.year) ? `These filters need scorecards, and those start in ${B.years[0]}.` : 'No matches fit these filters.'))) :
      clSec('overview', 'Season overview', CL.overviewCard(r))
      + sec('teams', 'Teams', `<div class="grid">${card('', table(['Team', 'Group', 'P:n', 'W:n', 'L:n', 'Win %', 'Last 10', 'Position', 'Top scorer', 'Top wicket-taker'], teams, 12))}${card('Won–lost per month', teamMonthHeat(S, r), 12, 'darker = more wins')}</div>`)
      + clSec('leaders', 'Season leaders', CL.leadersCard(r))
      + sec('race', 'Bar chart race', raceSection(S, r))
      + sec('charts', 'Player charts', playerCharts(S, r))
      + clSec('facts', 'Team facts', CL.teamFactsCard(r))
      + clSec('scores', 'Personal scores', CL.bestCard(r))
      + clSec('milestones', 'Milestones', CL.milestonesCard(r))
      + clSec('mix', 'Run mix', CL.runMixCard(r))
      + clSec('remarkable', 'Remarkable facts', CL.remarkableCard(r))
      + clSec('oddities', 'Records & oddities', CL.oddCard(r))
      + sec('results', 'Results', card('', results)))
      + (oldY(st.year) ? '' : sec('wagon', 'Wagon wheels', wagon)) + (histHtml ? sec('history', 'History', histHtml, '<a href="#/history">Travel in time →</a>') : '')
      + (none ? '' : clSec('squads', 'Who played', CL.squadsCard(r))),
  };
}

async function pageTeam(label) {
  const S = await season(st.year), P = await trySeason(st.year - 1);
  const T = teamLabels(S, () => true).find(t => t.label === label);
  if (!T) return { crumbs: '<a href="#/club">Club</a> · Team', title: esc(label), fb: { team: label }, n: 0, zero: true, html: card('', empty(`${noFig(`${esc(label)} has no figures in ${yT()}.`)} <button class="lnk" data-year="0">Show all seasons</button>`)) };
  const V0 = hist() && mixY() && !mFilt() && !(ui.grade && ui.grade !== 'all') ? totView(label) : null;
  const g = ui.grade && T.grades.some(t => t.grade === ui.grade) ? ui.grade : 'all';
  const ok = t => t.label === label && (g === 'all' || t.grade === g), N = nums(S, { teamOk: ok }), NP = P ? nums(P, { teamOk: ok }) : null;
  const ms = N.r.matches.slice().sort((a, b) => b.date - a.date);
  const k = V0 ? V0.kpis : [
    kpi('Played', N.s.played, NP && NP.s.played ? delta(N.s.played, NP.s.played) : ''),
    kpi('Won', N.s.won, NP && NP.s.played ? delta(N.s.won, NP.s.won) : ''),
    kpi('Win %', N.winp == null ? '—' : nf(N.winp) + '%', NP && NP.s.played ? delta(N.winp, NP.winp, { unit: ' pts' }) : ''),
    kpi('Runs per match', nf(N.s.played ? N.s.runs / N.s.played : null), NP && NP.s.played ? delta(N.s.runs / N.s.played, NP.s.runs / NP.s.played) : ''),
    kpi('Conceded per match', nf(N.s.played ? N.s.runsAgainst / N.s.played : null), NP && NP.s.played ? delta(N.s.runsAgainst / N.s.played, NP.s.runsAgainst / NP.s.played, { lower: true }) : ''),
    kpi('Highest total', N.s.highest ? mLink(N.s.highest.m, `${N.s.highest.runs}/${N.s.highest.wkts}`) : '—', N.s.highest ? `v ${esc(N.s.highest.m.opp)}` : ''),
  ].join('');
  const results = table(['Date', 'Opponent', '', 'Competition', 'Result', 'Score'], ms.map(m => ({ href: `#/match/${m.id}`, cls: 'link', cells: [fmtDs(m.date), oppCell(m), m.home ? '<span class="tag">H</span>' : '<span class="tag">A</span>', `<span class="sub">${esc(m.teamObj.grade)}</span>`, resBadge(m), `<span class="sub">${esc(m.score || '')}</span>`] })), 8);
  const stands = standingFor(S, label).filter(x => g === 'all' || x.grade === g).map(x => card(esc(x.grade) + (x.pool.name ? ` · ${esc(x.pool.name)}` : ''), table(['#:n', 'Team', 'P:n', 'W:n', 'L:n', 'Pts:n', 'NRR:n'], x.pool.rows.map(r => ({ cls: r.vcc ? 'vcc' : '', cells: [r.rank, esc(r.team), r.p, r.w, r.l, r.pts, r.nrr == null ? '—' : r.nrr.toFixed(2)] })), 12), 6)).join('');
  const agg = await loadAgg(), A = agg[`t|${label}|${yK()}`], wm = WIDX.filter(m => m.team === label && yOk(m.year));
  const wagon = A ? `<div class="grid">${card('All shots', wagonPanel(A.s, A.z, [['Matches', A.n], ['Scoring shots', nf(A.shots)], ['Fours', A.f4], ['Sixes', A.f6]]), 7, 'no match filters')}${card('Per match', grid(wm.map(m => thumb(m.id, 0, `<b>${fmtDs(m.date)}</b> v ${esc(m.home.startsWith('VCC') || m.home.startsWith('HCC-VCC') ? m.away : m.home)}<br>${m.players.reduce((t, p) => t + p[2], 0)} runs`, `#/match/${m.id}`)), 6), 5, 'opens the match')}</div>` : card('', empty(`No shot data for ${esc(label)} in ${yT()}.`));
  const h = hist(), ti = h ? h.teams.indexOf(label) : -1, hs = ti >= 0 ? hGroup(m => m[2] === ti) : [];
  const histHtml = hs.length ? `<div class="grid">${card('Runs per season', seasonBars(hs.slice().reverse().map(e => ({ y: e.y, v: e.runs })), st.year), 6)}${card('Win % per season', seasonBars(hs.filter(e => e.m).reverse().map(e => ({ y: e.y, v: pct(e.w, e.w + e.l) || 0, tip: `${e.w} won, ${e.l} lost` })), st.year, { fmt: v => nf(v) + '%' }), 6)}${card('', table(['Season', 'Matches:n', 'Won:n', 'Lost:n', 'Runs:n', 'Wkts:n', 'Top scorer', 'Top wicket-taker'], hs.map(e => ({ cls: e.y === st.year ? 'vcc' : '', cells: [hY(e.y), e.old ? '—' : e.m, e.old ? '—' : e.w, e.old ? '—' : e.l, nf(e.runs), nf(e.wk), e.topBat ? `${hName(e.topBat[0])} <span class="sub">${nf(e.topBat[1])}</span>` : '—', e.topBowl ? `${hName(e.topBowl[0])} <span class="sub">${e.topBowl[1]}</span>` : '—'] })), 6))}</div>` : '';
  clUse(S, { teamOk: ok });
  const r = N.r, none = !r.matches.length;
  return {
    crumbs: `<a href="#/club">Club</a> · Team`, title: esc(label), meta: `${esc(T.group)} · ${[...new Set(T.grades.map(t => esc(t.grade)).filter(Boolean))].join(' · ')}`, fb: { team: label }, n: r.matches.length, zero: V0 ? V0.none : none,
    side: T.grades.length > 1 && !none ? chips('grade', [['all', 'All competitions'], ...T.grades.map(t => [t.grade, esc(t.grade)])], g) : '',
    html: `<div class="kpis">${k}</div>` + (V0 ? (V0.none ? card('', empty(noFig('No figures fit these filters.'))) : V0.html + cardsFrom(r.matches.length)) : '') + (none ? (V0 ? '' : card('', empty(oldY(st.year) ? `These filters need scorecards, and those start in ${B.years[0]}.` : 'No matches fit these filters.'))) :
      clSec('overview', 'Season overview', CL.overviewCard(r))
      + sec('results', 'Results', `<div class="grid">${card('', results)}${stands}${standRace(standingFor(S, label).filter(x => g === 'all' || x.grade === g))}</div>`)
      + clSec('leaders', 'Season leaders', CL.leadersCard(r))
      + sec('race', 'Bar chart race', raceSection(S, r, { team: label }))
      + sec('charts', 'Player charts', playerCharts(S, r, { minInns: 3, minBalls: 30 }))
      + clSec('facts', 'Team facts', CL.teamFactsCard(r))
      + clSec('scores', 'Personal scores', CL.bestCard(r))
      + clSec('milestones', 'Milestones', CL.milestonesCard(r))
      + clSec('mix', 'Run mix', CL.runMixCard(r))
      + clSec('remarkable', 'Remarkable facts', CL.remarkableCard(r))
      + clSec('oddities', 'Records & oddities', CL.oddCard(r))
      + clSec('squads', 'Who played', CL.squadsCard(r)))
      + (none ? '' : travelSec(N.r.matches, label))
      + (oldY(st.year) ? '' : sec('wagon', 'Wagon wheels', wagon)) + (histHtml ? sec('history', 'History', histHtml, `<a href="#/history/team/${enc(label)}">Travel in time →</a>`) : ''),
  };
}

// ---- travel in time for one player: a slider over the player's own matches and season totals; the career chart, the three bars per
// season and the table follow it. Used on the player page and the all-time career page. The place of the slider is kept in ui.tt.
let TT = null;
function ttHtml(all, ok) {
  const und = r => H.matches[r[0]][6] % 1, rows = all.filter(r => !und(r)), rest = all.filter(und), q = rest.length ? hAgg(rest, () => true) : null, tot = hAgg(all, () => true);
  const some = q ? [q.runs && `${nf(q.runs)} of the ${nf(tot.runs)} runs`, q.w && `${nf(q.w)} of the ${nf(tot.w)} wickets`, !q.runs && !q.w && q.ct && `${nf(q.ct)} of the ${nf(tot.ct)} catches`].filter(Boolean).join(' and ') : '';
  const note = some ? `<p class="sub ttn">The yearbooks do not say in which season ${esc(H.players[all[0][1]][1])} made ${some}. They count in the career total, not in the chart and the seasons.</p>` : '';
  TT = rows.length ? { rows, rest, ok, last: rows.length - 1 } : null; if (!TT) return note && `<div class="c">${note}</div>`;
  const few = new Set(rows.map(r => H.matches[r[0]][1])).size < 3;
  return (few ? '' : `<div class="c tt"><h2><span>Career building up</span><span class="aside">drag the slider, or point at the line</span></h2><div id="tt-chart"></div>
    <div class="rctl"><button class="rplay" data-ttplay aria-label="Play">▶</button><input type="range" data-ttslide min="0" max="${TT.last}" value="${ttAt()}" aria-label="Moment in the career"></div><div class="tt-at" id="tt-at"></div></div>`)
    + `<div class="c tt"><h2><span>Per season</span><span class="aside">${few ? '' : 'up to the slider; grey = still to come'}</span></h2><div class="tt3" id="tt-per"></div>${note}</div>`;
}
const sinceY = rows => { const r = rows.find(x => !(H.matches[x[0]][4] & 4)); return r ? H.matches[r[0]][6] : ''; }; // first season with match figures instead of season totals
const ttAt = () => { let n = ui.tt == null ? TT.last : Math.min(TT.last, +ui.tt); const d = i => H.matches[TT.rows[i][0]][1]; while (n < TT.last && d(n + 1) === d(n)) n++; return n; }; // figures of one day or season belong together
// One bar per calendar year, so a gap in a career shows as a gap. Grey behind: the full season.
function miniBars(title, per, get, fmt, c) {
  const W = 360, HH = 138, T = 18, B0 = HH - 20, n = per.length, bw = W / n, mx = Math.max(...per.map(d => (d.full && get(d.full)) || 0)); if (!(mx > 0)) return '';
  const best = per.reduce((a, d) => (((d.now && get(d.now)) || 0) > ((a.now && get(a.now)) || 0) ? d : a), per[0]), sel = per.find(d => d.y === st.year && d.now) || best, step = Math.max(1, Math.ceil(36 / bw)), hh = v => (v || 0) / mx * (B0 - T);
  return `<div><h3>${title}</h3><svg viewBox="0 0 ${W} ${HH}" role="img" aria-label="${title} per season" style="display:block;width:100%;height:auto"><line x1="0" x2="${W}" y1="${B0}" y2="${B0}" stroke="#b9c3d1"/>${per.map((d, i) => {
    const f = d.full ? get(d.full) : null, v = d.now ? get(d.now) : null, x = i * bw, w = Math.min(bw * .72, 34), on = d === sel && v, a = Math.max(18, Math.min(W - 18, x + bw / 2));
    const bar = (q, col) => (q ? `<rect x="${(x + (bw - w) / 2).toFixed(1)}" y="${(B0 - Math.max(1.5, hh(q))).toFixed(1)}" width="${w.toFixed(1)}" height="${Math.max(1.5, hh(q)).toFixed(1)}" rx="2" fill="${col}"/>` : '');
    return `<g data-tip="${esc(`${hY(d.y)}: ${f == null ? 'no figures' : `${fmt(f)} ${title.toLowerCase()}`}${v != null && v !== f ? ` (${fmt(v)} at the slider)` : ''}`)}"><rect x="${x.toFixed(1)}" y="0" width="${bw.toFixed(1)}" height="${HH}" fill="transparent"/>${v === f ? '' : bar(f, '#dfe5ed')}${bar(v, c)}${on ? `<text x="${a.toFixed(1)}" y="${(B0 - hh(Math.max(v, f)) - 5).toFixed(1)}" font-size="12" font-weight="700" text-anchor="middle" fill="var(--ink)">${fmt(v)}</text>` : ''}${(n - 1 - i) % step === 0 ? `<text x="${a.toFixed(1)}" y="${HH - 5}" font-size="11" text-anchor="middle" fill="${d.y === st.year ? 'var(--blue)' : '#6b778a'}" font-weight="${d.y === st.year ? 700 : 400}">${n > 9 ? `'${String(d.y).slice(2)}` : d.y}</text>` : ''}</g>`;
  }).join('')}</svg></div>`;
}
function ttDraw() {
  const box = document.getElementById('tt-per'); if (!box || !TT) return;
  const { rows, ok } = TT, n = ttAt(), now = rows.slice(0, n + 1), m = H.matches[rows[n][0]], t = hAgg(now, ok), car = n >= TT.last && TT.rest.length ? hAgg([...rows, ...TT.rest], ok) : t, yr = x => H.matches[x[0]][6];
  const el = document.getElementById('tt-chart');
  if (el) {
    const ch = careerChart(H, rows, rows[n][0], el.clientWidth); el.innerHTML = ch.html; ch.bind(el.querySelector('.cchart'));
    document.getElementById('tt-at').innerHTML = `<b>${m[4] & 4 ? `After season ${m[6]}` : fmtD(m[1])}</b>${[`${nf(t.runs)} runs`, t.avg != null ? `average ${nf(t.avg, 1)}` : '', `${nf(t.w)} wickets`, `${nf(t.ct)} catches`, t.m ? `${nf(t.m)} matches${t.old ? ` since ${sinceY(rows)}` : ''}` : ''].filter(Boolean).map(x => `<span>${x}</span>`).join('')}`;
  }
  const ys = [...new Set(rows.map(yr))].sort((a, b) => a - b), a = [], w = ys; // every calendar year
  if (w.length) for (let y = w[0]; y <= w[w.length - 1]; y++) a.push(y);
  const agg = (l, y) => { const q = l.filter(x => yr(x) === y); return q.length ? hAgg(q, ok) : null; }, per = a.sort((x, y) => x - y).map(y => ({ y, full: agg(rows, y), now: agg(now, y) }));
  box.innerHTML = miniBars('Runs', per, q => q.runs, v => nf(v), 'var(--s1)') + miniBars('Batting average', per, q => q.avg, v => nf(v, 1), 'var(--s1)') + miniBars('Wickets', per, q => q.w, v => nf(v), 'var(--s2)') || empty('No runs or wickets.');
  const tab = document.getElementById('tt-tab'); if (!tab) return;
  const cells = (l, q, car) => { const d = v => (q.old && !q.m ? '—' : v); return [l, car ? q.m + (q.old ? '+' : '') : d(q.m), q.i, nf(q.runs), q.hs < 0 ? '—' : q.hs + (q.hsno ? '*' : ''), nf(q.avg, 1), nf(q.sr, 0), d(`${q.f50}/${q.f100}`), q.w, d(q.bw ? `${q.bw}-${q.br}` : '—'), nf(q.bavg, 1), nf(q.econ, 2), q.ct, q.st]; };
  const open = tab.querySelector('.more.open');
  if (ui.ttv === 'team') {
    const g = new Map(); for (const x of now) { const q = H.matches[x[0]], k = q[6] + '|' + q[2]; g.has(k) ? g.get(k).push(x) : g.set(k, [x]); }
    const z = q => [q.i, q.no, nf(q.runs), q.hs > 0 ? q.hs + (q.hsno ? '*' : '') : '—', nf(q.avg, 1), ovs(q.bballs) || '—', nf(q.bruns), q.w, nf(q.bavg, 1), q.ct, q.st];
    const L = [...g.values()].map(l => ({ m: H.matches[l[0][0]], q: hAgg(l, ok) })).sort((a, b) => b.m[6] - a.m[6] || H.teams[a.m[2]].localeCompare(H.teams[b.m[2]]));
    tab.innerHTML = table(['Season', 'Team', 'Class', 'Inn:n', 'NO:n', 'Runs:n', 'HS:n', 'Avg:n', 'Overs:n', 'Conc:n', 'Wkts:n', 'B avg:n', 'Ct:n', 'St:n'], [{ cls: 'tot', cells: ['Career', '', '', ...z(car)] }, ...L.map(({ m, q }) => ({ cls: m[6] === st.year ? 'vcc' : '', cells: [hY(m[6]), esc(H.teams[m[2]].replace(/^VCC (?=\d|[ZV])/, '')), klTag(m) || '—', ...z(q)] }))], 9);
  } else
  tab.innerHTML = table(['Season', 'Mat:n', 'Inn:n', 'Runs:n', 'HS:n', 'Avg:n', 'SR:n', '50/100:n', 'Wkts:n', 'Best:n', 'B avg:n', 'Econ:n', 'Ct:n', 'St:n'], [{ cls: 'tot', cells: cells('Career', car, true) }, ...per.filter(d => d.now).reverse().map(d => ({ cls: d.y === st.year ? 'vcc' : '', cells: cells(hY(d.y), d.now) }))], 9);
  if (open) tab.querySelector('[data-more]')?.click();
}
function ttPlay(btn) {
  const stop = () => { clearInterval(HV.timer); HV.timer = null; btn.textContent = '▶'; btn.setAttribute('aria-label', 'Play'); };
  if (HV.timer) return stop();
  if (ttAt() >= TT.last) ui.tt = 0;
  btn.textContent = '❚❚'; btn.setAttribute('aria-label', 'Pause');
  const go = () => { const s = document.querySelector('[data-ttslide]'); if (!s) return stop(); s.value = ui.tt; ttDraw(); if (+ui.tt >= TT.last) return stop(); ui.tt = Math.min(TT.last, +ui.tt + Math.ceil(TT.last / 60)); };
  HV.timer = setInterval(go, 200); go();
}
async function pagePlayer(pid) {
  const S = await season(st.year), h = hist(), ww = wwName(pid);
  const r = apply(S, { player: pid }), bat = V.batting(r.bat, r.apps)[0], bowl = V.bowling(r.bowl)[0], fld = V.fielding(r.field)[0];
  const hi = h ? h.pIdx.get(pid) : null, hrows = hi != null ? h.byP.get(hi) || [] : [];
  const name = ww !== 'Unknown' ? ww : hi != null ? h.players[hi][1] : ww, E = (allTime() || []).find(e => e.key === pid), seq = E ? AT.seq.indexOf(E) : -1;
  if (seq >= 0) AT.back = true;
  const career = h ? hAgg(hrows, m => HSC[st.scope](m) && m[6] < st.year) : null;
  const teams = mFilt() || !hrows.length ? [...new Set(r.matches.map(m => m.teamObj.label))] : [...new Set(hrows.map(x => H.matches[x[0]]).filter(hOk()).reverse().map(m => H.teams[m[2]]))];
  // Without match filters the tiles count the history: the same totals as Travel in time, season totals and yearbook corrections included. Charts and the match list need scorecards.
  const all = h && !mFilt() && hrows.length ? hAgg(hrows, hOk()) : null, gone = all ? !all.m && !all.old : !r.matches.length;
  const early = all && !st.year ? new Set(hrows.map(x => H.matches[x[0]]).filter(m => m[4] & 4 && hOk()(m)).map(m => m[6])).size : 0; // seasons with totals only
  const vs = (v, c, o) => (st.year && v != null && career && career[c] != null ? delta(v, career[c], { word: 'vs career', ...o }) : '');
  const k = all ? [
    kpi('Matches', all.m || !all.old ? nf(all.m) : '—', st.year ? (all.m ? `${nf(career.m)} before ${st.year}` : all.old ? 'not recorded' : '') : early ? `+${early} earlier season${early === 1 ? '' : 's'}` : ''),
    kpi('Runs', nf(all.runs), all.i ? `${nf(all.i)} inns` : ''),
    kpi('Batting avg', nf(all.avg, 1), vs(all.avg, 'avg', { dp: 1 })),
    kpi('Strike rate', nf(all.sr, 0), all.sr != null && early ? `since ${sinceY(hrows.filter(x => hOk()(H.matches[x[0]])))}` : vs(all.sr, 'sr', {})),
    kpi('Wickets', nf(all.w), all.bw ? `best ${all.bw}-${all.br}` : ''),
    kpi('Economy', nf(all.econ, 2), vs(all.econ, 'econ', { dp: 2, lower: true })),
    kpi('Catches · st', `${nf(all.ct)} · ${nf(all.st)}`, all.ro ? `${all.ro} run outs` : ''),
  ].join('') : [
    kpi('Matches', r.matches.length, career ? st.year ? `${nf(career.m + (career.old ? 0 : 0))} before ${st.year}` : '' : ''),
    kpi('Runs', bat ? nf(bat.runs) : '—', bat && bat.inns ? `${bat.inns} inns` : ''),
    kpi('Batting avg', bat ? nf(bat.avg, 1) : '—', career && career.avg != null && bat && bat.avg != null ? delta(bat.avg, career.avg, { dp: 1, word: 'vs career' }) : ''),
    kpi('Strike rate', bat ? nf(bat.sr, 0) : '—', career && career.sr != null && bat && bat.sr != null ? delta(bat.sr, career.sr, { word: 'vs career' }) : ''),
    kpi('Wickets', bowl ? bowl.wkts : '—', bowl && bowl.wkts ? `best ${bowl.best}` : ''),
    kpi('Economy', bowl ? nf(bowl.econ, 2) : '—', career && career.econ != null && bowl && bowl.econ != null ? delta(bowl.econ, career.econ, { dp: 2, lower: true, word: 'vs career' }) : ''),
    kpi('Catches · st', fld ? `${fld.ct} · ${fld.st}` : '—', fld && fld.ro ? `${fld.ro} run outs` : ''),
  ].join('');
  // matches this season
  const ms = r.matches.slice().sort((a, b) => b.date - a.date);
  const rowsM = ms.map(m => {
    const b = r.bat.filter(x => x.m === m), w = r.bowl.filter(x => x.m === m), f = r.field.filter(x => x.m === m);
    const bt = b.length ? b.map(x => `<b>${x.runs}${x.out ? '' : '*'}</b> <span class="sub">(${x.balls ?? '?'})</span>`).join(' & ') : '<span class="sub">dnb</span>';
    const bw = w.length ? w.map(x => `${x.wkts}-${x.runs} <span class="sub">(${x.overs})</span>`).join(' & ') : '';
    const fl = f.length ? `${f.filter(x => x.ct).length ? f.filter(x => x.ct).length + ' ct ' : ''}${f.filter(x => x.st).length ? f.filter(x => x.st).length + ' st ' : ''}${f.filter(x => x.ro).length ? f.filter(x => x.ro).length + ' ro' : ''}` : '';
    return { href: `#/match/${m.id}`, cls: 'link', cells: [fmtDs(m.date), tLink(m.teamObj.label), oppCell(m), bt, bw, fl, resBadge(m)] };
  });
  // wagon wheels: all this player's matches with shot data, season or career
  const hasSeason = WIDX.some(m => yOk(m.year) && m.players.some(p => p[0] === pid));
  const wper = ui.wper === 'career' || (!ui.wper && !hasSeason) ? 'career' : 'season';
  const wm = WIDX.filter(m => m.players.some(p => p[0] === pid) && (wper === 'career' || yOk(m.year)));
  const wagonHead = chips('wper', [['season', st.year ? `Season ${st.year}` : 'All seasons'], ['career', 'Since 2020']], wper);
  const wagon = WIDX.some(m => m.players.some(p => p[0] === pid)) ? `${st.year ? `<div style="margin-bottom:10px">${wagonHead}</div>` : ''}<div class="grid">${card('All shots', `<div id="pw-agg"><div class="loading">Loading ${wm.length} matches…</div></div>`, 7)}${card('Per match', grid(wm.map(m => { const p = m.players.find(x => x[0] === pid); return thumb(m.id, pid, `<b>${fmtD(m.date)}</b><br>${esc(m.home)} v ${esc(m.away)}<br>${p[2]} (${p[3]})${m.vid ? ' · ▶' : ''}`); }), 6), 5, 'click: timeline & highlights')}</div>` : card('', empty('No matches with shot data.'));
  // career per season (history) + compare
  let careerHtml = '';
  if (hrows.length) {
    const ok = m => HSC[st.scope](m) && (!st.f.teams.length || st.f.teams.includes(h.teams[m[2]])), rows = hrows.filter(x => ok(h.matches[x[0]])), ys = h.years.filter(y => rows.some(x => h.matches[x[0]][6] === y));
    if (rows.length) {
      const A = ys.includes(+ui.ca) ? +ui.ca : ys[Math.max(0, ys.length - 2)], Bb = ys.includes(+ui.cb) ? +ui.cb : ys[ys.length - 1];
      const ta = hAgg(rows, m => m[6] === A), tb = hAgg(rows, m => m[6] === Bb);
      const cmpRow = (l, k, lower, dp = 0) => { const x = ta[k], y = tb[k]; return [l, x == null ? '—' : nf(x, dp), y == null ? '—' : nf(y, dp), x == null || y == null ? '' : delta(y, x, { lower, dp, word: '' })]; };
      // the last four seasons, the chosen ones always, the rest behind "…older"
      const near = ys.slice(-4), far = ys.filter(y => !near.includes(y));
      const yopt = (key, l, v) => `<span>${l}</span><div class="chips sm">${ys.filter(y => ui.cmo || near.includes(y) || y === v).map(y => `<button class="chip" data-ui="${key}" data-v="${y}" aria-pressed="${y === v}">${hY(y)}</button>`).join('')}</div>`;
      const cmp = ys.length > 1 ? card('Compare seasons', `<div class="cmpsel">${yopt('ca', 'From', A)}${yopt('cb', 'To', Bb)}</div>${far.length ? `<button class="lnk cmo" data-ui="cmo" data-v="${ui.cmo ? '' : '1'}" aria-expanded="${!!ui.cmo}">${ui.cmo ? 'Fewer seasons' : `…${far.length} older season${far.length === 1 ? '' : 's'}`}</button>` : ''}` + table(['', hY(A) + ':n', hY(Bb) + ':n', 'Change:n'], [cmpRow('Runs', 'runs'), cmpRow('Innings', 'i'), cmpRow('Average', 'avg', false, 1), cmpRow('Strike rate', 'sr'), cmpRow('Wickets', 'w'), cmpRow('Bowling avg', 'bavg', true, 1), cmpRow('Economy', 'econ', true, 2), cmpRow('Catches', 'ct')], 12), 4) : '';
      careerHtml = ttHtml(rows, ok) + (!TT ? '' : `<div class="grid">${card('Season by season', `<div style="margin:-4px 0 8px">${chips('ttv', [['', 'Per season'], ['team', 'Per team and class']], ui.ttv || '')}</div><div id="tt-tab"></div>`, cmp ? 8 : 12, 'up to the slider')}${cmp}</div>${rows.some(x => h.matches[x[0]][4] & 4) ? `<p class="sub" style="font-size:12px;margin-top:-6px">— = not recorded: for the earlier seasons only the season totals are known.</p>` : ''}`);
    }
  }
  // mentions in this season's Jaarverslag lists
  const J = B.jv || {}, ment = [];
  if (st.year === B.year) {
    (J.milestones?.rows || []).filter(x => x.id === pid).forEach(x => ment.push(`<div class="lr"><span class="grow">Milestone: ${x.milestone.toLocaleString('en-GB')} ${x.cat === 'runs' ? 'runs' : x.cat === 'wkts' ? 'wickets' : 'catches'}</span><span class="val">${nf(x.after)}</span></div>`));
    for (const [k2, l] of [['senior', 'Joop van Tuijl Beker (senior)'], ['youth', 'Joop van Tuijl Beker (youth)']]) { const x = (J.beker?.[k2] || []).findIndex(e => e.pid === pid); if (x >= 0) ment.push(`<div class="lr"><span class="grow"><a href="#/records/beker-${k2}">${l}</a></span><span class="val">#${x + 1}</span></div>`); }
    for (const [k2, l] of [['opening', 'Openingsbokaal'], ['bowling', 'Bowlingbeker'], ['fielding', 'Fieldingbeker'], ['keeper', 'Wicketkeepersbeker']]) { const e = (J.records?.[k2] || []).find(x => x.pid === pid); if (e) ment.push(`<div class="lr"><span class="grow"><a href="#/records/${k2}">${l}</a></span><span class="val">#${e.rank}</span></div>`); }
    (J.records?.newRecords || []).filter(x => x.pa === pid || x.pb === pid).forEach(x => ment.push(`<div class="lr"><span class="grow">New team record: ${esc(x.team)} wicket ${x.wkt}</span><span class="val">${x.runs}</span></div>`));
  }
  const mc = typeof pid === 'number' ? `<a href="https://matchcentre.kncb.nl/player/${pid}/" target="_blank" rel="noopener">Matchcentre ↗</a>` : '';
  const go = (x, l) => (x ? `<a class="btn" href="${esc(x.href)}">${l.replace('#', esc(x.name))}</a>` : '');
  clUse(S, { player: pid, skipTiles: new Set(['Matches', 'Runs', 'Average', 'Strike rate', 'Wickets', 'Economy']) });
  const prof = (r.matches.length && CL.playerProfile(r, pid)) || {}, when = st.year || 'since 2020', part = (id, t, x) => (x ? sec(id, `${t} · ${when}`, `<div class="cl">${x}</div>`) : '');
  return {
    crumbs: `<a href="#/players">Players</a> · <a href="#/players/all-time">All-time</a>`, title: esc(name), fb: {}, pid, side: seq >= 0 ? `<div class="chips">${go(AT.seq[seq - 1], '‹ #')}${go(AT.seq[seq + 1], '# ›')}</div>` : '', n: r.matches.length, zero: gone, meta: [E ? `<span class="sub"${E.ks.length ? ` data-tip="${esc(E.ks.join(', '))}"` : ''}>${spanY(E)}${E.k ? ` · highest class ${esc(E.k)}` : ''}</span>` : '', teams.filter(t => t !== NOTEAM).map(tLink).join(' · ') || `No matches in ${yT()}`, mc].filter(Boolean).join(' · '),
    // Order: the chosen season(s) in numbers, the whole career, then the matches and the detail per discipline.
    html: sec('summary', st.year ? `Season ${st.year}` : 'All seasons', `<div class="kpis k7">${k}</div>` + (gone ? card('', empty(`${noFig(`No figures for ${esc(name)} with these filters${st.year ? ` in ${st.year}` : ''}${st.f.teams.length ? ` for ${esc(st.f.teams.join(', '))}` : ''}.`)} The red filters on the side have no results.`)) : ''))
      + (ment.length ? sec('honours', 'In the Jaarverslag', card('', list(ment, 6))) : '')
      + (careerHtml ? sec('career', `Career · travel in time${st.f.teams.length ? ` · ${esc(st.f.teams.join(', '))}` : ''}`, careerHtml) : '')
      + (rowsM.length ? sec('matches', `Matches · ${when}`, (all && all.old ? `<p class="sub" style="margin:0 0 10px">From here on: the ${nf(r.matches.length)} matches with a scorecard (${nf(bat ? bat.runs : 0)} runs, ${nf(bowl ? bowl.wkts : 0)} wickets).</p>` : '') + card('', table(['Date', 'Team', 'Opponent', 'Batting', 'Bowling', 'Fielding', ''], rowsM, 8)) + (prof.team ? `<div class="cl" style="margin-top:var(--gap)">${prof.team}</div>` : '')) : '')
      + part('batting', 'Batting', prof.bat) + (oldY(st.year) || !r.matches.length ? '' : sec('wagon', 'Wagon wheels', wagon)) + part('bowling', 'Bowling', prof.bowl) + part('fielding', 'Fielding', prof.field) + part('partnerships', 'Partnerships', prof.ps),
    after: async () => {
      ttDraw();
      const el = document.getElementById('pw-agg'); if (!el) return;
      const files = await Promise.all(wm.map(m => loadWagon(m.id).catch(() => null)));
      const lines = files.filter(Boolean).flatMap(W => linesOf(W, pid)), z = Array(8).fill(0);
      lines.forEach(([a, , rr]) => { z[Math.floor(a / 45) % 8] += rr; });
      if (!document.body.contains(el)) return;
      el.innerHTML = !wm.length ? empty(`No shot data in ${yS()}.`) : files.some(Boolean) ? wagonPanel(lines, z, [['Matches', files.filter(Boolean).length], ['Scoring shots', lines.length], ['Fours', lines.filter(l => l[2] === 4).length], ['Sixes', lines.filter(l => l[2] >= 5).length]]) : empty('The wagon wheels load from the website.');
    },
  };
}

async function pageMatch(id) {
  let S = null, m = null;
  for (const y of [st.year, ...B.years.slice().reverse()]) { const s = await trySeason(y); const x = s && s.matches.find(mm => String(mm.id) === String(id)); if (x) { S = s; m = x; break; } }
  if (!m) return { crumbs: 'Match', title: 'Match not found', html: card('', empty('This match is not in the data.')) };
  const T = m.teamObj, nm = pid => S.fullName(pid);
  const inns = m.innings.map(inn => {
    const vBat = inn.side === 'v', team = vBat ? T.label : m.opp;
    const link = (pid, v) => (v ? pLink(S, pid) : esc(nm(pid)));
    const bat = table(['Batter', '', 'R:n', 'B:n', '4s:n', '6s:n', 'SR:n'], inn.bat.slice().sort((a, b) => a[1] - b[1]).filter(b => b[6] !== 15).map(b => [link(b[0], vBat), `<span class="sub" style="font-size:12px">${esc(b[7] || '')}</span>`, `<b>${b[2] ?? 0}</b>`, b[3] ?? '—', b[4] || 0, b[5] || 0, b[3] ? nf(b[2] / b[3] * 100, 0) : '—']), 11);
    const bowl = table(['Bowler', 'O:n', 'M:n', 'R:n', 'W:n', 'Econ:n'], inn.bowl.map(w => [link(w[0], !vBat), w[2], w[3] || 0, w[4] || 0, `<b>${w[5] || 0}</b>`, nf(w[2] ? (w[4] || 0) / ((Math.trunc(w[2]) * 6 + Math.round((w[2] % 1) * 10)) / 6) : null, 2)]), 11);
    const dnb = inn.dnb && inn.dnb.length ? `<p class="sub" style="font-size:12px;margin:6px 0 0">Did not bat: ${inn.dnb.map(p => link(p, vBat)).join(', ')}</p>` : '';
    const ex = inn.x && inn.x[0] ? ` · extras ${inn.x[0]}` : '';
    const CLS = ['s1', 's3', 's5', 's4', 's2'];
    const comp = CL.stackBar([...inn.bat.slice().sort((a, b) => a[1] - b[1]).filter(b => b[6] !== 15 && (b[2] || 0) > 0).map((b, i) => ({ label: S.name(b[0]), value: b[2] || 0, cls: CLS[i % CLS.length] })), ...(inn.x && inn.x[0] ? [{ label: 'Extras', value: inn.x[0], cls: 's0' }] : [])]);
    return card(`${vBat ? tLink(team) : esc(team)} <span class="num">${inn.runs ?? '—'}/${inn.wkts ?? '—'}</span> <span class="aside">(${inn.overs ?? '—'} ov${ex})</span>`, `${comp ? `<div style="margin:-2px 0 14px">${comp}</div>` : ''}<div class="split"><div>${bat + dnb}</div><div>${bowl}</div></div>`, 12);
  }).join('');
  const ps = S.rows.pship.filter(p => p.m === m && p.side === 'v'); // in the order of the innings
  // retirements from the ball-by-ball, and the checks that failed
  const vInn = m.innings.filter(i => i.side === 'v');
  const retTxt = vInn.flatMap(i => (i.pr || []).map(([pid, own, score, ov]) => `<div class="lr"><span class="grow">${pLink(S, pid)} retired on <b>${own}</b></span><span class="val" style="font-size:13px">team score ${score} · after ${esc(ov)} ov</span></div>`));
  const pfl = (B.pflags || []).filter(x => String(x[1]) === String(m.id) && x[3] === 'v' && !vInn.some(i => i.pn));
  const pnote = vInn.filter(i => i.pn).map(i => `<p class="sub" style="font-size:12px;margin:10px 0 0">${esc(i.pn)}</p>`).join('') + (retTxt.length ? `<div style="margin-top:10px">${retTxt.join('')}</div>` : '') + (pfl.length ? `<div class="warn"><b>Partnerships estimated (~):</b> the ball-by-ball does not fit the scorecard.<ul>${pfl.flatMap(x => x[7]).map(f => `<li>${esc(f)}</li>`).join('')}</ul></div>` : '');
  const who = t => esc(t).replace(/\{(-?\d+)\}/g, (_, p) => esc(S.name(+p))), bad = vInn.flatMap(i => i.sbad || []), dropped = vInn.reduce((n, i) => n + (i.sdrop || 0), 0);
  const warn = bad.length ? `<div class="warn"><b>No partnerships:</b> the fall of wickets in the Matchcentre can’t be right.<ul>${bad.map(t => `<li>${who(t)}</li>`).join('')}</ul></div>` : dropped ? `<p class="sub" style="font-size:12px;margin:10px 0 0">${dropped} stand${dropped === 1 ? '' : 's'} left out: more runs than the two batters made. A batter retired, so the scorecard does not show who was in.</p>` : '';
  const pships = bad.length ? card('VCC partnerships', warn, 6) : ps.length ? card('VCC partnerships', table(['Wkt:n', 'Runs:n', 'Batters'], ps.map(p => [p.wkt, `<b>${p.runs}${p.unbroken ? '*' : ''}</b>${p.approx ? '~' : ''}${p.retired ? ' <span class="tag" data-tip="Stand ended when a batter retired (from ball-by-ball)">ret</span>' : ''}`, `${pLink(S, p.a)} & ${pLink(S, p.b)}`]), 5) + warn + pnote, 6) : '';
  const wi = WIDX.find(x => String(x.id) === String(m.id));
  const wagon = wi ? card('Wagon wheels', grid(wi.players.map(p => thumb(wi.id, p[0], `<b>${esc(p[1])}</b><br>${p[2]} (${p[3]})`)), 8), pships ? 6 : 12, 'click: timeline & highlights') : '';
  const vids = (m.streams || []).map((v, i) => `<a class="btn" href="https://www.youtube.com/watch?v=${esc(v)}" target="_blank" rel="noopener">▶ Watch on YouTube${m.streams.length > 1 ? ' ' + (i + 1) : ''}</a>`).join(' ');
  return {
    crumbs: `<a href="#/matches">Matches</a> · ${tLink(T.label)}`, noPanel: true, title: `${esc(T.label)} v ${clubLogo(m.oppClub, 30)} ${esc(m.opp)}`,
    meta: `${fmtD(m.date)} · ${esc(T.grade)}${m.round ? ` · round ${esc(m.round)}` : ''} · ${m.home ? 'home' : 'away'}${m.venue ? `, ${esc(m.venue)}` : ''}`,
    side: `<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">${resBadge(m)} <b>${esc(m.leader || m.score || '')}</b> ${vids} <a class="btn" href="https://matchcentre.kncb.nl/match/134453-${m.id}/" target="_blank" rel="noopener">Matchcentre ↗</a></div>`,
    html: sec('scorecard', 'Scorecard', `<div class="grid">${inns}</div>`) + (pships || wagon ? sec('more', 'Partnerships & wagon wheels', `<div class="grid">${pships}${wagon}</div>`) : ''),
  };
}

async function pagePlayers() {
  const S = await season(st.year), tab = ui.ptab || 'bat';
  const r = apply(S);
  const main = new Map(); for (const a of r.apps) { const e = main.get(a.pid) || new Map(); e.set(a.m.teamObj.label, (e.get(a.m.teamObj.label) || 0) + 1); main.set(a.pid, e); }
  const tm = pid => { const e = main.get(pid); return e ? [...e].sort((a, b) => b[1] - a[1])[0][0] : ''; };
  const sortKey = ui.psort || { bat: 'runs', bowl: 'wkts', fld: 'tot' }[tab];
  // without match filters: figures from the history (season totals before the scorecards, yearbook corrections); maidens and the form come from the scorecards
  const A = hist() && !mFilt() ? totAgg(hOk()).per : null, mix = A && mixY(), nameL = b => (b.pi != null ? hName(b.pi) : pLink(S, b.pid)), teamL = b => esc(b.team || tm(b.pid)), yrs = b => b.ys[0] || 9999;
  const srt = (L, k, lower) => L.sort((a, b) => (k === 'ys' ? yrs(a) - yrs(b) : lower ? (a[k] ?? 1e9) - (b[k] ?? 1e9) : (b[k] ?? -1) - (a[k] ?? -1)));
  let head, rows;
  if (tab === 'bat') {
    const L = A ? A.filter(e => e.t.i || e.t.runs).map(({ pi, t, team, ys }) => ({ pi, pid: H.players[pi][0], team, ys, mat: t.m, inns: t.i, no: t.no, runs: t.runs, hs: Math.max(0, t.hs), hsNo: t.hsno, avg: t.avg, sr: t.sr, fifties: t.f50, hundreds: t.f100, fours: t.f4, sixes: t.f6 })) : V.batting(r.bat, r.apps); L.sort((a, b) => b.runs - a.runs); srt(L, sortKey);
    const inn = new Map(); r.bat.slice().sort((a, b) => a.m.date - b.m.date).forEach(b => { if (!inn.has(b.pid)) inn.set(b.pid, []); inn.get(b.pid).push(b); });
    const mx = Math.max(1, ...L.map(b => b.runs));
    head = [['Player'], ['Team'], ['Form'], ['Mat', 'mat'], ['Inn', 'inns'], ['NO', 'no'], ['Runs', 'runs'], ['HS', 'hs'], ['Avg', 'avg'], ['SR', 'sr'], ['50', 'fifties'], ['100', 'hundreds'], ['4s', 'fours'], ['6s', 'sixes']];
    if (mix) { head = [['Player'], ['Team'], ['Years', 'ys'], ['Inn', 'inns'], ['NO', 'no'], ['Runs', 'runs'], ['HS', 'hs'], ['Avg', 'avg']]; rows = L.map(b => [nameL(b), `<span class="sub">${teamL(b)}</span>`, span(b.ys), nf(b.inns), nf(b.no), { bar: b.runs / mx, html: `<b>${nf(b.runs)}</b>` }, `${b.hs}${b.hsNo ? '*' : ''}`, nf(b.avg, 1)]); }
    else rows = L.map(b => [nameL(b), `<span class="sub">${teamL(b)}</span>`, CL.spark(inn.get(b.pid) || []), b.mat, b.inns, b.no, { bar: b.runs / mx, html: `<b>${b.runs}</b>` }, `${b.hs}${b.hsNo ? '*' : ''}`, nf(b.avg, 1), nf(b.sr, 0), b.fifties, b.hundreds, b.fours, b.sixes]);
  } else if (tab === 'bowl') {
    const vb = new Map(V.bowling(r.bowl).map(b => [b.pid, b]));
    const L = A ? A.filter(e => e.t.bballs || e.t.w).map(({ pi, t, team, ys }) => ({ pi, pid: H.players[pi][0], team, ys, balls: t.bballs, overs: ovs(t.bballs), maidens: (vb.get(H.players[pi][0]) || {}).maidens || 0, runs: t.bruns, wkts: t.w, best: t.bw ? `${t.bw}-${t.br}` : '—', avg: t.bavg, econ: t.econ, sr: t.bballs && t.w ? t.bballs / t.w : null, fourW: t.w4, fiveW: t.w5 })) : [...vb.values()].filter(b => b.balls); const lower = ['avg', 'econ', 'sr'].includes(sortKey);
    L.sort((a, b) => a.runs - b.runs); srt(L, sortKey, lower);
    const mx = Math.max(1, ...L.map(b => b.wkts));
    head = [['Player'], ['Team'], ['Overs', 'balls'], ['M', 'maidens'], ['Runs', 'runs'], ['Wkts', 'wkts'], ['Best'], ['Avg', 'avg'], ['Econ', 'econ'], ['SR', 'sr'], ['4w', 'fourW'], ['5w', 'fiveW']];
    if (mix) { head = [['Player'], ['Team'], ['Years', 'ys'], ['Overs', 'balls'], ['Runs', 'runs'], ['Wkts', 'wkts'], ['Avg', 'avg'], ['Econ', 'econ'], ['SR', 'sr']]; rows = L.map(b => [nameL(b), `<span class="sub">${teamL(b)}</span>`, span(b.ys), b.overs || '—', nf(b.runs), { bar: b.wkts / mx, html: `<b>${nf(b.wkts)}</b>` }, nf(b.avg, 1), nf(b.econ, 2), nf(b.sr, 1)]); }
    else rows = L.map(b => [nameL(b), `<span class="sub">${teamL(b)}</span>`, b.overs, b.maidens, b.runs, { bar: b.wkts / mx, html: `<b>${b.wkts}</b>` }, b.best, nf(b.avg, 1), nf(b.econ, 2), nf(b.sr, 1), b.fourW, b.fiveW]);
  } else {
    const L = A ? A.map(({ pi, t, team, ys }) => ({ pi, pid: H.players[pi][0], team, ys, ct: t.ct, st: t.st, ro: t.ro, tot: t.ct + t.st + (mix ? 0 : t.ro) })).filter(f => f.tot) : V.fielding(r.field).filter(f => f.tot); L.sort((a, b) => b.tot - a.tot); srt(L, sortKey);
    head = [['Player'], ['Team'], ['Catches', 'ct'], ['Stumpings', 'st'], ['Run outs', 'ro'], ['Total', 'tot']];
    const mx = Math.max(1, ...L.map(f => f.tot));
    if (mix) { head = [['Player'], ['Team'], ['Years', 'ys'], ['Catches', 'ct'], ['Stumpings', 'st'], ['Total', 'tot']]; rows = L.map(f => [nameL(f), `<span class="sub">${teamL(f)}</span>`, span(f.ys), nf(f.ct), nf(f.st), { bar: f.tot / mx, html: `<b>${nf(f.tot)}</b>` }]); }
    else rows = L.map(f => [nameL(f), `<span class="sub">${teamL(f)}</span>`, f.ct, f.st, f.ro, { bar: f.tot / mx, html: `<b>${f.tot}</b>` }]);
  }
  const th = head.map(([l, k], i) => `<th class="${i > 1 ? 'n' : ''}"${k ? ` data-sort="${k}"` : ''}>${l}${k === sortKey ? ' ↓' : ''}</th>`).join('');
  const tr = c => `<tr>${c.map((x, i) => (x && x.bar != null ? `<td class="n bar" style="--w:${(x.bar * 100).toFixed(1)}%">${x.html}</td>` : `<td class="${i > 1 ? 'n' : ''}">${x}</td>`)).join('')}</tr>`;
  const tbl = rows.length ? `<div class="more"><div class="tw"><table class="t"><thead><tr>${th}</tr></thead><tbody>${rows.slice(0, 15).map(tr).join('')}</tbody>${rows.length > 15 ? `<tbody class="more-rest">${rows.slice(15).map(tr).join('')}</tbody>` : ''}</table></div>${rows.length > 15 ? `<button class="btn more-btn" data-more>Show all (${rows.length})</button>` : ''}</div>` : empty(noFig('No players fit these filters.'));
  return {
    crumbs: 'Players', title: `Players ${yT()}`, meta: SCOPE_LABEL[st.scope] + (mix ? ` · season totals before ${B.years[0]} included` : ''), zero: !rows.length,
    side: `<div class="chips" style="align-items:center;gap:12px">${plSwitch(false)}${chips('ptab', [['bat', 'Batting'], ['bowl', 'Bowling'], ['fld', 'Fielding']], tab)}</div>`,
    fb: {}, n: r.matches.length,
    html: (mix ? sec('table', { bat: 'Batting', bowl: 'Bowling', fld: 'Fielding' }[tab], card('', tbl)) : '') + (!r.matches.length ? '' : sec('chart', mix ? `Chart ${yS()}` : 'Chart', tab === 'fld' ? `<div class="grid">${card('Most dismissals', CL.hbars(V.fielding(r.field).filter(f => f.tot).sort((a, b) => b.tot - a.tot).slice(0, 10).map(f => ({ label: S.fullName(f.pid), labelHtml: pLink(S, f.pid), value: f.tot, valueText: `${f.tot} · ${f.ct} ct${f.st ? ` · ${f.st} st` : ''}${f.ro ? ` · ${f.ro} ro` : ''}` }))), 7, 'top 10')}${card('How the dismissals were made', donut([['Catches', 'ct', 's1'], ['Stumpings', 'st', 's4'], ['Run outs', 'ro', 's5']].map(([l, k2, c]) => ({ label: l, value: V.fielding(r.field).reduce((a, f) => a + f[k2], 0), cls: c })).filter(x => x.value), { center: 'dismissals' }), 5)}</div>`
      : `<div class="grid">${tab === 'bat' ? card('Average v strike rate', scatter(V.batting(r.bat, r.apps).filter(b => b.inns >= 5 && b.avg != null && b.sr != null && b.runs).map(b => ({ x: b.sr, y: b.avg, r: b.runs, rl: 'runs', label: S.name(b.pid), href: `${pH(b.pid)}`, tip: `${S.fullName(b.pid)}\n${b.runs} runs · avg ${nf(b.avg, 1)} · SR ${nf(b.sr, 0)}` })), { xl: 'Strike rate', yl: 'Batting average', labels: 12, W: 1060, H: 380 }), 12, 'batters with 5+ innings')
        : card('Economy v average', scatter(V.bowling(r.bowl).filter(b => b.balls >= 60 && b.wkts >= 3 && b.avg != null).map(b => ({ x: b.econ, y: b.avg, r: b.wkts, rl: 'wickets', label: S.name(b.pid), href: `${pH(b.pid)}`, tip: `${S.fullName(b.pid)}\n${b.wkts} wkts · avg ${nf(b.avg, 1)} · econ ${nf(b.econ, 2)}` })), { xl: 'Economy', yl: 'Bowling average', xf: v => v.toFixed(1), better: 'sw', labels: 12, W: 1060, H: 380 }), 12, 'bowlers with 10+ overs, 3+ wickets')}</div>`))
      + (mix ? '' : sec('table', { bat: 'Batting', bowl: 'Bowling', fld: 'Fielding' }[tab], card('', tbl))),
  };
}

// ---- players of all time: every senior man and woman since 1934, as in the club archive -----------------------------------
// Scope is fixed (Jaarverslag: league and cup, no T20, no friendlies, no youth). List: #/players/all-time · one career: #/players/all-time/<name>~<key>
const AT = { L: null, q: '', so: 'runs', dir: -1, grp: '', dec: 0, kf: '', seq: [], top: 0 };
const Y0 = 1932, YN = () => B.year - Y0 + 1;
const RANK = ['Topklasse', 'Hoofdklasse', 'Reserve Hoofdklasse', '1e klasse', 'Overgangsklasse', '2e klasse', '3e klasse', '4e klasse', 'Zami', 'Zomi', 'Veteranen'], rkK = k => { const i = RANK.indexOf(k); return i < 0 ? 50 : i; };
const plain = s => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase(), ovs = b => (b ? Math.floor(b / 6).toLocaleString('en-GB') + (b % 6 ? '.' + b % 6 : '') : '');
const PV = /^(van|von|de|der|den|ter|ten|te|la|le|el|al|v\.?|d\.?|v\.?d\.?)$/i;
function splitName(n) { // [first, surname, sort key]; 'van der' stays with the surname but does not count when sorting
  n = n.replace(/([A-Z])\.(?=[A-Z][a-z])/g, '$1. ');
  const om = n.match(/^([A-Z][a-z]\S+)((?:\s+(?:v\.?d?\.?|van|ten|ter|de|der|den|d\.))*)\s+([A-Z]\.?)$/); if (om) n = `${om[3].replace('.', '')}.${om[2]} ${om[1]}`;
  const w = n.split(/\s+/); let e = w.length; while (e > 2 && /^(jr|sr)\.?$/i.test(w[e - 1])) e--;
  let i = e - 1; for (let j = 1; j < e - 1; j++) if ((PV.test(w[j]) || /^(Roscam|Aeyelts)$/.test(w[j])) && !/^[A-Z]\.$/.test(w[j])) { i = j; break; }
  const sur = w.slice(i); let k = 0; while (k < sur.length - 1 && PV.test(sur[k])) k++;
  return [w.slice(0, i).join(' '), sur.join(' '), plain(sur.slice(k).join(' ').replace(/^[dl]'/i, ''))];
}
const klOf = m => (B.careers.kl || {})[`${m[6]}|${H.teams[m[2]]}`] || ''; // the name of that season
// Men, from the season of 2010: the new Topklasse came on top, 'Hoofdklasse' became the name of the class below it, until then the 1e klasse
// (yearbooks 2009 and 2010). So through 2009 Hoofdklasse = now Topklasse and 1e klasse = now Hoofdklasse. VCC 2 1996-2000 played in the
// Hoofdklasse for reserve teams: a competition of its own.
const resK = m => m[3] === 0 && m[6] >= 1996 && m[6] <= 2000 && H.teams[m[2]] === 'VCC 2' && klOf(m) === 'Hoofdklasse';
const klNow = m => { const k = klOf(m); return resK(m) ? 'Reserve Hoofdklasse' : m[3] === 0 && m[6] < 2010 ? { Hoofdklasse: 'Topklasse', '1e klasse': 'Hoofdklasse' }[k] || k : k; };
const klTag = m => { const k = klOf(m), n = klNow(m); return resK(m) ? n : esc(k) + (n !== k ? ` <span class="sub" data-tip="${esc(`The ${k} of ${m[6]} is called ${n} since 2010`)}">(now ${esc(n)})</span>` : ''); };
const KTIP = { Topklasse: 'Men: called Hoofdklasse through 2009', Hoofdklasse: 'Men: called 1e klasse through 2009', 'Reserve Hoofdklasse': 'Hoofdklasse for reserve teams, VCC 2 1996–2000' };
function allTime() {
  const h = hist(); if (!h) return null; if (AT.L) return AT.L;
  AT.L = [];
  for (const [pi, all] of h.byP) {
    const rows = all.filter(r => HSC.jv(h.matches[r[0]])); if (!rows.some(r => [2, 3, 4, 8, 9, 10, 13, 14].some(c => r[c]))) continue;
    const t = hAgg(rows, () => true), [key, name] = h.players[pi], [fn, sn, sk] = splitName(name), ys = new Set((B.careers.years || {})[key] || []), ks = new Set(), g = new Set();
    for (const r of rows) { const m = h.matches[r[0]]; if (Number.isInteger(m[6])) ys.add(m[6]); g.add(m[3] === 1 ? 'W' : 'M'); if (klOf(m)) ks.add(klNow(m)); }
    const Y = [...ys].sort((a, b) => a - b), kk = [...ks].sort((a, b) => rkK(a) - rkK(b));
    AT.L.push({ pi, key, name, fn, sn, sk, find: plain(name + ' ' + fn + ' ' + sn), rows, t, Y, b: Y[0] || 0, l: Y[Y.length - 1] || 0, rest: rows.some(r => h.matches[r[0]][6] % 1), ks: kk, k: kk[0] || '', g, href: `${pBase(key)}?y=all&c=jv`, out: t.i - t.no });
  }
  return AT.L;
}
const spanY = e => (e.Y.length ? (e.b === e.l ? String(e.b) : `${e.b}–${e.l}`) : 'up to 2004');
function lifeBar(e) {
  const x = y => y - Y0, runs = []; for (const y of e.Y) { const l = runs[runs.length - 1]; l && l[1] === y - 1 ? l[1] = y : runs.push([y, y]); }
  const tip = e.Y.length ? `${spanY(e)}: ${e.Y.length} season${e.Y.length === 1 ? '' : 's'}${e.rest ? '. Some figures through 2004 have no known year.' : ''}` : 'Played up to 2004, years unknown';
  return `<svg class="life" viewBox="0 0 ${YN()} 10" preserveAspectRatio="none" role="img" aria-label="${esc(tip)}" data-tip="${esc(tip)}">${[1940, 1960, 1980, 2000, 2020].map(y => `<line class="g" x1="${x(y)}" x2="${x(y)}" y1="0" y2="10"/>`).join('')}${e.Y.length ? `<rect class="s" x="${x(e.b)}" y="4.4" width="${e.l - e.b + 1}" height="1.2"/>` + runs.map(([a, b]) => `<rect class="p" x="${x(a)}" y="2" width="${b - a + 1}" height="6"/>`).join('') : `<line class="u" x1="1" x2="${x(2005)}" y1="5" y2="5"/>`}</svg>`;
}
const lifeAxis = () => `<div class="lifex" aria-hidden="true">${[1940, 1960, 1980, 2000, 2020].map(y => `<span style="left:${(y - Y0) / YN() * 100}%">${y}</span>`).join('')}</div>`;
// key, label, sort value, first direction, cell, group, hint
const few = 'Fewer than 10: sorted at the bottom.';
const ATC = [['name', 'Player', e => e.sk, 1], ['yrs', 'Years', e => e.b || 9999, 1], ['life'], ['cls', 'Class', e => (e.k ? rkK(e.k) : 99), 1, null, '', 'Highest class played in, by today’s name (renamed in 2010)'],
  ['i', 'Inn', e => e.t.i, -1, e => nf(e.t.i), 'Batting', 'Innings'], ['runs', 'Runs', e => e.t.runs, -1, e => nf(e.t.runs), 'Batting'], ['hs', 'HS', e => e.t.hs + e.t.hsno / 2, -1, e => (e.t.hs > 0 ? e.t.hs + (e.t.hsno ? '*' : '') : ''), 'Batting', 'Highest score, * = not out'], ['avg', 'Avg', e => (e.t.avg == null ? -2 : e.out >= 10 ? e.t.avg : -1 + e.t.avg / 1e4), -1, e => (e.t.avg == null ? '' : nf(e.t.avg, 1)), 'Batting', 'Runs per dismissal. ' + few],
  ['bballs', 'Overs', e => e.t.bballs, -1, e => ovs(e.t.bballs), 'Bowling'], ['w', 'Wkts', e => e.t.w, -1, e => nf(e.t.w), 'Bowling', 'Wickets'], ['bavg', 'Avg', e => (e.t.bavg == null ? 1e6 : e.t.w >= 10 ? e.t.bavg : 1e4 + e.t.bavg), 1, e => (e.t.bavg == null ? '' : nf(e.t.bavg, 1)), 'Bowling', 'Runs conceded per wicket. ' + few],
  ['ct', 'Ct', e => e.t.ct, -1, e => nf(e.t.ct), 'Fielding', 'Catches'], ['st', 'St', e => e.t.st, -1, e => nf(e.t.st), 'Fielding', 'Stumpings']];
const ATN = ATC.slice(4), gr1 = i => i === 0 || ATN[i][5] !== ATN[i - 1][5], NIL = '<span class="nil">–</span>';
const plSwitch = all => `<div class="fseg pls" role="group" aria-label="Period"><a href="#/players${qs()}" aria-current="${!all}">${yT()}</a><a href="#/players/all-time" aria-current="${!!all}">All-time</a></div>`;
function atList() {
  const box = document.getElementById('at-list'); if (!box) return; const L = AT.L, q = plain(AT.q);
  const G = e => !AT.grp || e.g.has(AT.grp), D = e => !AT.dec || e.Y.some(y => y >= AT.dec && y < AT.dec + 10), K = e => !AT.kf || e.ks.includes(AT.kf), Q = e => !q || e.find.includes(q);
  const base = L.filter(e => G(e) && Q(e)), forD = base.filter(K), forK = base.filter(D), per = {}; forD.forEach(e => e.Y.forEach(y => { per[y] = (per[y] || 0) + 1; })); const mx = Math.max(1, ...Object.values(per));
  document.getElementById('at-dec').innerHTML = Array.from({ length: Math.floor((B.year - 1930) / 10) + 1 }, (_, i) => 1930 + i * 10).map(d => `<button data-atd="${d}" aria-pressed="${AT.dec === d}" data-tip="${forD.filter(e => e.Y.some(y => y >= d && y < d + 10)).length} players with a known season"><span class="hb">${Array.from({ length: 10 }, (_, i) => `<i style="height:${((per[d + i] || 0) / mx * 100).toFixed(1)}%"></i>`).join('')}</span>${d}s</button>`).join('');
  document.getElementById('at-cls').innerHTML = RANK.map(k => { const n = forK.filter(e => e.ks.includes(k)).length; return n || k === AT.kf ? `<button class="chip" data-atk="${k}"${KTIP[k] ? ` data-tip="${KTIP[k]}"` : ''} aria-pressed="${k === AT.kf}">${k} <span class="sub">${n}</span></button>` : ''; }).join('');
  document.querySelectorAll('[data-atg]').forEach(b => b.setAttribute('aria-pressed', b.dataset.atg === AT.grp));
  const c = ATC.find(x => x[0] === AT.so), cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  const R = L.filter(e => G(e) && D(e) && K(e) && Q(e)).sort((a, b) => AT.dir * cmp(c[2](a), c[2](b)) || cmp(a.sk, b.sk) || cmp(a.fn, b.fn)); AT.seq = R;
  document.getElementById('at-n').textContent = R.length === L.length ? `${nf(L.length)} players` : `${nf(R.length)} of ${nf(L.length)} players`;
  document.getElementById('at-clear').hidden = !(AT.q || AT.grp || AT.dec || AT.kf);
  const bar = ['i', 'runs', 'hs', 'bballs', 'w', 'ct', 'st'].includes(AT.so), top = bar ? Math.max(1, ...R.map(e => e.t[AT.so])) : 1;
  const th = ([k, l, , , , , t], i) => `<th class="${i === 0 ? 'nm' : i > 3 ? 'n' + (gr1(i - 4) ? ' gr' : '') : ''}"${k === AT.so ? ` aria-sort="${AT.dir > 0 ? 'ascending' : 'descending'}"` : ''}>${k === 'life' ? lifeAxis() : `<button data-ats="${k}"${t ? ` data-tip="${esc(t)}"` : ''}>${l}${k === AT.so ? (AT.dir > 0 ? ' ↑' : ' ↓') : ''}</button>`}</th>`;
  box.innerHTML = R.length ? `<table class="t at"><thead><tr class="gh"><th class="nm"></th><th></th><th></th><th></th><th class="gr" colspan="4">Batting</th><th class="gr" colspan="3">Bowling</th><th class="gr" colspan="2">Fielding</th></tr><tr>${ATC.map(th).join('')}</tr></thead><tbody>${R.slice(0, AT.n || 100).map(e => `<tr class="link" data-href="${esc(e.href)}"><td class="nm"><a href="${esc(e.href)}">${esc(e.fn)} <b>${esc(e.sn)}</b></a></td><td class="yr">${spanY(e)}</td><td>${lifeBar(e)}</td><td class="yr"${e.ks.length > 1 ? ` data-tip="${esc(e.ks.join(', '))}"` : ''}>${esc(e.k) || NIL}</td>${ATN.map((x, i) => { const v = x[4](e), z = !v || v === '0', on = bar && x[0] === AT.so && !z; return `<td class="n${gr1(i) ? ' gr' : ''}${on ? ' bar' : ''}"${on ? ` style="--w:${(e.t[AT.so] / top * 100).toFixed(1)}%"` : ''}>${z ? NIL : on ? `<b>${v}</b>` : v}</td>`; }).join('')}</tr>`).join('')}</tbody></table>${R.length > (AT.n || 100) ? `<div class="morebar"><button class="btn" data-atn="${(AT.n || 100) + 100}">Show 100 more</button><button class="btn" data-atn="99999">Show all ${nf(R.length)}</button></div>` : ''}` : empty('No players match these filters.');
}
async function pageAllTime() {
  const L = allTime(); if (!L) return { crumbs: 'Players', title: 'All-time players', html: card('', empty('No history data in this build.')), noPanel: true };
  return {
    crumbs: 'Players', title: 'All-time players', meta: 'Senior men and women, league and cup matches. No T20, friendlies or youth.', side: plSwitch(true), noPanel: true, wide: true,
    html: `<div class="c atc"><div class="atf"><input class="btn" id="at-q" type="search" placeholder="Search a name…" aria-label="Search a name" value="${esc(AT.q)}"><div class="fseg" role="group" aria-label="Men or women">${[['', 'All'], ['M', 'Men'], ['W', 'Women']].map(([v, l]) => `<button data-atg="${v}">${l}</button>`).join('')}</div><div class="chips sm" id="at-cls" role="group" aria-label="Ever played in class"></div><span class="atn"><span id="at-n" aria-live="polite"></span><button class="lnk" id="at-clear" hidden>Clear filters</button></span></div>
      <div class="atd" id="at-dec" role="group" aria-label="Active in decade"></div><div class="atw" id="at-list"></div>
      <p class="sub atk"><span><i class="p"></i>season with figures</span><span><i class="s"></i>no figures, or did not play</span><span><i class="u"></i>up to 2004, years unknown</span></p></div>`,
    after: () => { atList(); if (AT.back) scrollTo(0, AT.top || 0); AT.back = false; }, // back from a player: same place in the list
  };
}
document.addEventListener('click', ev => {
  if (!document.getElementById('at-list')) return;
  const mo = ev.target.closest('[data-atn]'); if (mo) { AT.n = +mo.dataset.atn; return atList(); }
  const b = ev.target.closest('[data-ats],[data-atg],[data-atk],[data-atd],#at-clear'); if (!b) return; const d = b.dataset; let again = '';
  if (d.ats) { if (AT.so === d.ats) AT.dir = -AT.dir; else { AT.so = d.ats; AT.dir = ATC.find(x => x[0] === d.ats)[3]; } again = `[data-ats="${d.ats}"]`; }
  else if (d.atg != null) AT.grp = d.atg;
  else if (d.atk) { AT.kf = AT.kf === d.atk ? '' : d.atk; again = `[data-atk="${d.atk}"]`; }
  else if (d.atd) { AT.dec = AT.dec === +d.atd ? 0 : +d.atd; again = `[data-atd="${d.atd}"]`; }
  else { AT.q = AT.grp = AT.kf = ''; AT.dec = 0; const q = document.getElementById('at-q'); q.value = ''; q.focus(); }
  atList(); atTop(); if (again) document.querySelector(again)?.focus({ preventScroll: true });
});
document.addEventListener('input', ev => { if (ev.target.id === 'at-q') { AT.q = ev.target.value.trim(); atList(); atTop(); } });
function atTop() { const w = document.getElementById('at-list'), y = w.getBoundingClientRect().top; if (y < 68) scrollBy(0, y - 80); } // filter or sort far down the list: back to its start
addEventListener('scroll', () => { if (document.getElementById('at-list')) AT.top = scrollY; }, { passive: true });

async function pageMatches() {
  if (oldY(st.year)) { await season(st.year); return needCards('Matches'); }
  const S = await season(st.year);
  const r = apply(S);
  const ms = r.matches.slice().sort((a, b) => b.date - a.date), sm = V.summary(r);
  const rows = ms.map(m => ({ href: `#/match/${m.id}`, cls: 'link', cells: [fmtD(m.date), tLink(m.teamObj.label), oppCell(m), m.home ? '<span class="tag">H</span>' : '<span class="tag">A</span>', resBadge(m), `<span class="sub">${esc(m.score || m.leader || '')}</span>`, (m.streams || []).length ? `<a href="https://www.youtube.com/watch?v=${esc(m.streams[0])}" target="_blank" rel="noopener" data-tip="Watch on YouTube">▶</a>` : ''] }));
  return {
    crumbs: 'Matches', title: `Matches ${yS()}`, cards: true, meta: `${SCOPE_LABEL[st.scope]} · ${sm.played} played · ${sm.won} won · ${sm.lost} lost`,
    fb: {}, n: r.matches.length,
    html: (ms.length ? sec('charts', 'Charts', `<div class="grid">${card('Results per month', CL.columns([...new Set(r.matches.map(m => m.month))].sort((a, b) => a - b).map(mo => { const x = r.matches.filter(m => m.month === mo), w = x.filter(m => m.result === 'W').length, l = x.filter(m => m.result === 'L').length; return { label: MON[mo], segs: [{ value: w, cls: 's1' }, { value: l, cls: 's3' }, { value: x.length - w - l, cls: 's0' }], tip: `${MON[mo]}: ${x.length} matches\nWon ${w} · Lost ${l}` }; }), { legend: '<ul class="legend"><li><i class="s1"></i>Won</li><li><i class="s3"></i>Lost</li><li><i class="s0"></i>Other</li></ul>' }), 5)}${card('Result split', donut([{ label: 'Won', value: sm.won, cls: 's1' }, { label: 'Lost', value: sm.lost, cls: 's3' }, { label: 'Tied, drawn or abandoned', value: sm.other, cls: 's0' }].filter(x => x.value), { center: 'matches' }), 3)}${card('Home and away', CL.pairBars([['Home', ms.filter(m => m.home)], ['Away', ms.filter(m => !m.home)], ['Batting first', ms.filter(m => m.battedFirst === 'v')], ['Batting second', ms.filter(m => m.battedFirst === 'o')]].map(([l, x]) => ({ label: l, a: x.filter(m => m.result === 'W').length, b: x.filter(m => m.result === 'L').length })), 'Won', 'Lost'), 4)}${ms.length <= 40 ? card('Match by match', CL.dumbbell(ms.slice().reverse()), 12, 'VCC total v opponent total') : ''}</div>`) : '')
      + sec('list', 'Matches', card('', table(['Date', 'Team', 'Opponent', '', 'Result', 'Score', ''], rows, 15))),
  };
}

// Dates in the record lists come as text ('16.05.93', '29-5-2026'): always '16 May 1993'. Two-digit years after this season are 19xx (the club dates from 1932).
function txtDate(s) {
  const t = String(s ?? '').trim(), m = /^(\d{1,2})[.\-\/](\d{1,2})[.\-\/](\d{2}|\d{4})$/.exec(t);
  if (!m || +m[2] < 1 || +m[2] > 12) return esc(t);
  let y = +m[3]; if (m[3].length === 2) y += y > B.year % 100 ? 1900 : 2000;
  return `${String(+m[1]).padStart(2, '0')} ${MON[+m[2] - 1]} ${y}`;
}
const oppDate = (opp, date) => `${opp ? `<span class="opp">${clubLogo(opp)}v ${esc(opp)}</span>` : ''}<br><span class="sub">${txtDate(date)}</span>`;
const twoLines = (a, ar, b, br) => `${esc(a || '')}${ar != null && ar !== '' ? ` <span class="sub">${esc(ar)}</span>` : ''}<br>${esc(b || '')}${br != null && br !== '' ? ` <span class="sub">${esc(br)}</span>` : ''}`;

// All Time Greats, women: yearbook season totals 1982-2020 (no T20) plus every match since 2021, so the lists can include T20 and active players.
function atgWomen(fmt, who) {
  const h = hist(); if (!h) return null;
  const okM = m => m[3] === 1 && !(m[4] & 2) && (fmt === 'all' || (fmt === 't20' ? m[4] & 1 : !(m[4] & 1)));
  const active = new Set(h.rows.filter(r => h.matches[r[0]][6] === B.year && !(h.matches[r[0]][4] & 2)).map(r => r[1]));
  const L = [];
  for (const [pi, rows] of h.byP) {
    if (who === 'retired' && active.has(pi)) continue;
    const t = hAgg(rows, okM); if (!t.m && !t.old) continue;
    const last = Math.max(...rows.filter(r => okM(h.matches[r[0]])).map(r => h.matches[r[0]][6]));
    L.push({ pi, t, last });
  }
  const top = (key, f) => L.filter(x => key(x.t) > 0).sort((a, b) => key(b.t) - key(a.t) || f(a.t, b.t)).map((x, i) => ({ ...x, rank: i + 1 }));
  return { bat: top(t => t.runs, (a, b) => (b.avg || 0) - (a.avg || 0)), bowl: top(t => t.w, (a, b) => (a.bavg || 0) - (b.bavg || 0)), field: top(t => t.ct + t.st, (a, b) => b.ct - a.ct) };
}

async function pageRecords(focus) {
  const J = B.jv || {}, R = J.records;
  if (!R) return { crumbs: 'Records', title: 'Records', html: card('', empty('No records file in this build.')) };
  const pn = (name, pid) => (pid ? `<a href="${pH(pid)}">${esc(name)}</a>` : esc(name));
  const nl = v => (typeof v === 'number' ? v.toLocaleString('en-GB') : esc(v ?? '—'));
  const cid = (id, html) => html.replace('<div class="c ', `<div id="r-${id}" class="c `);
  // bekers
  const bk = J.beker ? [['senior', 'Joop van Tuijl Beker'], ['youth', 'Joop van Tuijl Beker · youth']].map(([k, l]) => cid(`beker-${k}`, card(l, table(['#:n', 'Player', `Avg ${J.beker.from}-${String(J.beker.year - 1).slice(2)}:n`, `Avg ${J.beker.year}:n`, 'Progress:n'], (J.beker[k] || []).map((x, i) => [i + 1, pn(x.name, x.pid), nf(x.prevAvg, 2), nf(x.avg, 2), `<b class="up">+${nf(x.diff, 2)}</b>`]), 5), 6, 'best progressing average'))).join('') : '';
  const bekers = `<div class="grid">${bk}${cid('opening', card('Openingsbokaal', table(['#:n', 'Player', 'Times opened:n', 'HS as opener:n'], (R.opening || []).map(x => [x.rank, pn(x.name, x.pid), x.n, `<b>${esc(x.hs)}</b>`]), 5), 6, 'highest score as opener'))}${cid('bowling', card('Bowlingbeker', table(['#:n', 'Player', 'Wkts:n', 'Avg:n'], (R.bowling || []).map(x => [x.rank, pn(x.name, x.pid), `<b>${x.wkts}</b>`, nf(x.avg, 2)]), 5), 6, 'most wickets'))}${cid('fielding', card('Fieldingbeker', table(['#:n', 'Player', 'Catches:n'], (R.fielding || []).map(x => [x.rank, pn(x.name, x.pid), `<b>${x.ct}</b>`]), 5), 6, 'catches as fielder'))}${cid('keeper', card('Wicketkeepersbeker', table(['#:n', 'Player', 'Ct:n', 'St:n', 'Total:n'], (R.keeper || []).map(x => [x.rank, pn(x.name, x.pid), x.ctwk, x.st, `<b>${x.tot}</b>`]), 5), 6, 'keeper catches + stumpings'))}</div>`;
  // milestones
  const mr = J.milestones?.rows || [], catL = { runs: 'runs', wkts: 'wickets', ct: 'catches' };
  // the gain this season as a bar from 'before' to 'now', the milestone as a tick
  const mbar = x => { const top = Math.max(x.after, x.milestone) * 1.04, p = v => (v / top * 100).toFixed(1); return `<div class="mbar" data-tip="${esc(`${nl(x.before)} → ${nl(x.after)}, milestone ${x.milestone}`)}"><i style="width:${p(x.before)}%"></i><i class="g" style="left:${p(x.before)}%;width:${p(x.after - x.before)}%"></i><b style="left:${p(x.milestone)}%"></b></div>`; };
  const miles = mr.length ? card('', table(['Player', 'Milestone:n', 'Before:n', 'Now:n', 'This season', ''], mr.map(x => [pn(x.name, x.id), `<b>${x.milestone.toLocaleString('en-GB')}</b> ${catL[x.cat] || x.cat}`, nl(x.before), nl(x.after), mbar(x), `<span class="tag">${x.sec === 'dames' ? 'Women' : 'Men'}</span>`]), 10)) : '';
  // partnerships: batters on two lines, opponent and date on two lines
  const newRec = (R.newRecords || []).map(x => `<div class="lr"><span class="grow"><b>${esc(x.team)}</b> · wicket ${x.wkt}<br>${pn(x.a, x.pa)}<br>${pn(x.b, x.pb)}<br><span class="sub" style="font-size:12px">v ${esc(x.opp)} · ${txtDate(x.date)} · old record ${x.old}</span></span><a class="val" href="${esc(x.url)}" target="_blank" rel="noopener">${x.runs}</a></div>`);
  const allRec = (R.recordsAll || []).map(x => [x.wkt, `<b>${x.runs}${x.notout ? '*' : ''}</b>`, twoLines(x.a, x.ar, x.b, x.br), esc(x.team), oppDate(x.opp, x.date)]);
  const rtTeams = Object.keys(R.recordTable || {}), rt = rtTeams.includes(ui.rteam) ? ui.rteam : rtTeams[0];
  const rtRows = (R.recordTable?.[rt] || []).map(x => [x.wkt, `<b>${x.runs ?? '—'}${x.notout ? '*' : ''}</b>`, twoLines(x.a, null, x.b, null), oppDate(x.opp, x.date)]);
  const p75Teams = [...new Set((R.p75 || []).map(x => x.team))], pt = p75Teams.includes(ui.p75) ? ui.p75 : '';
  const p75 = (R.p75 || []).filter(x => !pt || x.team === pt).map(x => [`<b>${esc(x.runs)}</b>`, x.wkt, twoLines(x.by, x.byScore, x.and, x.andScore), esc(x.team), oppDate(x.opponent, x.date)]);
  const recYear = x => { const m = /(\d{2,4})\s*$/.exec(String(x.date || '')); if (!m) return null; let y = +m[1]; if (m[1].length === 2) y += y > B.year % 100 ? 1900 : 2000; return y; };
  const recCols = (R.recordsAll || []).length ? card('Club record per wicket', CL.columns((R.recordsAll || []).map(x => { const y = recYear(x); return { label: `${x.wkt}`, segs: [{ value: x.runs, cls: y && y >= 2000 ? 's1' : 's3' }], tip: `Wicket ${x.wkt}: ${x.runs}${x.notout ? '*' : ''}\n${x.a} & ${x.b}\n${x.team} v ${x.opp}, ${y || ''}` }; }), { legend: '<ul class="legend"><li><i class="s1"></i>Set since 2000</li><li><i class="s3"></i>Before 2000</li></ul>' }), 6, 'runs per wicket') : '';
  const pCount = [...(R.p75 || []).reduce((mp, x) => mp.set(x.team, (mp.get(x.team) || 0) + 1), new Map())].sort((a, b) => b[1] - a[1]);
  const p75Chart = pCount.length ? card(`Stands over 75 in ${R.year}`, CL.hbars(pCount.map(([t, n]) => ({ label: t, labelHtml: tLink(t), value: n, valueText: String(n) }))), 6, 'per team') : '';
  const parts = `<div class="grid">${recCols}${p75Chart}${newRec.length ? card(`New team records ${R.year}`, list(newRec, 5), 12) : ''}${card('Club records per wicket', table(['Wkt:n', 'Runs:n', 'Batters', 'Team', 'Opponent'], allRec, 10), 6)}${card('Team records', `<div style="margin:-4px 0 10px">${chips('rteam', rtTeams.map(t => [t, esc(t)]), rt)}</div>` + table(['Wkt:n', 'Runs:n', 'Batters', 'Opponent'], rtRows, 10), 6)}${card(`Partnerships over 75 in ${R.year}`, `<div style="margin:-4px 0 10px">${chips('p75', [['', 'All teams'], ...p75Teams.map(t => [t, esc(t)])], pt)}</div>` + table(['Runs:n', 'Wkt:n', 'Batters', 'Team', 'Opponent'], p75, 8))}</div>`;
  // all time greats
  const women = ui.atg === 'dames', fmt = ui.atgf || 'all', who = ui.atgw || 'retired';
  let atg = '', G = null; // G: the three top-10 bar charts above the lists
  if (!women && R.atg) {
    const s = R.atg;
    G = [['Runs', s.bat || [], x => x.runs, x => pn(x.name, x.id), x => x.name, x => `avg ${nf(x.avg, 1)}`], ['Wickets', s.bowl || [], x => x.wkts, x => pn(x.name, x.id), x => x.name, x => `avg ${nf(x.bavg, 1)}`], ['Catches & stumpings', s.field || [], x => x.ct + (x.st || 0), x => pn(x.name, x.id), x => x.name, x => `${x.ct} ct${x.st ? ` · ${x.st} st` : ''}`]];
    atg = `<div class="grid">${card('Runs', table(['#:n', 'Player', 'Runs:n', 'Avg:n', 'Last:n'], (s.bat || []).map(x => [x.rank, pn(x.name, x.id), `<b>${nl(x.runs)}</b>`, nf(x.avg, 2), x.lastPlayed || '—']), 10), 4)}${card('Wickets', table(['#:n', 'Player', 'Wkts:n', 'Avg:n', 'Last:n'], (s.bowl || []).map(x => [x.rank, pn(x.name, x.id), `<b>${nl(x.wkts)}</b>`, nf(x.bavg, 2), x.lastPlayed || '—']), 10), 4)}${card('Catches & stumpings', table(['#:n', 'Player', 'Ct:n', 'St:n', 'Last:n'], (s.field || []).map(x => [x.rank, pn(x.name, x.id), `<b>${nl(x.ct)}</b>`, x.st || 0, x.lastPlayed || '—']), 10), 4)}</div><p class="sub" style="font-size:12px">Men: career totals from the club's records since 1932, senior competitions without T20, for players who did not play in ${R.year}.</p>`;
  } else if (women) {
    const s = atgWomen(fmt, who);
    const nm = x => hName(x.pi);
    if (s) G = [['Runs', s.bat, x => x.t.runs, nm, x => hist().players[x.pi][1], x => `avg ${nf(x.t.avg, 1)}`], ['Wickets', s.bowl, x => x.t.w, nm, x => hist().players[x.pi][1], x => `avg ${nf(x.t.bavg, 1)}`], ['Catches & stumpings', s.field, x => x.t.ct + x.t.st, nm, x => hist().players[x.pi][1], x => `${x.t.ct} ct${x.t.st ? ` · ${x.t.st} st` : ''}`]];
    atg = s ? `<div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:10px">${chips('atgf', [['all', 'All formats'], ['50', '50 overs'], ['t20', 'T20']], fmt)}${chips('atgw', [['retired', `Not active in ${B.year}`], ['all', 'Everyone']], who)}</div><div class="grid">${card('Runs', table(['#:n', 'Player', 'Runs:n', 'Avg:n', 'Last:n'], s.bat.map(x => [x.rank, nm(x), `<b>${nl(x.t.runs)}</b>`, nf(x.t.avg, 2), x.last]), 10), 4)}${card('Wickets', table(['#:n', 'Player', 'Wkts:n', 'Avg:n', 'Last:n'], s.bowl.map(x => [x.rank, nm(x), `<b>${x.t.w}</b>`, nf(x.t.bavg, 2), x.last]), 10), 4)}${card('Catches & stumpings', table(['#:n', 'Player', 'Ct:n', 'St:n', 'Last:n'], s.field.map(x => [x.rank, nm(x), `<b>${x.t.ct}</b>`, x.t.st, x.last]), 10), 4)}</div><p class="sub" style="font-size:12px">Women: career totals in the women's competitions (VCC Women and the HCC-VCC Combinatie) from the yearbooks since 1982 and every match since 2021. The yearbooks have no figures per player for 1986–1993, 1996, 2001 and 2002, there was no women's team from 2004 to 2011, and T20 counts only from 2021. Averages leave out the runs and wickets that were printed only as a career total. Friendlies left out.</p>` : card('', empty('History data is not in this build.'));
  }
  // innings with a retirement whose ball-by-ball does not fit the card: the stands stay estimated (~), listed so they can be fixed
  // fall of wickets that can't be right (stats.js standIssues): those stands count nowhere
  const CS = await season(st.year), fchk = CS.data.matches.filter(m => m.teamObj && SCOPE[st.scope](m.teamObj)).flatMap(m => m.innings.filter(i => i.side === 'v' && i.sbad).map(i => [m, i])).sort((a, b) => b[0].date - a[0].date).map(([m, i]) => ({ href: `#/match/${m.id}`, cls: 'link', cells: [fmtD(m.date), tLink(m.teamObj.label), oppCell(m), `<span class="sub" style="font-size:12px">${i.sbad.map(t => esc(t).replace(/\{(-?\d+)\}/g, (_, p) => esc(CS.name(+p)))).join('<br>')}</span>`] }));
  const pchk = (B.pflags || []).filter(x => x[3] === 'v').sort((a, b) => b[4] - a[4]).map(x => ({ href: `#/match/${x[1]}`, cls: 'link', cells: [fmtD(x[4]), `<span class="opp">${clubLogo(x[6])}${esc(x[5])}</span>`, `<span class="sub" style="font-size:12px">${x[7].map(esc).join('<br>')}</span>`] }));
  const glance = G ? `<div class="grid">${G.map(([t, L, v, h, n, sub]) => card(t, CL.hbars(L.slice(0, 10).map(x => ({ label: n(x), labelHtml: h(x), value: v(x), valueText: `${nf(v(x))} · ${sub(x)}` }))), 4, 'top 10')).join('')}</div>` : '';
  atg = `<div style="margin-bottom:10px">${chips('atg', [['men', 'Men'], ['dames', 'Women']], women ? 'dames' : 'men')}</div>` + (women ? atg.replace('<div class="grid">', glance + '<div class="grid">') : glance + atg);
  return {
    crumbs: 'Records', title: `Records & bekers ${R.year}`, noPanel: true, meta: 'Senior men without T20 and friendlies, unless a list says otherwise',
    html: sec('bekers', 'Bekers', bekers) + (miles ? sec('milestones', 'Milestones', miles) : '') + sec('partnerships', 'Partnerships', parts) + sec('atg', 'All Time Greats', atg)
      + (pchk.length || fchk.length ? sec('pchecks', 'Partnership checks', (fchk.length ? `<div style="margin-bottom:var(--gap)">${card(`Impossible fall of wickets, ${yS()}`, table(['Date', 'Team', 'Opponent', 'What can’t be right'], fchk, 10), 12, 'these stands count nowhere · as entered in the Matchcentre')}</div>` : '') + card('Retired batters', table(['Date', 'Opponent', 'Why the stands are estimated'], pchk, 8), 12, 'VCC innings with a retired batter where the ball-by-ball does not fit the scorecard')) : ''),
    focus: focus ? `r-${focus}` : null,
  };
}

// ---- standings: final positions of every VCC team on one page, then the full tables ---------------------------------------------
const ROUND = { QF: 'Quarter-final', SF: 'Semi-final', GF: 'Final', GF1: 'Final', GF2: 'Final', EF: 'Elimination final', PF: 'Preliminary final' };
const ordn = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
// Standings race: one table at a time (chips), points after each match day, ending on the official table. xs: standingFor() entries.
function standRace(xs) {
  const seen = new Set(), rp = xs.filter(x => x.pool.race && x.pool.race.m.length > 1 && !seen.has(x.pool) && seen.add(x.pool)), X = rp[Math.min(+ui.srp || 0, rp.length - 1)];
  if (!X) return '';
  const cur = X.pool;
  {
    const R = cur.race, u = R.u === 'wins' ? 'wins' : 'pts', tot = new Map(cur.rows.map((r, i) => [i, 0])), frames = [], days = new Map();
    for (const m of R.m) { const k = fmtD(m[0]); if (!days.has(k)) days.set(k, []); days.get(k).push(m); }
    let n = 0;
    for (const [k, ms] of days) { for (const m of ms) { tot.set(m[1], tot.get(m[1]) + m[2]); tot.set(m[3], tot.get(m[3]) + m[4]); n++; } frames.push({ big: k.slice(0, 6), sub: `${n} of ${R.m.length} matches · ${u === 'wins' ? 'wins' : 'points'}`, vals: new Map(tot) }); }
    if (u === 'pts' && cur.rows.some((r, i) => r.pts != null && r.pts !== tot.get(i))) frames.push({ big: 'Final', sub: 'official table (deductions, bonus)', vals: new Map(cur.rows.map((r, i) => [i, r.pts ?? 0])) });
    const who = new Map(cur.rows.map((r, i) => [i, { name: r.team, href: '', img: R.e[i] ? `<img width="18" height="18" alt="" src="https://api.resultsvault.co.uk/logo.ashx?txt=${enc(r.team)}&width=60&mode=2&entityid=${R.e[i]}">` : '' }]));
    const color = new Map(cur.rows.map((r, i) => [i, r.vcc ? '#003366' : '#9fb0c6']));
    RC = { frames, who, teamOf: new Map(), color, idx: 0, timer: null, hide: new Set(), el: null, n: cur.rows.length, zero: true, order: new Map(cur.rows.map((r, i) => [i, i])) }; RC.id = RCS.push(RC) - 1;
    const lab = x => `${esc(x.grade)}${x.pool.name && x.pool.name !== x.grade ? ' · ' + esc(x.pool.name) : ''}`;
    return card(`Race to the table · ${lab(X)}`, `${rp.length > 1 ? `<div style="margin:-4px 0 10px">${chips('srp', rp.map((x, i) => [i, lab(x)]), rp.indexOf(X))}</div>` : ''}<div class="race" data-rid="${RC.id}" style="height:${cur.rows.length * RROW + 6}px"><div class="rbig"><b></b><span></span></div></div><div class="rctl"><button class="rplay" data-race="play" data-rid="${RC.id}" aria-label="Play">▶</button><input type="range" min="0" max="${frames.length - 1}" value="0" data-race-scrub="${RC.id}" aria-label="Moment"><span class="sub rlab">${esc(frames[0].big)} – ${esc(frames[frames.length - 1].big)}</span></div>`, 12, u === 'wins' ? 'wins per match day (this table has no points)' : `points per match day · ${R.fit[0]} per win${R.fit[1] ? ` · ${R.fit[1]} per tie` : ''}${R.fit[2] ? ` · ${R.fit[2]} no result` : ''}`);
  }
}
async function pageStandings() {
  if (oldY(st.year)) { const T = teamLabels(SEAS[st.year] || await season(st.year)); return needCards('Standings', T.length ? `<div style="margin-top:var(--gap)">${card(`Classes in ${st.year}`, table(['Team', 'Class'], T.map(t => [tLink(t.label), esc(t.grades[0].grade) || '—']), 12), 6, 'final positions are not in the data')}</div>` : ''); }
  // all seasons: where each team finished, season by season (darker = higher up the table)
  if (!st.year) {
    const S0 = await season(0), keep = new Set(teamLabels(S0).map(t => t.label));
    const ys = B.years.slice(), Ss = await Promise.all(ys.map(trySeason)), labels = new Map();
    ys.forEach((y, i) => { const S = Ss[i]; if (!S) return; for (const T of teamLabels(S, t => keep.has(t.label))) for (const x of standingFor(S, T.label)) { const e = labels.get(T.label) || { T, by: {} }; (e.by[y] = e.by[y] || []).push(x); labels.set(T.label, e); } });
    const L = [...labels.values()];
    const GO = { Senior: 0, Women: 1, Youth: 2 }, lk = l => l.replace(/^VCC /, '').replace(/^(\d)/, '0$1'); // VCC 1…5 first, then LK, Zami; youth by age
    L.sort((a, b) => (GO[a.T.group] ?? 3) - (GO[b.T.group] ?? 3) || lk(a.T.label).localeCompare(lk(b.T.label), 'nl', { numeric: true }));
    const hm = heat(L.map(e => ({ html: tLink(e.T.label) })), ys.map(String), (i, j) => { const xs = L[i].by[ys[j]]; if (!xs) return null; const x = xs[0]; return { v: 1 - (x.row.rank - 1) / Math.max(1, x.of - 1), txt: xs.map(z => `${z.row.rank}/${z.of}`).join(' · '), tip: xs.map(z => `${ys[j]} ${z.grade}${z.pool.name ? ' · ' + z.pool.name : ''}: ${ordn(z.row.rank)} of ${z.of}, ${z.row.pts} pts`).join('\n'), href: `#/team/${enc(L[i].T.label)}?y=${ys[j]}` }; });
    return { crumbs: 'Standings', title: `Standings ${yS()}`, meta: SCOPE_LABEL[st.scope], html: sec('positions', 'Final positions per season', card('', L.length ? hm : empty('No tables.'), 12, 'position / teams in the table · darker = higher')) };
  }
  const S = await season(st.year), sd = S.data.standings || [];
  const T = teamLabels(S), rows = [];
  for (const t of T) for (const x of standingFor(S, t.label)) {
    const s = x.sd, po = s.playoffs.filter(m => m.teams.some(y => y[2] && y[0] === x.row.team));
    rows.push({ t, x, s, po });
  }
  const posBar = x => `<div class="pbar" data-tip="${ordn(x.row.rank)} of ${x.of}">${Array.from({ length: x.of }, (_, i) => `<i class="${i + 1 === x.row.rank ? 'on' : ''}"></i>`).join('')}</div>`;
  const overview = rows.length ? card('', table(['Team', 'Competition', 'Position:n', '', 'P:n', 'W:n', 'L:n', 'Pts:n', 'Play-offs'], rows.map(({ t, x, po }) => ({ href: `#/team/${enc(t.label)}`, cls: 'link', cells: [tLink(t.label), `<span class="sub">${esc(x.grade)}${x.pool.name && x.pool.name !== x.grade ? ' · ' + esc(x.pool.name) : ''}</span>`, `<b>${ordn(x.row.rank)}</b> <span class="sub">of ${x.of}</span>`, posBar(x), x.row.p, x.row.w, x.row.l, `<b>${x.row.pts}</b>`, po.map(m => `${ROUND[m.round] || m.round}: ${m.teams.find(y => y[0] === x.row.team)?.[1] === 2 ? '<b>won</b>' : m.leader ? 'lost' : 'to play'} <span class="sub">v ${esc(m.teams.find(y => y[0] !== x.row.team)?.[0] || '?')}</span>`).join('<br>') || '—'] })), 30), 12) : card('', empty('No tables for these teams.'));
  const raceHtml = standRace(rows.map(r => r.x));
  const grades = sd.filter(s => rows.some(r => r.s === s)).sort((a, b) => (a.sort ?? 99) - (b.sort ?? 99));
  const full = grades.map(s => card(esc(s.grade), s.pools.map(p => `${s.pools.length > 1 ? `<h3 class="sub" style="margin:8px 0 4px">${esc(p.name)}</h3>` : ''}${p.playoffsCounted ? '<p class="sub" style="font-size:12px">Includes play-off matches (the Matchcentre keeps no table from before them).</p>' : ''}` + table(['#:n', 'Team', 'P:n', 'W:n', 'L:n', 'T:n', 'NR:n', 'Pts:n', 'NRR:n'], p.rows.map(r => ({ cls: r.vcc ? 'vcc' : '', cells: [r.rank, `<span class="opp">${r.vcc ? '' : clubLogo(r.team.replace(/\s+\d+$/, ''))}${esc(r.team)}</span>`, r.p, r.w, r.l, r.t || 0, r.nr || 0, `<b>${r.pts}</b>`, r.nrr == null ? '—' : (r.nrr > 0 ? '+' : '') + r.nrr.toFixed(3)] })), 20)).join('')
    + (s.playoffs.length ? `<h3 class="sub" style="margin:12px 0 4px">Play-offs</h3>` + table(['Round', 'Date', 'Match', 'Result'], s.playoffs.map(m => ({ cls: m.teams.some(y => y[2]) ? 'vcc' : '', cells: [ROUND[m.round] || m.round, fmtD(m.date), m.teams.map(y => (y[1] === 2 ? `<b>${esc(y[0])}</b>` : esc(y[0]))).join(' v '), esc(m.leader || 'to play')] })), 10) : ''), 6)).join('');
  return { crumbs: 'Standings', title: `Standings ${yS()}`, meta: SCOPE_LABEL[st.scope], html: sec('positions', 'Final positions', overview) + (raceHtml ? sec('race', 'Race', raceHtml) : '') + (full ? sec('tables', 'Tables', `<div class="grid">${full}</div>`) : '') };
}

// ---- history: travel in time. A slider over every match since 2020 and the season totals before (women from 1982, men ≤2004 … 2019) ---------
// Everything shows the state at the slider: totals, all-time lists, per season. Club, one team, or one player.
const HV = { idx: null, timer: null };
function histAt(h) { const i = HV.idx == null ? h.matches.length - 1 : Math.min(HV.idx, h.matches.length - 1), m = h.matches[i]; return { i, m, lab: m[4] & 4 ? `season ${hY(m[6])}` : fmtD(m[1]) }; }
// Career building up: cumulative runs and wickets (each on its own scale), a dot at every milestone, and a live read-out on both axes.
// The read-out follows the pointer; without a pointer it shows the state at the slider.
const MILE = { y: v => [50, 100, 500].includes(v) || (v > 0 && v % 1000 === 0), w: v => v === 50 || (v > 0 && v % 100 === 0) };
const milesIn = (k, from, to) => { const out = []; for (let v = Math.floor(from / 50) * 50 + 50; v <= to; v += 50) if (MILE[k](v)) out.push(v); return out; };
function careerChart(h, rows, at, width) {
  // One point per day. A season total (all teams of that season together) is known at the end of the season only: the line rises from 1 May to
  // 30 September and stays level in winter.
  let cr = 0, cw = 0; const pts = [];
  for (const r of rows) { const m = h.matches[r[0]]; let o = pts[pts.length - 1]; if (!o || o.m[1] !== m[1]) pts.push(o = { y0: cr, w0: cw, m }); cr += r[4]; cw += r[8]; o.i = r[0]; o.y = cr; o.w = cw; }
  if (new Set(pts.map(p => p.m[1])).size < 3) return null;
  const W = Math.round(Math.max(300, Math.min(1400, width || 1000))), H = 280, ML = 82, MR = 16, T = 26, BT = H - 26;
  const d0 = Date.UTC(Math.floor(pts[0].m[6]), 0, 1), d1 = Math.min(h.matches[h.matches.length - 1][1], Date.UTC(Math.floor(pts[pts.length - 1].m[6]), 11, 31));
  const X = ms => ML + Math.max(0, Math.min(1, (ms - d0) / (d1 - d0))) * (W - ML - MR), mx = { y: Math.max(1, cr), w: Math.max(1, cw) }, Y = (k, v) => BT - v / mx[k] * (BT - T);
  const S = [['y', 'var(--s1)', 'runs'], ...(cw >= 5 ? [['w', 'var(--s2)', 'wkts']] : [])];
  pts.forEach(p => { p.x = X(p.m[1]); });
  const when = m => (m[4] & 4 ? `season ${hY(m[6])}` : fmtD(m[1]));
  // years along the bottom
  let lx = -99; const y0 = new Date(d0).getUTCFullYear(), y1 = new Date(d1).getUTCFullYear(); let yl = '';
  for (let y = y0; y <= y1; y++) { const x = X(Date.UTC(y, 0, 1)), lab = x - lx >= 42 && x < W - 24; if (lab) lx = x; yl += `<line x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${T}" y2="${BT}" stroke="#e3e8ef"/>${lab ? `<text x="${x.toFixed(1)}" y="${H - 8}" font-size="11" text-anchor="middle" fill="#6b778a">${y}</text>` : ''}`; }
  const line = ([k, c]) => `<polyline fill="none" stroke="${c}" stroke-width="2.5" stroke-linejoin="round" points="${pts.map((p, j) => { const q = pts[j - 1], xs = p.m[6] % 1 || (q && q.m[6] === p.m[6]) ? null : X(Math.min(p.m[1], Date.UTC(p.m[6], 4, 1))); return `${xs != null && (!q || xs > q.x) ? `${xs.toFixed(1)},${Y(k, p[k + '0']).toFixed(1)} ` : ''}${p.x.toFixed(1)},${Y(k, p[k]).toFixed(1)}`; }).join(' ')}"/>`;
  // milestones: at the match (or season) in which the number was reached; several at once = the highest
  const ms = S.flatMap(([k, c, l]) => pts.map(p => { const v = milesIn(k, p[k + '0'], p[k]).pop(); return v ? { k, c, l, v, p, x: p.x, y: Y(k, p[k]), share: v / mx[k] } : null; }).filter(Boolean)).sort((a, b) => b.share - a.share);
  const used = [], dots = ms.map(o => {
    const txt = nf(o.v), w = txt.length * 7 + 4, other = o.k === 'y' ? 'w' : 'y', above = S.length < 2 || Y(o.k, o.p[o.k]) <= Y(other, o.p[other]);
    const spot = [0, 15, -15].flatMap(dy => (above ? [-1, 1] : [1, -1]).map(s => [s, dy])).map(([s, dy]) => ({ s, y: o.y + dy, a: s < 0 ? o.x - 8 - w : o.x + 8, b: s < 0 ? o.x - 8 : o.x + 8 + w })).find(q => q.a >= ML && q.b <= W && !used.some(u => q.a < u.b && q.b > u.a && Math.abs(u.y - q.y) < 14) && !ms.some(d => d !== o && d.x + 6 > q.a && d.x - 6 < q.b && Math.abs(d.y - q.y) < 11) && q.y > 8 && q.y < BT + 4);
    if (spot) used.push({ a: spot.a, b: spot.b, y: spot.y });
    return `<g data-tip="${esc(`${txt} ${o.l === 'wkts' ? 'wickets' : 'runs'}: ${when(o.p.m)} (total then ${nf(o.p[o.k])})`)}"><circle cx="${o.x.toFixed(1)}" cy="${o.y.toFixed(1)}" r="10" fill="transparent"/><circle cx="${o.x.toFixed(1)}" cy="${o.y.toFixed(1)}" r="4.5" fill="#fff" stroke="${o.c}" stroke-width="2.5"/>${spot ? `<text x="${(o.x + spot.s * 9).toFixed(1)}" y="${(spot.y + 4).toFixed(1)}" font-size="12" font-weight="700" text-anchor="${spot.s < 0 ? 'end' : 'start'}" fill="${o.c}" stroke="#fff" stroke-width="4" paint-order="stroke">${txt}</text>` : ''}</g>`;
  }).join('');
  const chip = (x, y, w, txt, c) => `<rect x="${x.toFixed(1)}" y="${(y - 9).toFixed(1)}" width="${w}" height="18" rx="4" fill="${c}"/><text x="${(x + w / 2).toFixed(1)}" y="${(y + 4).toFixed(1)}" font-size="11.5" font-weight="700" text-anchor="middle" fill="#fff">${txt}</text>`;
  const read = (p, x, lab) => { // p = last match counted, x = place of the vertical line
    const v = S.map(([k, c, l]) => ({ c, l, n: p ? p[k] : 0, y: Y(k, p ? p[k] : 0) })), cy = v.map(o => o.y);
    if (v.length > 1 && Math.abs(cy[0] - cy[1]) < 20) { const up = cy[0] <= cy[1] ? 0 : 1, mid = Math.max(T + 10, Math.min(BT - 10, (cy[0] + cy[1]) / 2)); cy[up] = mid - 10; cy[1 - up] = mid + 10; }
    const w = lab.length * 6.6 + 12;
    return `<line x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${T - 6}" y2="${BT}" stroke="#44516a" stroke-dasharray="4 3"/>`
      + v.map((o, j) => `<line x1="${ML}" x2="${(p ? p.x : x).toFixed(1)}" y1="${o.y.toFixed(1)}" y2="${o.y.toFixed(1)}" stroke="${o.c}" stroke-dasharray="2 3" opacity=".7"/>${p ? `<circle cx="${p.x.toFixed(1)}" cy="${o.y.toFixed(1)}" r="5" fill="${o.c}" stroke="#fff" stroke-width="2"/>` : ''}${chip(2, cy[j], ML - 6, `${nf(o.n)} ${o.l}`, o.c)}`).join('')
      + chip(Math.max(ML, Math.min(W - w - 1, x - w / 2)), H - 12, w, esc(lab), '#44516a');
  };
  const atSlider = () => { let p = null; for (const q of pts) if (q.i <= at) p = q; const m = h.matches[at]; return p && m[1] > d1 ? read(p, p.x, when(p.m)) : read(p, X(m[1]), when(m)); }; // slider after the last season: the last match
  return {
    html: `<svg class="cchart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Career building up: ${nf(cr)} runs, ${nf(cw)} wickets" style="display:block;width:100%;height:auto;touch-action:pan-y">${yl}<line x1="${ML}" x2="${W - MR}" y1="${BT}" y2="${BT}" stroke="#b9c3d1"/>${S.map(line).join('')}<g class="cread" pointer-events="none">${atSlider()}</g>${dots}</svg><ul class="legend"><li><i class="s1"></i>Runs (${nf(cr)})</li>${cw >= 5 ? `<li><i class="s2"></i>Wickets (${nf(cw)})</li>` : ''}<li>○ milestone</li><li>┆ slider, or the match you point at</li></ul>`,
    bind: svg => {
      const g = svg.querySelector('.cread');
      svg.addEventListener('pointermove', e => { const b = svg.getBoundingClientRect(), x = (e.clientX - b.left) / b.width * W; let p = pts[0]; for (const q of pts) if (Math.abs(q.x - x) <= Math.abs(p.x - x)) p = q; g.innerHTML = read(p, p.x, when(p.m)); });
      svg.addEventListener('pointerleave', () => { g.innerHTML = atSlider(); });
    },
  };
}
function histBody() {
  const h = hist(), el = document.getElementById('hist-body'); if (!h || !el) return;
  const { i: at, lab } = histAt(h), mode = ui.hmode || 'club', sc = HSC[st.scope];
  const ti = mode === 'team' ? h.teams.indexOf(ui.hteam || '') : -1, pi = mode === 'player' && ui.hpid != null ? +ui.hpid : -1;
  const ok = m => sc(m) && (mode !== 'team' || m[2] === ti);
  document.querySelectorAll('.hasat').forEach(e => { e.textContent = lab; });
  if (mode === 'team' && ti < 0) { el.innerHTML = empty('Pick a team.'); return; }
  if (mode === 'player' && !(pi >= 0)) { const top = [...h.byP].map(([i, rs]) => [i, rs.reduce((a, r) => a + r[4], 0)]).sort((a, b) => b[1] - a[1]).slice(0, 30); el.innerHTML = card('Most runs of all time', `<div class="chips sm">${top.map(([i, r]) => `<a class="chip" href="${hLink(i)}">${esc(h.players[i][1])} <span class="sub">${nf(r)}</span></a>`).join('')}</div>`, 12, 'or search above'); return; }
  const upTo = r => r[0] <= at;
  const tile = (l, v) => kpi(l, v);
  // club or team: totals and the all-time lists up to the slider
  const rows = h.rows.filter(r => upTo(r) && ok(h.matches[r[0]]));
  const per = new Map(); for (const r of rows) { const e = per.get(r[1]) || []; e.push(r); per.set(r[1], e); }
  const L = [...per].map(([p, rs]) => ({ p, t: hAgg(rs, () => true) }));
  const ms = new Set(rows.map(r => r[0])), mm = [...ms].map(k => h.matches[k]).filter(m => !(m[4] & 4));
  const runs = rows.reduce((s, r) => s + r[4], 0), wk = rows.reduce((s, r) => s + r[8], 0), seasons = new Set([...ms].map(k => h.matches[k][6]).filter(y => !(y % 1))).size;
  const top = (v, sub) => CL.hbars(L.filter(x => v(x.t) > 0).sort((a, b) => v(b.t) - v(a.t)).slice(0, 15).map(x => ({ label: h.players[x.p][1], labelHtml: hName(x.p), value: v(x.t), valueText: `${nf(v(x.t))} · ${sub(x.t)}` })));
  const ys = h.years.filter(y => [...ms].some(k => h.matches[k][6] === y));
  const seasonRows = ys.map(y => { const rs = rows.filter(r => h.matches[r[0]][6] === y), mY = new Set(rs.map(r => r[0])), mt = [...mY].map(k => h.matches[k]).filter(m => !(m[4] & 4)), od = mt.length < mY.size; return { cells: [hY(y), hPart(od, mt.length, mt.length || '—'), hPart(od, mt.length, mt.length ? mt.filter(m => m[5] === 'W').length : '—'), nf(rs.reduce((s, r) => s + r[4], 0)), rs.reduce((s, r) => s + r[8], 0)] }; }).reverse();
  el.innerHTML = `<div class="kpis">${tile('Seasons', seasons)}${tile('Matches since 2020', mm.length)}${tile('Won', mm.filter(m => m[5] === 'W').length)}${tile('Runs', nf(runs))}${tile('Wickets', nf(wk))}${tile('Players', per.size)}</div>`
    + `<div class="grid">${card('Most runs', top(t => t.runs, t => `avg ${nf(t.avg, 1)}`), 4, 'top 15')}${card('Most wickets', top(t => t.w, t => `avg ${nf(t.bavg, 1)}`), 4, 'top 15')}${card('Most catches & stumpings', top(t => t.ct + t.st, t => `${t.ct} ct${t.st ? ` · ${t.st} st` : ''}`), 4, 'top 15')}${card('Per season', table(['Season', 'Matches:n', 'Won:n', 'Runs:n', 'Wkts:n'], seasonRows, 10), 12)}</div>`;
}
// #/history · #/history/team/<label> · #/history/player (pick a player)
const hLink = i => pAll(H.players[i][0]); // a player's travel in time is on the player page
async function pageHistory(arg = '') {
  await season(st.year);
  const h = hist(); if (!h) return { crumbs: 'History', title: 'History', html: card('', empty('No history data in this build.')) };
  const [kind, ...r] = arg.split('/'), val = r.join('/');
  ui.hmode = kind === 'team' || kind === 'player' ? kind : 'club'; ui.hteam = kind === 'team' ? val : ''; ui.hpid = null;
  if (kind === 'player' && val) { const m = /-i(\d+)$/.exec(val), n = /(\d+)$/.exec(val); const i = m ? +m[1] : n ? h.pIdx.get(+n[1]) : null; if (i != null && h.players[i]) ui.hpid = i; }
  const mode = ui.hmode, { i } = histAt(h), lk = (href, l, on) => `<a class="chip" href="${href}" aria-pressed="${on}">${l}</a>`;
  const teams = [...new Set(h.matches.filter(m => HSC[st.scope](m)).map(m => h.teams[m[2]]))].filter(t => t !== NOTEAM).sort((a, b) => a.localeCompare(b, 'nl', { numeric: true }));
  const pick = mode === 'team' ? `<div class="chips sm" style="margin-top:10px">${teams.map(t => lk(`#/history/team/${enc(t)}`, esc(t), t === ui.hteam)).join('')}</div>`
    : mode === 'player' ? `<div style="margin-top:10px;position:relative"><input class="btn hsearch" type="search" placeholder="Search a player…" value="${esc(ui.hpid != null ? (h.players[+ui.hpid] || [])[1] || '' : '')}" style="min-width:260px"><div class="chips sm hsugg" style="margin-top:8px"></div></div>` : '';
  const ctl = `<div class="c" style="margin-bottom:var(--gap)"><div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center"><div class="chips">${lk('#/history', 'VCC as a club', mode === 'club')}${lk('#/history/team/', 'Team', mode === 'team')}${lk('#/history/player/', 'Player', mode === 'player')}</div></div>${pick}
    <div class="rctl" style="margin-top:14px"><button class="rplay" data-hplay aria-label="Play">▶</button><span class="sub">${hY(h.years[0])}</span><input type="range" data-hslide min="0" max="${h.matches.length - 1}" value="${i}" aria-label="Moment in time"><span class="sub">${fmtD(h.matches[h.matches.length - 1][1])}</span></div>
    <div style="margin-top:6px;font:800 28px var(--head);color:var(--blue)">As at <span class="hasat"></span></div></div>`;
  return { crumbs: mode === 'club' ? 'History' : '<a href="#/history">History</a>', title: mode === 'team' && ui.hteam ? `Travel in time · ${esc(ui.hteam)}` : mode === 'player' && ui.hpid != null ? `Travel in time · ${esc(h.players[ui.hpid][1])}` : 'Travel in time', meta: `Every match in the Matchcentre since 2020 plus season totals from the club records and yearbooks before that. Figures without a known season count in the totals, not in a season · ${SCOPE_LABEL[st.scope]}`, noSeason: true,
    html: ctl + '<div id="hist-body"></div>', after: () => histBody() };
}
function histPlay(btn) {
  if (HV.timer) { clearInterval(HV.timer); HV.timer = null; btn.textContent = '▶'; return; }
  const h = hist(), n = h.matches.length; if ((HV.idx ?? n - 1) >= n - 1) HV.idx = 0;
  btn.textContent = '❚❚';
  HV.timer = setInterval(() => { HV.idx = Math.min(n - 1, (HV.idx || 0) + Math.ceil(n / 120)); const s = document.querySelector('[data-hslide]'); if (!s) { clearInterval(HV.timer); HV.timer = null; return; } s.value = HV.idx; histBody(); if (HV.idx >= n - 1) { clearInterval(HV.timer); HV.timer = null; btn.textContent = '▶'; } }, 250);
}

// ---- travel: every ground on a satellite / hybrid map, the road trips there, and the kilometres ------------------------------
// Distances follow the road: from VCC's ground (Sportpark Westvliet) to the match ground and back (OSRM / OpenStreetMap, see
// scripts/build-routes.mjs). A match at Westvliet is 0 km; a home match played elsewhere counts like an away trip.
// A match without a ground in the data uses the opponent's usual ground. Map: Leaflet with Esri imagery, loaded on first use.
const HOME = 'Sportpark Westvliet', VCC_ENTITY = 134465; // VCC's club id at ResultsVault (logo)
const kmBetween = (a, b) => { const R = 6371, r = x => x * Math.PI / 180, dl = r(b[0] - a[0]), dn = r(b[1] - a[1]), h = Math.sin(dl / 2) ** 2 + Math.cos(r(a[0])) * Math.cos(r(b[0])) * Math.sin(dn / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
const logoUrl = name => { const id = CLUBID.get(String(name).toLowerCase()) || CLUBID.get(String(name).replace(/\s+\d+$/, '').toLowerCase()); return `https://api.resultsvault.co.uk/logo.ashx?txt=${enc(name)}&width=60&mode=2${id ? `&entityid=${id}` : ''}`; };
const decodePl = s => { const out = []; let i = 0, la = 0, ln = 0; const nx = () => { let r = 0, sh = 0, b; do { b = s.charCodeAt(i++) - 63; r |= (b & 0x1f) << sh; sh += 5; } while (b >= 0x20); return r & 1 ? ~(r >> 1) : r >> 1; }; while (i < s.length) { la += nx(); ln += nx(); out.push([la / 1e5, ln / 1e5]); } return out; };
const RT = new Map(); const roadOf = v => { if (!RT.has(v)) { const r = (B.routes || {})[v]; RT.set(v, r ? decodePl(r[1]) : null); } return RT.get(v); };
// one trip per played match: { m, team, venue, ll, km (by road, there and back), crow: no route known (straight line) }
function trips(ms) {
  const home = (B.venues || {})[HOME], usual = new Map();
  if (!home) return [];
  for (const m of ms) if (m.venue && !m.home && B.venues[m.venue]) { const e = usual.get(m.oppClub) || new Map(); e.set(m.venue, (e.get(m.venue) || 0) + 1); usual.set(m.oppClub, e); }
  return ms.map(m => {
    let v = m.venue && B.venues[m.venue] ? m.venue : null, guess = false;
    if (!v) { const e = usual.get(m.oppClub); if (e) { v = [...e].sort((a, b) => b[1] - a[1])[0][0]; guess = true; } else if (m.home) v = HOME; }
    if (!v) return null;
    const ll = B.venues[v], r = (B.routes || {})[v];
    return { m, team: m.teamObj.label, venue: v, ll, guess, crow: v !== HOME && !r, km: v === HOME ? 0 : 2 * (r ? r[0] : kmBetween(home, ll)) };
  }).filter(Boolean);
}
const kmf = v => nf(Math.round(v));
const TV = { timer: null, raf: null, sraf: null, map: null, data: null, slick: null };
function stopTravel() { if (TV.timer) clearTimeout(TV.timer); if (TV.raf) cancelAnimationFrame(TV.raf); if (TV.sraf) cancelAnimationFrame(TV.sraf); TV.timer = TV.raf = TV.sraf = null; const b = document.querySelector('[data-tplay]'); if (b) b.textContent = '▶'; }
// Leaflet from the CDN, once
let LEAF = null;
const leaflet = () => LEAF || (LEAF = new Promise((ok, no) => {
  const c = document.createElement('link'); c.rel = 'stylesheet'; c.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'; document.head.appendChild(c);
  const s = document.createElement('script'); s.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'; s.onload = () => ok(window.L); s.onerror = no; document.head.appendChild(s);
}));
const ESRI = n => `https://server.arcgisonline.com/ArcGIS/rest/services/${n}/MapServer/tile/{z}/{y}/{x}`;
// the map card: chips (team, map type) and the container; the map itself is drawn after render (initTravelMap)
function travelMap(T, opts = {}) {
  if (!B.venues || !B.venues[HOME] || !T.length) return empty('No grounds known for these matches.');
  const teams = [...new Set(T.map(t => t.team))], terr = ui.tterr === '1', iso = ui.tiso !== '0' && !!(B.iso && B.iso.levels);
  const col = new Map(teams.map((t, i) => [t, RPAL[i % RPAL.length]])), base = ui.tbase === 'sat' ? 'sat' : 'map';
  // the territory battle takes any number of teams (none picked = all); the trips map one team or all
  const picks = terr && !opts.team ? String(ui.tteams || '').split('~').filter(t => teams.includes(t)) : [], keep = picks.length ? new Set(picks) : null;
  const sel = opts.team || (!terr && teams.includes(ui.tteam) ? ui.tteam : '');
  TV.data = { T: sel ? T.filter(t => t.team === sel) : keep ? T.filter(t => keep.has(t.team)) : T, sel, col, base, terr, iso };
  const dot = t => `<i style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${col.get(t)};margin-right:5px"></i>`;
  const teamCh = opts.team ? '' : terr
    ? `<div class="chips"><button class="chip" data-tpick="" aria-pressed="${!picks.length}" data-tip="Every team battles">All teams</button>${teams.map(t => `<button class="chip" data-tpick="${esc(t)}" aria-pressed="${picks.includes(t)}" data-tip="Pick several teams to let them battle each other">${dot(t)}${esc(t)}</button>`).join('')}</div>`
    : chips('tteam', [['', 'All teams'], ...teams.map(t => [t, dot(t) + esc(t)])], sel);
  const isoCh = B.iso && B.iso.levels ? `<button class="chip" data-ui="tiso" data-v="${iso ? '0' : ''}" aria-pressed="${iso}" data-tip="Contour lines: how far you get from Westvliet by car in 30, 45, 60 … minutes (OSRM, OpenStreetMap roads, no traffic)">⏱ Drive time</button>` : '';
  const ctl = `<div style="display:flex;gap:10px;flex-wrap:wrap;margin:-4px 0 10px">${teamCh}${chips('tbase', [['map', 'Default'], ['sat', 'Satellite']], base)}<div class="chips"><button class="chip" data-ui="tterr" data-v="${terr ? '' : '1'}" aria-pressed="${terr}" data-tip="Every team's land spreads like an oil slick from Westvliet over all grounds it played at. Who gains the most land, who reaches the farthest?">⚔ Territory battle</button>${isoCh}</div></div>`;
  const crow = TV.data.T.filter(t => t.crow).length, nb = picks.length;
  return ctl + `<div class="tmap"><div id="tmap-l"></div><div class="rbig"><b class="tdate"></b><span class="tkm"></span></div>${terr ? '<div class="tboard"></div>' : ''}</div>`
    + `<div class="rctl"><button class="rplay" data-tplay aria-label="Play">▶</button><span class="sub">${terr ? `Play: watch ${nb > 1 ? `${nb} teams battle` : nb ? 'the land spread' : 'every team battle'} for land, match day by match day${opts.team ? '' : ' · pick several teams to battle'}` : 'Play: every team drives to its match, day by day'}</span><span class="sub" style="margin-left:auto;font-size:11px">${crow ? `${crow} trips without a route: straight line · ` : ''}Map: Esri · Routes${iso ? ' & drive times' : ''}: OSRM, © OpenStreetMap</span></div>`;
}
async function initTravelMap() {
  const el = document.getElementById('tmap-l'), D = TV.data; if (!el || !D) return;
  let L; try { L = await leaflet(); } catch { el.innerHTML = empty('The map could not load (no connection to unpkg.com).'); return; }
  if (!document.body.contains(el)) return;
  if (TV.map) { TV.map.remove(); TV.map = null; }
  const map = TV.map = L.map(el, { scrollWheelZoom: false, zoomSnap: 0.25 });
  if (D.base === 'sat') L.tileLayer(ESRI('World_Imagery'), { maxZoom: 18, attribution: 'Esri, Maxar, Earthstar Geographics' }).addTo(map);
  else L.tileLayer(ESRI('World_Street_Map'), { maxZoom: 18, attribution: 'Esri, HERE, Garmin, © OpenStreetMap' }).addTo(map);
  const home = B.venues[HOME], byV = new Map();
  for (const t of D.T) { const e = byV.get(t.venue) || { ll: t.ll, n: 0, km: t.km, crow: t.crow, clubs: new Map(), teams: new Map() }; e.n++; e.clubs.set(t.m.oppClub, (e.clubs.get(t.m.oppClub) || 0) + 1); e.teams.set(t.team, (e.teams.get(t.team) || 0) + 1); byV.set(t.venue, e); }
  const lineOf = (v, ll) => roadOf(v) || [home, ll], lineCol = D.sel ? D.col.get(D.sel) : D.base === 'sat' ? '#ffffff' : '#003366';
  slickDefs(); TV.slick = new Map(); TV.terr = L.layerGroup().addTo(map);
  if (D.iso) drawIso(map, L, D);
  if (!D.terr) for (const [v, e] of byV) if (v !== HOME) L.polyline(lineOf(v, e.ll), { color: lineCol, weight: D.sel ? 3.5 : 1.5 + Math.min(4, e.n / 4), opacity: D.sel ? 0.85 : 0.6, dashArray: e.crow ? '6 6' : null }).addTo(map);
  TV.trail = L.layerGroup().addTo(map); TV.movers = L.layerGroup().addTo(map);
  if (D.terr) drawTerritory(D.T);
  const pts = [home];
  for (const [v, e] of [...byV].sort((a, b) => a[1].n - b[1].n)) {
    if (v === HOME) continue; pts.push(e.ll);
    const club = [...e.clubs].sort((a, b) => b[1] - a[1])[0][0], sz = Math.round(22 + Math.min(16, Math.sqrt(e.n) * 4));
    const tip = `<b>${esc(v)}</b><br>${esc([...e.clubs.keys()].join(', '))}<br>${e.n} match${e.n === 1 ? '' : 'es'} · ${kmf(e.km)} km there and back${e.crow ? ' (straight line)' : ' by road'}${D.sel ? '' : '<br>' + [...e.teams].map(([t, n]) => `${esc(t)} ${n}`).join(' · ')}`;
    L.marker(e.ll, { icon: L.divIcon({ className: 'tlogo', html: `<img src="${logoUrl(club)}" alt="">`, iconSize: [sz, sz] }) }).bindTooltip(tip, { direction: 'top', offset: [0, -sz / 2] }).addTo(map);
  }
  const nHome = D.T.filter(t => t.venue === HOME).length;
  L.marker(home, { icon: L.divIcon({ className: 'thome', html: `<img src="https://api.resultsvault.co.uk/logo.ashx?txt=Voorburg&width=120&mode=2&entityid=${VCC_ENTITY}" alt="VCC">`, iconSize: [40, 40] }), zIndexOffset: 1000 }).bindTooltip(`<b>${HOME}</b><br>${nHome} match${nHome === 1 ? '' : 'es'} at home`, { direction: 'top', offset: [0, -20] }).addTo(map);
  map.fitBounds(L.latLngBounds(pts), { padding: [30, 30], maxZoom: 12 });
}
// territory battle: each team's land is the convex hull of Westvliet and every ground it played at (km² on a flat
// projection around Westvliet); reach = the farthest ground as the crow flies. Biggest land is drawn first, so smaller ones stay visible.
function territory(T) {
  const home = B.venues[HOME], kx = 111.32 * Math.cos(home[0] * Math.PI / 180), ky = 110.57, per = new Map();
  for (const t of T) { if (t.venue === HOME) continue; const e = per.get(t.team) || { team: t.team, g: new Map() }; e.g.set(t.venue, t.ll); per.set(t.team, e); }
  return [...per.values()].map(e => {
    const P = [home, ...e.g.values()].map(ll => ({ ll, x: (ll[1] - home[1]) * kx, y: (ll[0] - home[0]) * ky })).sort((a, b) => a.x - b.x || a.y - b.y);
    const cr = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x), lo = [], up = [];
    for (const p of P) { while (lo.length > 1 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
    for (const p of P.slice().reverse()) { while (up.length > 1 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
    const hull = lo.slice(0, -1).concat(up.slice(0, -1)); let a = 0; for (let i = 0; i < hull.length; i++) { const p = hull[i], q = hull[(i + 1) % hull.length]; a += p.x * q.y - q.x * p.y; }
    return { team: e.team, hull: hull.map(p => p.ll), hx: hull, P, area: Math.abs(a) / 2, reach: Math.max(...P.map(p => Math.hypot(p.x, p.y))), grounds: e.g.size };
  }).sort((a, b) => b.area - a.area || b.reach - a.reach);
}
// The land as an oil slick: a radius per direction around Westvliet (SN directions) that covers the hull and a tongue to every
// ground, plus a margin and a wobble per team. Drawn as soft layers (halo, body with a rippled edge, dark core, rainbow sheen).
// New land spreads: the radii flow from the old shape to the new one.
const SN = 144, KX = () => 111.32 * Math.cos(B.venues[HOME][0] * Math.PI / 180), KY = 110.57;
function slickProfile(r) {
  const out = new Float64Array(SN), h = r.hx, cr = (a, b) => a.x * b.y - a.y * b.x;
  let seed = 0; for (const ch of r.team) seed = (seed * 31 + ch.charCodeAt(0)) % 997;
  const G = r.P.filter(p => p.x || p.y).map(p => ({ d: Math.hypot(p.x, p.y), a: Math.atan2(p.y, p.x) }));
  for (let k = 0; k < SN; k++) {
    const a = k / SN * 2 * Math.PI, d = { x: Math.cos(a), y: Math.sin(a) }; let m = 0;
    if (h.length > 2) for (let i = 0; i < h.length; i++) { // ray from Westvliet against every hull edge
      const p = h[i], e = { x: h[(i + 1) % h.length].x - p.x, y: h[(i + 1) % h.length].y - p.y }, den = cr(d, e); if (Math.abs(den) < 1e-9) continue;
      const t = cr(p, e) / den, u = cr(p, d) / den; if (t > m && u >= -1e-9 && u <= 1 + 1e-9) m = t;
    }
    for (const g of G) { const da = Math.abs(((a - g.a + 3 * Math.PI) % (2 * Math.PI)) - Math.PI), w = Math.min(0.5, 6 / Math.max(6, g.d)); if (da < w) m = Math.max(m, g.d * (1 - (da / w) ** 2 * 0.5)); }
    const wob = 1 + 0.07 * Math.sin(3 * a + seed) + 0.05 * Math.sin(5 * a + seed * 1.7) + 0.035 * Math.sin(8 * a + seed * 2.3) + 0.025 * Math.sin(13 * a + seed * 3.1);
    out[k] = (m + 3) * wob;
  }
  for (let pass = 0; pass < 2; pass++) { const c = Float64Array.from(out); for (let k = 0; k < SN; k++) out[k] = (c[(k + SN - 2) % SN] + 2 * c[(k + SN - 1) % SN] + 3 * c[k] + 2 * c[(k + 1) % SN] + c[(k + 2) % SN]) / 9; }
  return out;
}
function slickRing(rad, f, add = 0) { const home = B.venues[HOME], kx = KX(), out = []; for (let k = 0; k < SN; k++) { const a = k / SN * 2 * Math.PI, r = rad[k] * f + (rad[k] > 0.01 ? add : 0); out.push([home[0] + r * Math.sin(a) / KY, home[1] + r * Math.cos(a) / kx]); } return out; }
// rainbow sheen, soft halo and a rippled edge, shared by every slick (SVG defs once per page)
function slickDefs() {
  if (document.getElementById('slick-defs')) return;
  document.body.insertAdjacentHTML('beforeend', `<svg id="slick-defs" width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
<linearGradient id="slickSheen" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff3fd2"/><stop offset=".22" stop-color="#ffd23f"/><stop offset=".45" stop-color="#3fffb0"/><stop offset=".7" stop-color="#3fb4ff"/><stop offset="1" stop-color="#a45cff"/></linearGradient>
<filter id="slickBlur" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="9"/></filter>
<filter id="slickEdge" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency="0.014" numOctaves="3" seed="7"/><feDisplacementMap in="SourceGraphic" scale="26" xChannelSelector="R" yChannelSelector="G"/></filter>
<filter id="slickSoft" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency="0.02" numOctaves="2" seed="3"/><feDisplacementMap in="SourceGraphic" scale="18" xChannelSelector="R" yChannelSelector="G" result="d"/><feGaussianBlur in="d" stdDeviation="1.6"/></filter>
</defs></svg>`);
}
// a glossy fill per team colour: dark in the middle, thin towards the edge
function slickFill(c) {
  const id = 'slk-' + c.replace(/[^0-9a-z]/gi, ''), d = document.querySelector('#slick-defs defs');
  if (d && !document.getElementById(id)) d.insertAdjacentHTML('beforeend', `<radialGradient id="${id}" cx="45%" cy="45%" r="65%"><stop offset="0" stop-color="${c}" stop-opacity=".62"/><stop offset=".55" stop-color="${c}" stop-opacity=".4"/><stop offset=".85" stop-color="${c}" stop-opacity=".22"/><stop offset="1" stop-color="${c}" stop-opacity=".3"/></radialGradient>`);
  return `url(#${id})`;
}
function drawTerritory(T, dur = 0) {
  const D = TV.data, L = window.L; if (!D || !TV.terr || !L) return;
  const R = territory(T), S = TV.slick || (TV.slick = new Map());
  for (const [team, s] of S) if (!R.some(r => r.team === team)) { TV.terr.removeLayer(s.g); S.delete(team); }
  for (const r of R) {
    let s = S.get(r.team);
    if (!s) {
      const c = D.col.get(r.team) || '#003366', g = L.layerGroup().addTo(TV.terr);
      s = { cur: new Float64Array(SN), g, L: [
        L.polygon([], { stroke: false, fillColor: c, fillOpacity: 0.18, className: 'slick-halo', interactive: false }),
        L.polygon([], { color: c, weight: 2.2, opacity: 0.85, fillColor: slickFill(c), fillOpacity: 1, className: 'slick-body' }),
        L.polygon([], { color: 'url(#slickSheen)', weight: 5, opacity: 0.5, fill: false, className: 'slick-sheen', interactive: false }),
        L.polygon([], { color: 'url(#slickSheen)', weight: 2.5, opacity: 0.45, fill: false, className: 'slick-sheen', interactive: false })] };
      s.L.forEach(l => l.addTo(g)); s.L[1].bindTooltip('', { sticky: true }); S.set(r.team, s);
    }
    s.L[1].setTooltipContent(`<b>${esc(r.team)}</b><br>${nf(Math.round(r.area))} km² · reach ${kmf(r.reach)} km · ${r.grounds} ground${r.grounds === 1 ? '' : 's'}`);
    s.from = Float64Array.from(s.cur); s.to = slickProfile(r);
  }
  for (const r of R) S.get(r.team).L.forEach(l => l.bringToFront()); // biggest at the back
  const paint = s => { s.L[0].setLatLngs(slickRing(s.cur, 1, 2.5)); s.L[1].setLatLngs(slickRing(s.cur, 1)); s.L[2].setLatLngs(slickRing(s.cur, 0.86)); s.L[3].setLatLngs(slickRing(s.cur, 0.6)); };
  if (TV.sraf) cancelAnimationFrame(TV.sraf);
  const t0 = performance.now(), frame = now => {
    const p = dur ? Math.min(1, (now - t0) / dur) : 1, e = 1 - (1 - p) ** 3;
    for (const s of S.values()) { for (let k = 0; k < SN; k++) s.cur[k] = s.from[k] + (s.to[k] - s.from[k]) * e; paint(s); }
    TV.sraf = p < 1 ? requestAnimationFrame(frame) : null;
  };
  frame(t0);
  const b = document.querySelector('.tmap .tboard'); if (!b) return;
  const far = R.reduce((a, r) => (!a || r.reach > a.reach ? r : a), null);
  b.innerHTML = R.length ? `<div class="tb-h">Land gained</div>` + R.map((r, i) => `<div class="tb-r"><span class="tb-n">${i + 1}</span><i style="background:${D.col.get(r.team)}"></i><span class="tb-t">${esc(r.team)}${r === far ? ' <span title="Reaches the farthest">🏁</span>' : ''}</span><b>${nf(Math.round(r.area))} km²</b><span class="tb-k">${kmf(r.reach)} km</span></div>`).join('') : '<div class="tb-h">No land yet</div>';
}
// drive-time contours (30, 45, 60 … min from Westvliet), labelled towards the east-north-east where the land is
function drawIso(map, L, D) {
  if (!map.getPane('iso')) { const p = map.createPane('iso'); p.style.zIndex = 450; p.style.pointerEvents = 'none'; }
  const c = D.base === 'sat' ? '#f5b8ff' : '#7a2fb0', home = B.venues[HOME], kx = KX(), aim = 0.4, g = L.layerGroup().addTo(map);
  const lab = m => m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ' ' + (m % 60) : ''}`;
  for (const lv of B.iso.levels) {
    const major = lv.min % 30 === 0; let best = null;
    for (const enc of lv.lines) {
      const line = decodePl(enc);
      L.polyline(line, { pane: 'iso', color: D.base === 'sat' ? '#001a33' : '#ffffff', weight: major ? 4.5 : 3.2, opacity: 0.55, interactive: false }).addTo(g); // casing
      L.polyline(line, { pane: 'iso', color: c, weight: major ? 2.2 : 1.4, opacity: major ? 0.95 : 0.8, dashArray: major ? null : '6 4', interactive: false }).addTo(g);
      for (const p of line) { const x = (p[1] - home[1]) * kx, y = (p[0] - home[0]) * KY, da = Math.abs(Math.atan2(y, x) - aim); if (!best || da < best.da) best = { da, p }; }
    }
    if (best && best.da < 0.5) L.marker(best.p, { pane: 'iso', icon: L.divIcon({ className: 'tiso-l', html: `<span class="${D.base === 'sat' ? 'sat' : ''}">${lab(lv.min)}</span>`, iconSize: null }), interactive: false, keyboard: false }).addTo(g);
  }
}
// position at fraction p along a line of [lat, lng]
function along(line, p) {
  if (!line._c) { line._c = [0]; for (let i = 1; i < line.length; i++) line._c.push(line._c[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1])); }
  const c = line._c, tot = c[c.length - 1], d = p * tot; let i = 1; while (i < c.length - 1 && c[i] < d) i++;
  const f = c[i] - c[i - 1] ? (d - c[i - 1]) / (c[i] - c[i - 1]) : 1; return [line[i - 1][0] + (line[i][0] - line[i - 1][0]) * f, line[i - 1][1] + (line[i][1] - line[i - 1][1]) * f];
}
// animation: per match day, a dot per match drives from Westvliet along the road to the ground (team colour), the route stays lit
function travelPlay(btn) {
  if (TV.timer || TV.raf) return stopTravel();
  const D = TV.data, L = window.L; if (!D || !TV.map || !L) return;
  TV.trail.clearLayers(); TV.movers.clearLayers();
  const T = D.T.slice().sort((a, b) => a.m.date - b.m.date), days = [];
  for (const t of T) { const k = fmtD(t.m.date); if (!days.length || days[days.length - 1].k !== k) days.push({ k, ts: [] }); days[days.length - 1].ts.push(t); }
  const step = Math.max(160, Math.min(1000, 30000 / days.length)), reduce = matchMedia('(prefers-reduced-motion: reduce)').matches, home = B.venues[HOME];
  let i = 0, tot = 0; btn.textContent = '❚❚';
  const seen = []; if (D.terr) drawTerritory(seen);
  const day = () => {
    if (i >= days.length) { TV.timer = null; btn.textContent = '▶'; return; }
    const d = days[i++], movers = [];
    if (D.terr) { seen.push(...d.ts); drawTerritory(seen, reduce ? 0 : step * 1.8); }
    for (const t of d.ts) {
      tot += t.km; if (t.venue === HOME) continue;
      const c = D.col.get(t.team) || '#003366', line = roadOf(t.venue) || [home, t.ll];
      if (!D.terr) L.polyline(line, { color: c, weight: 3, opacity: 0.75 }).addTo(TV.trail);
      movers.push([L.circleMarker(home, { radius: 6, color: '#fff', weight: 2, fillColor: c, fillOpacity: 1 }).addTo(TV.movers), line]);
    }
    const tl = document.querySelector('.tmap .tdate'), kl = document.querySelector('.tmap .tkm'); if (tl) tl.textContent = d.k.slice(0, 6) + (st.year ? '' : ' ' + d.k.slice(-4)); if (kl) kl.textContent = `${kmf(tot)} km`;
    const t0 = performance.now(), dur = reduce ? 0 : step * 0.85;
    const anim = now => { const p = dur ? Math.min(1, (now - t0) / dur) : 1, e = 1 - (1 - p) ** 2; for (const [mk, line] of movers) mk.setLatLng(along(line, e)); if (p < 1) TV.raf = requestAnimationFrame(anim); else { TV.raf = null; for (const [mk] of movers) mk.setRadius(3.5); } };
    TV.raf = requestAnimationFrame(anim);
    TV.timer = setTimeout(day, step);
  };
  day();
}
// kilometres per team: total, matches, grounds, per match, furthest trip
function travelTeams(T) {
  const per = new Map(); for (const t of T) { const e = per.get(t.team) || { team: t.team, km: 0, n: 0, away: 0, far: null, grounds: new Set() }; e.km += t.km; e.n++; if (t.km) e.away++; e.grounds.add(t.venue); if (!e.far || t.km > e.far.km) e.far = t; per.set(t.team, e); }
  return [...per.values()].sort((a, b) => b.km - a.km);
}
// team page: the team's own map and kilometres
function travelSec(ms, label) {
  const T = trips(ms); if (!T.length) return '';
  const km = T.reduce((s, t) => s + t.km, 0), far = T.reduce((a, t) => (!a || t.km > a.km ? t : a), null);
  const k = `<div class="kpis">${kpi('Kilometres', kmf(km), 'there and back')}${kpi('Trips', T.filter(t => t.km).length, `${T.filter(t => !t.km).length} at Westvliet`)}${kpi('Per match', kmf(km / T.length), 'km')}${kpi('Furthest', far && far.km ? `${kmf(far.km)} km` : '—', far && far.km ? esc(far.m.oppClub) : '')}</div>`;
  return sec('travel', 'Travel', k + card('', travelMap(T, { team: label }), 12), `<a href="#/travel">All teams →</a>`);
}
async function pageTravel() {
  if (oldY(st.year)) { await season(st.year); return needCards('Travel'); }
  const S = await season(st.year), r = apply(S), T = trips(r.matches);
  const L = travelTeams(T), km = T.reduce((s, t) => s + t.km, 0), far = T.reduce((a, t) => (!a || t.km > a.km ? t : a), null), away = T.filter(t => t.km).length;
  const k = [kpi('Kilometres', kmf(km), `there and back · ${nf(km / 40075 * 100, 0)}% around the world`), kpi('Trips', away, `${T.length - away} at Westvliet`), kpi('Per match', kmf(T.length ? km / T.length : 0), 'km'), kpi('Furthest', far ? `${kmf(far.km)} km` : '—', far ? `${esc(far.team)} at ${esc(far.m.oppClub)}` : ''), kpi('Grounds', new Set(T.map(t => t.venue)).size)].join('');
  // one overview of the kilometres per team: total and average per match as bars, sortable by every column
  const SK = { team: e => e.team, n: e => e.n, away: e => e.away, grounds: e => e.grounds.size, km: e => e.km, avg: e => e.km / e.n, trip: e => e.away ? e.km / e.away : 0, far: e => e.far ? e.far.km : 0 };
  const sk = SK[ui.tksort] ? ui.tksort : 'km', Ls = L.slice().sort((a, b) => sk === 'team' ? a.team.localeCompare(b.team, 'nl', { numeric: true }) : SK[sk](b) - SK[sk](a) || b.km - a.km);
  const mxK = Math.max(1, ...L.map(SK.km)), mxA = Math.max(1, ...L.map(SK.avg));
  const kb = (v, mx, cls) => `<span class="kb"><span class="kb-t"><span class="kb-b ${cls}" style="width:${Math.max(1.5, v / mx * 100)}%"></span></span><b>${kmf(v)}</b></span>`;
  const hd = (k, l, n) => `<button class="thb${sk === k ? ' on' : ''}" data-tksort="${k}">${l}${sk === k ? ' ↓' : ''}</button>${n ? ':n' : ''}`;
  const tbl = table([hd('team', 'Team'), hd('n', 'Matches', 1), hd('away', 'Trips', 1), hd('grounds', 'Grounds', 1), hd('km', 'Total km', 1), hd('avg', 'Avg per match', 1), hd('trip', 'Avg per trip', 1), hd('far', 'Furthest (km)')],
    [...Ls.map(e => ({ href: `#/team/${enc(e.team)}`, cls: 'link', cells: [tLink(e.team), e.n, e.away, e.grounds.size, kb(e.km, mxK, 's1'), kb(e.km / e.n, mxA, 's2'), e.away ? kmf(e.km / e.away) : '—', e.far && e.far.km ? `${kmf(e.far.km)} · <span class="opp">${clubLogo(e.far.m.oppClub, 14)}${esc(e.far.m.oppClub)}</span>` : '—'] })),
    ...(L.length > 1 ? [{ cls: 'tot', cells: ['<b>Whole club</b>', `<b>${nf(T.length)}</b>`, `<b>${nf(away)}</b>`, `<b>${new Set(T.map(t => t.venue)).size}</b>`, `<b>${kmf(km)}</b>`, `<b>${kmf(T.length ? km / T.length : 0)}</b>`, `<b>${away ? kmf(km / away) : '—'}</b>`, far && far.km ? `<b>${kmf(far.km)}</b> · ${esc(far.team)}` : '—'] }] : [])], L.length + 1, 'kmt');
  // per season: the club and every team (same filters, each season loaded)
  const ys = B.years, Ss = await Promise.all(ys.map(trySeason)), per = ys.map((y, i) => { const Sy = Ss[i]; if (!Sy) return null; const Ty = trips(apply(Sy).matches); return { y, T: Ty, km: Ty.reduce((s, t) => s + t.km, 0), L: travelTeams(Ty) }; }).filter(Boolean);
  const tAll = [...new Set(per.flatMap(p => p.L.map(e => e.team)))].sort((a, b) => a.replace(/^VCC /, '').replace(/^(\d)/, '0$1').localeCompare(b.replace(/^VCC /, '').replace(/^(\d)/, '0$1'), 'nl', { numeric: true }));
  const mx = Math.max(1, ...per.flatMap(p => p.L.map(e => e.km)));
  const hm = heat(tAll.map(t => ({ html: tLink(t) })), per.map(p => String(p.y)), (i, j) => { const e = per[j].L.find(x => x.team === tAll[i]); return e ? { v: e.km / mx, txt: kmf(e.km), tip: `${tAll[i]} ${per[j].y}: ${kmf(e.km)} km in ${e.n} matches (${e.away} trips)`, href: `#/team/${enc(tAll[i])}?y=${per[j].y}` } : null; });
  const allKm = per.reduce((s, p) => s + p.km, 0), allN = per.reduce((s, p) => s + p.T.length, 0), allTrips = per.reduce((s, p) => s + p.T.filter(t => t.km).length, 0);
  const club = table(['Season', 'Matches:n', 'Trips:n', 'Km:n', 'Per match:n', 'Most travelled'], [...per.slice().reverse().map(p => ({ cells: [p.y, p.T.length, p.T.filter(t => t.km).length, `<b>${kmf(p.km)}</b>`, kmf(p.T.length ? p.km / p.T.length : 0), p.L[0] ? `${tLink(p.L[0].team)} <span class="sub">${kmf(p.L[0].km)} km</span>` : '—'] })),
    { cls: 'tot', cells: ['<b>All seasons</b>', `<b>${nf(allN)}</b>`, `<b>${nf(allTrips)}</b>`, `<b>${kmf(allKm)}</b>`, `<b>${kmf(allN ? allKm / allN : 0)}</b>`, ''] }], 12);
  const k2 = kpi('Club, all seasons', `${kmf(allKm)} km`, `${per.length} seasons · ${nf(allKm / 40075, 1)}× around the world`);
  return { crumbs: 'Travel', title: `Travel ${yS()}`, cards: true, meta: `${SCOPE_LABEL[st.scope]} · km by road from Westvliet to the ground and back`, fb: {}, n: r.matches.length,
    html: `<div class="kpis">${k}${k2}</div>` + sec('map', 'Map', card('', travelMap(T), 12)) + sec('teams', 'Kilometres per team', `<div class="grid">${card('Total and average per team', tbl, 12, 'click a column to sort · average per match: home matches count as 0')}</div>`)
      + sec('seasons', 'Per season', `<div class="grid">${card('Club kilometres per season', seasonBars(per.map(p => ({ y: p.y, v: Math.round(p.km) })), st.year, { fmt: v => kmf(v) }), 5, 'all teams')}${card('', club, 7)}${card('Kilometres per team and season', hm, 12, 'darker = further')}</div>`) };
}

// ---- visit tracking (tracker/worker.js): which pages and sections are looked at, where the visit came from.
// No cookies or storage: one random id per page load (hash changes don't reload). Not from file:// or localhost.
const TRACK = 'https://vcc-stats.vcc-sids06.workers.dev/t';
const TR = { sid: Math.random().toString(36).slice(2, 12).padEnd(10, '0'), n: 0, last: '', secs: new Set() };
function track(k, d) {
  if (!TRACK || !/^https:/.test(location.protocol) || /localhost|127\.0\.0\.1/.test(location.hostname)) return;
  const o = Object.assign({ k, sid: TR.sid, tz: Intl.DateTimeFormat().resolvedOptions().timeZone, lang: navigator.language }, d);
  if (!TR.n++) Object.assign(o, { entry: ENTRY_URL, ref: document.referrer });
  try { const b = JSON.stringify(o); if (!(navigator.sendBeacon && navigator.sendBeacon(TRACK, b))) fetch(TRACK, { method: 'POST', body: b, keepalive: true, mode: 'no-cors' }); } catch (e) { /* never break the page */ }
}
function trackView(R) {
  const key = R.key === 'records' ? 'records:' + (decodeURIComponent(hashPath()).split('/')[1] || '') : R.key, id = key + '|' + st.year;
  if (id === TR.last) return;
  flushBlocks(); TR.last = id; TR.secs.clear();
  TR.page = { key, nav: R.nav, title: document.title.replace(/ · VCC Stats$/, ''), y: st.year };
  track('v', TR.page);
}

// ---- attention: which blocks (cards with a chart or table) are on screen and for how long, and how far the page is scrolled.
// A block counts while at least half of it is visible, or it fills at least half the screen, and the tab is in view.
// Sent when the visitor leaves the page or the browser tab (as one 'b' event: blocks with >= 1.5 s, plus the scroll depth).
const BW = { ms: new Map(), on: new Map(), depth: 0, obs: null };
function blockName(c) {
  const h = c.querySelector(':scope > h2 > span'), s = c.closest('section.sec');
  const sec = s ? s.dataset.toc : '', t = (h ? h.textContent : '').trim();
  if (t) return { sec: s ? s.id : '', blk: sec && sec !== t ? `${sec} › ${t}` : t };
  const all = s ? [...s.querySelectorAll('.c')] : [], i = all.indexOf(c);
  return { sec: s ? s.id : '', blk: (sec || 'Page top') + (all.length > 1 ? ` · block ${i + 1}` : '') };
}
// BW.on: blocks visible right now (id -> { t: since, sec, blk }); BW.ms: time collected (id -> { sec, blk, ms })
function blockStop(id) {
  const o = BW.on.get(id); if (!o) return; BW.on.delete(id);
  const m = BW.ms.get(id) || { sec: o.sec, blk: o.blk, ms: 0 }; m.ms += Date.now() - o.t; BW.ms.set(id, m);
}
function blockSeen(c) { const r = c.getBoundingClientRect(), v = Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0)); return r.height > 0 && (v >= r.height * 0.5 || v >= innerHeight * 0.5); }
function blockStart(c) { const id = c.dataset.bw; if (!BW.on.has(id) && document.visibilityState === 'visible') BW.on.set(id, { t: Date.now(), ...blockName(c) }); }
function wireBlocks() { // after every render (a tab or filter re-renders the page): bank the running time, observe the new cards
  if (!('IntersectionObserver' in window)) return;
  [...BW.on.keys()].forEach(blockStop);
  if (!BW.obs) BW.obs = new IntersectionObserver(es => es.forEach(e => {
    const on = e.isIntersecting && (e.intersectionRatio >= 0.5 || e.intersectionRect.height >= innerHeight * 0.5);
    if (on) blockStart(e.target); else blockStop(e.target.dataset.bw);
  }), { threshold: [0, 0.25, 0.5, 0.75, 1] });
  BW.obs.disconnect();
  document.querySelectorAll('#main .c').forEach(c => { const { sec, blk } = blockName(c); c.dataset.bw = sec + '|' + blk; BW.obs.observe(c); });
  scrollDepth(); // a page that fits the screen is read to the end without scrolling
}
function flushBlocks() {
  if (!TR.page) return;
  [...BW.on.keys()].forEach(blockStop);
  const blocks = [...BW.ms.values()].filter(b => b.ms >= 1500).sort((x, y) => y.ms - x.ms).slice(0, 30).map(b => ({ sec: b.sec.slice(0, 60), blk: b.blk.slice(0, 90), ms: Math.round(b.ms) }));
  if (blocks.length || BW.depth) track('b', { ...TR.page, blocks, pct: BW.depth });
  BW.ms.clear(); BW.depth = 0;
}
const scrollDepth = () => { BW.depth = Math.max(BW.depth, Math.min(100, Math.round((scrollY + innerHeight) / document.documentElement.scrollHeight * 100))); };
addEventListener('scroll', scrollDepth, { passive: true });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') flushBlocks();
  else document.querySelectorAll('#main .c[data-bw]').forEach(c => { if (blockSeen(c)) blockStart(c); });
});
addEventListener('pagehide', flushBlocks);
// ---- interactions: links inside the page ('l'), tabs ('t') and filters ('f'), with the block they were in
document.addEventListener('click', e => {
  const t = e.target; if (!t.closest || !TR.page) return;
  const c = t.closest('.c'), blk = c ? blockName(c).blk.slice(0, 90) : (t.closest('#toc') ? 'On this page' : t.closest('#filters') ? 'Filters' : t.closest('#main') ? 'Page header' : '');
  // chart marks (SVG links) have no text: use their label or tooltip
  const txt = el => (el.textContent.trim() || el.getAttribute('aria-label') || el.getAttribute('title') || (el.dataset && el.dataset.tip) || (el.closest('[data-tip]') || el.querySelector('[data-tip]') || { dataset: {} }).dataset.tip || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
  const base = { key: TR.page.key, nav: TR.page.nav, y: st.year, blk };
  const tab = t.closest('[data-ui]');
  if (tab) return track('t', { ...base, sec: `${tab.dataset.ui}=${tab.dataset.v}`.slice(0, 80), title: txt(tab) });
  const f = t.closest('[data-year],[data-scope],[data-f],[data-fm],[data-fall],[data-freset],[data-opp]');
  if (f) { const g = f.closest('.sg'), gl = g && g.querySelector('.sl') ? g.querySelector('.sl').textContent.replace(/\s*[(·].*$/, '').trim() : 'Filter'; return track('f', { ...base, sec: gl.slice(0, 40), title: `${gl}: ${txt(f)}`.slice(0, 80) }); }
  const a = t.closest('#main a[href], #toc a[href], #filters a[href], tr[data-href]');
  if (a) { const href = a.getAttribute('href') || a.dataset.href.replace(/^#?/, '#'); return track('l', { ...base, sec: href.replace(/\?.*$/, '').slice(0, 120), title: txt(a.matches('tr') ? a.querySelector('td') || a : a) }); }
}, true);
function trackSec(id) {
  if (!id || TR.secs.has(id)) return; TR.secs.add(id);
  const el = document.getElementById(id);
  track('s', { key: cur, nav: route().nav, sec: id, title: (el && el.dataset.toc) || id, y: st.year });
}

// ---- router & shell -----------------------------------------------------------------------------------
function route() {
  const h = decodeURIComponent(hashPath()), [p, ...rest] = h.split('/'), arg = rest.join('/');
  if (p === 'team' && arg) return { key: 'team:' + arg, nav: 'teams', fn: () => pageTeam(arg) };
  if (p === 'player' && arg) { const k = arg.includes('~') ? arg.split('~').pop() : (/(\d+)$/.exec(arg) || [])[1], pid = /^\d+$/.test(k) ? +k : k; return { key: 'player:' + pid, nav: 'players', fn: () => pagePlayer(pid) }; }
  if (p === 'match' && arg) return { key: 'match:' + arg, nav: 'matches', fn: () => pageMatch(arg) };
  // old addresses of a player (all-time list, history) go to the one player page
  if (hist() && ((p === 'players' && rest[0] === 'all-time' && rest[1]) || (p === 'history' && rest[0] === 'player' && rest[1]))) {
    const a = rest.slice(1).join('/'), x = /-i(\d+)$/.exec(a), k = a.includes('~') ? a.split('~').pop() : (/(\d+)$/.exec(a) || [])[1], key = p === 'history' && x ? (H.players[+x[1]] || [])[0] : /^\d+$/.test(k) ? +k : k;
    if (H.pIdx.has(key)) { st.year = 0; if (p === 'players') st.scope = 'jv'; history.replaceState(null, '', pH(key)); return route(); }
  }
  if (p === 'players' && rest[0] === 'all-time') return { key: 'all-time', nav: 'players', fn: pageAllTime };
  if (p === 'players') return { key: 'players', nav: 'players', fn: pagePlayers };
  if (p === 'matches') return { key: 'matches', nav: 'matches', fn: pageMatches };
  if (p === 'records') return { key: 'records', nav: 'records', fn: () => pageRecords(arg) };
  if (p === 'teams') return { key: 'teams', nav: 'teams', fn: pageTeams };
  if (p === 'travel') return { key: 'travel', nav: 'travel', fn: pageTravel };
  if (p === 'standings') return { key: 'standings', nav: 'standings', fn: pageStandings };
  if (p === 'history') return { key: 'history:' + arg, nav: 'history', fn: () => pageHistory(arg) };
  return { key: 'club', nav: 'club', fn: pageClub };
}
async function pageTeams() {
  const S = await season(st.year);
  if (hist() && mixY()) { // season totals: every team that ever played (or played that season)
    const num = (l, v) => `<div><div class="sub" style="font-size:12px">${l}</div><b class="num" style="font:800 20px var(--head)">${v}</b></div>`, sc = HSC[st.scope];
    const G = teamLabels(S).map(T => { const A = totAgg(m => sc(m) && H.teams[m[2]] === T.label && (!st.year || m[6] === st.year)), ys = [...A.ys].sort((a, b) => a - b); return A.per.length ? { T, A, ys } : null; }).filter(Boolean);
    const box = ({ T, A, ys }) => `<a class="c w4" href="#/team/${enc(T.label)}${qs()}" style="display:block;color:inherit;text-decoration:none"><h2>${esc(T.label)}<span class="aside">${esc(T.group)}</span></h2><div class="sub" style="font-size:12px;margin:-6px 0 10px">${st.year ? esc([...new Set(T.grades.map(t => t.grade).filter(Boolean))].join(' · ')) || '&nbsp;' : `${span(ys)} · ${ys.length} season${ys.length === 1 ? '' : 's'}`}</div><div style="display:flex;gap:18px">${num('Players', nf(A.per.length))}${num('Runs', nf(A.runs))}${num('Wickets', nf(A.w))}</div></a>`;
    const on = G.filter(x => st.year || !gone5(x.T.label)), off = G.filter(x => !on.includes(x));
    return { crumbs: 'Teams', title: `Teams ${yT()}`, meta: SCOPE_LABEL[st.scope], zero: !G.length, html: (G.length ? sec('teams', st.year ? 'Teams' : 'Active in the last five years', `<div class="grid">${on.map(box).join('')}</div>`) : card('', empty(noFig('No teams.')))) + (off.length ? sec('teams-old', 'Earlier teams', `<div class="grid">${off.map(box).join('')}</div>`) : '') };
  }
  const cards = teamLabels(S).map(T => {
    const n = nums(S, { teamOk: t => t.label === T.label && inScope(t) }); if (!n.s.played) return '';
    const ms = n.r.matches.slice().sort((a, b) => a.date - b.date), pos = standingFor(S, T.label);
    return `<a class="c w4" href="#/team/${enc(T.label)}" style="display:block;color:inherit;text-decoration:none"><h2>${esc(T.label)}<span class="aside">${esc(T.group)}</span></h2><div class="sub" style="font-size:12px;margin:-6px 0 10px">${T.grades.map(t => esc(t.grade)).join(' · ')}</div><div style="display:flex;gap:18px;margin-bottom:10px"><div><div class="sub" style="font-size:12px">Played</div><b class="num" style="font:800 20px var(--head)">${n.s.played}</b></div><div><div class="sub" style="font-size:12px">Won</div><b class="num" style="font:800 20px var(--head)">${n.s.won}</b></div><div><div class="sub" style="font-size:12px">Position</div><b class="num" style="font:800 20px var(--head)">${pos.map(x => x.row.rank).join(' · ') || '—'}</b></div></div><div class="form">${ms.map(m => `<span class="res ${esc(m.result || 'N')}">${esc(m.result || '–')}</span>`).join('')}</div></a>`;
  }).join('');
  return { crumbs: 'Teams', title: `Teams ${yT()}`, meta: SCOPE_LABEL[st.scope], html: sec('teams', 'Teams', `<div class="grid">${cards}</div>`) };
}

// The sidebar: season, competitions, teams and the match filters (chips only), then "On this page".
// P.fb: the page takes the match filters; P.fb.team: a team page (its months/opponents, team chips switch team).
const SB = { seas: false, dec: null, teams: false, youth: false }; // what is unfolded in the sidebar
const gone5 = label => { const h = hist(); if (!h) return false; if (!h.last) { h.last = new Map(); for (const m of h.matches) { const l = h.teams[m[2]]; h.last.set(l, Math.max(h.last.get(l) || 0, Math.floor(m[6]))); } } return (h.last.get(label) || B.year) <= B.year - 5; }; // no match in the last five seasons
// Chosen filters without results, with the reason: shown in red. Each one is tested with the subject of the page (a player, a team, the club) and the season;
// if each has results on its own but not together, they are all red.
function deadFilters(P, S) {
  const D = new Map(), h = hist(), f = st.f; if (!h) return D;
  const label = P.fb && P.fb.team, who = P.pid != null ? nameOf(P.pid) : label || (P.cards ? 'A match' : 'VCC'), hi = P.pid != null ? h.pIdx.get(P.pid) : null;
  const ms = P.pid != null ? (h.byP.get(hi) || []).map(r => h.matches[r[0]]) : h.matches;
  const has = ok => ms.some(m => (!label || h.teams[m[2]] === label) && (!P.cards || !(m[4] & 4)) && ok(m)), inY = m => !st.year || D.has('year') || m[6] === st.year;
  const when = () => (st.year && !D.has('year') ? ` in ${st.year}` : '');
  if (st.year && !has(inY)) D.set('year', GAPS[st.year] ? `No figures for ${st.year}: ${GAPS[st.year]}` : P.cards && oldY(st.year) ? `No scorecards before ${B.years[0]}` : `${who} has no figures in ${st.year}`);
  if (st.scope !== 'all' && !has(m => inY(m) && HSC[st.scope](m))) D.set('scope', `${who}: nothing in ${SCOPE_LABEL[st.scope]}${when()}`);
  if (!label) for (const t of f.teams) if (!has(m => inY(m) && h.teams[m[2]] === t)) D.set('teams|' + t, `${who} has no figures for ${t}${when()}`);
  const one = (key, x) => {
    if (oldY(st.year)) return D.set(key, `This filter needs scorecards: ${B.years[0]} and later`);
    const g = Object.assign({ teams: new Set(S.data.teams.filter(t => !label || t.label === label).map(t => t.id)), result: 'all', venue: 'all', toss: 'all', side: 'v', months: null, opponents: null, player: P.pid ?? null }, x);
    if (!V.apply(S, g).matches.length) D.set(key, `${who}: no matches with this filter${when()}`);
  };
  if (P.fb) {
    for (const k of ['result', 'venue', 'toss']) if (f[k] !== FDEF[k]) one(k, { [k]: f[k] });
    for (const m of f.months) one('months|' + m, { months: new Set([+m]) });
    for (const o of f.opps) one('opps|' + o, { opponents: new Set([o]) });
  }
  if (!D.size && (P.zero || (P.fb && mFilt() && P.n === 0))) {
    const why = 'No results with these filters together';
    if (st.year) D.set('year', why); if (st.scope !== 'all') D.set('scope', why); if (!label) f.teams.forEach(t => D.set('teams|' + t, why));
    if (P.fb) { ['result', 'venue', 'toss', 'side'].forEach(k => { if (f[k] !== FDEF[k]) D.set(k, why); }); f.months.forEach(m => D.set('months|' + m, why)); f.opps.forEach(o => D.set('opps|' + o, why)); }
  }
  return D;
}
function sidePanel(P, n) {
  const S = SEAS[st.year]; if (!S || P.noPanel) return '';
  const f = st.f, D = P.noSeason ? new Map() : deadFilters(P, S), dead = (key, on) => (on && D.has(key) ? ` data-dead data-tip="${esc(D.get(key))}"` : '');
  const grp = (label, body, cls = '') => `<div class="sg${cls}"><span class="sl">${label}</span>${body}</div>`;
  const seg = (k, opts) => `<div class="fseg" role="group">${opts.map(([v, l]) => { const on = String(f[k]) === String(v); return `<button data-f="${k}" data-v="${v}" aria-pressed="${on}"${dead(k, on && v !== FDEF[k])}>${l}</button>`; }).join('')}</div>`;
  const multi = (k, opts) => `<div class="chips sm">${opts.map(([v, l]) => { const on = f[k].map(String).includes(String(v)); return `<button class="chip" data-fm="${k}" data-v="${esc(v)}" aria-pressed="${on}"${dead(`${k}|${v}`, on)}>${l}</button>`; }).join('')}</div>`;
  const more = (k, label) => `<button class="lnk smore" data-sb="${k}" aria-expanded="${SB[k]}">${SB[k] ? 'fewer' : '…' + label}</button>`;
  const scope = () => grp('Competitions', `<div class="chips sm">${Object.entries(SCOPE_LABEL).map(([k, l]) => `<button class="chip" data-scope="${k}" aria-pressed="${st.scope === k}"${dead('scope', st.scope === k)}>${l.replace(' competitions', '').replace(' scope', '')}</button>`).join('')}</div>`);
  if (P.noSeason) return scope();
  // seasons: the ones with scorecards; earlier ones per decade behind 'more seasons'
  const yc = (y, l = y, tip = '') => `<button class="chip${tip ? ' gap' : ''}" data-year="${y}" aria-pressed="${st.year === y}"${dead('year', st.year === y) || (tip ? ` data-tip="${esc(tip)}"` : '')}>${l}</button>`;
  const dec = SB.dec ?? (oldY(st.year) ? Math.floor(st.year / 10) * 10 : 2010), decs = []; for (let d = Math.floor((B.years[0] - 1) / 10) * 10; d >= 1930; d -= 10) decs.push(d);
  const early = SB.seas ? `<div class="sdec"><div class="fseg" role="group" aria-label="Decade">${decs.map(d => `<button data-dec="${d}" aria-pressed="${d === dec}">${d}s</button>`).join('')}</div><div class="chips sm">${Array.from({ length: 10 }, (_, i) => dec + 9 - i).filter(y => y >= 1932 && y < B.years[0]).map(y => yc(y, y, GAPS[y] ? `No figures: ${GAPS[y]}` : '')).join('')}</div></div>` : '';
  let h = grp('Season', `<div class="chips sm">${yc(0, 'All seasons')}${B.years.slice().reverse().map(y => yc(y)).join('')}${oldY(st.year) && !(SB.seas && dec === Math.floor(st.year / 10) * 10) ? yc(st.year) : ''}${more('seas', 'more seasons')}</div>${early}`);
  // teams: no match in the last five seasons, and the youth teams in a long list, sit behind a 'more'; a chosen team always shows
  const tl = teamLabels(S, inScope), pick = P.fb && P.fb.team ? [P.fb.team] : f.teams, on = l => pick.includes(l);
  for (const l of pick) if (!tl.some(t => t.label === l)) tl.push({ label: l, group: 'Senior' });
  const fold = tl.length > 14, kind = t => (!st.year && gone5(t.label) ? 'teams' : fold && t.group === 'Youth' && st.scope !== 'youth' ? 'youth' : ''), cnt = k => tl.filter(t => kind(t) === k).length;
  const tc = t => (P.fb && P.fb.team ? `<a class="chip" href="#/team/${enc(t.label)}${qs()}" aria-pressed="${on(t.label)}">${esc(t.label)}</a>` : `<button class="chip" data-fm="teams" data-v="${esc(t.label)}" aria-pressed="${on(t.label)}"${dead('teams|' + t.label, on(t.label))}>${esc(t.label)}</button>`);
  const list = k => tl.filter(t => kind(t) === k && (!k || SB[k] || on(t.label))).map(tc).join('');
  h += grp(P.fb && P.fb.team ? 'Team' : 'Teams', `<div class="chips sm">${P.fb && P.fb.team ? `<a class="chip" href="#/club${qs()}">All teams</a>` : `<button class="chip" data-fall="teams" aria-pressed="${!f.teams.length}">All teams</button>`}${list('')}${cnt('youth') ? list('youth') + more('youth', `${cnt('youth')} youth teams`) : ''}${cnt('teams') ? list('teams') + more('teams', `${cnt('teams')} earlier teams`) : ''}</div>`);
  h += scope();
  if (!P.fb) return h;
  const ms = S.matches.filter(m => m.played && inScope(m.teamObj) && (P.fb.team ? m.teamObj.label === P.fb.team : inSel(m.teamObj)));
  const months = [...new Set([...ms.map(m => m.month), ...f.months.map(Number)])].sort((a, b) => a - b), clubs = [...new Set([...ms.map(m => m.oppClub), ...f.opps])].sort((a, b) => a.localeCompare(b));
  if (ms.length || mFilt()) h += grp('Result', seg('result', [['all', 'All'], ['W', 'Won'], ['L', 'Lost'], ['other', 'Other']]))
    + grp('Ground', seg('venue', [['all', 'All'], ['home', 'Home'], ['away', 'Away']]))
    + grp('VCC batted', seg('toss', [['all', 'Either'], ['first', 'First'], ['chase', 'Second']]))
    + grp('Performances by', seg('side', [['v', 'VCC'], ['o', 'Opponents'], ['both', 'Both']]))
    + (months.length ? grp('Month', multi('months', months.map(i => [i, MON[i]]))) : '')
    + (clubs.length ? `<details class="sg fopp"${f.opps.length || ui.oppOpen ? ' open' : ''}><summary class="sl">Opponents${f.opps.length ? ` · ${f.opps.length}` : ` (${clubs.length})`}</summary>${multi('opps', clubs.map(c => [c, clubLogo(c, 14) + esc(c)]))}</details>` : '');
  else h += `<div class="fsum">Result, ground, month and opponent filters need scorecards: ${B.years[0]} and later.</div>`;
  h += `<div class="fsum">${n ? `<b>${n}</b> match${n === 1 ? '' : 'es'}${mixY() && !st.year && !mFilt() ? ' with a scorecard' : ''}` : P.zero || mFilt() || P.cards ? '<b class="dead">No results</b>' : 'Season totals only'}${fActive() ? ` · <button class="lnk" data-freset>Clear filters</button>` : ''}</div>`;
  return h;
}

let cur = null, renderTok = 0, lastP = null;
function drawPanel() {
  const P = lastP; if (!P) return;
  const panel = sidePanel(P, P.n), nOn = st.f.teams.length + st.f.months.length + st.f.opps.length + ['result', 'venue', 'toss', 'side'].filter(k => st.f[k] !== FDEF[k]).length;
  const fp = $('#filters'), wasOpen = fp.querySelector('details.fp') ? fp.querySelector('details.fp').open : matchMedia('(min-width:1101px)').matches;
  fp.innerHTML = panel ? `<details class="fp${nOn ? ' on' : ''}"${wasOpen ? ' open' : ''}><summary>Filters${nOn ? ` <span class="nb">${nOn}</span>` : ''}</summary>${panel}</details>` : '';
}
async function render(keepScroll) {
  const R = route(), tok = ++renderTok, y = scrollY;
  stopRace(); stopTravel(); if (HV.timer) { clearInterval(HV.timer); HV.timer = null; }
  document.querySelectorAll('#nav [data-nav]').forEach(a => a.setAttribute('aria-current', a.dataset.nav === R.nav ? 'page' : 'false'));
  { const n = $('#nav'), on = n.querySelector('[aria-current="page"]'); if (on && n.scrollWidth > n.clientWidth) n.scrollLeft = on.offsetLeft - (n.clientWidth - on.offsetWidth) / 2; } // phone: keep the open page in view
  if (cur !== R.key) { Object.keys(ui).forEach(k => { if (!['hand'].includes(k)) delete ui[k]; }); }
  if (!keepScroll) $('#main').innerHTML = '<div class="loading">Loading…</div>';
  let P; RCS = []; RC = null;
  try { P = await R.fn(); } catch (e) { P = { crumbs: '', title: 'Something went wrong', html: card('', empty(esc(e.message) + (location.protocol === 'file:' ? ' · Other seasons load from the website.' : ''))) }; console.error(e); }
  if (tok !== renderTok) return;
  cur = R.key;
  document.title = `${String(P.title).replace(/<[^>]+>/g, '')} · VCC Stats`;
  trackView(R);
  $('.wrap').classList.toggle('wide', !!P.wide);
  $('#main').innerHTML = `<div class="ph"><div><div class="crumbs">${P.crumbs || ''}</div><h1>${P.title}</h1>${P.meta ? `<div class="meta">${P.meta}</div>` : ''}</div>${P.side || ''}</div>${P.html}`;
  lastP = P; drawPanel();
  const secs = [...document.querySelectorAll('#main section.sec[data-toc]')];
  $('#toc').innerHTML = secs.length > 1 ? `<b>On this page</b>${secs.map(s => `<a href="#${s.id}" data-goto="${s.id}">${esc(s.dataset.toc)}</a>`).join('')}` : '';
  if (keepScroll) scrollTo(0, y); else scrollTo(0, 0);
  const secEl = !keepScroll && secId && document.getElementById(secId);
  if (secEl) tocLock = Date.now() + 1500;
  if (secId && !secEl && !keepScroll) { secId = null; syncUrl(); }
  if (P.focus && !keepScroll && !secEl) { const el = document.getElementById(P.focus); if (el) { el.scrollIntoView({ block: 'center' }); el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 2200); } }
  wireThumbs(); markToc(); wireBlocks(); fitBars();
  for (const r of RCS) { RC = r; raceDraw(r.frames.length - 1); }
  if (P.after) P.after();
  if (document.getElementById('tmap-l')) initTravelMap(); else if (TV.map) { TV.map.remove(); TV.map = null; }
  if (secEl) { // charts and maps can change heights: settle once more after layout
    trackSec(secId);
    tocLock = Date.now() + 1500; secEl.scrollIntoView({ block: 'start' });
    setTimeout(() => { if (tok === renderTok) { secEl.scrollIntoView({ block: 'start' }); markToc(); } }, 400);
  }
}
function markToc() {
  const as = [...document.querySelectorAll('#toc [data-goto]')]; let on = as[0];
  for (const a of as) { const el = document.getElementById(a.dataset.goto); if (el && el.getBoundingClientRect().top < 260) on = a; } // sections land at ~210 (scroll-padding + scroll-margin)
  if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) on = as[as.length - 1];
  as.forEach(a => a.classList.toggle('on', a === on));
  if (Date.now() < tocLock || !as.length) return;
  const id = scrollY < 40 ? null : on && on.dataset.goto;
  if (id !== secId) { secId = id; syncUrl(); trackSec(id); }
}
addEventListener('scroll', () => requestAnimationFrame(markToc), { passive: true });
// The sidebar has no scrollbar of its own: when it is taller than the window it moves along with the page until its end (or start) is in view.
const SD = { y: 0, top: 86 };
function sideStick() {
  const s = $('.side'), dy = scrollY - SD.y; SD.y = scrollY; if (innerWidth <= 1100) { s.style.top = ''; return; }
  SD.top = Math.max(Math.min(86, innerHeight - s.offsetHeight - 16), Math.min(86, SD.top - dy)); s.style.top = SD.top + 'px';
}
addEventListener('scroll', sideStick, { passive: true }); addEventListener('resize', sideStick); new ResizeObserver(sideStick).observe($('.side'));
// Bar charts never scroll sideways: when the labels do not fit, the bars close up and the labels go (they are in the tooltip).
function fitBars() { document.querySelectorAll('.pb-wrap').forEach(w => { if (w.clientWidth) w.classList.toggle('tight', w.firstElementChild.children.length * 50 - 6 > w.clientWidth); }); }
addEventListener('resize', fitBars);
// A link with a query sets the filters; a link without one keeps them (and gets them written into the URL).
function fromUrl() { const q = location.hash.split('?')[1]; secId = (q != null && new URLSearchParams(q).get('s')) || null; if (q != null) { readQuery(q); save(); } syncUrl(); }
addEventListener('hashchange', () => { fromUrl(); render(); });
const changed = () => { save(); syncUrl(); return render(true); };

// clicks: show all, chips, table rows, wagon modal, toc
document.addEventListener('click', e => {
  const t = e.target;
  // filter bar
  const sb = t.closest('[data-sb]'); if (sb) { const k = sb.dataset.sb; SB[k] = !SB[k]; if (k === 'seas') SB.dec = null; drawPanel(); return document.querySelector(`#filters [data-sb="${k}"]`)?.focus({ preventScroll: true }); }
  const dc = t.closest('[data-dec]'); if (dc) { SB.dec = +dc.dataset.dec; drawPanel(); return document.querySelector(`#filters [data-dec="${dc.dataset.dec}"]`)?.focus({ preventScroll: true }); }
  const sy = t.closest('[data-year]'); if (sy) { st.year = +sy.dataset.year; return changed(); }
  const fa = t.closest('[data-fall]'); if (fa) { st.f[fa.dataset.fall] = []; return changed(); }
  const sc = t.closest('[data-scope]'); if (sc) { st.scope = sc.dataset.scope; st.f.teams = []; return changed(); }
  const fb = t.closest('[data-f]'); if (fb) { st.f[fb.dataset.f] = fb.dataset.v; return changed(); }
  const fm = t.closest('[data-fm]'); if (fm) { const k = fm.dataset.fm, v = k === 'months' ? +fm.dataset.v : fm.dataset.v, a = st.f[k]; st.f[k] = a.includes(v) ? a.filter(x => x !== v) : [...a, v]; if (k === 'opps') ui.oppOpen = true; return changed(); }
  if (t.closest('[data-freset]')) { st.f = JSON.parse(JSON.stringify(FDEF)); return changed(); }
  const op = t.closest('[data-opp]'); if (op) { st.f.opps = [op.dataset.opp]; return changed(); }
  const rc = t.closest('[data-race]'); if (rc) return raceCtl(rc);
  const pp = t.closest('[data-ttplay]'); if (pp) return ttPlay(pp);
  const hp = t.closest('[data-hplay]'); if (hp) return histPlay(hp);
  const tp = t.closest('[data-tplay]'); if (tp) return travelPlay(tp);
  const tk = t.closest('[data-tksort]'); if (tk) { ui.tksort = tk.dataset.tksort; return render(true); }
  const pk = t.closest('[data-tpick]'); if (pk) { const v = pk.dataset.tpick, cur = String(ui.tteams || '').split('~').filter(Boolean); ui.tteams = !v ? '' : (cur.includes(v) ? cur.filter(x => x !== v) : [...cur, v]).join('~'); return render(true); }
  // classic statistics: sortable columns and "show more"
  const cs = t.closest('button[data-sort][data-k]'); if (cs) { const key = cs.dataset.sort, k = cs.dataset.k, c0 = cst.sorts[key], col = (CL.colReg[key] || []).find(c => c.k === k), first = col && col.num ? (col.asc ? 1 : -1) : 1; cst.sorts[key] = c0 && c0.k === k ? { k, dir: -c0.dir } : { k, dir: first }; return render(true); }
  const cm = t.closest('[data-more][data-step]'); if (cm) { const k = cm.dataset.more; cst.limits[k] = cm.dataset.step === 'all' ? 1e9 : (cst.limits[k] || +cm.dataset.step) + +cm.dataset.step; return render(true); }
  const mb = t.closest('[data-more]'); if (mb) { const w = mb.closest('.more'); w.classList.toggle('open'); mb.textContent = w.classList.contains('open') ? 'Show fewer' : mb.textContent.replace('Show fewer', 'Show all'); if (!w.classList.contains('open')) { const n = w.querySelectorAll('tbody tr, .lr, .wh').length; mb.textContent = mb.dataset.lab || `Show all (${n})`; } wireThumbs(); fitBars(); return; }
  const go = t.closest('[data-goto]'); if (go) { e.preventDefault(); tocLock = Date.now() + 1200; secId = go.dataset.goto; syncUrl(); trackSec(secId); document.getElementById(go.dataset.goto)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
  const c = t.closest('[data-ui]'); if (c) { if (c.dataset.ui === 'hand') { st.hand = c.dataset.v; save(); } else { ui[c.dataset.ui] = c.dataset.v; if (c.dataset.ui === 'ptab') delete ui.psort; } return render(true); }
  const s = t.closest('th[data-sort]'); if (s) { ui.psort = s.dataset.sort; return render(true); }
  const ww = t.closest('[data-ww]'); if (ww) { e.preventDefault(); return openWagon(+ww.dataset.ww, ww.dataset.wm); }
  const row = t.closest('tr[data-href]'); if (row && !t.closest('a,button,select')) { location.hash = row.dataset.href; }
});
document.addEventListener('change', e => {
  const s = e.target.closest('[data-uisel]'); if (s) { ui[s.dataset.uisel] = s.value; return render(true); }
  const r = e.target.closest('.cl input[type=radio]'); if (r) { // classic statistics: top 5/10, thresholds, list style
    const n = r.name, v = r.value;
    if (n === 'top') cst.top = v === 'all' ? 'all' : +v; else if (n === 'mixMin') cst.mixMin = +v; else if (n === 'squadCounts') cst.squadCounts = v; else if (n.startsWith('ms-')) cst.ms[n.slice(3)] = +v;
    save(); render(true);
  }
});
document.addEventListener('toggle', e => { if (e.target.classList && e.target.classList.contains('fopp')) ui.oppOpen = e.target.open; }, true);
document.addEventListener('input', e => {
  const s = e.target.closest('input[data-race-scrub]'); if (s) { RC = RCS[+s.dataset.raceScrub] || RC; return raceScrub(+s.value); }
  const ts = e.target.closest('input[data-ttslide]'); if (ts) { ui.tt = +ts.value; return ttDraw(); }
  const hs = e.target.closest('input[data-hslide]'); if (hs) { HV.idx = +hs.value; return histBody(); }
  const q = e.target.closest('input.hsearch'); if (q) { // player search on the history page: up to 12 names, most runs first
    const h = hist(), v = q.value.trim().toLowerCase(), box = document.querySelector('.hsugg'); if (!box) return;
    const hit = v.length < 2 ? [] : h.players.map((p, i) => [p, i]).filter(([p]) => p[1].toLowerCase().includes(v)).map(([p, i]) => [p, i, (h.byP.get(i) || []).reduce((a, r) => a + r[4], 0)]).sort((a, b) => b[2] - a[2]).slice(0, 12);
    box.innerHTML = hit.map(([p, i, r]) => `<a class="chip" href="${hLink(i)}">${esc(p[1])} <span class="sub">${nf(r)}</span></a>`).join('');
  }
});

// tooltip
const tip = $('#tip');
document.addEventListener('mouseover', e => { const el = e.target.closest('[data-tip]'); if (!el || !el.dataset.tip) { tip.style.display = 'none'; return; } tip.textContent = el.dataset.tip; tip.style.display = 'block'; });
document.addEventListener('mousemove', e => { if (tip.style.display === 'block') { tip.style.left = Math.min(innerWidth - tip.offsetWidth - 8, e.clientX + 14) + 'px'; tip.style.top = (e.clientY + 16) + 'px'; } });

// search: players (this season + history) and teams
const q = $('#q'), sugg = $('#sugg');
function searchIndex() {
  const S = SEAS[st.year] || SEAS[B.year], out = new Map();
  for (const t of teamLabels(S, () => true)) out.set('t:' + t.label, { href: `#/team/${enc(t.label)}`, label: t.label, sub: 'team' });
  for (const a of S.rows.apps) if (a.side === 'v' && !out.has('p:' + a.pid)) out.set('p:' + a.pid, { href: `${pH(a.pid)}`, label: S.fullName(a.pid), sub: st.year ? String(st.year) : 'since 2020' });
  const h = hist(); if (h) for (const t of h.teams) if (!/\(rest/.test(t) && !out.has('t:' + t)) out.set('t:' + t, { href: `#/team/${enc(t)}?y=all`, label: t, sub: 'team' });
  if (h) for (const p of h.players) if (typeof p[0] === 'number' && !out.has('p:' + p[0])) out.set('p:' + p[0], { href: `${pH(p[0])}`, label: p[1], sub: 'since 2020' });
  for (const e of allTime() || []) if (typeof e.key !== 'number') out.set('p:' + e.key, { href: e.href, label: e.name, sub: spanY(e) });
  return [...out.values()];
}
let SI = null, sel = 0;
q.addEventListener('focus', () => { SI = searchIndex(); });
q.addEventListener('input', () => {
  const v = q.value.trim().toLowerCase(); if (!v) { sugg.style.display = 'none'; return; }
  const hits = (SI || (SI = searchIndex())).filter(x => x.label.toLowerCase().includes(v)).sort((a, b) => a.label.toLowerCase().indexOf(v) - b.label.toLowerCase().indexOf(v)).slice(0, 8); sel = 0;
  sugg.innerHTML = hits.map((x, i) => `<a href="${x.href}" class="${i === 0 ? 'on' : ''}">${esc(x.label)}<small>${esc(x.sub)}</small></a>`).join('') || '<div class="sub" style="padding:8px">No match</div>'; sugg.style.display = 'block';
});
q.addEventListener('keydown', e => {
  const as = [...sugg.querySelectorAll('a')]; if (!as.length) return;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + as.length) % as.length; as.forEach((a, i) => a.classList.toggle('on', i === sel)); }
  if (e.key === 'Enter') { e.preventDefault(); location.hash = as[sel].getAttribute('href'); sugg.style.display = 'none'; q.value = ''; q.blur(); }
  if (e.key === 'Escape') { sugg.style.display = 'none'; }
});
sugg.addEventListener('click', () => { sugg.style.display = 'none'; q.value = ''; });
document.addEventListener('click', e => { if (!e.target.closest('.tools')) sugg.style.display = 'none'; });

fromUrl();
render();
