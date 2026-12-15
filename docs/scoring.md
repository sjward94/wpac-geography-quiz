# Scoring

How rounds are scored: five difficulty levels, points weighted by level and by mode, half points after a hint,
and the rules that stop "zoom out and tap the general area" from scoring.

Code: `app/js/quiz/scoring.js` (levels and points), `app/js/quiz/modeRules.js` (mode weights and mastery caps), `app/js/quiz/QuizSession.js` (per-answer points),
`app/js/quiz/tapJudge.js` + `app/js/geo/hitTest.js` + `MapView.handleTap` (map taps).

## Levels and points

| Level | Name | Points | Places (v1.24.0) |
|---|---|---|---|
| 1 | Basic | 10 | 72 |
| 2 | Intermediate | 20 | 82 |
| 3 | Proficient | 30 | 53 |
| 4 | Advanced | 40 | 84 |
| 5 | Expert | 50 | 91 |

- Right answer: the place's full points. Right after a hint: half (5 to 25). Wrong, skipped or "I give up": 0.
- **Close (Find it on the map only):** a wrong tap within the place's close margin earns half points, a quarter if a
  hint was used too. The margin is 50 km, growing to a quarter of the place's size (bounding-box diagonal) for big
  places, at most 150 km (`closeMarginKm`). Distance is measured on the ground from the tap to the place's nearest
  point or edge (`geo/distance.js`). Feedback says e.g. "Close: 40 km off ... · +15 pts".
- Partial points (hint or close) are rounded down to a multiple of 5 and are never less than 5, so they stay whole
  numbers the leaderboard and sessions accept.
- A close answer is still a miss for Smart review, "Retry missed" and "X of Y right"; it shows as 🟨 in the daily
  share squares, like a hinted right answer. Name it has no "close" (it's a pick from a list), and Type it already
  accepts small spelling mistakes as right.
- A round's score is points out of the points available, e.g. `230 / 300 pts (77%)`, with "8 of 10 right" under it.
- The Level switch (1 to 5) includes every easier level. The default is 3 Proficient. A level saved on the old 1-3
  scale carries over: Basic stays 1, Intermediate becomes 3, Advanced (everything) becomes 5.
- Blitz, transit routes and flashcards still count right answers: they are about speed or order, not weight.

## Points by mode (v1.31.0)

Harder ways of answering earn more. In practice rounds (quick-start and custom) a place's level points are
multiplied by the mode's weight (`MODE_RULES` in `quiz/modeRules.js`):

| Mode | Weight | Level 1 | Level 3 | Level 5 |
|---|---|---|---|---|
| Name it (pick from a list) | ×1 | 10 | 30 | 50 |
| Find it (on the map) | ×1.5 | 15 | 45 | 75 |
| Type it | ×2 | 20 | 60 | 100 |

- Hint and close shares apply to the weighted points, then round down to a multiple of 5 (at least 5) as before.
  E.g. a Level 1 map tap after a hint: 15 × ½ = 7.5 → 5.
- Where it shows: the menu's Level line ("up to 45 pts each (Find it ×1.5)", or "practice, no points" for Cards and
  Study), the results line under the score ("… · Type it ×2 points") and the Ranks & mastery rules. No new buttons.
- Best scores compare percentages within one mode, so the weights don't change which round is a new best.
- **Daily challenge and group sessions score by level only.** Everyone plays the same daily mix (4 Name it, 3 Find
  it, 3 Type it since v1.36.0) and everyone in a session plays the session's one mode, so a weight couldn't change
  who is ahead; it would only inflate the numbers and need new server limits. So the weekly leaderboard is unchanged: no mid-week switch, and the server's 100-500
  check and session points (10-50) stay as they are. `App.runRound({ weighted: false })` turns weights off.
- Mode also decides how far a right answer moves a place toward mastered: see
  [ranks-and-mastery.md](ranks-and-mastery.md#mode-matters).
- Best scores on the device are kept under new keys (`wpac-quiz:best2:`), so old count-based bests don't compete with points.

### Where the levels come from
The question bank's item lists keep their original 1-3 rating. `src/difficulty5.py` in the bank maps 1 → 1, 2 → 2,
3 → 4, then moves the less familiar intermediate places up to 3 and the most obscure advanced places up to 5.
Change a place's level there (or in the xlsx and rebuild) and copy `locations.geojson` into `app/data/`.

```mermaid
flowchart LR
  A["Item lists (1-3)"] --> B["difficulty5.py: base map + overrides"] --> C["locations.geojson (1-5)"] --> D["App: pointsFor(level) = 10 x level"]
```

## Daily challenge and leaderboard
- The daily picks 4 Basic, 4 Intermediate-or-Proficient and 2 Advanced-or-Expert places (the old 1-3 bands, `legacyBand`),
  so the 5-level change did not alter any day's places (checked for 60 days against the old code and data).
- Everyone gets the same 10 places, so everyone's total is the same and scores are directly comparable.
- The leaderboard stores points out of the day's total (100-500). `post_daily_score` refuses the old count format
  (total 10), so a week's sum never mixes counts with points. A daily played before the update keeps its old
  "8/10" form on the device and isn't offered for posting.
- A "Perfect daily" badge now needs full points: no misses and no hints.

## Group sessions
- The leader's phone sends each question's points with the session (`create_session(..., p_points)`).
- The server still works out every score from the answers, with the same rule as the app: the question's points if
  right, half if hinted, half for a close tap (`"close": true` in the answer), a quarter for close after a hint
  ([`supabase/partial_credit.sql`](../supabase/partial_credit.sql)).
  Sessions made by an older app version have no points stored and score 10 per question.
- Levels 1-5 are accepted. See [group-sessions.md](group-sessions.md).

## Map taps: stopping "zoom out and tap the general area"
Before v1.24.0 a tap counted if the target was anywhere within 28 screen pixels of the finger. Zoomed right out,
28 px covers hundreds of kilometres and many places, so tapping near the right region was often enough.

Now three rules apply together:

1. **Reach is capped on the ground.** The finger allowance is 28 px, but never more than 40 km (`MAX_MISS_KM`), with a
   6 px minimum so lines can still be hit. Zoomed in, nothing changes. Zoomed out, you have to hit the drawn dot,
   line or shape itself.
2. **Nearest wins.** The target counts only if nothing is nearer the tap than it, apart from a bigger area the tap is
   inside (the sea around a strait). Dots are ranked by distance from their centre, so of two overlapping dots the
   one you aimed at wins. Tapping inside the target's own area always counts (a sea, even on a strait inside it).
3. **Too vague to judge → zoom in.** If the two nearest places are within 8 px of each other (`AMBIGUITY_PX`), the app
   says "Too many places under your finger. Zoom in and tap again." The tap isn't scored, right or wrong, and the check
   doesn't depend on which place is the target, so it gives nothing away. At full zoom the nearest place is taken instead.

The magnifier (touch and hold) is judged at its own, larger scale, so aiming with it still works when zoomed out.

Alternatives considered: a fixed map view per question (takes away panning, which people use to explore), a minimum
zoom before any tap counts (punishes big seas that are easy to hit from far out), and partial credit by distance (hard
to explain, and still rewards rough guesses). The rules above only bite when a tap is genuinely ambiguous.
