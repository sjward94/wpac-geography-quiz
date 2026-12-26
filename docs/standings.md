# Rank & medal standings

A unit-wide board of who holds which rank and how many medals, next to the weekly
leaderboard. It's opt-in: nobody appears until they tap **Share my rank & medals**.
It uses the same Supabase project and nickname as the [weekly leaderboard](leaderboard.md).
Ranks and medals are explained in [ranks-and-mastery.md](ranks-and-mastery.md).

## Where it is
- **Unit leaderboard → Ranks & medals** tab (the weekly board stays on **This week**).
- **Ranks & mastery** screen → **🏅 Unit standings** strip.

## Flow

```mermaid
sequenceDiagram
  participant U as Player
  participant A as App (StandingsSync)
  participant F as share_standing()
  participant T as standings + standings_events
  U->>A: Share my rank & medals (nickname)
  A->>F: device, nickname, mastered, journey, journey_max, total, gold, silver, bronze
  F->>F: check fields, work out rank from the mastery score, daily speed checks
  F->>T: upsert row; add joined / promotion / gold event
  Note over A: After each round, if opted in and anything changed
  A->>F: same call again
  A->>T: standings_board() and standings_feed() (no device ids)
```

## What is shown and stored
- Board: nickname, rank (with insignia), mastery %, and gold / silver / bronze medal counts. Sorted by rank, then mastery score, then places mastered, then gold, silver, bronze.
- **Recent** strip: promotions, new gold medals and new joiners from the last 14 days.
- Stored per phone: random device id, nickname, mastered, journey points and the most possible, total, rank, medal counts, times. No names, emails or accounts.
- A player on two phones under one nickname shows once, at their best.

## Rules (server-side, in `supabase/standings.sql` + `supabase/standings_medal_cap.sql` + `supabase/rank_score.sql` + `supabase/rank_ladder_gates.sql`)
- The **server works out the rank** from the mastery score (`journey / journey_max`) with the same thresholds as `RANKS` in `quiz/achievements.js` capped by the Level gate the app sends, `level_gate` 0-5 (latest ladder and caps in `rank_ladder_gates.sql`; gate 5 needs mastered = total; apps without a gate keep the last one, else 0; a test keeps the ladder, the gate caps and the 83 points per place in step). A phone can't just claim a rank. Rank goes down as well as up; only rises add a promotion to Recent.
- `journey_max` must be 83 to 415 points per place (Levels 1-5), and `journey` between mastered x 83 and `journey_max`.
- Apps from before v1.44.0 send no score (v1.43.0 sent path steps, older apps nothing): the server keeps the last score it had, or estimates it from places mastered at Level 3.
- `rank_score.sql` re-ranked every existing row once from that estimate (Stephen: apply to current ranks); each phone sends its real score after its next round (the sent fingerprint starts with a version, now `s3`, so every phone posts once after each such update). `rank_steps.sql` (v1.43.0, two tracks) is superseded but its columns stay.
- Medal counts must be 0 to 60 per tier (`standings_medal_cap()`, from `supabase/standings_medal_cap.sql`; was 25 before v1.32.0). There are 28 medal kinds, so 60 leaves room for more without another database change. The app also caps what it sends at `MEDAL_TIER_MAX`, and a test keeps the two in step.
- **Speed checks:** mastery can rise at most 25 percentage points per UTC day, and the mastery score at most 5 percentage points (a model of 40 answers a day rises under 0.5). A row's first post with a score isn't score-checked.
- A faster jump is refused (`too-fast`) and the app retries after later rounds, so it catches up the next day. The first share can be at any level, since people already had progress.
- Players idle for 60 days drop off the board and are deleted; events are kept 30 days. Clean-up runs whenever a new event is written (`supabase/standings_delete.sql`), so no cron job is needed.
- At most 1,000 players.
- This is a friendly board, not a secure one: someone who edits their phone's storage could still fake progress within the speed limit. To remove a fake entry: Supabase dashboard → **Table Editor → standings**, delete the row (its events go with it).

## Security model
Same as the weekly board: both tables have RLS on with **no policies** and no grants to `anon`. The publishable key can only call `share_standing`, `standings_board`, `standings_feed` and `remove_standing`.

## App parts
- `leaderboard/StandingsClient.js`: RPC calls.
- `leaderboard/StandingsSync.js`: opt-in flag and last-sent fingerprint in `Settings`; posts only when nickname, rank, mastered, total or medal counts change (the score alone doesn't trigger a post; it rides along). `App.showResults` calls `sync()` after each round (best effort).
- `leaderboard/standingsText.js`: feed lines, "3 h ago", mastery % (never shows 100% early).
- **Take me off** with no signal opts out on the phone at once; `StandingsSync.sync` asks the server again later until the entry is gone (`Settings.standingLeaving`).
- `ui/StandingsView.js`: join card or "You're on the board · Take me off", the board, then the Recent strip. Each player is one card (`LeaderboardView.boardList`, shared with the weekly board so both fit a phone): place, insignia, nickname over "rank · mastered %", and gold / silver / bronze counts.
- `ui/LeaderboardView.js`: the This week / Ranks & medals switch.

## Possible later
A monthly "most promotions" or "most medals earned" mini-board (Stephen: later).
