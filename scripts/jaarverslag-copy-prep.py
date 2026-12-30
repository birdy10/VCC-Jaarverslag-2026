"""Cleans the 2026 team texts (raw Drive exports) into simple markdown for build-jaarverslag.mjs.
media/jaarverslag/copy2026/raw/*.md -> media/jaarverslag/copy2026/<section id>.md (both stay local, see .gitignore)
Wording is never changed. Photos and tables stay where the document has them:
  - Word/Google Docs with photos or tables: raw/docx-<section>.md (python scripts/jaarverslag-docx.py), [[img:<id>]] = photo
    at its place, '[Picture N] caption' = its caption, '| a | b |' = a table from the document
  - PDF reports: the images were taken out by hand (media/jaarverslag/docs2026/pdf/<section>/) and are put back here in page order
  - [[img:<id>|caption]] = photo with caption, [[tab:<id>|caption]] = image of a table (shown whole, never cropped)
Left out: pasted links, page headers and footers of the PDFs.
Run: python -I scripts/jaarverslag-copy-prep.py"""
import os, re
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'media', 'jaarverslag', 'copy2026')
raw = lambda f: open(os.path.join(D, 'raw', f + '.md'), encoding='utf8').read()

def clean(t, tables=False):
    # the Drive connector returns emoji as their UTF-8 bytes read as Latin-1
    t = re.sub(r'\xf0[\x80-\xbf]{3}', lambda m: m.group().encode('latin-1').decode('utf8'), t)
    t = re.sub(r'\[\\\[VCC U13 statistieken[^\n]*?\\\]\]\(https?://[^)]*\)', '', t)
    t = re.sub(r' ?\[VCC U13 statistieken \| Word\]', '', t)   # link chip to a SharePoint file (see the U13 issue), no text for print
    t = re.sub(r'\*{4}[ \t]*\n\*\*', '**\n', t)  # bold that runs on over a line break
    out = []
    for l in t.split('\n'):
        if l.lstrip().startswith('|'):
            if not tables or re.fullmatch(r'[|:\-\s]*', l): continue      # empty layout tables
            out.append(re.sub(r'\\([\\\[\]!#*~|+\-.=&])', r'\1', l).strip()); continue
        l = re.sub(r'\\([\\\[\]!#*~|+\-.=&])', r'\1', l.replace('\\\\', '\\'))
        l = l.replace('****', '').replace('***', '**').strip()
        l = re.sub(r'^- \*\*?(.*?)\*?\*$', r'- *\1*', l)
        if re.fullmatch(r'[=*\s]*', l): l = ''
        l = re.sub(r'^#+ (.*)', r'**\1**', l)
        out.append(l)
    return re.sub(r'\n{3,}', '\n\n', '\n'.join(out)).strip() + '\n'

def drop(t, *subs):
    for s in subs:
        assert s in t, s
        t = t.replace(s, '')
    return re.sub(r'\n{3,}', '\n\n', t)

def vcc4():
    """text of the corrected PDF (latest version); photos are the better-resolution copies from the Season Review Google Doc,
    in the PDF's layout: page 1 squad + dinner, page 2 the three award photos, page 3 three more award photos + team"""
    ps = [re.sub(r'\s+', ' ', p.replace('\\~', '~').replace('\u2010', '-')).strip() for p in raw('VCC4_Beyond_the_Scoreboard_Corrected_pdf').split('\n\n')]
    cap = lambda pre: next(p for p in ps if p.startswith(pre))
    skip = ('VCC4 /', 'VCC4 •', '~300', 'Samrit •', 'Srivatsan •', 'Pragnay •', 'Faizan •', 'Aldino •', 'Ayub •', 'The VCC4 squad', 'Together off', 'The players who', 'Memorable victories')
    heads = ('A team in the making', 'Pragnay Gupta', 'Samrit Singh', 'Srivatsan', 'A memorable fightback', 'The spirit of cricket', 'Armand — our lionheart', 'Sportsmanship worth applauding', 'Building the future of VCC')
    before = {
        'A team in the making': [f'[[img:072217d3fb03|{cap("The VCC4 squad")}]]', f'[[img:6b14a263ad2d|{cap("Together off")}]]'],
        'Pragnay Gupta': ['**Individual brilliance**', f'*{cap("The players who")}*',
                          '| ~300 runs in 4 games | 2 centuries | 1 half-century | 4 Man of the Match awards |',
                          f'[[img:dcf520e066c0|{cap("Pragnay •")}]]', f'[[img:c1023348fc8d|{cap("Samrit •")}]]', f'[[img:85a23bd708c1|{cap("Srivatsan •")}]]'],
        'A memorable fightback': ['**Character beyond results**', f'*{cap("Memorable victories")}*',
                                  f'[[img:57b6740e28d2|{cap("Faizan •")}]]', f'[[img:64b609d39ac2|{cap("Aldino •")}]]', f'[[img:16f9a76610cf|{cap("Ayub •")}]]'],
    }
    out = ['**Beyond the Scoreboard**']
    for p in ps:
        if not p or p.startswith(skip): continue
        if p.endswith('A spectacular finish against Hermes'):
            out += [p[:-len('A spectacular finish against Hermes')].strip(), '**A spectacular finish against Hermes**']; continue
        out += before.get(p, [])
        out.append(f'**{p}**' if p in heads else f'*{p}*' if p.isupper() else p)
    return '\n\n'.join(out) + '\n'

