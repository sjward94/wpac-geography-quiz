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
- Every round type feeds this (`RoundController.onAnswer`, and flashcards), not only Smart review.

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
