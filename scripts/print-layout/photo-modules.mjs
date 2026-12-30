// print-layout: turns a list of photos into fixed photo modules (see ../SKILL.md and ../assets/print-grid.css).
//   import { photoModules, plan, printCheck } from '<skills>/print-layout/scripts/photo-modules.mjs';
//   html = photoModules(photos, { esc })          -> <figure class="pm pm-<type>"> ... per module
//   plan(photos)                                  -> [{ type, photos, cells: [{ wmm, ratio }] }]  (same plan the HTML uses)
//   printCheck(photos, { minPpi: 150 })           -> photos whose ORIGINAL is too small for their cell
// photo: { src, w, h, cap?, fx?, fy?, fxManual?, fyManual?, ow?, oh?, alt?, box?, rotate? }
//   w/h = pixel size of the file shown (orientation, after any turn); ow/oh = original size (ppi check)
//   fx/fy = focal point in %, box = [left, top, right, bottom] % around the faces, rotate = still sideways (all from photo-prep)
// The first photo is the lead photo. Every photo is cropped (object-fit: cover) to its cell on its focal point.

const COL = 180, GUT = 3; // text width and gutter in mm (keep equal to print-grid.css)
const orient = p => { const r = p.w / p.h; return r >= 1.15 ? 'L' : r <= 0.87 ? 'P' : 'S'; };
const plain = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// team / group photos: faces spread over most of the width -> they need the full width
const wide = p => orient(p) === 'L' && p.box && p.box[2] - p.box[0] > 55;

// cell width (mm) and aspect ratio (w/h) per module type, in cell order
const half = (COL - GUT) / 2, third = (COL - 2 * GUT) / 3;
const CELLS = {
  one: [[COL, 3 / 2]], side: [[(COL - GUT) * .45, 4 / 5]],
  'two-l': [[half, 3 / 2], [half, 3 / 2]], 'two-p': [[half, 4 / 5], [half, 4 / 5]], 'two-s': [[half, 1], [half, 1]],
  three: [[COL * 2 / 3, 1.19], [COL / 3, 1.19], [COL / 3, 1.19]], 'three-r': [[COL * 2 / 3, 1.19], [COL / 3, 1.19], [COL / 3, 1.19]],
  'three-p': [[third, 4 / 5], [third, 4 / 5], [third, 4 / 5]],
  four: [[half, 3 / 2], [half, 3 / 2], [half, 3 / 2], [half, 3 / 2]],
};

function groupType(g, k) {
  const o = g.map(orient), nP = o.filter(x => x === 'P').length;
  if (g.length === 1) return o[0] === 'P' ? 'side' : 'one';                 // a portrait alone sits beside the text
  if (g.length === 2) return nP === 2 ? 'two-p' : nP === 0 ? 'two-l' : 'two-s';
  if (g.length === 3) return nP >= 2 ? 'three-p' : k % 2 ? 'three-r' : 'three';
  return 'four';
}

// sizes of the groups in a run: 3s and 4s, never a lone photo inside a series (5 = 3 + 2)
export function chunk(n) {
  if (n <= 4) return n ? [n] : [];
  if (n === 5) return [3, 2];
  const out = [];
  for (let left = n; left > 0;) {
    if (left === 4 || left === 8) { out.push(4); left -= 4; }
    else if (left === 5) { out.push(3, 2); left = 0; }
    else { out.push(3); left -= 3; }
  }
  return out;
}

export function plan(photos) {
  const mods = [];
  let run = [];
  const flush = () => {
    let i = 0;
    for (const size of chunk(run.length)) {
      let g = run.slice(i, i + size); i += size;
      if (size === 4 && g.filter(p => orient(p) === 'P').length >= 2) {      // portraits don't go in 3:2 cells: two pairs
        const P = g.filter(p => orient(p) === 'P'), L = g.filter(p => orient(p) !== 'P');
        const pairs = P.length === 4 ? [P.slice(0, 2), P.slice(2)] : P.length === 3 ? [P.slice(0, 2), [P[2], ...L]] : [P, L];
        for (const pg of pairs) mods.push({ photos: pg });
        continue;
      }
      if (size === 3 && orient(g[0]) === 'P' && g.some(p => orient(p) !== 'P')) { // the lead cell (6:5) wants a landscape photo
        const j = g.findIndex(p => orient(p) !== 'P'); g = [g[j], ...g.filter((_, k) => k !== j)];
      }
      mods.push({ photos: g });
    }
    run = [];
  };
  for (const p of photos) {
    if (wide(p)) { flush(); mods.push({ photos: [p] }); } else run.push(p);
  }
  flush();
  let k3 = 0;
  for (const m of mods) {
    m.type = groupType(m.photos, m.photos.length === 3 ? k3++ : 0);
    m.cells = CELLS[m.type].map(([wmm, ratio]) => ({ wmm, ratio }));
  }
  return mods;
}

