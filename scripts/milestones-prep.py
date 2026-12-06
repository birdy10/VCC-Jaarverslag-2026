# Cumulative totals through 2025 per player, from the manual workbooks (Cum tabs) -> data/milestones-base-2025.json
# Usage: python -I scripts/milestones-prep.py   (needs openpyxl)
import openpyxl, json, collections
num = lambda x: x if isinstance(x, (int, float)) else 0
def load(f): return openpyxl.load_workbook(f, data_only=True, read_only=True)
out = {'source': 'Bat (& Fielding) Cum 2025 / Bowl Cum 2025 (Gents) and Batting & Fielding Cum / Bowling Cum (Dames), through 2025', 'gents': [], 'dames': []}

def build(bat_rows, bowl_rows, idmap, namemap):
    d = collections.OrderedDict()
    def ent(key, name):
        if key not in d:
            d[key] = {'id': idmap.get(key), 'name': namemap.get(key, name), 'runs': 0, 'ct': 0, 'st': 0, 'wkts': 0}
        return d[key]
    for key, name, runs, ct, st in bat_rows:
        e = ent(key, name); e['runs'] += num(runs); e['ct'] += num(ct); e['st'] += num(st)
    for key, name, w in bowl_rows:
        ent(key, name)['wkts'] += num(w)
    return list(d.values())

# Gents
wb = load('VCC Stats 2025 Gents Final.xlsx')
idmap, namemap = {}, {}
for r in wb['Master Code & HS'].iter_rows(min_row=2, values_only=True):
    if not r[2]: continue
    namemap[r[2]] = r[3]
    if r[0] and isinstance(r[1], (int, float)) and r[1] >= 0.8: idmap[r[2]] = int(r[0])
# Manual links made in the Google Sheet (column A of 'Heren - Master Code & HS') without a heuristic match
idmap.update({'VCC-1745': 11376518, 'VCC-1807': 11394540})
bat = [(r[0], r[1], r[2], r[10], r[11]) for r in wb['Bat (& Fielding) Cum 2025'].iter_rows(min_row=2, values_only=True) if r[0]]
bowl = [(r[0], r[1], r[5]) for r in wb['Bowl Cum 2025'].iter_rows(min_row=2, values_only=True) if r[0]]
out['gents'] = build(bat, bowl, idmap, namemap)
# Dames: the KNCB ID is the Matchcentre ID
wb = load('VCC Stats 2025 Final Dames.xlsx')
namemap = {}
for r in wb['Master Code & HS'].iter_rows(min_row=3, values_only=True):
    if r[2]: namemap[r[2]] = r[3]
bat = [(r[0], r[1], r[4], r[7], r[8]) for r in wb['Batting & Fielding Cum'].iter_rows(min_row=2, values_only=True) if r[0] and r[10]]
bowl = [(r[0], r[1], r[3]) for r in wb['Bowling Cum'].iter_rows(min_row=2, values_only=True) if r[0] and r[8]]
idm = {k: int(k) for k in {b[0] for b in bat + bowl} if isinstance(k, (int, float))}
out['dames'] = build(bat, bowl, idm, namemap)
json.dump(out, open('data/milestones-base-2025.json', 'w'), indent=1, ensure_ascii=False)
for k in ('gents', 'dames'):
    L = out[k]; print(k, len(L), 'with id', sum(1 for e in L if e['id']), 'runs>0 no id', sum(1 for e in L if not e['id'] and (e['runs'] >= 700 or e['wkts'] >= 35 or e['ct'] >= 35)))
