"""Imports the 2026 photos for the jaarverslag (local only: media/jaarverslag is in .gitignore).
Sources: Josje's shared Drive folder (read-only, through Google Drive for desktop) and the images inside media/jaarverslag/docs2026/<section>.docx
Writes media/jaarverslag/photos2026/{thumb,web}/<id>.jpg and manifest.json; the choices (selection.json) are never overwritten.
Run: python scripts/jaarverslag-photos.py ["<folder>"]   Run again when new photos arrive."""
import hashlib, io, json, os, sys, zipfile
from PIL import Image, ImageOps
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'media', 'jaarverslag')
SRC = sys.argv[1] if len(sys.argv) > 1 else r'H:\.shortcut-targets-by-id\1KVmE5tt0eM_bTOmc6d9TQuK75dnlo8eC\Jaarverslag VCC 2026'
OUT = os.path.join(ROOT, 'photos2026')
SEC = {'Voorwoord': 'voorwoord', 'U17': 'u17a', 'U15 1': 'u15a', 'U15 2': 'u15b', 'U13 Groen': 'u13', 'U13 Oranje': 'u13', 'U11 Geel': 'u11-1', 'U11 Paars': 'u11-2', 'U9': 'u9',
       'VCC Dames': 'vrouwen', 'VCC1': 'vcc1', 'VCC2': 'vcc2', 'VCC3': 'vcc3', 'VCC4': 'vcc4', 'Zami': 'zami', 'Interview Mark Steffelaar': 'int1', 'Interview ETPL': 'int2'}
EXT = ('.jpg', '.jpeg', '.png', '.tif', '.tiff', '.webp')
for d in ('thumb', 'web'): os.makedirs(os.path.join(OUT, d), exist_ok=True)
ROT = {}   # manual turns (photo picker 'Turn' button / photo-prep --turn), clockwise degrees, applied on every import
try: ROT = json.load(open(os.path.join(OUT, 'rotations.json'), encoding='utf8'))
except FileNotFoundError: pass

def dhash(im):
    g = list(im.convert('L').resize((9, 8)).getdata())
    return sum((g[r * 9 + c] > g[r * 9 + c + 1]) << (r * 8 + c) for r in range(8) for c in range(8))

rows, seen, bad, dup = [], {}, [], 0
def add(sec, group, name, data, doc):
    global dup
    try:
        im = ImageOps.exif_transpose(Image.open(io.BytesIO(data))); im.load()
    except Exception as e:
        bad.append(f'{group}/{name}: {e}'); return
    if min(im.size) < 200: return                      # logos, icons
    pid = hashlib.sha1(data).hexdigest()[:12]
    if im.mode in ('RGBA', 'LA', 'P'):
        im = im.convert('RGBA'); bg = Image.new('RGB', im.size, 'white'); bg.paste(im, mask=im.getchannel('A')); im = bg
    im = im.convert('RGB'); h = dhash(im)
    if ROT.get(pid): im = im.rotate(-ROT[pid], expand=True)
    near = 4 if doc else 0                              # document copies of a loose photo are recompressed; loose photos must be identical
    for k, (h2, s2) in seen.items():
        if s2 == sec and (k == pid or (doc and bin(h ^ h2).count('1') <= near)): dup += 1; return
    seen[pid] = (h, sec)
    for d, px, q in (('web', 1800, 85), ('thumb', 480, 78)):
        c = im.copy(); c.thumbnail((px, px)); c.save(os.path.join(OUT, d, pid + '.jpg'), quality=q)   # no EXIF (GPS) is written
    rows.append({'id': pid, 'sec': sec, 'group': group, 'name': name, 'w': im.width, 'h': im.height, 'doc': doc})

unknown = []
for folder in sorted(os.listdir(SRC)):
    base = os.path.join(SRC, folder)
    if not os.path.isdir(base):
        if folder.lower().endswith(EXT) and folder.lower().startswith('cover'): add('cover', 'Omslag', folder, open(base, 'rb').read(), False)
        continue
    if folder not in SEC: unknown.append(folder); continue
    for dp, _, fs in os.walk(base):
        for f in sorted(fs):
            if f.lower().endswith(EXT):
                rel = os.path.relpath(dp, SRC).replace('\\', ' / ')
                add(SEC[folder], rel, f, open(os.path.join(dp, f), 'rb').read(), False)
docs = os.path.join(ROOT, 'docs2026')
for f in sorted(os.listdir(docs)):
    if f.endswith('.docx'):
        z = zipfile.ZipFile(os.path.join(docs, f))
        for n in sorted(x for x in z.namelist() if x.startswith('word/media/') and x.lower().endswith(EXT)):
            add({'dames': 'vrouwen'}.get(f[:-5], f[:-5]), 'Uit het document', os.path.basename(n), z.read(n), True)
# images taken out of the PDF reports (no PDF library here: extracted once by hand into docs2026/pdf/<section>/, in page order)
for sec in sorted(os.listdir(os.path.join(docs, 'pdf'))) if os.path.isdir(os.path.join(docs, 'pdf')) else []:
    for f in sorted(os.listdir(os.path.join(docs, 'pdf', sec))):
        if f.lower().endswith(EXT): add(sec, 'Uit de PDF', f, open(os.path.join(docs, 'pdf', sec, f), 'rb').read(), True)
json.dump(rows, open(os.path.join(OUT, 'manifest.json'), 'w', encoding='utf8'), ensure_ascii=False, indent=1)
cnt = {}
for r in rows: cnt[r['sec'], r['doc']] = cnt.get((r['sec'], r['doc']), 0) + 1
print(len(rows), 'photos;', dup, 'duplicates skipped; unreadable:', bad, '; unknown folders:', unknown)
print(cnt)
