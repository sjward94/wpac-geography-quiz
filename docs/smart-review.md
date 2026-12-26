# Smart review along the learning path (v1.35.0)

Each mode's Smart review serves the places waiting on that mode, at the chosen Level and below. Since v1.35.0
(Stephen, 12-14) every mode has its own ladder; the rules are in
[ranks-and-mastery.md](ranks-and-mastery.md#mastered). v1.34.0 had one shared ladder.

Code: `quiz/learningPath.js` (rules, `readiness`), `quiz/reviewQueue.js` (what is ready, caught-up plan),
`quiz/smartPick.js` (order), `storage/ProgressStore.js` (records).

## The path

The menu's Mode switch runs left to right in path order, with a note such as
"4 of 5 · Find it on the map · 5 steps over 32 days" and a badge per mode (places ready, or 🔒).

```mermaid
flowchart LR
  S[1 Study] --> C[2 Cards] --> N[3 Name it]
  N --> F[4 Find it]
  N --> T[5 Type it]
```

## What each mode's Smart review serves

Pool: the chosen Level and every easier one (whole area, every topic).

| Mode | Serves |
|---|---|
| Study | Never-seen places, and places sent back to Study |
| Cards | Places done in Study, not yet in Cards |
| Name it | Places done in Cards whose next Name it step is open and due |
| Find it, Type it | Places whose next step is open (Name it has cleared that step) and due, plus 21-day rechecks of finished places |

A place a mode has finished (Study, Cards, Name it) is not served there again unless it is sent back.

Order inside a round (`smartPick`): places due in this mode, the ones you miss most **in this mode** first
(`weakness` = `(misses + 0.5) / (answers + 1)`), then the least far along the path, then the most overdue;
then new places, easiest first. The round is shuffled.

## Continue learning

The menu's **Continue learning** button starts Smart review in the earliest mode on the path that has places
ready at the chosen Level (`App.continueLearning`), and saves that mode on the switch. New users see
**Start here** instead: Study Smart review on 5 Basic places.

## All caught up

When a mode has nothing ready, the screen says so and offers, in this order:

1. **Switch to** the next mode on the path with places ready, else the nearest earlier one;
2. **Move up** to the next Level with places for this mode;
3. when the next places come due in this mode.

It also says how many places are still locked (an earlier mode hasn't cleared them) and how many are
finished in this mode.

## Stored data

Each place's record: `{ seen, right, m, k }`. `m: { [mode]: [answers, rightWithoutHint] }` (v1.34.0).
`k: { [mode]: [stepsCleared, dueMs, missesInARow, relearn?] }` (v1.35.0; `relearn` is 1 while a place missed at a long step waits for its next-day check, v1.59.0). Older records are converted on load
(see [migration](ranks-and-mastery.md#migration-from-the-shared-ladder-before-v1350)). Nothing changes on the server.