const POS = {
  one: [''], side: [''], 'two-l': ['Links', 'Rechts'], 'two-p': ['Links', 'Rechts'], 'two-s': ['Links', 'Rechts'],
  three: ['Groot', 'Rechtsboven', 'Rechtsonder'], 'three-r': ['Groot', 'Linksboven', 'Linksonder'],
  'three-p': ['Links', 'Midden', 'Rechts'], four: ['Linksboven', 'Rechtsboven', 'Linksonder', 'Rechtsonder'],
};

// visible part of the original, in pixels, when the photo is cropped to a cell of this ratio
const visibleW = (p, ratio) => { const ow = p.ow || p.w, oh = p.oh || p.h; return ow / oh > ratio ? oh * ratio : ow; };

export function printCheck(photos, { minPpi = 150 } = {}) {
  const out = [];
  for (const m of plan(photos)) m.photos.forEach((p, k) => {
    const c = m.cells[k], ppi = Math.round(visibleW(p, c.ratio) / (c.wmm / 25.4));
    if (ppi < minPpi) out.push({ photo: p, ppi, wmm: Math.round(c.wmm), type: m.type, maxMm: Math.floor(visibleW(p, c.ratio) / minPpi * 25.4) });
  });
  return out;
}

// object-position (%) for a cover crop to a cell of this ratio: centred on the focal point, but moved so that the
// whole face box stays in view when it fits. A hand-set focal point (fxManual/fyManual) is used as is.
export function cropPosition(p, ratio) {
  if (p.fxManual != null) return [p.fxManual, p.fyManual ?? 50];
  const r = p.w / p.h, fx = (p.fx ?? 50) / 100, fy = (p.fy ?? 50) / 100;
  const wf = Math.min(1, ratio / r), hf = Math.min(1, r / ratio);           // visible fraction of width / height
  // across: the focal point in the middle; up-down: faces at one third from the top (head room), other photos centred (Harold 29 Dec)
  const axis = (f, vis, lo, hi, at = .5) => {
    if (vis >= 1) return 50;
    let start = Math.min(Math.max(f - vis * at, 0), 1 - vis);               // window around the focal point
    if (lo != null && hi - lo <= vis) start = Math.min(Math.max(start, hi - vis), lo); // keep the faces in
    else if (lo != null) start = Math.min(Math.max((lo + hi) / 2 - vis / 2, 0), 1 - vis);
    return Math.round(start / (1 - vis) * 1000) / 10;
  };
  const b = p.box ? p.box.map(v => v / 100) : null;
  return [axis(fx, wf, b && b[0], b && b[2]), axis(fy, hf, b && b[1], b && b[3], b ? 1 / 3 : .5)];
}

// a hand-set crop (photo picker 'Crop'): position x/y in % and zoom z >= 1 inside the cell
const imgStyle = (p, fx, fy) => `object-position:${fx}% ${fy}%` + (p.zoom > 1 ? `;transform:scale(${p.zoom});transform-origin:${fx}% ${fy}%` : '');

