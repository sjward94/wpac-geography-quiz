# Ranks and mastery

How a place becomes **mastered**, and how mastery earns a rank. Code: `quiz/learningPath.js` and
`ProgressStore` (mastery), `quiz/achievements.js` (`RANKS`, `MASTERY_RULES`, `rankFor`), `ui/RanksView.js` (the screen).

## Mastered

Since v1.35.0 (Stephen, 12-14) every place climbs a **learning path**, with its own ladder in each mode.
Rules: `quiz/learningPath.js`; storage: `ProgressStore` (`k` per place); how rounds are picked:
[smart-review.md](smart-review.md).

```mermaid
flowchart LR
  S["Study<br/>1 step: Got it!"] --> C["Cards<br/>1 step: Got it!"] --> N["Name it<br/>3 steps: now, 1 d, 3 d"]
  N --> F["Find it (map)<br/>5 steps: now, 1, 3, 7, 21 d"]
  N --> T["Type it<br/>5 steps: now, 1, 3, 7, 21 d"]
  F --> M(("Mastered"))
  T --> M
```

- **Steps.** A mode's step 1 is the first right answer. Each later step is a right answer after that mode's
  wait (Name it 1 then 3 days; Find it and Type it 1, 3, 7 then 21 days). A step clears only on a right answer
  **with no hint, when the place is due**. Right answers before then, or after a hint, score points but keep the
  step and the due time.
- **Unlocks.** Step k of a mode opens as soon as the mode before has cleared step k (or all its steps, if it has
  fewer: Study and Cards have 1, Name it has 3). Name it opens Find it and Type it together. The step then comes
  due once that mode's own wait has passed, which is usually already true. No test-out: a right answer in a mode
  that isn't open yet is "practice only" and moves nothing.
- **Mastered** = the 21-day step cleared in **both** Find it and Type it, so at least 32 days from the first right
  answer. A mastered place is checked again every 21 days in both (`RECHECK_MS`).
- **Lower modes stop asking.** Once a mode has cleared all its steps it no longer serves the place
  (Find it and Type it keep their 21-day rechecks).
- **Misses.** A miss (wrong, give-up or skip) shows the answer and drops the place one step **in that mode**. It
  comes back within a day (`MISS_CHECK_MS`; 10 minutes on a first step), however long that step's wait is
  (Stephen, 12-26; before v1.59.0 it could take 7 or 21 days). If the step's own wait is longer than a day, that
  check only puts the place **back on track**: a right answer starts the step's normal wait and clears nothing, so
  a mastered place that is missed isn't mastered again until it passes the full 21-day step. A step with a wait of
  a day or less clears at the check as usual.
- **Close answers hold.** A wrong Find it tap close enough for partial points, or a wrong Type it spelling
  that is 60% or more alike (see [scoring.md](scoring.md)), doesn't drop a step: the place stays on its step
  with the same wait, and it doesn't count toward two misses in a row. It just doesn't move up (Stephen, 12-18).
- **Two misses in a row** in a mode also drop one step in the mode before (Find it or Type it → Name it,
  Name it → Cards, Cards → Study), which closes the later steps until it is cleared again. Study is the floor.
- **Study and Cards** clear with a **Got it!** button (`ProgressStore.gotIt`). "Again" on a card counts as a miss in Cards.
- **Off the path:** blitz (multiple choice) counts as Name it; the daily, transit and group sessions as their
  question mode. Their answers follow the same rules, so places not yet open there are practice only.

`ProgressStore.record` returns what happened (`up`, `mastered`, `renewed`, `relearned`, `early`, `hinted`, `locked`, `done`,
`back`, `sentBack`, `miss`, `close`). The answer screen shows it in a line plus the place's path dots
(`ui/pathPips.js`); the results screen sums it per mode and per topic.

### What people see

