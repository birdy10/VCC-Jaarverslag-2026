"""Turns the Word/Google Docs of the 2026 team reports into markdown WITH the photos and tables at their place in the document.
media/jaarverslag/docs2026/<section>.docx -> media/jaarverslag/copy2026/raw/docx-<section>.md
  - text, bold, italic and headings as in the document (wording is never changed)
  - a photo becomes [[img:<id>]]; <id> is the photo in photos2026/manifest.json, the loose Drive original when the
    document holds a smaller copy of it (better resolution), otherwise the copy from the document
  - a table becomes a markdown table (| a | b |), empty layout tables are left out
Run after jaarverslag-photos.py:  python scripts/jaarverslag-docx.py      (plain python: needs Pillow + python-docx)"""
import hashlib, io, json, os, re, sys
import docx
from docx.oxml.ns import qn
from PIL import Image, ImageOps

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'media', 'jaarverslag')
DOCS, OUT, PH = os.path.join(ROOT, 'docs2026'), os.path.join(ROOT, 'copy2026', 'raw'), os.path.join(ROOT, 'photos2026')
SEC = {'dames': 'vrouwen'}
man = json.load(open(os.path.join(PH, 'manifest.json'), encoding='utf8'))

def dhash(im):
    g = list(im.convert('L').resize((9, 8)).getdata())
    return sum((g[r * 9 + c] > g[r * 9 + c + 1]) << (r * 8 + c) for r in range(8) for c in range(8))
hashes = {}
for p in man:
    try: hashes[p['id']] = (dhash(Image.open(os.path.join(PH, 'thumb', p['id'] + '.jpg'))), p)
    except FileNotFoundError: pass

def photo_id(blob, sec):
    """id of the best version of this document image in the manifest"""
    pid = hashlib.sha1(blob).hexdigest()[:12]
    try: h = dhash(ImageOps.exif_transpose(Image.open(io.BytesIO(blob))))
    except Exception: return None
    best = None
    for k, (h2, p) in hashes.items():
        if p['sec'] != sec: continue
        d = bin(h ^ h2).count('1')
        if d <= 6 and (best is None or (not p['doc'], p['w']) > (not best['doc'], best['w'])): best = p
    if best: return best['id']
    return pid if pid in hashes else None

def run_md(r):
    t = r.text
    if not t.strip(): return t
    lead, core, trail = re.match(r'^(\s*)(.*?)(\s*)$', t, re.S).groups()
    if r.bold and r.italic: core = f'***{core}***'
    elif r.bold: core = f'**{core}**'
    elif r.italic: core = f'*{core}*'
    return lead + core + trail

def para_md(p, part, sec, imgs):
    out, pics = [], []
    for el in p._p.iter():
        if el.tag == qn('w:r'):
            from docx.text.run import Run
            out.append(run_md(Run(el, p)))
        if el.tag == qn('a:blip'):
            rid = el.get(qn('r:embed'))
            if rid and rid in part.related_parts:
                i = photo_id(part.related_parts[rid].blob, sec)
                if i: pics.append(f'[[img:{i}]]'); imgs.append(i)
    txt = re.sub(r'\*\*\s*\*\*', '', ''.join(out)).strip()
    st = (p.style.name or '').lower() if p.style is not None else ''
    if txt and (st.startswith('heading') or st == 'title'): txt = f'**{txt.strip("*")}**'
    return [x for x in [txt, *pics] if x]

def table_md(t):
    rows = [[re.sub(r'\s+', ' ', c.text).strip() for c in r.cells] for r in t.rows]
    rows = [r for r in rows if any(r)]
    if not rows or sum(1 for r in rows for c in r if c) < 3: return None    # layout tables
    # merged cells repeat their text: keep the width of the widest row
    w = max(len(r) for r in rows)
    rows = [r + [''] * (w - len(r)) for r in rows]
    return '\n'.join(['| ' + ' | '.join(rows[0]) + ' |', '|' + ' --- |' * w] + ['| ' + ' | '.join(r) + ' |' for r in rows[1:]])

for f in sorted(os.listdir(DOCS)):
    if not f.endswith('.docx'): continue
    name = f[:-5]; sec = SEC.get(name, name)
    d = docx.Document(os.path.join(DOCS, f)); part = d.part
    blocks, imgs, tabs = [], [], 0
    for el in d.element.body.iterchildren():
        if el.tag == qn('w:p'):
            from docx.text.paragraph import Paragraph
            blocks += para_md(Paragraph(el, d), part, sec, imgs)
        elif el.tag == qn('w:tbl'):
            from docx.table import Table
            t = Table(el, d)
            md = table_md(t)
            if md: blocks.append(md); tabs += 1
            for c in el.iter(qn('a:blip')):                                     # photos inside layout tables
                rid = c.get(qn('r:embed'))
                if rid in part.related_parts:
                    i = photo_id(part.related_parts[rid].blob, sec)
                    if i: blocks.append(f'[[img:{i}]]'); imgs.append(i)
    open(os.path.join(OUT, f'docx-{name}.md'), 'w', encoding='utf8', newline='\n').write('\n\n'.join(blocks) + '\n')
    print(f'{name}: {len(blocks)} blocks, {len(imgs)} photos ({len(set(imgs))} unique), {tabs} tables')
