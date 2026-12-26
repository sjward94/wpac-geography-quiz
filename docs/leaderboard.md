# Unit leaderboard

A weekly leaderboard for the daily challenge. Scores are kept in a free Supabase project (`wpac-quiz-leaderboard`, US West). The app talks to it directly; there is no other server.

```mermaid
sequenceDiagram
  participant P as Phone (app)
  participant R as Supabase REST (/rest/v1/rpc)
  participant F as SQL functions
  participant T as Table leaderboard_scores
  P->>R: post_daily_score(day, nickname, score, total, marks, device)
  R->>F: run as owner (security definer)
  F->>F: check day, nickname, score (points, 100-500 total), marks, device, daily cap
  F->>T: insert (one per phone and one per nickname per day)
  P->>R: weekly_leaderboard()
  R->>F: run
  F->>T: sum scores for this ISO week
  F-->>P: top 50 nicknames, best first
```

## What is stored
Each row holds the time, the day, the ISO week, the nickname, the score, the total, the 🟩🟨🟥 squares, and a random device id. The device id is made on the phone and isn't linked to the person; it only stops a phone posting twice a day. No names, emails or accounts are stored.

## Security model
- The publishable key (`sb_publishable_…`) in `app/js/leaderboard/config.js` is meant to be public.
- The table has row level security on and **no policies**, and `anon` has no table rights. So the key can't read, change or delete rows directly.
- The key can only run two functions: `post_daily_score` (checks every field, then inserts) and `weekly_leaderboard` (returns totals only, never device ids).
- Supabase's security advisor flags these two functions as "callable without signing in" (WARN) and the table as "RLS enabled, no policy" (INFO). Both are on purpose.

## Rules
- Only the **first try** of a daily challenge can be posted, once per phone per day. The app keeps that rule, and the database checks it again (unique day + device).
- The first try is saved after every answer and hint (`DailyStore.saveAttempt`), so leaving part way carries on at the next question instead of starting over. The last answer settles the score, even if the results screen is never opened.
- **One score per nickname per day** (unique day + nickname, ignoring case; v1.59.0). The first one posted counts; a second phone gets a message to use another nickname if it's a different person.
- Today's or yesterday's score can be posted, so a daily played with no signal or finished after midnight isn't lost. The menu's leaderboard line says when yesterday's is waiting, for people who have posted before. On a Monday, Sunday's score goes to last week's board, and the app says so. The database accepts two days back to one day ahead in UTC, which covers "yesterday" in every time zone.
- Daily scores are points (10 per difficulty level, half after a hint; see [scoring.md](scoring.md)), out of the day's total. Everyone gets the same 10 places, so totals match. Points for the week are the sum of the daily scores, Monday to Sunday (ISO weeks). Ties go to whoever played fewer days. The board shows the player's own current week: the app works out the ISO week from the phone's local date and asks for it by name (`weekly_leaderboard(p_week)`). The server's default week is the UTC one, which would turn over on Sunday afternoon or evening in the US and hide that Sunday's scores, so the app never relies on it.
- Nicknames are 2 to 20 letters, numbers, spaces, dots, underscores or apostrophes, starting with a letter or number. Nicknames that differ only in case count as one.
- At most 500 posts a day, to cap abuse.
- Anyone with the app could still post a fake score, as with any open leaderboard. Delete it in the Supabase dashboard: **Table Editor → leaderboard_scores**, select the row, **Delete**. The board updates right away.

## Upkeep
- Free projects pause after about a week of little use. A GitHub Action (`.github/workflows/keep-awake.yml`) reads the board once a day to prevent that. It runs `scripts/ping-leaderboard.mjs` and fails if there's no answer, so GitHub emails the owner. GitHub turns off schedules in public repositories after 60 days without a commit; turn it back on under **Actions → Keep the leaderboard awake**. If the project does pause, open the project in the Supabase dashboard and click **Restore**; the app shows "Couldn't reach the leaderboard" meanwhile.
- The schema is in [`supabase/leaderboard.sql`](../supabase/leaderboard.sql), with points scoring from [`supabase/scoring_points.sql`](../supabase/scoring_points.sql) and the one-score-per-nickname rule from [`supabase/one_score_per_day.sql`](../supabase/one_score_per_day.sql). To rebuild in a new project, run it in the SQL editor, then put the new URL and publishable key in `config.js` and release.

## Rank & medal standings
The same screen has a **Ranks & medals** tab, an opt-in board of ranks and medal counts. See [standings.md](standings.md).

## App parts
- `leaderboard/LeaderboardClient.js`: POSTs JSON to `/rest/v1/rpc/<function>` with the `apikey` header, with a 10-second timeout.
- `ui/LeaderboardView.js`: the weekly board as one card per player (`boardList`: place, nickname over days played, points on the right; your card is outlined), the post form, and the "See this week's standings" button shown after posting and on later daily results.
- `MenuView.boardStrip`: the 🏅 strip under the daily challenge, the main way in. It shows your rank this week (`App.weeklyStanding`, cached for a minute).
- `App.postDaily`: posts the unposted first try (today's, else yesterday's) and marks it posted in `DailyStore`.
- The CSP `connect-src` allows `https://*.supabase.co`.
