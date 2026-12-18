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
  comes back after that step's wait, at least 10 minutes. A miss on a mastered place drops it to the 21-day step,
  so it isn't mastered until that step is cleared again.
- **Close answers hold.** A wrong Find it tap close enough for partial points, or a wrong Type it spelling
  that is 60% or more alike (see [scoring.md](scoring.md)), doesn't drop a step: the place stays on its step
  with the same wait, and it doesn't count toward two misses in a row. It just doesn't move up (Stephen, 12-18).
- **Two misses in a row** in a mode also drop one step in the mode before (Find it or Type it → Name it,
  Name it → Cards, Cards → Study), which closes the later steps until it is cleared again. Study is the floor.
- **Study and Cards** clear with a **Got it!** button (`ProgressStore.gotIt`). "Again" on a card counts as a miss in Cards.
- **Off the path:** blitz (multiple choice) counts as Name it; the daily, transit and group sessions as their
  question mode. Their answers follow the same rules, so places not yet open there are practice only.

`ProgressStore.record` returns what happened (`up`, `mastered`, `renewed`, `early`, `hinted`, `locked`, `done`,
`back`, `sentBack`, `miss`, `close`). The answer screen shows it in a line plus the place's path dots
(`ui/pathPips.js`); the results screen sums it per mode and per topic.

### What people see

| Where | What |
|---|---|
| Mode switch | One color per mode; a badge with places ready, or 🔒 when nothing is open there yet |
| Menu | **Continue learning**: Smart review in the earliest mode with places ready. New users get **Start here** (Study, 5 easy places) |
| After each answer | "✓ Find it step 2 of 5 · next check in 3 days", "↓ Back one step…", "🔒 Practice only…", then the place's dots |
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

Points by mode are unchanged: see [scoring.md](scoring.md#points-by-mode-v1310).

## Ranks

Two tracks (Stephen, 12-18, v1.43.0). Mastery takes at least 32 days, so ranks by mastery alone showed
no progress for a month. Now:

- **Enlisted, E-1 to E-9: path steps.** Each place has 15 steps (Study 1, Cards 1, Name it 3, Find it 5,
  Type it 5; `PATH_STEPS`). Rank = share of all steps cleared (`stats.steps`, summed with `pathPosition`).
- **Officers, ENS to FADM: places mastered.** Rank = share of all places mastered. An officer rank always
  wins over an enlisted one, whatever the steps.
- A share is reached at `ceil(pct% × count)` (`shareOf`), so Fleet Admiral needs every place.
- **Rank follows current progress both ways** (Stephen). A miss that drops steps or un-masters a place can
  cost a rank, and the results screen says so ("Now Seaman. Misses sent some places back…").
  Earning it back announces the promotion again.

```mermaid
flowchart LR
  P["Path steps cleared<br/>(15 per place)"] --> E["E-1 .. E-9"]
  M["Places mastered"] --> O["ENS .. FADM"]
  E --> R{"Rank now"}
  O -->|"any officer rank reached wins"| R
```

Numbers below are for the 382-place bank (5,730 steps). Times are rough, for someone clearing about
15 steps a day.

| Grade | Rank | % of steps | Steps | About |  | Grade | Rank | % mastered | Places |
|---|---|---|---|---|---|---|---|---|---|
| E-1 | SR Seaman Recruit | 0 | 0 | start | | O-1 | ENS Ensign | 5 | 20 |
| E-2 | SA Seaman Apprentice | 0.25 | 15 | first session | | O-2 | LTJG Lieutenant Junior Grade | 10 | 39 |
| E-3 | SN Seaman | 1 | 58 | 4 days | | O-3 | LT Lieutenant | 15 | 58 |
| E-4 | PO3 Petty Officer 3rd Class | 2 | 115 | 1 week | | O-4 | LCDR Lieutenant Commander | 22 | 85 |
| E-5 | PO2 Petty Officer 2nd Class | 3.5 | 201 | 2 weeks | | O-5 | CDR Commander | 30 | 115 |
| E-6 | PO1 Petty Officer 1st Class | 5 | 287 | 3 weeks | | O-6 | CAPT Captain | 40 | 153 |
| E-7 | CPO Chief Petty Officer | 7 | 402 | 4 weeks | | O-7 | RDML Rear Admiral (lower half) | 50 | 191 |
| E-8 | SCPO Senior Chief Petty Officer | 9.5 | 545 | 5 weeks | | O-8 | RADM Rear Admiral | 60 | 230 |
| E-9 | MCPO Master Chief Petty Officer | 12 | 688 | 6-7 weeks | | O-9 | VADM Vice Admiral | 70 | 268 |
| | | | | | | O-10 | ADM Admiral | 85 | 325 |
| | | | | | | O-11 | FADM Fleet Admiral | 100 | 382 |

`rankFor` also returns `next`: what the next rank takes (`need` steps or places), and `progress` (0-1)
from this rank's threshold toward it. Crossing from MCPO to ENS starts the bar over on places mastered.
The Progress rank card shows the bar and `nextRankLine` ("Clear 12 more path steps for Petty Officer
2nd Class", "Master 3 more places for Ensign"); the Ranks & mastery screen lists `RANK_RULES` and each
rank's steps or places.

### Saved rank

`BadgeStore` saves the rank **now** (with `ladder: 3`), not the highest reached, so it can announce a
promotion (`rankUp`) or a lost rank (`rankDown`). A save from before v1.43.0 (`ladder: 2`, highest rank
under the mastery-only rule) is re-ranked once, quietly: a higher rank is announced as a promotion, a lower
one is not announced. Saves from before v1.26.0 (12-rank ladder) are still mapped by name first
(`migrateOldRankIndex`).

The standings board recomputes rank on the server with the same rules: see [standings.md](standings.md).

## Insignia

`ui/insignia.js` draws each rank's collar device as SVG. Checked against Navy Uniform Regulations
chapter 4 (articles 4103, 4104, 4212, 4227):

- E-1 Seaman Recruit wears no insignia (drawn as an empty disc).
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
