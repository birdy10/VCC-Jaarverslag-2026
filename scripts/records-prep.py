# Record partnerships since 1932, from the 2025 Jaarverslag (JV 2025 - v06122025.docx) -> data/record-partnerships-2025.json
import docx, json, re
from docx.table import Table
from docx.text.paragraph import Paragraph
d = docx.Document('JV 2025 - v06122025.docx')
els = list(d.element.body.iterchildren())
start = end = None
for k, e in enumerate(els):
    if e.tag.endswith('}p'):
        t = Paragraph(e, d).text
        if t.startswith('Record partnerships sinds 1932') and k > 200: start = k
        if start and t.startswith('Bekers, bokalen'): end = k; break
teams = {}
num = lambda x: int(x) if x.strip().isdigit() else None
for e in els[start:end]:
    if not e.tag.endswith('}tbl'): continue
    t = Table(e, d); team = None
    for r in t.rows:
        c = [x.text.strip() for x in r.cells]
        if re.match(r'^VCC', c[0]) and not any(c[1:]): team = c[0]; teams[team] = []; continue
        if c[0] == 'date' or not team or not re.match(r'\d\d\.\d\d\.\d\d', c[0]): continue
        teams[team].append({'date': c[0], 'opp': c[1], 'runs': num(c[2]) or ((num(c[6]) or 0) - (num(c[5]) or 0) or None), 'notout': c[3] in ('*',) , 'wkt': num(c[4]), 'from': num(c[5]), 'to': num(c[6]), 'a': c[7], 'ar': num(c[8]), 'ao': c[9] == '*', 'b': c[10], 'br': num(c[11]), 'bo': c[12] == '*'})
# Corrections on the printed table, checked against the old yearbooks (Harold, 31-12-2026)
FIX = [('VCC 1', '03.07.05', 151, {'date': '03.07.04'}),        # yearbook 2004
       ('VCC Vet', '15.08.92', 111, {'runs': 113})]             # 33 to 146
for t, dt, runs, new in FIX:
    hit = [x for k, v in teams.items() if k.startswith(t) for x in v if x['date'] == dt and x['runs'] == runs]
    assert len(hit) == 1, (t, dt, hit); hit[0].update(new)
json.dump({'source': 'JV 2025, Record partnerships sinds 1932', 'teams': teams}, open('data/record-partnerships-2025.json', 'w', encoding='utf8'), indent=1, ensure_ascii=False)
for k, v in teams.items(): print(k, len(v), [x['wkt'] for x in v])
