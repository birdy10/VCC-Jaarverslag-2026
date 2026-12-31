# Cumulative totals through 2025 per player, from the manual workbooks (Cum tabs) -> data/milestones-base-2025.json
# Usage: python -I scripts/milestones-prep.py   (needs openpyxl)
import openpyxl, json, collections
num = lambda x: x if isinstance(x, (int, float)) else 0
def load(f): return openpyxl.load_workbook(f, data_only=True, read_only=True)
out = {'source': 'Bat (& Fielding) Cum 2025 / Bowl Cum 2025 (Gents) and Batting & Fielding Cum / Bowling Cum (Dames), through 2025', 'gents': [], 'dames': []}

def build(bat_rows, bowl_rows, idmap, namemap, kncb_print={}):
    d = collections.OrderedDict()
    def ent(key, name):
        if key not in d:
            d[key] = {'id': idmap.get(key), 'name': namemap.get(key, name), 'runs': 0, 'ct': 0, 'st': 0, 'wkts': 0, 'inn': 0, 'no': 0, 'hs': 0, 'runs_b': 0, 'balls': 0, 'y25': False, 'printY': kncb_print.get(key) == 'Y', 'first': None, 'last': None}
        return d[key]
    for key, name, runs, ct, st, inn, no, hs, yr in bat_rows:
        e = ent(key, name); e['runs'] += num(runs); e['ct'] += num(ct); e['st'] += num(st); e['inn'] += num(inn); e['no'] += num(no)
        if num(runs) and inn is None: e['partBat'] = True  # runs without innings (yearbook 2000 totals): no average
        e['hs'] = max(e['hs'], num(hs)); yr = num(yr)
        if yr: e['y25'] = e['y25'] or yr == 2025; e['first'] = min(e['first'] or yr, yr); e['last'] = max(e['last'] or yr, yr)
    for key, name, w, rb, balls, yr in bowl_rows:
        e = ent(key, name); e['wkts'] += num(w); e['runs_b'] += num(rb); e['balls'] += num(balls); yr = num(yr)
        if num(w) and rb is None: e['partBowl'] = True     # wickets without runs: no average
        if balls is None: e['noBalls'] = True              # overs were not printed for this season: no economy rate
        if yr: e['y25'] = e['y25'] or yr == 2025; e['first'] = min(e['first'] or yr, yr); e['last'] = max(e['last'] or yr, yr)
    return list(d.values())

# Gents
wb = load('VCC Stats 2025 Gents Final.xlsx')
idmap, namemap, kprint = {}, {}, {}
for r in wb['Master Code & HS'].iter_rows(min_row=2, values_only=True):
    if not r[2]: continue
    namemap[r[2]] = r[3]; kprint[r[2]] = r[4]  # 'Print' = Y: still counted as an active player in the manual lists
    if r[0] and isinstance(r[1], (int, float)) and r[1] >= 0.8: idmap[r[2]] = int(r[0])
# Manual links made in the Google Sheet (column A of 'Heren - Master Code & HS') without a heuristic match
idmap.update({'VCC-1745': 11376518, 'VCC-1807': 11394540})
bat = [(r[0], r[1], r[2], r[10], r[11], r[7], r[8], r[3], r[13]) for r in wb['Bat (& Fielding) Cum 2025'].iter_rows(min_row=2, values_only=True) if r[0]]
bowl = [(r[0], r[1], r[5], r[4], r[7], r[10]) for r in wb['Bowl Cum 2025'].iter_rows(min_row=2, values_only=True) if r[0]]
out['gents'] = build(bat, bowl, idmap, namemap, kprint)
# Dames
wb = load('VCC Stats 2025 Final Dames.xlsx')
namemap = {}
for r in wb['Master Code & HS'].iter_rows(min_row=3, values_only=True):
    if r[2]: namemap[r[2]] = r[3]
bat = [(r[0], r[1], r[4], r[7], r[8], r[2], r[3], r[5], r[10]) for r in wb['Batting & Fielding Cum'].iter_rows(min_row=2, values_only=True) if r[0] and r[10]]
bowl = [(r[0], r[1], r[3], r[2], r[5], r[8]) for r in wb['Bowling Cum'].iter_rows(min_row=2, values_only=True) if r[0] and r[8]]
# seasons before 2021, from the old yearbooks (tabs 'Oud batten' / 'Oud bowlen', no T20); players without a KNCB ID are keyed by name
code = {v: k for k, v in namemap.items()}
bat += [(code.get(r[0], r[0]), r[0], r[3], r[5], r[6], r[1], r[2], r[4], r[8]) for r in wb['Oud batten'].iter_rows(min_row=2, values_only=True) if r[0]]
bowl += [(code.get(r[0], r[0]), r[0], r[2], r[1], r[3], r[5]) for r in wb['Oud bowlen'].iter_rows(min_row=2, values_only=True) if r[0]]
mcid = {r[2]: int(r[0]) for r in wb['Master Code & HS'].iter_rows(min_row=3, values_only=True) if r[2] and r[0]}  # the KNCB ID is not always the Matchcentre ID
idm = {k: mcid.get(k, int(k)) for k in {b[0] for b in bat + bowl} if isinstance(k, (int, float))}
out['dames'] = build(bat, bowl, idm, namemap)
json.dump(out, open('data/milestones-base-2025.json', 'w', encoding='utf8'), indent=1, ensure_ascii=False)
for k in ('gents', 'dames'):
    L = out[k]; print(k, len(L), 'with id', sum(1 for e in L if e['id']), 'runs>0 no id', sum(1 for e in L if not e['id'] and (e['runs'] >= 700 or e['wkts'] >= 35 or e['ct'] >= 35)))
