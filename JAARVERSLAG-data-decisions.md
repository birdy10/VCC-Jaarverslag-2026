# Jaarverslag 2026: data questions, discussion points and decisions

Scope: points raised while building the Records & bekers tab, the milestones and the Google Sheet. Open questions that live in the sheet tab "Questions for others" are not repeated here.

## Summary

### Who and what is counted
- **VCC players only.** The site no longer shows opponents (the "both teams" switch is gone). Bayley Latter and other clubs' players had appeared in the tables.
- **Scope of the manual lists.** Senior men without T20 competitions and friendlies/pre-season; women without T20. Youth counts only for the Joop van Tuijl Beker (youth-team innings only).
- **Checked against 2025.** With this scope, 96 of 113 players matched the 2025 totals in the manual workbook. The rest were name differences.
- **Players are matched by Matchcentre ID.** The manual workbooks and the Matchcentre use different spellings (Mo / Mohammad Qadar, Muhammad Fahad Ghori / Muhammad Fahad J Ghori). They are one person when the ID is the same.
- **Two manual ID links** were added: VCC-1745 and VCC-1807. Two profiles of one person are merged (Ryan Klein, and 11299375 into 11298676).
- **To check:** Waqar/Waqas Khan and Hamid Miakhel are merged through the sheet's manual links.
- **Decided:** Jason Scott's first season was 2026, and Jeremy is a different person.

### Milestones (Mijlpalen)
- **Method.** Cumulative totals through 2025 from "Batting & Fielding Cum" and "Bowling Cum", plus 2026 from the Matchcentre.
- **Round numbers.** Every 1,000 runs, 50 wickets and 50 catches, one line per player and category at the highest number passed.
- **Display.** Top 25 shown by default, highest milestone first, with a "show all" option.
- **Verified** against last year's screenshot: the batting and catch lists matched exactly.

### All Time Greats
- **Who is listed:** Only inactive players, so only list players that haven't played a competition match in 2026 (pre-season and friendlies don't count).
- **Why not the manual "Print" flag:** it is unreliable (it still listed players who stopped years ago).
- **Seven players forced inactive:** David Dormits, David Hardy, Michiel Paulson, Mark van Outeren, Pieter Pijper, D.J. Karthik and Chris Seisun.
- **Ranking:** runs / wickets / catches plus stumpings, with a separate Dames set.
- **NEW label dropped.** It was confusing (it marked players who stopped in 2025 as "NEW"). The "Last played" column replaces it.
- **Totals** are the manual cumulative totals through 2025, which include 2025, plus 2026.

### Bekers
- **Joop van Tuijl Beker.** At least 5 innings in each of 2023-2026. Average is runs per dismissal. Progression is the 2026 average minus the 2023-25 average.
- **Openingsbokaal.** Batting 1 or 2, at least 5 innings as opener, senior non-T20. A T20 note is shown separately.
- **Bowlingbeker.** Most wickets.
- **Fieldingbeker.** Catches as fielder only (dismissal-based catches minus wicketkeeper catches). Decided after the first version counted keeper catches.
- **Wicketkeepersbeker.** Wicketkeeper catches plus stumpings.
- **Not yet confirmed by you:** the Bowling and Wicketkeepers criteria.

### Partnerships and records
- **Partnerships >75** come from the jaarverslag export (88 rows for 2026). A plain count of "more than 75" over all VCC teams gives 91. The gap is probably cups and friendlies and is not checked.
- **Record partnerships since 1932** come from the 2025 report (docx), with missing runs filled as "to minus from".
- **Two 2026 records:** Zami 1, 2nd wicket 213 (old 140), and Zami 1, 7th wicket 103 (old 71). Both were recomputed from the scorecards. No other team and wicket record, and no all-time record, was beaten.
- **Open source typo:** VCC Veteranen 3rd wicket (15.08.92) is listed as 111 runs but 33 to 146 is 113.
- **Full names.** Initials from the old tables were expanded when initials plus surname matched exactly one known player, plus names you verified (Kenny Jackson, Tim de Leede, Brett Crichton, Saqib Butt and others). Four stay as initials: M.Mieras, S.Sukdeo, S.Jurawon, R.Jharap.
- **Tim vs Tom de Leede.** T.de Leede in the old tables is Tim. Tom is his son and started about 10 years ago.
- **League column.** Only filled for the new 2026 records. The 2025 report has no league for the old records.

### Spelling and formatting
- Always "Groen-Geel" (never Groen Geel or Gr.Geel).
- Always "TAC '90" (the source has a broken character).
- Dates are shown as `01 May 2026` on the Records & bekers tab.

### Checks done
- **Babette de Leede's stumpings since 2020:** 14 (2021: 6, 2022: 3, 2023: 2, 2024: 1, 2025: 2). Seven are in women's competitions, equal to the manual Dames count, and seven in men's.
- **Marc Nota, Guus Beekhof jr., Vivian Kingma and Tim de Leede** were checked match by match. Marc Nota, Guus Beekhof jr. and Vivian Kingma played competition matches in 2025 and none in 2026. Tim de Leede played only pre-season matches in 2025.
- **Matchcentre profile links** per season: 2026 = 21, 2025 = 19, 2024 = 17, 2023 = 15, 2022 = 13, 2021 = 12, 2020 = 11.

### Wagon wheel (data question)
- `ball_spot_x` and `ball_spot_y` are never filled. `shot_angle` and `shot_length` are filled in part of the matches: 6 of 13 in 2020, 43 of 163 in 2021, 62 of 216 in 2022, 61 of 232 in 2023, 75 of 218 in 2024, 46 of 340 in 2025 and 32 of 279 in 2026.
- **Handedness is not in the data.** The user switches left or right in the popup.
- **Orientation is an assumption:** batter at the top, angle 0 behind the batter, clockwise, length measured from the centre of the field. It matched the reference image you sent.
- **Highlights** use the match's YouTube recording at ball time minus recording start. This offset is **not yet verified**.
- **Scope today:** one match (VRA 1 v VCC 1, 29-06-2024). Rolling out to all matches since 2020 is proposed and not decided.

## Explanation

**Why Matchcentre IDs.** Names are written differently in the workbooks and on the Matchcentre, so every total is joined on the ID. That is also why the same person can appear under two spellings. When a row has no ID or two IDs for one person, it is linked or merged by hand, and those few links are listed above.

**Why the scope rules.** The manual lists have always counted senior men without T20 and friendlies, and women without T20. The new numbers are only comparable with last year's report if the same rules are used. The 96-of-113 match against 2025 is the evidence that the rules are right.

**Why the NEW label was dropped.** An All Time Greats list shows players who stopped playing. A player can only enter it in the season after their last match, so "NEW" could never mean a new player, and readers took it that way. Showing the last season played says the same thing without the confusion.

**Why the Fieldingbeker excludes keeper catches.** Otherwise the keeper wins the Fieldingbeker and the Wicketkeepersbeker for the same catches. The wicketkeeper catches are flagged in the Matchcentre fielding records, so they can be separated.

**Why some names stay as initials.** The old record tables only have initials and a surname. Expanding them is only safe when exactly one player fits. A wrong full name in a club record is worse than initials, so the unclear ones wait for a verified answer.

**What is still unverified.** The Bowling and Wicketkeepers beker criteria, the Veteranen source typo, the highlight video offset and the wagon wheel orientation for left-handers. Each of these changes the output when answered.
