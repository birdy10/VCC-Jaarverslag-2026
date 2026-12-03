"""Prepares the local inputs for scripts/build-jaarverslag.mjs (all stay local, see .gitignore):
  - media/jaarverslag/photos2025/   the photos of the 2025 jaarverslag (word/media of the .docx)
  - data/jaarverslag-cumulative-2025.json   all-time batting / bowling from the 'Print Tab' of the Gents + Dames xlsx
Usage: python -I scripts/jaarverslag-prep.py
"""
import json, os, re, zipfile
import openpyxl

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = lambda *a: os.path.join(ROOT, *a)

# ---- photos -------------------------------------------------------------------------
out = P('media', 'jaarverslag', 'photos2025')
os.makedirs(out, exist_ok=True)
z = zipfile.ZipFile(P('JV 2025 - v06122025.docx'))
n = 0
for i in z.infolist():
    if i.filename.startswith('word/media/'):
        with open(os.path.join(out, os.path.basename(i.filename)), 'wb') as f:
            f.write(z.read(i.filename))
        n += 1
print('photos', n)


# ---- cumulative (Print Tab) ---------------------------------------------------------
def hs(v):
    """Not-out high scores are stored as runs + 0.1 (233.1 = 233*)."""
    if v is None or v == '':
        return ''
    if isinstance(v, str):
        return v
    r = round(v * 10)
    return f'{r // 10}*' if r % 10 == 1 else str(r // 10) if r % 10 == 0 else str(v)


def num(v):
    if v is None or (isinstance(v, str) and not v.strip()):
        return None
    return round(v, 2) if isinstance(v, float) else v


def block(rows, start, label_check):
    """Rows after the header at 'start' (0-based index of the header row) until the first empty name."""
    assert label_check in str(rows[start - 1][0]), (label_check, rows[start - 1][0])
    res = []
    for r in rows[start + 1:]:
        if not r[0]:
            break
        res.append(r)
    return res


def find(rows, text, nth=0):
    hits = [i for i, r in enumerate(rows) if isinstance(r[0], str) and r[0].strip() == text]
    return hits[nth]


res = {'source': 'Print Tab of "VCC Stats 2025 Gents Final.xlsx" / "VCC Stats 2025 Final Dames.xlsx" (through the 2025 season; 2026 not added yet)'}
wb = openpyxl.load_workbook(P('VCC Stats 2025 Gents Final.xlsx'), read_only=True, data_only=True)
rows = [list(r) for r in wb['Print Tab'].iter_rows(values_only=True)]
bi = find(rows, 'All Time Batting') + 1
res['gents_bat'] = [dict(name=r[0], runs=num(r[1]), hs=hs(r[2]), inn=num(r[3]), no=num(r[4]), avg=num(r[5]), ct=num(r[6]), st=num(r[7]))
                    for r in block(rows, bi, 'All Time Batting')]
wi = find(rows, 'All Time Bowling') + 1
res['gents_bowl'] = [dict(name=r[0], overs=num(r[1]), b=num(r[2]), runs=num(r[3]), wkts=num(r[4]), avg=num(r[5]), balls=num(r[6]), econ=num(r[7]))
                     for r in block(rows, wi, 'All Time Bowling')]
wb = openpyxl.load_workbook(P('VCC Stats 2025 Final Dames.xlsx'), read_only=True, data_only=True)
rows = [list(r) for r in wb['Print Tab'].iter_rows(values_only=True)]
bi = find(rows, 'All Time Batting') + 1
res['dames_bat'] = [dict(name=r[0], inn=num(r[1]), no=num(r[2]), runs=num(r[3]), hs=hs(r[4]), avg=num(r[5]), ct=num(r[6]), st=num(r[7]))
                    for r in block(rows, bi, 'All Time Batting')]
wi = find(rows, 'All Time Bowling') + 1
res['dames_bowl'] = [dict(name=r[0], overs=num(r[1]), b=num(r[2]) if not isinstance(r[2], str) else None, runs=num(r[3]), wkts=num(r[4]), avg=num(r[5]), balls=num(r[6]), econ=num(r[7]))
                     for r in block(rows, wi, 'All Time Bowling')]
for k in ('gents_bat', 'gents_bowl', 'dames_bat', 'dames_bowl'):
    print(k, len(res[k]), res[k][0])
with open(P('data', 'jaarverslag-cumulative-2025.json'), 'w', encoding='utf8') as f:
    json.dump(res, f, ensure_ascii=False, indent=1)
