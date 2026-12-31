# Pre-2021 season totals per player and team, from the manual Gents workbook (Cum tabs) -> data/history-old.json
# 2020 (covid season): the Matchcentre only has VCC 1 (and U17), so 2020 comes from the workbook for every other team; VCC 1 2020 stays Matchcentre data.
# 2004 in the workbook is a cumulative bucket ("2004 and earlier"). Dames have no pre-2020 data. Only season totals exist (no match dates, no best bowling, no 50s/100s).
# Usage: python -I scripts/history-old-prep.py   (needs openpyxl)
import openpyxl, json, collections
num = lambda x: x if isinstance(x, (int, float)) else 0
wb = openpyxl.load_workbook('VCC Stats 2025 Gents Final.xlsx', data_only=True, read_only=True)
idmap, namemap = {}, {}
for r in wb['Master Code & HS'].iter_rows(min_row=2, values_only=True):
    if not r[2]: continue
    namemap[r[2]] = r[3]
    if r[0] and isinstance(r[1], (int, float)) and r[1] >= 0.8: idmap[r[2]] = int(r[0])
idmap.update({'VCC-1745': 11376518, 'VCC-1807': 11394540})
TEAM = {'VCC1': 'VCC 1', 'VCC2': 'VCC 2', 'VCC3': 'VCC 3', 'VCC4': 'VCC 4', 'VCC5': 'VCC 5', 'VCC6': 'VCC 6', 'ZAMI': 'VCC Zami', 'ZAMI1': 'VCC Zami 1', 'ZAMI2': 'VCC Zami 2', 'ZOMI': 'VCC Zomi', 'VET': 'VCC Veteranen'}
MC2020 = {'VCC1'}  # teams with 2020 match data in the Matchcentre
d = collections.OrderedDict()
def ent(key, name, team, yr):
    k = (key, team, yr)
    if k not in d: d[k] = {'key': key, 'id': idmap.get(key), 'name': namemap.get(key, name), 'team': TEAM.get(team, team), 'year': yr, 'inn': 0, 'no': 0, 'runs': 0, 'hs': 0, 'hsno': 0, 'w': 0, 'bruns': 0, 'bballs': 0, 'ct': 0, 'st': 0}
    return d[k]
for r in wb['Bat (& Fielding) Cum 2025'].iter_rows(min_row=2, values_only=True):
    if not r[0] or not isinstance(r[13], (int, float)) or r[13] > 2020 or (r[13] == 2020 and r[12] in MC2020): continue
    e = ent(r[0], r[1], r[12], int(r[13])); e['inn'] += num(r[7]); e['no'] += num(r[8]); e['runs'] += num(r[2]); e['ct'] += num(r[10]); e['st'] += num(r[11])
    h = num(r[3]); hi = int(h); ho = 1 if h - hi > 0.05 else 0
    if hi > e['hs'] or (hi == e['hs'] and ho): e['hs'], e['hsno'] = hi, ho
for r in wb['Bowl Cum 2025'].iter_rows(min_row=2, values_only=True):
    if not r[0] or not isinstance(r[10], (int, float)) or r[10] > 2020 or (r[10] == 2020 and r[9] in MC2020): continue
    e = ent(r[0], r[1], r[9], int(r[10])); e['w'] += num(r[5]); e['bruns'] += num(r[4]); e['bballs'] += num(r[7])
out = [e for e in d.values() if e['inn'] or e['w'] or e['bballs'] or e['ct'] or e['st']]
json.dump({'source': 'Bat (& Fielding) Cum 2025 / Bowl Cum 2025 (Gents), seasons before 2020 and 2020 for teams without Matchcentre data', 'rows': out}, open('data/history-old.json', 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
print(len(out), 'rows', len({e['key'] for e in out}), 'players', 'with MC id', len({e['key'] for e in out if e['id']}), 'years', sorted({e['year'] for e in out})[:3], '..', max(e['year'] for e in out), 'teams', sorted({e['team'] for e in out}))
