# Jaarverslag 2026: data questions, discussion points and decisions

Scope: points raised while building the Records & bekers tab, the milestones and the Google Sheet. Open questions for the Jaarverslag team live in `data/jv-team-questions.json` and show in the review artifact (button "Vragen voor het Jaarverslagteam"). The Google Sheets are old and outdated: never use or update them as a source (Harold, 31-12-2026).

## Summary

### Who and what is counted
- **Scope of the manual lists.** Senior men without T20 competitions and friendlies/pre-season; women without T20. Youth counts only for the Joop van Tuijl Beker (youth-team innings only).
- **Checked against 2025.** With this scope, 96 of 113 players matched the 2025 totals in the manual workbook. The rest were name differences.
- **Players are matched by Matchcentre ID.** The manual workbooks and the Matchcentre use different spellings (Mo / Mohammad Qadar, Muhammad Fahad Ghori / Muhammad Fahad J Ghori). They are one person when the ID is the same.
- **Two manual ID links** were added: VCC-1745 and VCC-1807. Two profiles of one person are merged (Ryan Klein, and 11299375 into 11298676).
- **To check:** Waqar/Waqas Khan and Hamid Miakhel are merged through the sheet's manual links.
- **Decided:** Jason Scott's first season was 2026, and Jeremy is a different person.

### Milestones (Mijlpalen)
- **Method.** Cumulative totals through 2025 from "Batting & Fielding Cum" and "Bowling Cum", plus 2026 from the Matchcentre.
- **Round numbers.** Every 1,000 runs, 50 wickets and 50 catches, one line per player and category at the highest number passed.
- **Verified** against last year's screenshot: the batting and catch lists matched exactly.

### All Time Greats
- **Who is listed:** Only inactive players, so only list players that haven't played a competition match in 2026 (pre-season and friendlies don't count).
- **Why not the manual "Print" flag:** it is unreliable (it still listed players who stopped years ago).
- **Seven players forced inactive:** David Dormits, David Hardy, Michiel Paulson, Mark van Outeren, Pieter Pijper, D.J. Karthik and Chris Seisun.
- **Ranking:** runs / wickets / catches plus stumpings, with a separate Dames set.
- **Checked against the yearbooks 1932-2004 (31-12-2026).** About 30 corrections in the Gents workbook, the largest: 1,771 runs of Kenny Jackson stood with Piet Wolfs. Originals: `_audit-backup-2026-12-31-archief/`.
- **Last year** of players who stopped before 2004 comes from `data/last-played.json`; the workbook has one lump row for everything through 2004.
- **Dames before 2021** come from the yearbooks (tabs 'Oud batten' and 'Oud bowlen' in the Dames workbook, no T20). Seasons 1986-1993, 1996, 2001, 2002 and the 40-over matches of 2019 have no tables. Where innings, runs or overs are missing the column stays empty.
- **Totals** are the manual cumulative totals through 2025, which include 2025, plus 2026.

### Bekers
- **Joop van Tuijl Beker.** At least 5 innings in each of 2023-2026. Average is runs per dismissal. Progression is the 2026 average minus the 2023-25 average.
- **Openingsbokaal.** Batting 1 or 2, at least 5 innings as opener, senior non-T20. A T20 note is shown separately.
- **Bowlingbeker.** Most wickets.
- **Fieldingbeker.** Catches as fielder only (dismissal-based catches minus wicketkeeper catches). Decided after the first version counted keeper catches.
- **Wicketkeepersbeker.** Wicketkeeper catches plus stumpings.
- **Not yet confirmed by you:** the Bowling and Wicketkeepers criteria (catches and stumping seperate?)

### Partnerships and records
- **Partnerships >75** come from the jaarverslag export (85 rows for 2026). A plain count of "more than 75" over all VCC teams gives 91. Checked 31 Dec 2026: the 91 counted four stands of exactly 75 and predates the U11 derby correction, so 88 is right. **Friendlies don't count (Harold, 31 Dec 2026)**, cup matches do: 88 became 85, the 50+ list 125 became 121, the 3+ dismissals list 36 became 35 (filter in `scripts/export-tables.mjs`).
- **Record partnerships since 1932** come from the 2025 report (docx), with missing runs filled as "to minus from".
- **Two 2026 records:** Zami 1, 2nd wicket 213 (old 140), and Zami 1, 7th wicket 103 (old 71). Both were recomputed from the scorecards. No other team and wicket record, and no all-time record, was beaten.
- **Two corrections on the 2025 table** (in `scripts/records-prep.py`): VCC Veteranen 3rd wicket (15.08.92) is 113, not 111 (33 to 146); VCC 1 5th wicket De Leede/Crichton is 03.07.04, not 03.07.05.
- **Full names.** Initials from the old tables were expanded when initials plus surname matched exactly one known player, plus names you verified (Kenny Jackson, Tim de Leede, Brett Crichton, Saqib Butt and others). Four stay as initials: M.Mieras, S.Sukdeo, S.Jurawon, R.Jharap.
- **Tim vs Tom de Leede.** T.de Leede in the old tables is Tim. Tom is his son and started about 10 years ago.
- **League column.** Only filled for the new 2026 records. The 2025 report has no league for the old records.

### Checks done
- **Babette de Leede's stumpings since 2020:** 14 (2021: 6, 2022: 3, 2023: 2, 2024: 1, 2025: 2). Seven are in women's competitions, equal to the manual Dames count, and seven in men's.
- **Matchcentre profile links** per season: 2026 = 21, 2025 = 19, 2024 = 17, 2023 = 15, 2022 = 13, 2021 = 12, 2020 = 11.

## Explanation

**Why Matchcentre IDs.** Names are written differently in the workbooks and on the Matchcentre, so every total is joined on the ID. That is also why the same person can appear under two spellings. When a row has no ID or two IDs for one person, it is linked or merged by hand, and those few links are listed above.

**Why the scope rules.** The manual lists have always counted senior men without T20 and friendlies, and women without T20. The new numbers are only comparable with last year's report if the same rules are used. The 96-of-113 match against 2025 is the evidence that the rules are right.

**Why the Fieldingbeker excludes keeper catches.** Otherwise the keeper wins the Fieldingbeker and the Wicketkeepersbeker for the same catches. The wicketkeeper catches are flagged in the Matchcentre fielding records, so they can be separated.

**Why some names stay as initials.** The old record tables only have initials and a surname. Expanding them is only safe when exactly one player fits. A wrong full name in a club record is worse than initials, so the unclear ones wait for a verified answer.

**What is still unverified.** The Bowling and Wicketkeepers beker criteria and the Veteranen source typo. Each of these changes the output when answered.