// one photo inside the text, floated left or right so the text wraps around it (Harold, 29 Dec: no photos on their own)
// landscape 3:2 at half the text width, portrait 4:5 and square 1:1 a bit narrower
// frame (w/h ratio) each photo got in the last render, by photo id: the photo picker's crop dialog shows this shape
export const FRAMES = {};
export const FLOAT = { L: [(COL - GUT) / 2, 3 / 2], P: [COL * .34, 4 / 5], S: [COL * .4, 1] };
export const floatCell = p => FLOAT[orient(p)];
export function photoFloat(p, side, { esc = plain, ppiAttr = true } = {}) {
  const [wmm, ratio] = floatCell(p), [fx, fy] = cropPosition(p, ratio);
  if (p.id) FRAMES[p.id] = ratio;
  const attrs = (ppiAttr && p.ow ? ` data-ow="${p.ow}" data-oh="${p.oh}"` : '') + (p.box ? ` data-box="${p.box.join(',')}"` : '') + (p.rotate ? ` data-rotate="${p.rotate}"` : '');
  return `<figure class="pm pf pf-${side}" data-n="1" style="width:${wmm.toFixed(1)}mm"><div class="pm-g" style="aspect-ratio:${ratio}"><div class="pm-c"><img src="${esc(p.src)}" alt="${esc(p.alt ?? p.cap ?? '')}" style="${imgStyle(p, fx, fy)}"${attrs} loading="lazy"></div></div>${p.cap ? `<figcaption>${esc(p.cap)}</figcaption>` : ''}</figure>`;
}

export function photoModules(photos, { esc = plain, labels = POS, ppiAttr = true } = {}) {
  return plan(photos).map(m => {
    const cells = m.photos.map((p, k) => {
      const [fx, fy] = cropPosition(p, m.cells[k].ratio);
      if (p.id) FRAMES[p.id] = m.cells[k].ratio;
      const attrs = (ppiAttr && p.ow ? ` data-ow="${p.ow}" data-oh="${p.oh}"` : '') + (p.box ? ` data-box="${p.box.join(',')}"` : '') + (p.rotate ? ` data-rotate="${p.rotate}"` : '');
      return `<div class="pm-c"><img src="${esc(p.src)}" alt="${esc(p.alt ?? p.cap ?? '')}" style="${imgStyle(p, fx, fy)}"${attrs} loading="lazy"></div>`;
    }).join('');
    const n = m.photos.length;
    const caps = m.photos.map((p, k) => p.cap ? (n === 1 ? esc(p.cap) : `<b>${labels[m.type][k]}:</b> ${esc(p.cap)}`) : '').filter(Boolean);
    return `<figure class="pm pm-${m.type}" data-n="${n}"><div class="pm-g">${cells}</div>${caps.length ? `<figcaption>${caps.join(' &middot; ')}</figcaption>` : ''}</figure>`;
  }).join('');
}

// hero module: the first photo uncropped (its own shape) on the left, the others stacked on the right at 3:2, same total height
// (Harold, 30 Dec: a strong portrait deserves to be shown whole). Positions in mm inside a box of the text width.
export function photoHero(photos, { esc = plain } = {}) {
  const [h0, ...rest] = photos, n = rest.length, r = h0.w / h0.h;
  const a = ((COL - GUT) * n / 1.5 + (n - 1) * GUT) / (1 / r + n / 1.5), b = COL - GUT - a, H = a / r, ch = (H - (n - 1) * GUT) / n;
  FRAMES[h0.id] = r;
  const cell = (p, x, y, w, h, crop) => {
    const ratio = w / h, [fx, fy] = crop ? cropPosition(p, ratio) : [50, 50];
    if (crop && p.id) FRAMES[p.id] = ratio;
    return `<div class="pm-c" style="position:absolute;left:${x.toFixed(1)}mm;top:${y.toFixed(1)}mm;width:${w.toFixed(1)}mm;height:${h.toFixed(1)}mm"><img src="${esc(p.src)}" alt="${esc(p.alt ?? p.cap ?? '')}" style="${crop ? imgStyle(p, fx, fy) : 'object-fit:contain'}"${p.ow ? ` data-ow="${p.ow}" data-oh="${p.oh}"` : ''} loading="lazy"></div>`;
  };
  const cells = cell(h0, 0, 0, a, H, false) + rest.map((p, k) => cell(p, a + GUT, k * (ch + GUT), b, ch, true)).join('');
  const caps = photos.map(p => p.cap).filter(Boolean).map(esc);
  return `<figure class="pm pm-hero" data-n="${photos.length}"><div class="pm-g" style="position:relative;display:block;width:${COL}mm;height:${H.toFixed(1)}mm">${cells}</div>${caps.length ? `<figcaption>${caps.join(' &middot; ')}</figcaption>` : ''}</figure>`;
}