def u13b():
    t = clean(raw('VCC_U13_2_Jaarverslag_2026_pdf'))
    t = re.sub(r'([a-z,;])\n\n([a-z])', r'\1 \2', t)  # a sentence cut by a PDF page break
    # the last PDF page: 'Photos and Stats.' with a scoreboard photo, four screenshots of stat tables and two photos, captions in page order.
    # The screenshots show our own Season Facts tables: they become real tables from the season data (Harold, 29 Dec)
    i = t.index('Photos and Stats.')
    imgs = ['[[img:540f44dd0d00]]', '[[stats:75914-2:bat|Batting: Season Totals]]', '[[stats:75914-2:bowl|Bowling: Season Totals]]',
            '[[stats:75914-2:leaders|Season Leaders]]', '[[stats:75914-2:best|Best in a Match]]',
            '[[img:0e85036f1f57|Post-match analysis between team and coach Georgia]]', '[[img:1b120e11489d|Aurelio & Srisreshta: Partnership of 156* in Round 6]]']
    for c in ('Batting: Season Totals', 'Bowling: Season Totals', 'Season Leaders', 'Best in a Match', 'Post-match analysis between team and coach Georgia'): assert c in t[i:], c
    return t[:i].strip() + '\n\n**Photos and Stats.**\n\n' + '\n\n'.join(imgs) + '\n'

algemeen = clean(raw('Algemene_informatie_2026'))
# the Shirtsponsor sits in a two-column layout table in the document (29 Dec version): written out as heading + line
assert 'Shirtsponsor' in raw('Algemene_informatie_2026')
algemeen = algemeen.replace('**Redactie en samenstelling', '**Shirtsponsor**\n\nADEPTVIEW (www.adeptview.com)\n\n**Redactie en samenstelling')
# co-authors: the list in the document misses some confirmed authors and names Ricardo Goncalves, who wrote no report (VCC 2 is by Floris de Lange) (Harold, 29 Dec)
CO = 'Noah Croes, Ricardo Goncalves, Shujat Ali (Jinko), Saif Ullah, Stefan de Graaff, Hamilcar Knops, Martin Oosterheert, Jaco Stemmet, Mirjam Jonker, Neill Lawrence, Carlijn van Koolwijk'
assert CO in algemeen, 'co-author list changed in the document'
algemeen = algemeen.replace(CO, 'Noah Croes, Floris de Lange, Shujat Ali (Jinko), Saif Ullah, Stefan de Graaff, Carlijn van Koolwijk, Georgia Atkinson, Hamilcar Knops, Mirjam Jonker, Martin Oosterheert, Rogier Klimbie, Sander van Wissen, Sunny Adarsh Desai, Jaco Stemmet, Aman Gupta, Neill Lawrence')
# 'Afbeeldingen / Cover design / Reproductie' is a three-column layout in the document: written out one under the other
algemeen = algemeen[:algemeen.index('**Afbeeldingen**')] + '**Afbeeldingen**\n\nPatrick de Leede, Diverse VCC fotografen\n\n**Cover design**\n\nMark Steffelaar\n\n**Reproductie**\n\nMike Vroom, MultiMike\n'

