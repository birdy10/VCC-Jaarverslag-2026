"""Cleans the 2026 team texts (raw Drive exports) into simple markdown for build-jaarverslag.mjs.
media/jaarverslag/copy2026/raw/*.md -> media/jaarverslag/copy2026/<section id>.md (both stay local, see .gitignore)
Wording is never changed. Left out: statistics tables (the Matchcentre tables follow the text), pasted links, page headers.
Run: python -I scripts/jaarverslag-copy-prep.py"""
import os, re
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'media', 'jaarverslag', 'copy2026')
raw = lambda f: open(os.path.join(D, 'raw', f + '.md'), encoding='utf8').read()

def clean(t, tables=False):
    # the Drive connector returns emoji as their UTF-8 bytes read as Latin-1
    t = re.sub(r'\xf0[\x80-\xbf]{3}', lambda m: m.group().encode('latin-1').decode('utf8'), t)
    t = re.sub(r'\[\\\[VCC U13 statistieken[^\n]*?\\\]\]\(https?://[^)]*\)', '', t)
    t = re.sub(r'\*{4}[ \t]*\n\*\*', '**\n', t)  # bold that runs on over a line break
    out = []
    for l in t.split('\n'):
        if l.lstrip().startswith('|') and not tables: continue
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
    ps = [re.sub(r'\s+', ' ', p.replace('\\~', '~').replace('\u2010', '-')).strip() for p in raw('VCC4_Beyond_the_Scoreboard_Corrected_pdf').split('\n\n')]
    skip = ('VCC4 /', 'VCC4 •', '~300', 'Samrit •', 'Srivatsan •', 'Pragnay •', 'Faizan •', 'Aldino •', 'Ayub •', 'The VCC4 squad', 'Together off', 'The players who', 'Memorable victories')
    heads = ('A team in the making', 'Pragnay Gupta', 'Samrit Singh', 'Srivatsan', 'A memorable fightback', 'The spirit of cricket', 'Armand — our lionheart', 'Sportsmanship worth applauding', 'Building the future of VCC')
    out = ['**Beyond the Scoreboard**']
    for p in ps:
        if not p or p.startswith(skip): continue
        if p.endswith('A spectacular finish against Hermes'):
            out += [p[:-len('A spectacular finish against Hermes')].strip(), '**A spectacular finish against Hermes**']; continue
        out.append(f'**{p}**' if p in heads else f'*{p}*' if p.isupper() else p)
    return '\n\n'.join(out) + '\n'

def u13b():
    t = clean(raw('VCC_U13_2_Jaarverslag_2026_pdf'))
    return t[:t.index('Photos and Stats.')].strip() + '\n'

algemeen = clean(raw('Algemene_informatie_2026'))
algemeen = algemeen.replace('**Redactie en samenstelling', '**Shirtsponsor**\n\nADEPTVIEW (www.adeptview.com)\n\n**Redactie en samenstelling')
algemeen = algemeen[:algemeen.index('**Afbeeldingen**')] + '**Afbeeldingen**\n\nPatrick de Leede, Diverse VCC fotografen\n\n**Cover design**\n\nMark Steffelaar\n\n**Reproductie**\n\nMike Vroom, MultiMike\n'

F = {
  'algemeen': algemeen,
  'voorwoord': clean(raw('Voorwoord_voorzitter_2026')),
  'u15a': drop(clean(raw('20261123_Annual_report_VCC_U15_1')), '**Standings after league phase**', '**Batting VCC U15-1**', '**Bowling VCC U15-1**', '**Fielding VCC U15-1**'),
  'u15b': clean(raw('Jaarverslag_2026_U15_2')),
  'u13.1': clean(raw('Jaarverslag_U13_Green')),
  'u13.2': u13b(),
  'u11-1': clean(raw('VCC_U11_1_Season_Report_2026_Jaco')),
  'u11-2': drop(clean(raw('20261127_Annual_report_VCC_U11_2_Purple')), '**Batting VCC U11-2**', '**Bowling VCC U11-2**'),
  'u9': clean(raw('VCC_U9')),
  'vcc1': clean(raw('VCC1_Noah')) + '\nNoah Croes\n',
  'vcc2': clean(raw('VCC2_verslag')),
  # the Drive connector cuts the last character of this file
  'vcc3': re.sub(r'Captai\s*$', 'Captain\n', clean(raw('VCC_3'))),
  'vcc4': vcc4(),
  'zami': clean(raw('VCC_Jaarverslag_Zami')),
  'vrouwen': re.sub(r'^(.*?) \((Jaarverslag VCC vrouwenteam Seizoen 2026)\)\n', r'**\1**\n\n*\2*\n', clean(raw('VCC_Dames_2026'))) + '\nCarlijn van Koolwijk & Georgia Atkinson\n',
  'u17a': clean(raw('VCC_U17_2026')),
  'int1': clean(raw('20261120_Yearbook_Mark_v1')),
  'int2': re.sub(r'\*\*(But what was it like[^*]*)\*\*?', r'\1', clean(raw('20261214_ETPL_final')).replace('*Countless', 'Countless').replace('\u2026**', '\u2026')),
}
for k, v in F.items():
    open(os.path.join(D, k + '.md'), 'w', encoding='utf8', newline='\n').write(v)
    print(k, len(v.split()), 'words', 'LEFTOVER' if re.search(r'\\|\| |sharepoint|\*\*\*', v) else '')
