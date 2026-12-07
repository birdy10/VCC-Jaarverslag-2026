// VCC Stats v2: club, team, player and match pages with cross links. Hash routes: #/club #/team/<label> #/player/<pid> #/match/<id>
// #/players #/matches #/records. Global controls: season and competitions (scope). Engines: stats.js (season data) and history.json.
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
const FDEF = { result: 'all', venue: 'all', toss: 'all', side: 'v', months: [], opps: [] };
const st = { year: B.years.includes(saved.year) ? saved.year : B.year, scope: saved.scope || 'all', hand: saved.hand || 'R', f: Object.assign({}, FDEF, saved.f || {}) };
// Choices inside the season statistics (top 5/10, milestone thresholds, sort orders), shared by all pages.
const CDEF = { top: 10, mixMin: 100, ms: { runs: 50, pship: 75, catches: 3, wkts: 5, total: 200, econ: 3, sruns: 250, swkts: 15 }, squadCounts: 'no', sorts: {}, limits: {}, side: 'v', names: 'full' };
const cst = Object.assign(JSON.parse(JSON.stringify(CDEF)), saved.c || {});
const ui = {}; // page-local choices (tabs, filters), keyed per page
const save = () => { try { localStorage.setItem('vcc2', JSON.stringify({ year: st.year, scope: st.scope, hand: st.hand, f: st.f, c: { top: cst.top, mixMin: cst.mixMin, ms: cst.ms, squadCounts: cst.squadCounts } })); } catch {} };