| Where | What |
|---|---|
| Mode switch | One color per mode; a badge with places ready, or 🔒 when nothing is open there yet |
| Menu | **Continue learning**: Smart review in the earliest mode with places ready. New users get **Start here** (Study, 5 easy places) |
| After each answer | "✓ Find it step 2 of 5 · next check in 3 days", "↓ Back one step…", then the place's dots. Practice-only answers (place not open in this mode yet) show nothing here; the results screen says once that the round was practice |
| Study, Cards | Got it! button and the place's dots |
| Progress | A path bar (New, Study, Cards, Name it, Find & Type, Mastered) and dots beside each "Missed most" place |
| Settings & help, menu, Progress | **How the learning path works**: one screen with the path diagram, sample dots and the rules (`ui/PathHelpView.js`) |

The dots read Study, Cards and Name it in a row, then split into Find it over Type it. A ✓ appears only when
both last steps are cleared.

### Migration from the shared ladder (before v1.35.0)

Records with one shared `box` (0-4) and `due` are converted once on load (`migrateBox`), so nobody starts from
zero: Study and Cards done; Name it at `min(box, 3)`; Find it and Type it at `box`, due when the old step was due.
Box 4 (mastered) becomes the 21-day step in both, so **places mastered before stay mastered** and get their
21-day recheck on the old date. Ranks and the standings board are unchanged by the move.

### Resetting places (v1.45.0)

Stephen (12-20) wanted a way to send places, mostly ones mastered under the old box rule, back to a chosen point.
**Progress → Reset places** (`ui/ResetPlacesView.js`) lists every started place: old-rule mastered first, then
other mastered places, then the rest furthest along (`resetCandidates` in `quiz/progressReport.js`).

- **Old rules** tag (`isCarriedOver`): mastered, but fewer than 5 right answers (no hint) in Find it or Type it.
  The path needs at least 5 in each, so such a place skipped steps. Per-mode counts began in v1.34.0, so a place
  mastered before then always shows the tag. "Select old-rule places" ticks them all.
- **Levels** (`RESET_LEVELS`): New (start over at Study), Cards, Name it, or Find it & Type it step 1-5
  (first right answer, then the 1-, 3-, 7- and 21-day checks). Everything before the level stays done.
- **Only down** (`resetTo`): each mode keeps the lower of its steps and the level's. A mode that drops is due now
  with its misses cleared; other modes keep their state. Answer counts (`seen`, `right`, `m`) are kept.
- **Rank** follows the new score at once; the app posts to the standings board straight away (if opted in).
  No server change. There is no undo, so the screen asks to confirm.