def sign(md, name):
    """Author line at the end of the text, before the photos that close it (authors confirmed by Harold, 29 Dec)."""
    m = re.search(r'(\n\n\[\[img:[^\n]*\]\])+\s*$', md)
    i = m.start() if m else len(md.rstrip())
    return md[:i].rstrip() + '\n\n' + name + '\n' + ('\n' + md[i:].strip() + '\n' if m else '')

F = {
  'algemeen': algemeen,
  'voorwoord': sign(clean(raw('docx-voorwoord')), 'Richard de Lange'),
  'u15a': clean(raw('docx-u15a'), tables=True),
  'u15b': sign(clean(raw('Jaarverslag_2026_U15_2')), 'Mirjam Jonker'),
  'u13.1': sign(clean(raw('docx-u13')), 'Martin Oosterheert, Rogier Klimbie & Sander van Wissen'),
  'u13.2': u13b(),
  'u11-1': sign(clean(raw('VCC_U11_1_Season_Report_2026_Jaco')), 'Jaco Stemmet'),
  'u11-2': clean(raw('docx-u11-2'), tables=True),
  'u9': sign(clean(raw('docx-u9')), 'Aman Gupta'),
  'vcc1': clean(raw('VCC1_Noah')) + '\nNoah Croes\n',
  'vcc2': clean(raw('VCC2_verslag')),
  # the Drive connector cuts the last character of this file
  'vcc3': re.sub(r'Captai\s*$', 'Captain\n', clean(raw('VCC_3'))),
  'vcc4': sign(vcc4(), 'Saif Ullah'),
  'zami': clean(raw('VCC_Jaarverslag_Zami')),
  'vrouwen': re.sub(r'^(.*?) \((Jaarverslag VCC vrouwenteam Seizoen 2026)\)\n', r'**\1**\n\n*\2*\n', clean(raw('VCC_Dames_2026'))) + '\nCarlijn van Koolwijk & Georgia Atkinson\n',
  'u17a': sign(clean(raw('VCC_U17_2026')), 'Neill Lawrence'),
  'int1': clean(raw('20261120_Yearbook_Mark_v1')),
  'int2': sign(re.sub(r'\*\*(But what was it like[^*]*)\*\*?', r'\1', clean(raw('20261214_ETPL_final')).replace('*Countless', 'Countless').replace('\u2026**', '\u2026')), 'Karel Philipsen'),
}

# corrections asked by Harold in the review (29 Dec): each old text must still be in the document
def unbold_inline(md):
    """Bold only for whole-line headings; bold names inside a paragraph become plain text."""
    return '\n\n'.join(p if re.fullmatch(r'(\*\*[^*]+\*\*\s*)+', p.strip()) else p.replace('**', '') for p in md.split('\n\n'))
ED = {
  'algemeen': [('Bestuur cricketseizoen 2025', 'Bestuur cricketseizoen 2026')],
  'u13.1': [('Seizoen 2025**', 'Seizoen 2026**')],
  'u11-2': [(r'\bAgarwal\b', 'Agarwala')],
  'u15a': [('| 2 | Aarav Singh | 8 | 7 | 2 | 306 |', '| 2 | Aarav Singh | 8 | 7 | 2 | 215 |'), ('2026 season.The national', '2026 season. The national')],
  'u17a': [('Ruchir en Rosalie', 'Ruchir and Rosalie'), ('Carlijn, Pranav en Pragnay.', 'Carlijn and Pranav, with Pragnay right on 25.')],
  'vcc4': [('2 centuries | 1 half-century', '1 century | 2 half-centuries'), ('two centuries and a half-century', 'a century and two half-centuries'),
           ('~300 runs in 4 games', '280 runs in 4 games'),
           # Srivatsan (242 runs in 10 matches) is not the top scorer: Pragnay made 280 in 4 (Harold, 29 Dec)
           ("finishing as the team’s highest run-scorer", "finishing as the team’s second-highest run-scorer with 242 runs, behind Pragnay’s 280 in just four games")],
  'vrouwen': [('Parisa en Willemijn debuteerde ', 'Parisa en Willemijn debuteerden '), ('All Start', 'All Stars')],
  'zami': [('Joop van Tuijl', 'Joop van Thuijl')],
  # Harold, 30 Dec: names capitalised, 'tv programma', and the U11-1 wins as in the data (8 of 11)
  'u15b': [('Manager: mirjam jonker', 'Manager: Mirjam Jonker')],
  'int1': [('tvprogramma', 'tv programma')],
  'u11-1': [('7 wins from 11', '8 wins from 11'), ('11 matches · 7 wins', '11 matches · 8 wins'),
            ('we won 80% of our matches. When we lost it, that dropped to 50%', 'we won 83% of our matches. When we lost it, that dropped to 60%'), ('four wins from seven at home', 'five wins from seven at home')],
}
for k, eds in ED.items():
    for old, new in eds:
        if old.startswith('\\b'):
            assert re.search(old, F[k]), (k, old); F[k] = re.sub(old, new, F[k])
        else:
            assert old in F[k], (k, old); F[k] = F[k].replace(old, new)
