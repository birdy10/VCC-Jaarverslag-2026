# Women's season totals before the Matchcentre (yearbooks 1982-2020, no T20), from tabs 'Oud batten' and 'Oud bowlen' of the Dames workbook -> data/history-dames.json
# No tables exist for 1986-1993, 1996, 2001 and 2002; the 40-over matches of 2019 (combined team with Excelsior '20) are not in the workbook.
# 'Dames t/m 2000' = what is left of the career totals printed in the yearbook 2000: runs, wickets and catches without innings, overs or runs conceded.
# Players are joined to a Matchcentre id by the exact workbook name or a unique equal name; otherwise they get a key D-<name>. Nothing is guessed.
# Usage: python -I -X utf8 scripts/history-dames-prep.py   (needs openpyxl; run after milestones-prep.py)
import openpyxl, json, re, unicodedata, collections
wb = openpyxl.load_workbook('VCC Stats 2025 Final Dames.xlsx', data_only=True, read_only=True)
rd = lambda p: json.load(open(p, encoding='utf8'))
norm = lambda s: re.sub(r'[^a-z]', '', unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode().lower())
alias = {e['name']: e['id'] for e in rd('data/milestones-base-2025.json')['dames'] if e.get('id')}
MERGE = {11299375: 11298676}
byname = collections.defaultdict(set)
for p, n in rd('data/history.json')['players']:
    if isinstance(p, int) and p > 0: byname[norm(n)].add(p)
def pid(n):
    if n in alias: return MERGE.get(alias[n], alias[n])
    c = byname.get(norm(n), ())
    return next(iter(c)) if len(c) == 1 else None
TEAM = {'Dames': 'VCC Women', 'Dames HK': 'VCC Women', 'Dames 1': 'VCC Women', 'Dames 2': 'VCC Women 2', 'Dames t/m 2000': 'VCC Women (rest ≤2000)'}
d = collections.OrderedDict()
def ent(n, team, y):
    k = (n, TEAM[team], int(y))
    if k not in d: d[k] = {'key': 'D-' + norm(n), 'id': pid(n), 'name': n, 'team': TEAM[team], 'year': int(y), 'inn': 0, 'no': 0, 'runs': 0, 'hs': 0, 'hsno': 0, 'w': 0, 'bruns': 0, 'bballs': 0, 'ct': 0, 'st': 0}
    return d[k]
for r in wb['Oud batten'].iter_rows(min_row=2, max_col=10, values_only=True):
    if not r[0]: continue
    e = ent(r[0], r[7], r[8])
    for k, v in zip(('inn', 'no', 'runs', 'ct', 'st'), (r[1], r[2], r[3], r[5], r[6])): e[k] += int(v or 0)
    h = r[4] or 0; hi, ho = int(h + .001), int(h % 1 > .05)
    if (hi, ho) > (e['hs'], e['hsno']): e['hs'], e['hsno'] = hi, ho
for r in wb['Oud bowlen'].iter_rows(min_row=2, max_col=7, values_only=True):
    if not r[0]: continue
    e = ent(r[0], r[4], r[5])
    for k, v in zip(('bruns', 'w', 'bballs'), r[1:4]): e[k] += int(v or 0)
rows = list(d.values())
json.dump({'source': "Oud batten / Oud bowlen (Dames), yearbooks 1982-2020, no T20", 'rows': rows}, open('data/history-dames.json', 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
print(len(rows), 'rows', len({e['name'] for e in rows}), 'players', len({e['id'] for e in rows if e['id']}), 'with MC id', sorted({e['year'] for e in rows}), sum(e['runs'] for e in rows), 'runs', sum(e['w'] for e in rows), 'wickets')
