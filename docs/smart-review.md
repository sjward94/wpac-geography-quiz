# Learning path and Smart review per mode (v1.34.0)

Stephen asked (12-14) for the modes to show the order people naturally learn a place in, and for each
mode's Smart review to pick the places that make most sense for that mode, at the chosen Level and below,
from past answers. He chose **one shared mastery ladder** (the Leitner steps in
[ranks-and-mastery.md](ranks-and-mastery.md)) over a separate ladder per mode, so ranks, medals and the
standings board are unchanged.

Code: `quiz/learningPath.js` (rules), `quiz/reviewQueue.js` (what is ready, caught-up plan),
`quiz/smartPick.js` (order), `storage/ProgressStore.js` (per-mode answer counts).

## The path

The menu's Mode switch runs left to right in this order, with a note such as
"3 of 5 · Pick the name · takes places up to step 3":

```mermaid
flowchart LR
  S[1 Study<br/>read the facts] --> C[2 Cards<br/>test yourself] --> N[3 Name it<br/>steps 0-2] --> M[4 On map<br/>any step] --> T[5 Type it<br/>step 2 and up]
```

## What each mode's Smart review serves

Pool: the chosen Level and every easier one (whole area, every topic), as before.

| Mode | Serves | New places? | Due only? |
|---|---|---|---|
| Study | Places on step 0 (just missed) | Yes | No: missed places come up at once |
| Cards | Places on step 0 (just missed) | Yes | No |
| Name it | Places on steps 0-2 (a right Name it answer can move them; step 3 needs a map tap or typing) | Yes | Yes |
| On map | Any step, including mastered places due for a refresh | Yes | Yes |
| Type it | Steps 2 and up, including mastered places due for a refresh | No | Yes |

Order inside a round (`smartPick`): places due in this mode, the ones you miss most **in this mode** first,
then the lowest step, then the most overdue; then new places, easiest first. The round is shuffled.

"Miss most in this mode" (`weakness`) is `(misses + 0.5) / (answers + 1)` from that mode's own counts, so a
place you keep missing on the map comes first in On map, and a place you've never tried in a mode (0.5) comes
before one you already got right there.

## All caught up

When a mode has nothing ready, the screen says so for that mode and offers, in this order:

1. **Switch to** the next mode on the path that has places ready (or, failing that, the nearest earlier mode
   that moves places up, i.e. not Study or Cards);
2. **Move up** to the next Level with places for this mode;
3. when the next places come due in this mode.

It also says how many places the mode leaves out because they are on steps it doesn't work on.

## Stored data and migration

Each place's record gains `m: { [mode]: [answers, rightWithoutHint] }`. Records saved before v1.34.0 have no
`m`; they keep their step and due time, and the counts fill in as people play. Every answer counts in its
mode, including the daily (On map), blitz (Name it) and flashcards. Nothing changes on the server.
