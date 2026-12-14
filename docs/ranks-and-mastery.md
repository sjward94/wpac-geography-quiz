# Ranks and mastery

How a place becomes **mastered**, and how mastery earns a rank. Code: `ProgressStore.record`
(mastery), `quiz/achievements.js` (`RANKS`, `MASTERY_RULES`, `rankFor`), `ui/RanksView.js` (the screen).

## Mastered

Each place sits in a Leitner box, 0 to 4. Box 4 is mastered.

```mermaid
stateDiagram-v2
  direction LR
  [*] --> B0
  B0 --> B1: right, no hint
  B1 --> B2: right when due (after 1 day)
  B2 --> B3: right when due (after 3 days)
  B3 --> B4: right when due (after 7 days)
  B4: B4 mastered (due again after 21 days)
  B1 --> B0: miss
  B2 --> B0: miss
  B3 --> B0: miss
  B4 --> B0: miss
```

- A box goes up only on a right answer **with no hint, when the place is due**. A right answer before it is due
  keeps the box and the due time (it still scores points). So mastery takes at least 1 + 3 + 7 = 11 days.
- A right answer after a hint keeps the box and resets the wait for that box.
- A miss, give-up or skip sends the place to box 0 (due again after 10 minutes), mastered or not.
- Every round type feeds this (`RoundController.onAnswer`, and flashcards), not only Smart review, but how far a right
  answer can move a place depends on the mode (below).
- Smart review (v1.28.0) serves only places that are due or never seen at the chosen Level, so every right
  answer in it can move a place up. With none left it shows "All caught up", the next Level with new places, and
  when the next places come due (see `quiz/reviewQueue` in [architecture.md](architecture.md)).
- Since v1.34.0 each mode's Smart review serves only the steps that mode works on (e.g. Name it skips step 3,
  Type it starts at step 2), and puts places you miss most in that mode first. All modes share this one ladder.
  See [smart-review.md](smart-review.md).

### Mode matters

Since v1.31.0 (Stephen, 12-14) the way you answer limits how far a right answer can take a place
(`masteryCap` in `quiz/modeRules.js`, passed to `ProgressStore.record` as `maxBox`):

| Mode | Can move a place up to | Why |
|---|---|---|
| On map, Type it (also the daily and transit, which are map taps) | Box 4, mastered | Recall: you find or name it unaided |
| Name it (multiple choice, also blitz) | Box 3 | Recognition from 4 options; a guess has a 1 in 4 chance |
| Flashcards | Never moves up | Self-graded. "Again" still sends it back to box 0 |
| Study | Not recorded | Browsing only |

- A right, due, unhinted answer that hits the cap keeps the box **and the due time**, so the place stays due and Smart
  review keeps offering it until it is found on the map or typed. The same applies to renewing a mastered place: Name it
  can't reset its 21-day wait, though it never moves it down.
- `ProgressStore.record` returns `up | early | hinted | capped | miss`. The results screen's "Mastery steps" says
  "N need a map tap or typed answer for the last step" (and per place "find it On map or Type it to go further"), and
  for cards "N known (cards don't move steps)".
- Places mastered before v1.31.0 by multiple choice stay mastered.
- Points also depend on the mode: see [scoring.md](scoring.md#points-by-mode-v1310).

```mermaid
flowchart LR
  B0 --> B1 --> B2 --> B3
  B3 -- "On map / Type it" --> B4[B4 mastered]
  B3 -. "Name it: held, stays due" .-> B3
```

Until v1.26.0 the "when due" rule did not exist: 4 right answers in a row in one sitting mastered a place.
Places mastered that way stayed mastered.

## Ranks

Rank = share of all places mastered. A rank needs `ceil(pct% × total places)`, so Fleet Admiral needs every
place. Warrant officers are left out to keep one ladder. When places are added to the bank the share can drop.

| Grade | Rank | % |  | Grade | Rank | % |
|---|---|---|---|---|---|---|
| E-1 | SR Seaman Recruit | 0 | | O-1 | ENS Ensign | 15 |
| E-2 | SA Seaman Apprentice | 1 | | O-2 | LTJG Lieutenant Junior Grade | 18 |
| E-3 | SN Seaman | 2 | | O-3 | LT Lieutenant | 23 |
| E-4 | PO3 Petty Officer 3rd Class | 3 | | O-4 | LCDR Lieutenant Commander | 30 |
| E-5 | PO2 Petty Officer 2nd Class | 4 | | O-5 | CDR Commander | 38 |
| E-6 | PO1 Petty Officer 1st Class | 6 | | O-6 | CAPT Captain | 48 |
| E-7 | CPO Chief Petty Officer | 8 | | O-7 | RDML Rear Admiral (lower half) | 57 |
| E-8 | SCPO Senior Chief Petty Officer | 10 | | O-8 | RADM Rear Admiral | 66 |
| E-9 | MCPO Master Chief Petty Officer | 12 | | O-9 | VADM Vice Admiral | 75 |
| | | | | O-10 | ADM Admiral | 85 |
| | | | | O-11 | FADM Fleet Admiral | 100 |

The 12 ranks from before v1.26.0 kept their thresholds where they could (PO3 3, PO1 6, ENS 15, LCDR 30,
RADM 66, ADM 85), so players land about where they were. `BadgeStore` saves the highest rank reached with
`ladder: 2`; an older save is mapped by rank name (`migrateOldRankIndex`) so nobody gets a false promotion.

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

## Mastery steps after a round

`App.recordAnswer` notes each place's box before and after (`quiz/stepReport.StepTracker`). The results
screen shows totals, a line per topic (up a step, mastered, back to start, missed at start, right but not due)
with "now X of Y mastered", and a fold-out list of every place.

## Unit standings
Players can opt in to share their rank and medal counts on the unit board. The server recomputes the rank from mastered/total with the same thresholds. See [standings.md](standings.md).