F['u13.1'] = unbold_inline(F['u13.1'])

def byline_before(md, label, anchor, name):
    """The document opens with '[Annual report 2026 - ..., text: <name>]' (a file label, not text for print):
    it becomes the author line at the end of the report text, before the statistics (Harold, 29 Dec)."""
    assert md.startswith(label), label
    md = md[len(label):].lstrip()
    assert anchor in md, anchor
    return md.replace(anchor, name + '\n\n' + anchor, 1)
F['u15a'] = byline_before(F['u15a'], '[Annual report 2026 - VCC U15-1, text: Hamilcar Knops]', '**Batting VCC U15-1**', 'Hamilcar Knops')
F['u11-2'] = byline_before(F['u11-2'], '[Annual report 2026 - VCC U11-2-Purple, text: Hamilcar Knops]', '**Standings after league phase**', 'Hamilcar Knops')

# U13 Groen squad: a tab-separated grid in the document -> one line of names (Harold, 29 Dec); 'Apsingakar' is a typo for Apsingekar
i = F['u13.1'].index('The U13 Green Squad:'); j = F['u13.1'].index('Martin Oosterheert, Rogier')
names = [n.strip() for n in re.split(r'\t+|\n+', F['u13.1'][i + len('The U13 Green Squad:'):j]) if n.strip()]
assert len(names) == 12, names
F['u13.1'] = F['u13.1'][:i] + '**The U13 Green Squad**\n\n' + ', '.join(names).replace('Apsingakar', 'Apsingekar') + '\n\n' + F['u13.1'][j:]

# Voorwerk on one page: the name / function lists side by side ([[cols|...]] = columns of small two-column lists)
def cols(md, heads):
    """heads: the bold headings of the blocks that go side by side, in order; each block runs to the next heading."""
    a = md.index('**' + heads[0] + '**')
    ends = [md.index('**' + h + '**') for h in heads[1:]]
    nxt = md.index('\n**', md.index('**' + heads[-1] + '**') + 4)
    blocks, starts = [], [a] + ends
    for k, st in enumerate(starts):
        en = starts[k + 1] if k + 1 < len(starts) else nxt
        body = md[st:en].strip().split('\n')
        lines = [re.split(r'\s{2,}|\t', l.strip(), maxsplit=1) for l in body[1:] if l.strip()]
        blocks.append(heads[k] + '|' + '|'.join(';'.join(x) for x in lines))
    return md[:a] + '[[cols|' + '||'.join(blocks) + ']]\n\n' + md[nxt:].lstrip()
F['algemeen'] = cols(F['algemeen'], ['Bestuur cricketseizoen 2026', 'Aanvoerders'])
F['algemeen'] = cols(F['algemeen'], ['Hoofd Groundsman', 'Vrijwilligers', 'Shirtsponsor'])
k = F['algemeen'].index('**Afbeeldingen**'); F['algemeen'] = cols(F['algemeen'] + '\n**END**', ['Afbeeldingen', 'Cover design', 'Reproductie']).replace('**END**', '').rstrip() + '\n'
for k, v in F.items():
    open(os.path.join(D, k + '.md'), 'w', encoding='utf8', newline='\n').write(v)
    print(k, len(v.split()), 'words', len(re.findall(r'\[\[(?:img|tab|stats):', v)), 'photos', len(re.findall(r'^\|', v, re.M)), 'table rows', 'LEFTOVER' if re.search(r'\\|sharepoint|\*\*\*', v) else '')