// ---- seasons --------------------------------------------------------------------------------------
const SEAS = {};
const prep = (d, y) => { if (y === B.year) { try { V.applyFixes(d, B.fixes || []); } catch {} } d.teams.forEach(t => Object.assign(t, V.canonTeam(t))); return V.prepare(d); };
SEAS[B.year] = prep(JSON.parse($('#d-season').textContent), B.year);
async function season(y) {
  if (SEAS[y]) return SEAS[y];
  if (!B.years.includes(y)) return null;
  const r = await fetch(`data/season-${y}.json`); if (!r.ok) throw new Error('season ' + y);
  return (SEAS[y] = prep(await r.json(), y));
}
const trySeason = y => season(y).catch(() => null);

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
const F = (S, extra = {}) => Object.assign({
  teams: new Set(S.data.teams.filter(t => extra.teamOk ? extra.teamOk(t) : inScope(t)).map(t => t.id)),
  result: st.f.result, venue: st.f.venue, toss: st.f.toss, side: st.f.side,
  months: st.f.months.length ? new Set(st.f.months.map(Number)) : null, opponents: st.f.opps.length ? new Set(st.f.opps) : null, player: null,
}, extra);
const fActive = () => JSON.stringify(st.f) !== JSON.stringify(FDEF);
// The classic season statistics (src/v2-classic.js) for one selection. extra: teamOk, player, noByTeam, skipTiles.
function clUse(S, extra = {}) {
  const f = F(S, extra);
  CL.use(S, Object.assign(cst, { side: st.f.side, player: extra.player || null, noByTeam: !!extra.noByTeam, skipTiles: extra.skipTiles || null }), [...f.teams], () => F(S, extra));
}
const clSec = (id, title, html) => (html ? `<section class="sec cl" id="${id}" data-toc="${esc(title)}">${html}</section>` : '');
const apply = (S, extra) => V.apply(S, F(S, extra));
const teamLabels = (S, ok = inScope) => {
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
  H.byP = new Map(); H.rows.forEach(r => { const a = H.byP.get(r[1]); a ? a.push(r) : H.byP.set(r[1], [r]); });
  H.pIdx = new Map(H.players.map((p, i) => [p[0], i]));
  H.years = [...new Set(H.matches.map(m => m[6]))].sort((a, b) => a - b);
  return H;
}
// history match: [id, date, teamIdx, group(0 senior,1 women,2 youth,3 other), flags(1 T20, 2 pre-season, 4 season total), result, year]
const HSC = { all: () => true, jv: m => m[3] < 2 && !(m[4] & 3), senior: m => m[3] === 0, women: m => m[3] === 1, youth: m => m[3] === 2 };
const hY = y => (y === 2004 ? '≤2004' : String(y));
function hAgg(rows, ok) {
  const t = { m: 0, old: 0, i: 0, no: 0, runs: 0, rb: 0, balls: 0, hs: -1, hsno: 0, f50: 0, f100: 0, w: 0, bruns: 0, bballs: 0, bw: 0, br: 0, ct: 0, st: 0 };
  for (const r of rows) {
    const m = H.matches[r[0]]; if (!ok(m)) continue;
    const old = m[4] & 4; old ? t.old++ : t.m++;
    t.i += r[2]; t.no += r[3]; t.runs += r[4]; t.balls += r[5]; if (!old) t.rb += r[4];
    if (r[2] && (r[6] > t.hs || (r[6] === t.hs && r[7]))) { t.hs = r[6]; t.hsno = r[7]; }
    if (!old) { if (r[6] >= 100) t.f100++; else if (r[6] >= 50) t.f50++; if (r[11] > t.bw || (r[11] === t.bw && r[11] > 0 && r[12] < t.br)) { t.bw = r[11]; t.br = r[12]; } }
    t.w += r[8]; t.bruns += r[9]; t.bballs += r[10]; t.ct += r[13]; t.st += r[14];
  }
  t.avg = t.i - t.no > 0 ? t.runs / (t.i - t.no) : null; t.sr = t.balls ? t.rb / t.balls * 100 : null;
  t.bavg = t.w ? t.bruns / t.w : null; t.econ = t.bballs ? t.bruns / (t.bballs / 6) : null;
  return t;
}
function hGroup(ok) { // per season totals for a set of matches (club or team)
  const per = new Map();
  for (const r of H.rows) {
    const m = H.matches[r[0]]; if (!ok(m)) continue;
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
const hName = pi => { const p = H.players[pi]; return typeof p[0] === 'number' ? `<a href="#/player/${p[0]}">${esc(p[1])}</a>` : esc(p[1]); };

// ---- small building blocks ----------------------------------------------------------------------
const pLink = (S, pid) => `<a href="#/player/${pid}">${esc(S.fullName(pid))}</a>`;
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
    const lab = n <= 12 || i % 2 === (n - 1) % 2 ? `<text x="${x + bw / 2}" y="${h - 3}" text-anchor="middle" font-size="10.5" fill="${on ? '#003366' : '#8a96a8'}" font-weight="${on ? 700 : 500}">${d.y === 2004 ? '≤04' : "'" + String(d.y).slice(2)}</text>` : '';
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
  const sb = scatter(bat.map(b => ({ x: b.sr, y: b.avg, r: b.runs, rl: 'runs', label: sn(b.pid), href: `#/player/${b.pid}`, tip: `${S.fullName(b.pid)}\n${b.runs} runs · avg ${nf(b.avg, 1)} · SR ${nf(b.sr, 0)}` })), { xl: 'Strike rate (runs per 100 balls)', yl: 'Batting average' });
  const sw = scatter(bowl.map(b => ({ x: b.econ, y: b.avg, r: b.wkts, rl: 'wickets', label: sn(b.pid), href: `#/player/${b.pid}`, tip: `${S.fullName(b.pid)}\n${b.wkts} wkts · avg ${nf(b.avg, 1)} · econ ${nf(b.econ, 2)}` })), { xl: 'Economy (runs per over)', yl: 'Bowling average', xf: v => v.toFixed(1), better: 'sw' });
  const kind = ui.race === 'wkts' ? 'wkts' : 'runs';
  const rows = (kind === 'runs' ? r.bat.map(b => ({ pid: b.pid, t: b.m.date, v: b.runs, tip: `${b.runs}${b.out ? '' : '*'} v ${b.m.opp}` })) : r.bowl.map(b => ({ pid: b.pid, t: b.m.date, v: b.wkts, tip: `${b.wkts}-${b.runs} v ${b.m.opp}` })));
  const tot = new Map(); rows.forEach(x => tot.set(x.pid, (tot.get(x.pid) || 0) + x.v));
  const top = [...tot].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([pid]) => pid);
  const series = top.map(pid => { let c = 0; return { label: sn(pid), href: `#/player/${pid}`, pts: rows.filter(x => x.pid === pid).sort((a, b) => a.t - b.t).map(x => ({ t: x.t, y: (c += x.v), tip: x.tip })) }; });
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
const mirror = a => (st.hand === 'L' ? (360 - a) % 360 : a);
// lines: [[angle, length, runs]]
function wheelSvg(lines, size = 0) {
  const S = 400, C = 200, R = 172, half = 26, O = [C, C - half], rad = a => a * Math.PI / 180, at = (a, r) => [C + r * Math.sin(rad(a)), C - r * Math.cos(rad(a))];
  const col = r => r >= 5 ? '#c0392b' : r === 4 ? '#2e8b57' : '#1f5a96';
  const ls = lines.filter(l => l[2] > 0).sort((a, b) => a[2] - b[2]), n = ls.length, base = Math.max(.09, Math.min(.85, 14 / Math.sqrt(Math.max(1, n)))), small = size && size < 200;
  const body = ls.map(([a, l, r]) => { const len = r >= 5 ? R + 14 : r === 4 ? R : Math.min(l, 60) / 60 * R, [x, y] = at(mirror(a), len); return `<path d="M${O[0]} ${O[1]}L${x.toFixed(0)} ${y.toFixed(0)}" stroke="${col(r)}" stroke-width="${r >= 4 ? (small ? 3 : 2) : (small ? 2.4 : 1.3)}" stroke-linecap="round" opacity="${(r >= 4 ? Math.min(.9, base * 1.8) : base).toFixed(2)}"/>`; }).join('');
  return `<svg viewBox="0 0 ${S} ${S}" ${size ? `width="${size}" height="${size}"` : 'style="width:100%;height:auto;max-width:420px;display:block;margin:0 auto"'} role="img" aria-label="Wagon wheel"><circle cx="${C}" cy="${C}" r="${R}" fill="#e9f3e7" stroke="#86ab86" stroke-width="${small ? 5 : 3}"/><circle cx="${C}" cy="${C}" r="${R * .5}" fill="none" stroke="#86ab86" stroke-width="${small ? 3 : 1.5}" stroke-dasharray="5 6" opacity=".7"/><rect x="${C - 11}" y="${C - half - 4}" width="22" height="${half * 2 + 8}" rx="3" fill="#d9c9a3" stroke="#b9a77a"/><g fill="none">${body}</g></svg>`;
}
function aggZones(z) { // z: runs per 45° zone (right-hander indices)
  const Z = st.hand === 'L' ? z.map((_, i) => z[7 - i]) : z;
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
    for (const p of sd.pools) { const vr = p.rows.filter(r => r.vcc); const row = vr.length === 1 ? vr[0] : vr.find(r => r.team === label); if (row) out.push({ grade: t.grade, pool: p, row, of: p.rows.length }); }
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

async function pageClub() {
  const S = await season(st.year), P = await trySeason(st.year - 1), N = nums(S), NP = P ? nums(P) : null;
  const k = [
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
  const results = table(['Date', 'Team', 'Opponent', '', 'Result'], ms.map(m => ({ href: `#/match/${m.id}`, cls: 'link', cells: [fmtDs(m.date), tLink(m.teamObj.label), esc(m.opp), resBadge(m), `<span class="sub">${esc(m.score || m.leader || '')}</span>`] })), 6);
  // wagon
  const agg = await loadAgg(), A = agg[`c|${st.year}`];
  const teamWheels = teamLabels(S).map(T => ({ T, a: agg[`t|${T.label}|${st.year}`] })).filter(x => x.a).map(x => `<a class="wh" href="#/team/${enc(x.T.label)}"><div>${wheelSvg(x.a.s, 150).replace('width="150" height="150"', 'style="width:100%;height:auto"')}</div><small><b>${esc(x.T.label)}</b><br>${x.a.n} matches · ${nf(x.a.runs)} runs</small></a>`);
  const wagon = A ? `<div class="grid">${card('All VCC teams', wagonPanel(A.s, A.z, [['Matches', A.n], ['Scoring shots', nf(A.shots)], ['Fours', A.f4], ['Sixes', A.f6]]), 8, 'every team with shot data · no match filters')}${card('Per team', grid(teamWheels, 6), 4)}</div>` : card('', empty(`No shot data for ${st.year}.`));
  // history
  const h = hist(), hs = h ? hGroup(HSC[st.scope]) : [];
  const histHtml = h ? `<div class="grid">${card('Runs per season', seasonBars(hs.slice().reverse().map(e => ({ y: e.y, v: e.runs })), st.year), 6, 'since 2004')}${card('Win % per season', seasonBars(hs.filter(e => e.m).reverse().map(e => ({ y: e.y, v: pct(e.w, e.w + e.l) || 0, tip: `${e.w} won, ${e.l} lost` })), st.year, { fmt: v => nf(v) + '%' }), 6, 'since 2020')}${card('', table(['Season', 'Matches:n', 'Won:n', 'Lost:n', 'Runs:n', 'Wkts:n', '100s:n', '50s:n', 'Top scorer', 'Top wicket-taker'], hs.map(e => ({ cls: e.y === st.year ? 'vcc' : '', cells: [hY(e.y), e.old ? '—' : e.m, e.old ? '—' : e.w, e.old ? '—' : e.l, nf(e.runs), nf(e.wk), e.old ? '—' : e.f100, e.old ? '—' : e.f50, e.topBat ? `${hName(e.topBat[0])} <span class="sub">${nf(e.topBat[1])}</span>` : '—', e.topBowl ? `${hName(e.topBowl[0])} <span class="sub">${e.topBowl[1]}</span>` : '—'] })), 8))}</div>` : '';
  clUse(S, { noByTeam: true });
  const r = N.r, none = !r.matches.length;
  return {
    crumbs: 'Club', title: `VCC ${st.year}`, meta: SCOPE_LABEL[st.scope], fb: {}, n: r.matches.length,
    html: `<div class="kpis">${k}</div>` + (none ? card('', empty('No matches fit these filters.')) :
      clSec('overview', 'Season overview', CL.overviewCard(r))
      + sec('teams', 'Teams', `<div class="grid">${card('', table(['Team', 'Group', 'P:n', 'W:n', 'L:n', 'Win %', 'Last 10', 'Position', 'Top scorer', 'Top wicket-taker'], teams, 12))}${card('Won–lost per month', teamMonthHeat(S, r), 12, 'darker = more wins')}</div>`)
      + clSec('leaders', 'Season leaders', CL.leadersCard(r))
      + sec('charts', 'Player charts', playerCharts(S, r))
      + clSec('facts', 'Team facts', CL.teamFactsCard(r))
      + clSec('scores', 'Personal scores', CL.bestCard(r))
      + clSec('milestones', 'Milestones', CL.milestonesCard(r))
      + clSec('mix', 'Run mix', CL.runMixCard(r))
      + clSec('remarkable', 'Remarkable facts', CL.remarkableCard(r))
      + clSec('oddities', 'Records & oddities', CL.oddCard(r))
      + sec('results', 'Results', card('', results)))
      + sec('wagon', 'Wagon wheels', wagon) + (histHtml ? sec('history', 'History', histHtml) : '')
      + (none ? '' : clSec('squads', 'Who played', CL.squadsCard(r))),
  };
}

async function pageTeam(label) {
  const S = await season(st.year), P = await trySeason(st.year - 1);
  const T = teamLabels(S, () => true).find(t => t.label === label);
  if (!T) return { crumbs: 'Team', title: esc(label), html: card('', empty(`${esc(label)} did not play in ${st.year}.`)) };
  const g = ui.grade && T.grades.some(t => t.grade === ui.grade) ? ui.grade : 'all';
  const ok = t => t.label === label && (g === 'all' || t.grade === g), N = nums(S, { teamOk: ok }), NP = P ? nums(P, { teamOk: ok }) : null;
  const ms = N.r.matches.slice().sort((a, b) => b.date - a.date);
  const k = [
    kpi('Played', N.s.played, NP && NP.s.played ? delta(N.s.played, NP.s.played) : ''),
    kpi('Won', N.s.won, NP && NP.s.played ? delta(N.s.won, NP.s.won) : ''),
    kpi('Win %', N.winp == null ? '—' : nf(N.winp) + '%', NP && NP.s.played ? delta(N.winp, NP.winp, { unit: ' pts' }) : ''),
    kpi('Runs per match', nf(N.s.played ? N.s.runs / N.s.played : null), NP && NP.s.played ? delta(N.s.runs / N.s.played, NP.s.runs / NP.s.played) : ''),
    kpi('Conceded per match', nf(N.s.played ? N.s.runsAgainst / N.s.played : null), NP && NP.s.played ? delta(N.s.runsAgainst / N.s.played, NP.s.runsAgainst / NP.s.played, { lower: true }) : ''),
    kpi('Highest total', N.s.highest ? mLink(N.s.highest.m, `${N.s.highest.runs}/${N.s.highest.wkts}`) : '—', N.s.highest ? `v ${esc(N.s.highest.m.opp)}` : ''),
  ].join('');
  const results = table(['Date', 'Opponent', '', 'Competition', 'Result', 'Score'], ms.map(m => ({ href: `#/match/${m.id}`, cls: 'link', cells: [fmtDs(m.date), esc(m.opp), m.home ? '<span class="tag">H</span>' : '<span class="tag">A</span>', `<span class="sub">${esc(m.teamObj.grade)}</span>`, resBadge(m), `<span class="sub">${esc(m.score || '')}</span>`] })), 8);
  const stands = standingFor(S, label).filter(x => g === 'all' || x.grade === g).map(x => card(esc(x.grade) + (x.pool.name ? ` · ${esc(x.pool.name)}` : ''), table(['#:n', 'Team', 'P:n', 'W:n', 'L:n', 'Pts:n', 'NRR:n'], x.pool.rows.map(r => ({ cls: r.vcc ? 'vcc' : '', cells: [r.rank, esc(r.team), r.p, r.w, r.l, r.pts, r.nrr == null ? '—' : r.nrr.toFixed(2)] })), 12), 6)).join('');
  const agg = await loadAgg(), A = agg[`t|${label}|${st.year}`], wm = WIDX.filter(m => m.team === label && m.year === st.year);
  const wagon = A ? `<div class="grid">${card('All shots', wagonPanel(A.s, A.z, [['Matches', A.n], ['Scoring shots', nf(A.shots)], ['Fours', A.f4], ['Sixes', A.f6]]), 7, 'no match filters')}${card('Per match', grid(wm.map(m => thumb(m.id, 0, `<b>${fmtDs(m.date)}</b> v ${esc(m.home.startsWith('VCC') || m.home.startsWith('HCC-VCC') ? m.away : m.home)}<br>${m.players.reduce((t, p) => t + p[2], 0)} runs`, `#/match/${m.id}`)), 6), 5, 'opens the match')}</div>` : card('', empty(`No shot data for ${esc(label)} in ${st.year}.`));
  const h = hist(), ti = h ? h.teams.indexOf(label) : -1, hs = ti >= 0 ? hGroup(m => m[2] === ti) : [];
  const histHtml = hs.length ? `<div class="grid">${card('Runs per season', seasonBars(hs.slice().reverse().map(e => ({ y: e.y, v: e.runs })), st.year), 6)}${card('Win % per season', seasonBars(hs.filter(e => e.m).reverse().map(e => ({ y: e.y, v: pct(e.w, e.w + e.l) || 0, tip: `${e.w} won, ${e.l} lost` })), st.year, { fmt: v => nf(v) + '%' }), 6)}${card('', table(['Season', 'Matches:n', 'Won:n', 'Lost:n', 'Runs:n', 'Wkts:n', 'Top scorer', 'Top wicket-taker'], hs.map(e => ({ cls: e.y === st.year ? 'vcc' : '', cells: [hY(e.y), e.old ? '—' : e.m, e.old ? '—' : e.w, e.old ? '—' : e.l, nf(e.runs), nf(e.wk), e.topBat ? `${hName(e.topBat[0])} <span class="sub">${nf(e.topBat[1])}</span>` : '—', e.topBowl ? `${hName(e.topBowl[0])} <span class="sub">${e.topBowl[1]}</span>` : '—'] })), 6))}</div>` : '';
  clUse(S, { teamOk: ok });
  const r = N.r, none = !r.matches.length;
  return {
    crumbs: `<a href="#/club">Club</a> · Team`, title: esc(label), meta: `${esc(T.group)} · ${T.grades.map(t => esc(t.grade)).join(' · ')}`, fb: { team: label }, n: r.matches.length,
    side: T.grades.length > 1 ? chips('grade', [['all', 'All competitions'], ...T.grades.map(t => [t.grade, esc(t.grade)])], g) : '',
    html: `<div class="kpis">${k}</div>` + (none ? card('', empty('No matches fit these filters.')) :
      clSec('overview', 'Season overview', CL.overviewCard(r))
      + sec('results', 'Results', `<div class="grid">${card('', results)}${stands}</div>`)
      + clSec('leaders', 'Season leaders', CL.leadersCard(r))
      + sec('charts', 'Player charts', playerCharts(S, r, { minInns: 3, minBalls: 30 }))
      + clSec('facts', 'Team facts', CL.teamFactsCard(r))
      + clSec('scores', 'Personal scores', CL.bestCard(r))
      + clSec('milestones', 'Milestones', CL.milestonesCard(r))
      + clSec('mix', 'Run mix', CL.runMixCard(r))
      + clSec('remarkable', 'Remarkable facts', CL.remarkableCard(r))
      + clSec('oddities', 'Records & oddities', CL.oddCard(r))
      + clSec('squads', 'Who played', CL.squadsCard(r)))
      + sec('wagon', 'Wagon wheels', wagon) + (histHtml ? sec('history', 'History', histHtml) : ''),
  };
}

async function pagePlayer(pid) {
  const S = await season(st.year), h = hist(), name = wwName(pid);
  const r = apply(S, { player: pid }), bat = V.batting(r.bat, r.apps)[0], bowl = V.bowling(r.bowl)[0], fld = V.fielding(r.field)[0];
  const hi = h ? h.pIdx.get(pid) : null, hrows = hi != null ? h.byP.get(hi) || [] : [];
  const career = h ? hAgg(hrows, m => HSC[st.scope](m) && m[6] < st.year) : null;
  const teams = [...new Set(r.matches.map(m => m.teamObj.label))];
  const k = [
    kpi('Matches', r.matches.length, career ? `${nf(career.m + (career.old ? 0 : 0))} before ${st.year}` : ''),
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
    return { href: `#/match/${m.id}`, cls: 'link', cells: [fmtDs(m.date), tLink(m.teamObj.label), esc(m.opp), bt, bw, fl, resBadge(m)] };
  });
  // wagon wheels: all this player's matches with shot data, season or career
  const hasSeason = WIDX.some(m => m.year === st.year && m.players.some(p => p[0] === pid));
  const wper = ui.wper === 'career' || (!ui.wper && !hasSeason) ? 'career' : 'season';
  const wm = WIDX.filter(m => m.players.some(p => p[0] === pid) && (wper === 'career' || m.year === st.year));
  const wagonHead = chips('wper', [['season', `Season ${st.year}`], ['career', 'Since 2020']], wper);
  const wagon = WIDX.some(m => m.players.some(p => p[0] === pid)) ? `<div style="margin-bottom:10px">${wagonHead}</div><div class="grid">${card('All shots', `<div id="pw-agg"><div class="loading">Loading ${wm.length} matches…</div></div>`, 7)}${card('Per match', grid(wm.map(m => { const p = m.players.find(x => x[0] === pid); return thumb(m.id, pid, `<b>${fmtD(m.date)}</b><br>${esc(m.home)} v ${esc(m.away)}<br>${p[2]} (${p[3]})${m.vid ? ' · ▶' : ''}`); }), 6), 5, 'click: timeline & highlights')}</div>` : card('', empty('No matches with shot data.'));
  // career per season (history) + compare
  let careerHtml = '';
  if (hrows.length) {
    const ys = h.years.filter(y => hrows.some(rw => h.matches[rw[0]][6] === y));
    const per = ys.map(y => [y, hAgg(hrows, m => HSC.all(m) && m[6] === y)]).reverse();
    const tot = hAgg(hrows, HSC.all);
    const dash = (t, v) => (t.old && !t.m ? '—' : v);
    const rowsC = per.map(([y, t]) => ({ cls: y === st.year ? 'vcc' : '', cells: [hY(y), dash(t, t.m), t.i, nf(t.runs), t.hs < 0 ? '—' : t.hs + (t.hsno ? '*' : ''), nf(t.avg, 1), nf(t.sr, 0), dash(t, `${t.f50}/${t.f100}`), t.w, dash(t, t.bw ? `${t.bw}-${t.br}` : '—'), nf(t.bavg, 1), nf(t.econ, 2), t.ct, t.st] }));
    rowsC.unshift({ cls: '', cells: ['<b>Career</b>', tot.m + (tot.old ? '+' : ''), tot.i, `<b>${nf(tot.runs)}</b>`, tot.hs < 0 ? '—' : tot.hs + (tot.hsno ? '*' : ''), nf(tot.avg, 1), nf(tot.sr, 0), `${tot.f50}/${tot.f100}`, `<b>${tot.w}</b>`, tot.bw ? `${tot.bw}-${tot.br}` : '—', nf(tot.bavg, 1), nf(tot.econ, 2), tot.ct, tot.st] });
    const A = ys.includes(+ui.ca) ? +ui.ca : ys[Math.max(0, ys.length - 2)], Bb = ys.includes(+ui.cb) ? +ui.cb : ys[ys.length - 1];
    const ta = hAgg(hrows, m => m[6] === A), tb = hAgg(hrows, m => m[6] === Bb);
    const cmpRow = (l, fa, fb, lower, dp = 0) => { const a = fa(ta), b = fb(tb); return [l, a == null ? '—' : nf(a, dp), b == null ? '—' : nf(b, dp), a == null || b == null ? '' : delta(b, a, { lower, dp, word: '' })]; };
    const yopt = (key, v) => `<select class="btn" data-uisel="${key}">${ys.map(y => `<option value="${y}"${y === v ? ' selected' : ''}>${hY(y)}</option>`).join('')}</select>`;
    const cmp = ys.length > 1 ? card(`Compare ${yopt('ca', A)} with ${yopt('cb', Bb)}`, table(['', hY(A) + ':n', hY(Bb) + ':n', 'Change:n'], [cmpRow('Runs', t => t.runs, t => t.runs), cmpRow('Innings', t => t.i, t => t.i), cmpRow('Average', t => t.avg, t => t.avg, false, 1), cmpRow('Strike rate', t => t.sr, t => t.sr), cmpRow('Wickets', t => t.w, t => t.w), cmpRow('Bowling avg', t => t.bavg, t => t.bavg, true, 1), cmpRow('Economy', t => t.econ, t => t.econ, true, 2), cmpRow('Catches', t => t.ct, t => t.ct)], 12), 5) : '';
    const avgLine = per.filter(([, t]) => t.avg != null).slice().reverse();
    careerHtml = `<div class="grid">${card('Runs per season', seasonBars(per.slice().reverse().map(([y, t]) => ({ y, v: t.runs })), st.year), ys.length > 1 ? 7 : 12)}${cmp}${avgLine.length > 1 ? card('Batting average per season', CL.lineChart(avgLine.map(([y, t]) => ({ y: t.avg, tip: `${hY(y)}: average ${nf(t.avg, 1)} (${t.runs} runs)` })), { fmt: v => v.toFixed(0) }) + `<div class="legend" style="justify-content:space-between"><span>${hY(avgLine[0][0])}</span><span>${hY(avgLine[avgLine.length - 1][0])}</span></div>`, 6) : ''}${per.some(([, t]) => t.w) ? card('Wickets per season', seasonBars(per.slice().reverse().map(([y, t]) => ({ y, v: t.w })), st.year), avgLine.length > 1 ? 6 : 12) : ''}${card('', table(['Season', 'Mat:n', 'Inn:n', 'Runs:n', 'HS:n', 'Avg:n', 'SR:n', '50/100:n', 'Wkts:n', 'Best:n', 'B avg:n', 'Econ:n', 'Ct:n', 'St:n'], rowsC, 7))}</div><p class="sub" style="font-size:12px">Before 2020: season totals from the club's own records (no match counts, best bowling or 50s).</p>`;
  }
  // mentions in this season's Jaarverslag lists
  const J = B.jv || {}, ment = [];
  if (st.year === B.year) {
    (J.milestones?.rows || []).filter(x => x.id === pid).forEach(x => ment.push(`<div class="lr"><span class="grow">Milestone: ${x.milestone.toLocaleString('en-GB')} ${x.cat === 'runs' ? 'runs' : x.cat === 'wkts' ? 'wickets' : 'catches'}</span><span class="val">${nf(x.after)}</span></div>`));
    for (const [k2, l] of [['senior', 'Joop van Tuijl Beker (senior)'], ['youth', 'Joop van Tuijl Beker (youth)']]) { const x = (J.beker?.[k2] || []).findIndex(e => e.pid === pid); if (x >= 0) ment.push(`<div class="lr"><span class="grow"><a href="#/records">${l}</a></span><span class="val">#${x + 1}</span></div>`); }
    for (const [k2, l] of [['opening', 'Openingsbokaal'], ['bowling', 'Bowlingbeker'], ['fielding', 'Fieldingbeker'], ['keeper', 'Wicketkeepersbeker']]) { const e = (J.records?.[k2] || []).find(x => x.pid === pid); if (e) ment.push(`<div class="lr"><span class="grow"><a href="#/records">${l}</a></span><span class="val">#${e.rank}</span></div>`); }
    (J.records?.newRecords || []).filter(x => x.pa === pid || x.pb === pid).forEach(x => ment.push(`<div class="lr"><span class="grow">New team record: ${esc(x.team)} wicket ${x.wkt}</span><span class="val">${x.runs}</span></div>`));
  }
  const mc = `https://matchcentre.kncb.nl/player/${pid}/`;
  clUse(S, { player: pid, skipTiles: new Set(['Matches', 'Runs', 'Average', 'Strike rate', 'Wickets', 'Economy']) });
  const prof = r.matches.length ? CL.playerProfile(r, pid) : '';
  return {
    crumbs: `<a href="#/players">Players</a>`, title: esc(name), fb: {}, n: r.matches.length, meta: `${teams.map(tLink).join(' · ') || `No matches in ${st.year}`} · <a href="${mc}" target="_blank" rel="noopener">Matchcentre ↗</a>`,
    html: `<div class="kpis">${k}</div>` + (ment.length ? sec('honours', 'In the Jaarverslag', card('', list(ment, 6))) : '') + (prof ? clSec('profile', 'Season profile', `<div class="card"><div class="card-head"><h2>Season ${st.year} in charts</h2></div>${prof}</div>`) : '') + sec('matches', `Matches ${st.year}`, card('', table(['Date', 'Team', 'Opponent', 'Batting', 'Bowling', 'Fielding', ''], rowsM, 8))) + sec('wagon', 'Wagon wheels', wagon) + (careerHtml ? sec('career', 'Career', careerHtml) : ''),
    after: async () => {
      const el = document.getElementById('pw-agg'); if (!el) return;
      const files = await Promise.all(wm.map(m => loadWagon(m.id).catch(() => null)));
      const lines = files.filter(Boolean).flatMap(W => linesOf(W, pid)), z = Array(8).fill(0);
      lines.forEach(([a, , rr]) => { z[Math.floor(a / 45) % 8] += rr; });
      if (!document.body.contains(el)) return;
      el.innerHTML = !wm.length ? empty(`No shot data in ${st.year}.`) : files.some(Boolean) ? wagonPanel(lines, z, [['Matches', files.filter(Boolean).length], ['Scoring shots', lines.length], ['Fours', lines.filter(l => l[2] === 4).length], ['Sixes', lines.filter(l => l[2] >= 5).length]]) : empty('The wagon wheels load from the website.');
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
    const bat = table(['Batter', '', 'R:n', 'B:n', '4s:n', '6s:n', 'SR:n'], inn.bat.filter(b => b[6] !== 15).map(b => [link(b[0], vBat), `<span class="sub" style="font-size:12px">${esc(b[7] || '')}</span>`, `<b>${b[2] ?? 0}</b>`, b[3] ?? '—', b[4] || 0, b[5] || 0, b[3] ? nf(b[2] / b[3] * 100, 0) : '—']), 11);
    const bowl = table(['Bowler', 'O:n', 'M:n', 'R:n', 'W:n', 'Econ:n'], inn.bowl.map(w => [link(w[0], !vBat), w[2], w[3] || 0, w[4] || 0, `<b>${w[5] || 0}</b>`, nf(w[2] ? (w[4] || 0) / ((Math.trunc(w[2]) * 6 + Math.round((w[2] % 1) * 10)) / 6) : null, 2)]), 11);
    const dnb = inn.dnb && inn.dnb.length ? `<p class="sub" style="font-size:12px;margin:6px 0 0">Did not bat: ${inn.dnb.map(p => link(p, vBat)).join(', ')}</p>` : '';
    const ex = inn.x && inn.x[0] ? ` · extras ${inn.x[0]}` : '';
    const CLS = ['s1', 's3', 's5', 's4', 's2'];
    const comp = CL.stackBar([...inn.bat.filter(b => b[6] !== 15 && (b[2] || 0) > 0).map((b, i) => ({ label: S.name(b[0]), value: b[2] || 0, cls: CLS[i % CLS.length] })), ...(inn.x && inn.x[0] ? [{ label: 'Extras', value: inn.x[0], cls: 's0' }] : [])]);
    return card(`${vBat ? tLink(team) : esc(team)} <span class="num">${inn.runs ?? '—'}/${inn.wkts ?? '—'}</span> <span class="aside">(${inn.overs ?? '—'} ov${ex})</span>`, `${comp ? `<div style="margin:-2px 0 14px">${comp}</div>` : ''}<div class="split"><div>${bat + dnb}</div><div>${bowl}</div></div>`, 12);
  }).join('');
  const ps = S.rows.pship.filter(p => p.m === m && p.side === 'v').sort((a, b) => b.runs - a.runs);
  const pships = ps.length ? card('VCC partnerships', table(['Wkt:n', 'Runs:n', 'Batters'], ps.map(p => [p.wkt, `<b>${p.runs}${p.unbroken ? '*' : ''}</b>${p.approx ? '~' : ''}${p.retired ? ' <span class="tag" data-tip="Stand ended when a batter retired (from ball-by-ball)">ret</span>' : ''}`, `${pLink(S, p.a)} & ${pLink(S, p.b)}`]), 5), 6) : '';
  const wi = WIDX.find(x => String(x.id) === String(m.id));
  const wagon = wi ? card('Wagon wheels', grid(wi.players.map(p => thumb(wi.id, p[0], `<b>${esc(p[1])}</b><br>${p[2]} (${p[3]})`)), 8), pships ? 6 : 12, 'click: timeline & highlights') : '';
  const vids = (m.streams || []).map((v, i) => `<a class="btn" href="https://www.youtube.com/watch?v=${esc(v)}" target="_blank" rel="noopener">▶ Watch on YouTube${m.streams.length > 1 ? ' ' + (i + 1) : ''}</a>`).join(' ');
  return {
    crumbs: `<a href="#/matches">Matches</a> · ${tLink(T.label)}`, title: `${esc(T.label)} v ${esc(m.opp)}`,
    meta: `${fmtD(m.date)} · ${esc(T.grade)}${m.round ? ` · round ${esc(m.round)}` : ''} · ${m.home ? 'home' : 'away'}${m.venue ? `, ${esc(m.venue)}` : ''}`,
    side: `<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">${resBadge(m)} <b>${esc(m.leader || m.score || '')}</b> ${vids} <a class="btn" href="https://matchcentre.kncb.nl/match/134453-${m.id}/" target="_blank" rel="noopener">Matchcentre ↗</a></div>`,
    html: sec('scorecard', 'Scorecard', `<div class="grid">${inns}</div>`) + (pships || wagon ? sec('more', 'Partnerships & wagon wheels', `<div class="grid">${pships}${wagon}</div>`) : ''),
  };
}

async function pagePlayers() {
  const S = await season(st.year), tab = ui.ptab || 'bat', tl = teamLabels(S), team = tl.some(t => t.label === ui.pteam) ? ui.pteam : '';
  const r = apply(S, team ? { teamOk: t => t.label === team && inScope(t) } : {});
  const main = new Map(); for (const a of r.apps) { const e = main.get(a.pid) || new Map(); e.set(a.m.teamObj.label, (e.get(a.m.teamObj.label) || 0) + 1); main.set(a.pid, e); }
  const tm = pid => { const e = main.get(pid); return e ? [...e].sort((a, b) => b[1] - a[1])[0][0] : ''; };
  const sortKey = ui.psort || { bat: 'runs', bowl: 'wkts', fld: 'tot' }[tab];
  let head, rows;
  if (tab === 'bat') {
    const L = V.batting(r.bat, r.apps); L.sort((a, b) => (b[sortKey] ?? -1) - (a[sortKey] ?? -1) || b.runs - a.runs);
    const inn = new Map(); r.bat.slice().sort((a, b) => a.m.date - b.m.date).forEach(b => { if (!inn.has(b.pid)) inn.set(b.pid, []); inn.get(b.pid).push(b); });
    const mx = Math.max(1, ...L.map(b => b.runs));
    head = [['Player'], ['Team'], ['Form'], ['Mat', 'mat'], ['Inn', 'inns'], ['NO', 'no'], ['Runs', 'runs'], ['HS', 'hs'], ['Avg', 'avg'], ['SR', 'sr'], ['50', 'fifties'], ['100', 'hundreds'], ['4s', 'fours'], ['6s', 'sixes']];
    rows = L.map(b => [pLink(S, b.pid), `<span class="sub">${esc(tm(b.pid))}</span>`, CL.spark(inn.get(b.pid) || []), b.mat, b.inns, b.no, { bar: b.runs / mx, html: `<b>${b.runs}</b>` }, `${b.hs}${b.hsNo ? '*' : ''}`, nf(b.avg, 1), nf(b.sr, 0), b.fifties, b.hundreds, b.fours, b.sixes]);
  } else if (tab === 'bowl') {
    const L = V.bowling(r.bowl).filter(b => b.balls); const lower = ['avg', 'econ', 'sr'].includes(sortKey);
    L.sort((a, b) => lower ? (a[sortKey] ?? 1e9) - (b[sortKey] ?? 1e9) : (b[sortKey] ?? -1) - (a[sortKey] ?? -1) || a.runs - b.runs);
    const mx = Math.max(1, ...L.map(b => b.wkts));
    head = [['Player'], ['Team'], ['Overs', 'balls'], ['M', 'maidens'], ['Runs', 'runs'], ['Wkts', 'wkts'], ['Best'], ['Avg', 'avg'], ['Econ', 'econ'], ['SR', 'sr'], ['4w', 'fourW'], ['5w', 'fiveW']];
    rows = L.map(b => [pLink(S, b.pid), `<span class="sub">${esc(tm(b.pid))}</span>`, b.overs, b.maidens, b.runs, { bar: b.wkts / mx, html: `<b>${b.wkts}</b>` }, b.best, nf(b.avg, 1), nf(b.econ, 2), nf(b.sr, 1), b.fourW, b.fiveW]);
  } else {
    const L = V.fielding(r.field).filter(f => f.tot); L.sort((a, b) => b[sortKey] - a[sortKey] || b.tot - a.tot);
    head = [['Player'], ['Team'], ['Catches', 'ct'], ['Stumpings', 'st'], ['Run outs', 'ro'], ['Total', 'tot']];
    const mx = Math.max(1, ...L.map(f => f.tot));
    rows = L.map(f => [pLink(S, f.pid), `<span class="sub">${esc(tm(f.pid))}</span>`, f.ct, f.st, f.ro, { bar: f.tot / mx, html: `<b>${f.tot}</b>` }]);
  }
  const th = head.map(([l, k], i) => `<th class="${i > 1 ? 'n' : ''}"${k ? ` data-sort="${k}"` : ''}>${l}${k === sortKey ? ' ↓' : ''}</th>`).join('');
  const tr = c => `<tr>${c.map((x, i) => (x && x.bar != null ? `<td class="n bar" style="--w:${(x.bar * 100).toFixed(1)}%">${x.html}</td>` : `<td class="${i > 1 ? 'n' : ''}">${x}</td>`)).join('')}</tr>`;
  const tbl = rows.length ? `<div class="more"><div class="tw"><table class="t"><thead><tr>${th}</tr></thead><tbody>${rows.slice(0, 15).map(tr).join('')}</tbody>${rows.length > 15 ? `<tbody class="more-rest">${rows.slice(15).map(tr).join('')}</tbody>` : ''}</table></div>${rows.length > 15 ? `<button class="btn more-btn" data-more>Show all (${rows.length})</button>` : ''}</div>` : empty('Nothing here.');
  return {
    crumbs: 'Players', title: `Players ${st.year}`, meta: SCOPE_LABEL[st.scope],
    side: `<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">${chips('ptab', [['bat', 'Batting'], ['bowl', 'Bowling'], ['fld', 'Fielding']], tab)}<select class="btn" data-uisel="pteam"><option value="">All teams</option>${tl.map(t => `<option${t.label === team ? ' selected' : ''}>${esc(t.label)}</option>`).join('')}</select></div>`,
    fb: {}, n: r.matches.length,
    html: sec('chart', 'Chart', tab === 'fld' ? `<div class="grid">${card('Most dismissals', CL.hbars(V.fielding(r.field).filter(f => f.tot).sort((a, b) => b.tot - a.tot).slice(0, 10).map(f => ({ label: S.fullName(f.pid), labelHtml: pLink(S, f.pid), value: f.tot, valueText: `${f.tot} · ${f.ct} ct${f.st ? ` · ${f.st} st` : ''}${f.ro ? ` · ${f.ro} ro` : ''}` }))), 7, 'top 10')}${card('How the dismissals were made', donut([['Catches', 'ct', 's1'], ['Stumpings', 'st', 's4'], ['Run outs', 'ro', 's5']].map(([l, k2, c]) => ({ label: l, value: V.fielding(r.field).reduce((a, f) => a + f[k2], 0), cls: c })).filter(x => x.value), { center: 'dismissals' }), 5)}</div>`
      : `<div class="grid">${tab === 'bat' ? card('Average v strike rate', scatter(V.batting(r.bat, r.apps).filter(b => b.inns >= 5 && b.avg != null && b.sr != null && b.runs).map(b => ({ x: b.sr, y: b.avg, r: b.runs, rl: 'runs', label: S.name(b.pid), href: `#/player/${b.pid}`, tip: `${S.fullName(b.pid)}\n${b.runs} runs · avg ${nf(b.avg, 1)} · SR ${nf(b.sr, 0)}` })), { xl: 'Strike rate', yl: 'Batting average', labels: 12, W: 1060, H: 380 }), 12, 'batters with 5+ innings')
        : card('Economy v average', scatter(V.bowling(r.bowl).filter(b => b.balls >= 60 && b.wkts >= 3 && b.avg != null).map(b => ({ x: b.econ, y: b.avg, r: b.wkts, rl: 'wickets', label: S.name(b.pid), href: `#/player/${b.pid}`, tip: `${S.fullName(b.pid)}\n${b.wkts} wkts · avg ${nf(b.avg, 1)} · econ ${nf(b.econ, 2)}` })), { xl: 'Economy', yl: 'Bowling average', xf: v => v.toFixed(1), better: 'sw', labels: 12, W: 1060, H: 380 }), 12, 'bowlers with 10+ overs, 3+ wickets')}</div>`)
      + sec('table', { bat: 'Batting', bowl: 'Bowling', fld: 'Fielding' }[tab], card('', tbl)),
  };
}

async function pageMatches() {
  const S = await season(st.year), tl = teamLabels(S), team = tl.some(t => t.label === ui.mteam) ? ui.mteam : '';
  const r = apply(S, team ? { teamOk: t => t.label === team && inScope(t) } : {});
  const ms = r.matches.slice().sort((a, b) => b.date - a.date), sm = V.summary(r);
  const rows = ms.map(m => ({ href: `#/match/${m.id}`, cls: 'link', cells: [fmtD(m.date), tLink(m.teamObj.label), esc(m.opp), m.home ? '<span class="tag">H</span>' : '<span class="tag">A</span>', resBadge(m), `<span class="sub">${esc(m.score || m.leader || '')}</span>`, (m.streams || []).length ? `<a href="https://www.youtube.com/watch?v=${esc(m.streams[0])}" target="_blank" rel="noopener" data-tip="Watch on YouTube">▶</a>` : ''] }));
  return {
    crumbs: 'Matches', title: `Matches ${st.year}`, meta: `${SCOPE_LABEL[st.scope]} · ${sm.played} played · ${sm.won} won · ${sm.lost} lost`,
    side: `<select class="btn" data-uisel="mteam"><option value="">All teams</option>${tl.map(t => `<option${t.label === team ? ' selected' : ''}>${esc(t.label)}</option>`).join('')}</select>`, fb: {}, n: r.matches.length,
    html: (ms.length ? sec('charts', 'Charts', `<div class="grid">${card('Results per month', CL.columns([...new Set(r.matches.map(m => m.month))].sort((a, b) => a - b).map(mo => { const x = r.matches.filter(m => m.month === mo), w = x.filter(m => m.result === 'W').length, l = x.filter(m => m.result === 'L').length; return { label: MON[mo], segs: [{ value: w, cls: 's1' }, { value: l, cls: 's3' }, { value: x.length - w - l, cls: 's0' }], tip: `${MON[mo]}: ${x.length} matches\nWon ${w} · Lost ${l}` }; }), { legend: '<ul class="legend"><li><i class="s1"></i>Won</li><li><i class="s3"></i>Lost</li><li><i class="s0"></i>Other</li></ul>' }), 5)}${card('Result split', donut([{ label: 'Won', value: sm.won, cls: 's1' }, { label: 'Lost', value: sm.lost, cls: 's3' }, { label: 'Tied, drawn or abandoned', value: sm.other, cls: 's0' }].filter(x => x.value), { center: 'matches' }), 3)}${card('Home and away', CL.pairBars([['Home', ms.filter(m => m.home)], ['Away', ms.filter(m => !m.home)], ['Batting first', ms.filter(m => m.battedFirst === 'v')], ['Batting second', ms.filter(m => m.battedFirst === 'o')]].map(([l, x]) => ({ label: l, a: x.filter(m => m.result === 'W').length, b: x.filter(m => m.result === 'L').length })), 'Won', 'Lost'), 4)}${ms.length <= 40 ? card('Match by match', CL.dumbbell(ms.slice().reverse()), 12, 'VCC total v opponent total') : ''}</div>`) : '')
      + sec('list', 'Matches', card('', table(['Date', 'Team', 'Opponent', '', 'Result', 'Score', ''], rows, 15))),
  };
}

async function pageRecords() {
  const J = B.jv || {}, R = J.records, S = SEAS[B.year];
  if (!R) return { crumbs: 'Records', title: 'Records', html: card('', empty('No records file in this build.')) };
  const pn = (name, pid) => (pid ? `<a href="#/player/${pid}">${esc(name)}</a>` : esc(name));
  const nl = v => (typeof v === 'number' ? v.toLocaleString('en-GB') : esc(v ?? '—'));
  // bekers
  const bk = J.beker ? [['senior', 'Joop van Tuijl Beker'], ['youth', 'Joop van Tuijl Beker · youth']].map(([k, l]) => card(l, table(['#:n', 'Player', `Avg ${J.beker.from}-${String(J.beker.year - 1).slice(2)}:n`, `Avg ${J.beker.year}:n`, 'Progress:n'], (J.beker[k] || []).map((x, i) => [i + 1, pn(x.name, x.pid), nf(x.prevAvg, 2), nf(x.avg, 2), `<b class="up">+${nf(x.diff, 2)}</b>`]), 5), 6, 'best progressing average')).join('') : '';
  const bekers = `<div class="grid">${bk}${card('Openingsbokaal', table(['#:n', 'Player', 'Times opened:n', 'HS as opener:n'], (R.opening || []).map(x => [x.rank, pn(x.name, x.pid), x.n, `<b>${esc(x.hs)}</b>`]), 5), 6, 'highest score as opener')}${card('Bowlingbeker', table(['#:n', 'Player', 'Wkts:n', 'Avg:n'], (R.bowling || []).map(x => [x.rank, pn(x.name, x.pid), `<b>${x.wkts}</b>`, nf(x.avg, 2)]), 5), 6, 'most wickets')}${card('Fieldingbeker', table(['#:n', 'Player', 'Catches:n'], (R.fielding || []).map(x => [x.rank, pn(x.name, x.pid), `<b>${x.ct}</b>`]), 5), 6, 'catches as fielder')}${card('Wicketkeepersbeker', table(['#:n', 'Player', 'Ct:n', 'St:n', 'Total:n'], (R.keeper || []).map(x => [x.rank, pn(x.name, x.pid), x.ctwk, x.st, `<b>${x.tot}</b>`]), 5), 6, 'keeper catches + stumpings')}</div>`;
  // milestones
  const mr = J.milestones?.rows || [], catL = { runs: 'runs', wkts: 'wickets', ct: 'catches' };
  const miles = mr.length ? card('', table(['Player', 'Milestone:n', 'Before:n', 'Now:n', ''], mr.map(x => [pn(x.name, x.id), `<b>${x.milestone.toLocaleString('en-GB')}</b> ${catL[x.cat] || x.cat}`, nl(x.before), nl(x.after), `<span class="tag">${x.sec === 'dames' ? 'Women' : 'Men'}</span>`]), 10)) : '';
  // partnerships
  const newRec = (R.newRecords || []).map(x => `<div class="lr"><span class="grow"><b>${esc(x.team)}</b> · wicket ${x.wkt} · ${pn(x.a, x.pa)} & ${pn(x.b, x.pb)} <span class="sub" style="font-size:12px">v ${esc(x.opp)}, ${esc(x.date)} · old record ${x.old}</span></span><a class="val" href="${esc(x.url)}" target="_blank" rel="noopener">${x.runs}</a></div>`);
  const allRec = (R.recordsAll || []).map(x => [x.wkt, `<b>${x.runs}${x.notout ? '*' : ''}</b>`, `${esc(x.a)} ${x.ar ?? ''} & ${esc(x.b)} ${x.br ?? ''}`, esc(x.team), `<span class="sub">v ${esc(x.opp)}, ${esc(x.date)}</span>`]);
  const rtTeams = Object.keys(R.recordTable || {}), rt = rtTeams.includes(ui.rteam) ? ui.rteam : rtTeams[0];
  const rtRows = (R.recordTable?.[rt] || []).map(x => [x.wkt, `<b>${x.runs ?? '—'}${x.notout ? '*' : ''}</b>`, `${esc(x.a || '')} & ${esc(x.b || '')}`, `<span class="sub">v ${esc(x.opp || '')}, ${esc(x.date || '')}</span>`]);
  const p75Teams = [...new Set((R.p75 || []).map(x => x.team))], pt = p75Teams.includes(ui.p75) ? ui.p75 : '';
  const p75 = (R.p75 || []).filter(x => !pt || x.team === pt).map(x => [`<b>${esc(x.runs)}</b>`, x.wkt, `${esc(x.by)} ${esc(x.byScore)} & ${esc(x.and)} ${esc(x.andScore)}`, esc(x.team), `<span class="sub">v ${esc(x.opponent)}, ${esc(x.date)}</span>`]);
  const parts = `<div class="grid">${newRec.length ? card(`New team records ${R.year}`, list(newRec, 5), 12) : ''}${card('Club records per wicket', table(['Wkt:n', 'Runs:n', 'Batters', 'Team', ''], allRec, 10), 6)}${card(`Team records · <select class="btn" data-uisel="rteam" style="font-size:12px;padding:3px 6px">${rtTeams.map(t => `<option${t === rt ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`, table(['Wkt:n', 'Runs:n', 'Batters', ''], rtRows, 10), 6)}${card(`Partnerships over 75 in ${R.year} · <select class="btn" data-uisel="p75" style="font-size:12px;padding:3px 6px"><option value="">All teams</option>${p75Teams.map(t => `<option${t === pt ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`, table(['Runs:n', 'Wkt:n', 'Batters', 'Team', ''], p75, 8))}</div>`;
  // all time greats
  const atgSet = ui.atg === 'dames' ? R.atgDames : R.atg;
  const atg = atgSet ? `<div style="margin-bottom:10px">${chips('atg', [['men', 'Men'], ['dames', 'Women']], ui.atg === 'dames' ? 'dames' : 'men')}</div><div class="grid">${card('Runs', table(['#:n', 'Player', 'Runs:n', 'Avg:n', 'Last:n'], (atgSet.bat || []).map(x => [x.rank, pn(x.name, x.id), `<b>${nl(x.runs)}</b>`, nf(x.avg, 2), x.lastPlayed || '—']), 10), 4)}${card('Wickets', table(['#:n', 'Player', 'Wkts:n', 'Avg:n', 'Last:n'], (atgSet.bowl || []).map(x => [x.rank, pn(x.name, x.id), `<b>${nl(x.wkts)}</b>`, nf(x.bavg, 2), x.lastPlayed || '—']), 10), 4)}${card('Catches & stumpings', table(['#:n', 'Player', 'Ct:n', 'St:n', 'Last:n'], (atgSet.field || []).map(x => [x.rank, pn(x.name, x.id), `<b>${nl(x.ct)}</b>`, x.st || 0, x.lastPlayed || '—']), 10), 4)}</div><p class="sub" style="font-size:12px">All Time Greats: players who did not play a competition match in ${R.year}.</p>` : '';
  return {
    crumbs: 'Records', title: `Records & bekers ${R.year}`, meta: 'Senior men without T20 and friendlies, unless a list says otherwise',
    html: sec('bekers', 'Bekers', bekers) + (miles ? sec('milestones', 'Milestones', miles) : '') + sec('partnerships', 'Partnerships', parts) + (atg ? sec('atg', 'All Time Greats', atg) : ''),
  };
}

// ---- router & shell -----------------------------------------------------------------------------------
function route() {
  const h = decodeURIComponent(location.hash.replace(/^#\/?/, '')), [p, ...rest] = h.split('/'), arg = rest.join('/');
  if (p === 'team' && arg) return { key: 'team:' + arg, nav: 'teams', fn: () => pageTeam(arg) };
  if (p === 'player' && arg) return { key: 'player:' + arg, nav: 'players', fn: () => pagePlayer(+arg) };
  if (p === 'match' && arg) return { key: 'match:' + arg, nav: 'matches', fn: () => pageMatch(arg) };
  if (p === 'players') return { key: 'players', nav: 'players', fn: pagePlayers };
  if (p === 'matches') return { key: 'matches', nav: 'matches', fn: pageMatches };
  if (p === 'records') return { key: 'records', nav: 'records', fn: pageRecords };
  if (p === 'teams') return { key: 'teams', nav: 'teams', fn: pageTeams };
  return { key: 'club', nav: 'club', fn: pageClub };
}
async function pageTeams() {
  const S = await season(st.year);
  const cards = teamLabels(S).map(T => {
    const n = nums(S, { teamOk: t => t.label === T.label && inScope(t) }); if (!n.s.played) return '';
    const ms = n.r.matches.slice().sort((a, b) => a.date - b.date), pos = standingFor(S, T.label);
    return `<a class="c w4" href="#/team/${enc(T.label)}" style="display:block;color:inherit;text-decoration:none"><h2>${esc(T.label)}<span class="aside">${esc(T.group)}</span></h2><div class="sub" style="font-size:12px;margin:-6px 0 10px">${T.grades.map(t => esc(t.grade)).join(' · ')}</div><div style="display:flex;gap:18px;margin-bottom:10px"><div><div class="sub" style="font-size:12px">Played</div><b class="num" style="font:800 20px var(--head)">${n.s.played}</b></div><div><div class="sub" style="font-size:12px">Won</div><b class="num" style="font:800 20px var(--head)">${n.s.won}</b></div><div><div class="sub" style="font-size:12px">Position</div><b class="num" style="font:800 20px var(--head)">${pos.map(x => x.row.rank).join(' · ') || '—'}</b></div></div><div class="form">${ms.map(m => `<span class="res ${esc(m.result || 'N')}">${esc(m.result || '–')}</span>`).join('')}</div></a>`;
  }).join('');
  return { crumbs: 'Teams', title: `Teams ${st.year}`, meta: SCOPE_LABEL[st.scope], html: sec('teams', 'Teams', `<div class="grid">${cards}</div>`) };
}

// The filter bar: result, ground, batting first or second, whose stats, months and opponents. o.team: only that team's months/opponents.
function filterBar(o, n) {
  const S = SEAS[st.year]; if (!S) return '';
  const ms = S.matches.filter(m => m.played && inScope(m.teamObj) && (!o.team || m.teamObj.label === o.team));
  const months = [...new Set(ms.map(m => m.month))].sort((a, b) => a - b), clubs = [...new Set(ms.map(m => m.oppClub))].sort((a, b) => a.localeCompare(b));
  const f = st.f, seg = (k, opts) => `<div class="fseg" role="group">${opts.map(([v, l]) => `<button data-f="${k}" data-v="${v}" aria-pressed="${String(f[k]) === String(v)}">${l}</button>`).join('')}</div>`;
  const multi = (k, opts) => opts.map(([v, l]) => `<button class="chip" data-fm="${k}" data-v="${esc(v)}" aria-pressed="${f[k].map(String).includes(String(v))}">${l}</button>`).join('');
  return `<div class="fbar${fActive() ? ' on' : ''}">
    <div class="fgrp"><span>Result</span>${seg('result', [['all', 'All'], ['W', 'Won'], ['L', 'Lost'], ['other', 'Other']])}</div>
    <div class="fgrp"><span>Ground</span>${seg('venue', [['all', 'All'], ['home', 'Home'], ['away', 'Away']])}</div>
    <div class="fgrp"><span>VCC batted</span>${seg('toss', [['all', 'Either'], ['first', 'First'], ['chase', 'Second']])}</div>
    <div class="fgrp"><span>Performances by</span>${seg('side', [['v', 'VCC'], ['o', 'Opponents'], ['both', 'Both']])}</div>
    <div class="fgrp"><span>Month</span><div class="chips">${multi('months', months.map(i => [i, MON[i]]))}</div></div>
    <div class="fsum">${n != null ? `<b>${n}</b> match${n === 1 ? '' : 'es'}` : ''}${fActive() ? ` · <button class="lnk" data-freset>Clear filters</button>` : ''}</div>
    <details class="fgrp fopp"${f.opps.length || ui.oppOpen ? ' open' : ''}><summary>${f.opps.length ? `${f.opps.length} opponent${f.opps.length > 1 ? 's' : ''}: ${f.opps.map(esc).join(', ')}` : `All opponents (${clubs.length})`}</summary><div class="chips">${multi('opps', clubs.map(c => [c, esc(c)]))}</div></details>
  </div>`;
}

let cur = null, renderTok = 0;
async function render(keepScroll) {
  const R = route(), tok = ++renderTok, y = scrollY;
  document.querySelectorAll('#nav [data-nav]').forEach(a => a.setAttribute('aria-current', a.dataset.nav === R.nav ? 'page' : 'false'));
  if (cur !== R.key) { Object.keys(ui).forEach(k => { if (!['hand'].includes(k)) delete ui[k]; }); }
  if (!keepScroll) $('#main').innerHTML = '<div class="loading">Loading…</div>';
  let P;
  try { P = await R.fn(); } catch (e) { P = { crumbs: '', title: 'Something went wrong', html: card('', empty(esc(e.message) + (location.protocol === 'file:' ? ' · Other seasons load from the website.' : ''))) }; console.error(e); }
  if (tok !== renderTok) return;
  cur = R.key;
  document.title = `${String(P.title).replace(/<[^>]+>/g, '')} · VCC Stats`;
  $('#main').innerHTML = `<div class="ph"><div><div class="crumbs">${P.crumbs || ''}</div><h1>${P.title}</h1>${P.meta ? `<div class="meta">${P.meta}</div>` : ''}</div>${P.side || ''}</div>${P.fb ? filterBar(P.fb, P.n) : ''}${P.html}`;
  $('#toc').innerHTML = `<b>On this page</b>${[...document.querySelectorAll('#main section.sec[data-toc]')].map(s => `<a href="#${s.id}" data-goto="${s.id}">${esc(s.dataset.toc)}</a>`).join('')}`;
  if (keepScroll) scrollTo(0, y); else scrollTo(0, 0);
  wireThumbs(); markToc();
  if (P.after) P.after();
}
function markToc() {
  const as = [...document.querySelectorAll('#toc [data-goto]')]; let on = as[0];
  for (const a of as) { const el = document.getElementById(a.dataset.goto); if (el && el.getBoundingClientRect().top < 140) on = a; }
  if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) on = as[as.length - 1];
  as.forEach(a => a.classList.toggle('on', a === on));
}
addEventListener('scroll', () => requestAnimationFrame(markToc), { passive: true });
addEventListener('hashchange', () => render());

// global controls
const seasonSel = $('#season'), scopeSel = $('#scope');
seasonSel.innerHTML = B.years.slice().reverse().map(y => `<option value="${y}"${y === st.year ? ' selected' : ''}>Season ${y}</option>`).join('');
scopeSel.value = st.scope;
seasonSel.addEventListener('change', () => { st.year = +seasonSel.value; save(); render(true); });
scopeSel.addEventListener('change', () => { st.scope = scopeSel.value; save(); render(true); });

// clicks: show all, chips, table rows, wagon modal, toc
document.addEventListener('click', e => {
  const t = e.target;
  // filter bar
  const fb = t.closest('[data-f]'); if (fb) { st.f[fb.dataset.f] = fb.dataset.v; save(); return render(true); }
  const fm = t.closest('[data-fm]'); if (fm) { const k = fm.dataset.fm, v = k === 'months' ? +fm.dataset.v : fm.dataset.v, a = st.f[k]; st.f[k] = a.includes(v) ? a.filter(x => x !== v) : [...a, v]; if (k === 'opps') ui.oppOpen = true; save(); return render(true); }
  if (t.closest('[data-freset]')) { st.f = JSON.parse(JSON.stringify(FDEF)); save(); return render(true); }
  const op = t.closest('[data-opp]'); if (op) { st.f.opps = [op.dataset.opp]; save(); return render(true); }
  // classic statistics: sortable columns and "show more"
  const cs = t.closest('button[data-sort][data-k]'); if (cs) { const key = cs.dataset.sort, k = cs.dataset.k, c0 = cst.sorts[key], col = (CL.colReg[key] || []).find(c => c.k === k), first = col && col.num ? (col.asc ? 1 : -1) : 1; cst.sorts[key] = c0 && c0.k === k ? { k, dir: -c0.dir } : { k, dir: first }; return render(true); }
  const cm = t.closest('[data-more][data-step]'); if (cm) { const k = cm.dataset.more; cst.limits[k] = cm.dataset.step === 'all' ? 1e9 : (cst.limits[k] || +cm.dataset.step) + +cm.dataset.step; return render(true); }
  const mb = t.closest('[data-more]'); if (mb) { const w = mb.closest('.more'); w.classList.toggle('open'); mb.textContent = w.classList.contains('open') ? 'Show fewer' : mb.textContent.replace('Show fewer', 'Show all'); if (!w.classList.contains('open')) { const n = w.querySelectorAll('tbody tr, .lr, .wh').length; mb.textContent = `Show all (${n})`; } wireThumbs(); return; }
  const go = t.closest('[data-goto]'); if (go) { e.preventDefault(); document.getElementById(go.dataset.goto)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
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

// tooltip
const tip = $('#tip');
document.addEventListener('mouseover', e => { const el = e.target.closest('[data-tip]'); if (!el || !el.dataset.tip) { tip.style.display = 'none'; return; } tip.textContent = el.dataset.tip; tip.style.display = 'block'; });
document.addEventListener('mousemove', e => { if (tip.style.display === 'block') { tip.style.left = Math.min(innerWidth - tip.offsetWidth - 8, e.clientX + 14) + 'px'; tip.style.top = (e.clientY + 16) + 'px'; } });

// search: players (this season + history) and teams
const q = $('#q'), sugg = $('#sugg');
function searchIndex() {
  const S = SEAS[st.year] || SEAS[B.year], out = new Map();
  for (const t of teamLabels(S, () => true)) out.set('t:' + t.label, { href: `#/team/${enc(t.label)}`, label: t.label, sub: 'team' });
  for (const a of S.rows.apps) if (a.side === 'v' && !out.has('p:' + a.pid)) out.set('p:' + a.pid, { href: `#/player/${a.pid}`, label: S.fullName(a.pid), sub: String(st.year) });
  const h = hist(); if (h) for (const p of h.players) if (typeof p[0] === 'number' && !out.has('p:' + p[0])) out.set('p:' + p[0], { href: `#/player/${p[0]}`, label: p[1], sub: 'since 2020' });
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

render();