Points by mode are unchanged: see [scoring.md](scoring.md#points-by-mode-v1310).

## Ranks

One **mastery score** sets every rank (Stephen, 12-19, v1.44.0). It replaced the two-track rule of v1.43.0
(enlisted by path steps, officers by places mastered), which promoted enlisted too easily.

- **Journey points per place** (`journeyPoints`, `STEP_WEIGHTS` in `quiz/learningPath.js`): each cleared step
  counts by how long it proves the place was remembered. A mastered place has 83 (`JOURNEY_POINTS`).

  | Mode | Steps | Points per step | Total |
  |---|---|---|---|
  | Study | 1 | 1 | 1 |
  | Cards | 1 | 1 | 1 |
  | Name it | 3 | 1, 2, 4 | 7 |
  | Find it | 5 | 1, 2, 4, 8, 22 | 37 |
  | Type it | 5 | 1, 2, 4, 8, 22 | 37 |

- **Harder places weigh more:** a place's points are multiplied by its Level, 1-5 (`placeWeight`).
- **Score** = sum of weighted points / the most possible (`stats.journey / stats.journeyMax`). On the 382-place
  bank the most is 98,438. A rank is reached at `ceil(pct% x journeyMax)` (`pointsFor`), so Fleet Admiral needs
  every place mastered. The score shown is floored to hundredths (`scorePct`).
- **Rank follows the score both ways** (Stephen). A miss that drops a step can cost a rank; the results screen
  says so, and earning it back announces the promotion again. A mastered place that misses its 21-day recheck
  drops to the 21-day step and loses 22 points in that mode.

```mermaid
flowchart LR
  S["Steps cleared per place<br/>(weighted 1..22)"] --> J["Journey points 0-83"]
  L["Place Level 1-5"] --> X(("x"))
  J --> X --> T["Sum over places"]
  T --> P["Score = sum / most possible"] --> R["Rank"]
```

### Thresholds and Level gates

v1.46.0 (Stephen, 12-20): "already being at E-8 after 5% is too fast", and an E-9 is respected more than a
new O-1, so the step from enlisted to officer must be a clear shift. Two parts:

1. **A spread-out score ladder:** enlisted ranks run to 15%, officers start at 20%, each step a bit bigger.
2. **Level gates** (`GATE_CAPS`, `levelGate`): each band is held until the Levels below it are fully mastered,
   counting up from Level 1. Rank = the score's rank, capped by the gate. A Level with no places counts as done.

| Band | Ranks | Held until | Gate |
|---|---|---|---|
| Junior enlisted | E-1 to E-6 | every Level 1 place mastered | 0 |
| Senior enlisted | E-7 to E-9 | Levels 1-2 mastered | 1 |
| Junior officers | O-1 to O-4 | Levels 1-3 mastered | 2 |
| Senior officers | O-5 to O-6 | Levels 1-4 mastered | 3 |
| Flag officers | O-7 to O-10 | every place mastered (Fleet Admiral) | 4 |

On the 382-place bank Level 1 is 72 places (6% of the score), Levels 1-2 are 20%, 1-3 are 33% and 1-4 are 61%,
so the gates line up with the score where each band starts: the gates do most of the holding.

Score thresholds, with model times (not kept: Smart review first, new places easiest first, 85% right). The
times ignore the gates, which add the time to master each Level (at least 32 days per place).

| Grade | Rank | Score | 20 a day | 40 a day |  | Grade | Rank | Score |
|---|---|---|---|---|---|---|---|---|
| E-1 | SR Seaman Recruit | 0 | start | start | | O-1 | ENS Ensign | 20% + Levels 1-2 |
| E-2 | SA Seaman Apprentice | 0.15% | 1 week | 4 days | | O-2 | LTJG Lieutenant Junior Grade | 25% |
| E-3 | SN Seaman | 1% | 4 weeks | 2 weeks | | O-3 | LT Lieutenant | 30% |
| E-4 | PO3 Petty Officer 3rd Class | 2% | 6 weeks | 3 weeks | | O-4 | LCDR Lieutenant Commander | 36% |
| E-5 | PO2 Petty Officer 2nd Class | 3.5% | 2 months | 5 weeks | | O-5 | CDR Commander | 42% + Levels 1-3 |
| E-6 | PO1 Petty Officer 1st Class | 5.5% | 3 months | 6 weeks | | O-6 | CAPT Captain | 50% |
| E-7 | CPO Chief Petty Officer | 8% + Level 1 | 3.5 months | 2 months | | O-7 | RDML Rear Admiral (lower half) | 58% + Levels 1-4 |
| E-8 | SCPO Senior Chief Petty Officer | 11% | 4.5 months | 2.3 months | | O-8 | RADM Rear Admiral | 66% |
| E-9 | MCPO Master Chief Petty Officer | 15% | 6 months | 2.7 months | | O-9 | VADM Vice Admiral | 75% |
| | | | | | | O-10 | ADM Admiral | 87% |
| | | | | | | O-11 | FADM Fleet Admiral | 100% (all 5 Levels) |

When a gate holds the rank, `rankFor().next.gate` names the Level (with places mastered of total), the bar
fills toward mastering it, and the card reads "Master all Level 1 places for Chief Petty Officer (52 of 72)"
(adding "and reach 8%" if the score is short too). The Ranks & mastery ladder marks the first rank of each
band ("8% + Level 1").

On the database: `supabase/rank_ladder_gates.sql` (`standings_gate_cap`, `level_gate` column).

`rankFor` returns `next`: its `pct`, the journey points still `need`ed, and `progress` (0-1) from this rank's
threshold, for the Progress card's bar. `nextRankLine` reads "Mastery score 0.62% · Petty Officer 2nd Class
at 0.75%". The Ranks & mastery screen lists `RANK_RULES` and each rank's score.

### Saved rank

New medals and rank changes are announced on the results screen, or on Progress for ones earned in Study or a round left early (`BadgeStore.record` saves them quietly, `update` announces them).
`BadgeStore` saves the rank **now** (with `ladder: 4`), not the highest reached, so it can announce a
promotion (`rankUp`) or a lost rank (`rankDown`). A save under an older rank rule (`ladder` 2 or 3) is
re-ranked once, quietly: a higher rank is announced as a promotion, a lower one is not announced. Saves from before v1.26.0 (12-rank ladder) are still mapped by name first
(`migrateOldRankIndex`).

The standings board recomputes rank on the server with the same rules: see [standings.md](standings.md).

## Insignia

`ui/insignia.js` draws each rank's collar device as SVG. Checked against Navy Uniform Regulations
chapter 4 (articles 4103, 4104, 4212, 4227):

- E-1 Seaman Recruit wears no insignia (drawn as a dashed ring marked "E-1", so it reads as "none yet" rather than a missing picture).
- E-2 and E-3: two and three diagonal silver stripes.
- E-4 to E-6: a pewter eagle perched over 1 to 3 chevrons (Navy chevrons point down).
- CPO: gold fouled anchor with silver "USN" on the shank; SCPO and MCPO add 1 and 2 silver stars above it.
- ENS gold bar, LTJG silver bar, LT two joined silver bars, LCDR gold oak leaf, CDR silver oak leaf,
  CAPT silver eagle, RDML to ADM 1 to 4 joined silver stars, Fleet Admiral 5 stars in a pentagon.

They are stylised drawings at phone size, not traced artwork.

## Medals

`quiz/medals.js`: 28 families, each with bronze, silver and gold (84 medals). Kept once earned.

| Group | Families | Tiers |
|---|---|---|
| Know the area | one per topic (straits, seas, islands, island chains, countries, each navy's bases, ports, seabed, capitals) | 25%, 50%, 100% of the topic mastered |
| Milestones | Places mastered; Explorer (places answered); Sharpshooter (right answers); Expert (Level 5 places mastered); Comeback (mastered after 3+ misses) | 25/100/250; 50/150/all; 100/500/2000; 10/half/all; 1/10/25 |
| Keep at it | Streak; Long haul; Sea days (days practiced); Daily duty (dailies played); Perfect daily | 3/7/14; 30/60/100; 10/50/100; 5/20/50; 1/5/15 |
| Challenges | Lightning (blitz best); Navigator (clean transit routes) | 10/20/30; 1/half/all |
| Lifetime points | Points on the board; Career points; Hall of fame | 1,000/5,000/10,000; 25,000/50,000/100,000; 250,000/500,000/1,000,000 |

The art (`ui/medalArt.js`) is original: a ribbon in the family's colours over a bronze, silver or gold disc.
It does not copy real US decorations. Old badges map to medals in `OLD_BADGES` (e.g. "All straits" becomes
Strait master gold, with bronze and silver too).

### Lifetime points

`storage/PointsStore` keeps every point earned on the phone, never taken away. `App.runRound` adds each
answer's points in practice rounds, the daily challenge and group sessions. Blitz and transit count right
answers, not points, so they add nothing; flashcards and Study never score.

The ladder (`POINTS_LADDER`) runs from a few rounds to years of play. A 10-question round earns about
100 (Level 1, Name it) to 1,000 (Level 5, Type it), so bronze comes in 2 or 3 rounds, 100,000 in a few
hundred, and 1,000,000 in a few thousand.

Points weren't kept before v1.32.0. On first load the counter starts from an estimate
(`quiz/lifetimePoints.estimateLifetimePoints`): each place's right answers times its level points at the
Name it rate. It doesn't know about hints (worth half) or map and typed answers (worth more), so it is
a middle guess. It is made once; after that only real points are added.

Daily counts read `DailyStore`, which keeps the last 60 days, so Daily duty tops out at 50.

## Learning path after a round

`App.recordAnswer` and `App.gotIt` note each place's steps in the round's mode before and after, with the
outcome (`quiz/stepReport.StepTracker`). The results screen shows a line per mode (in its color), a line per
topic with "now X of Y mastered", and a fold-out list of every place.

## Unit standings
Players can opt in to share their rank and medal counts on the unit board. The server recomputes the rank from mastered/total with the same thresholds. See [standings.md](standings.md).
