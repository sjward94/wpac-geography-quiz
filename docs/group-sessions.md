# Group sessions

A training leader runs a timed quiz for a group, everyone takes it on their own phone, and the leader sees the results and weak areas live for the debrief.

```mermaid
sequenceDiagram
  participant L as Leader's phone
  participant DB as Supabase functions
  participant M as Member's phone
  L->>DB: create_session(title, leader, group, mode, minutes, level 1-5, question ids, points per question, modes if mixed)
  DB-->>L: join code (e.g. KX7PM) + private leader token
  Note over L: Shows code, link (#join=KX7PM), Share/Copy
  M->>DB: open_sessions(groups joined before)  [menu banner]
  M->>DB: get_session(code)
  M->>M: same questions in the same order, timer
  M->>DB: submit_session_result(code, name, device, answers)
  DB-->>M: points (worked out on the server: full if right, half if hinted) + group average
  loop every 5 s while the screen is open
    L->>DB: session_results(code, token)
    DB-->>L: everyone's answers
  end
  L->>L: weak areas: % right by category, places missed most
```

## Using it
- **Leader:** Menu → Group training → **Run a session**. Enter a title, your Rank/Rate and last name (only the app owner sees it), a group (e.g. Section 2), the questions (random ones, or a quiz you've put together: [Quizzes for group sessions](session-quizzes.md)) and a time limit. **Start session** shows a large join code, a QR code of the join link (tap it to enlarge it for a room) and a link to share. The QR is drawn on the phone (`ui/qrSvg.js`, vendored qrcode-generator), so it works offline.
- **Members:** Menu → **Join a session**, enter the code (or open the link), enter Rank/Rate and last name, tap **Start**. Results are sent when the round ends; with no signal they stay saved on the phone and send by themselves when the menu opens, the signal returns or the app comes back to the front. The server takes them until the leader closes the session, or for 12 hours; after that the app says they couldn't be sent.
- **Leaving part way:** the round carries on at the next question (**Carry on** on the join screen). The clock starts at the first Start and keeps running, so it can't be used to look answers up and begin again. If time ran out meanwhile, what was answered is sent on return. The wrong options are seeded from the join code, so everyone gets the same ones and leaving doesn't change them.
- **Session open banner:** a phone that has joined (or led) a group sees "👥 Session open" at the top of the menu while a session for that group is open (up to 3 hours after it starts).
- **Debrief:** the leader's screen shows finished count, average, % right by category (worst first), the 10 places missed most, and everyone's score and time. **Review these on the map** opens the missed places in Study mode for walking through on a projector.
- **Weak areas:** topics are listed worst first. Under 70% right is marked **Needs work** (gold bar, red under 50%); 70% and up is green (`topicLevel` in `ui/SessionHostView.js`).
- **Anonymous sessions:** sessions are Anonymous unless the leader turns it off at setup (v1.55.0; Stephen's choice), and members aren't asked for a name. The server stores every result as "Anonymous" whatever a phone sends, and the leader's screen shows only the totals and weak areas, with no roster. Other members never see anyone's score in any session, only their own score and the group average.
- **Close session** stops new results. Sessions also stop taking results 12 hours after they start.
- **Group progress:** with two or more sessions led for the same group, **Run a session** lists the group under Group progress. It shows each session's average with the change since the one before, and each repeated topic's % right in the first and latest session. It covers sessions led from this phone in the last 30 days, because results are deleted after that. Sessions at different levels or modes aren't a like-for-like comparison, so both are shown.
- **Recent sessions** you led are listed under Run a session, so you can reopen the results later on the same phone.

## Admin (app owner)
Open the app's address with `#admin` on the end (for example `https://sjward94.github.io/wpac-geography-quiz/#admin`), then enter the admin key. Once the key is saved on a phone, Settings & help → **Admin** opens it there; other phones never show the Admin row. The key is not in progress backups, so a new phone needs the `#admin` link once. It lists every session from the last 30 days with its leader, group, count and average; tap one for its full results.

The key is only stored in the database as a SHA-256 hash (`session_admins`). To replace it, run in the Supabase SQL editor:

```sql
delete from public.session_admins;
insert into public.session_admins (key_hash) values (encode(sha256(convert_to('NEW-KEY-HERE', 'UTF8')), 'hex'));
```

## Data and security
- **The leader's name is never sent to members.** Anyone who guesses a group name gets that group's open sessions and their codes from `open_sessions`, so that function and `get_session` return the fixed phrase "your leader" ([`supabase/hide_leader.sql`](../supabase/hide_leader.sql), and `session_modes.sql`, which replaces `get_session` again). They can still see the title and group, so keep names out of both. Only `admin_sessions` returns the leader's name.
- Schema: [`supabase/sessions.sql`](../supabase/sessions.sql), then [`supabase/sessions_anonymous.sql`](../supabase/sessions_anonymous.sql) (anonymous flag; the old 7-argument `create_session` stays callable for older app versions), then [`supabase/scoring_points.sql`](../supabase/scoring_points.sql) (levels 1-5 and points per question; older `create_session` versions still work and score 10 per question), then [`supabase/partial_credit.sql`](../supabase/partial_credit.sql) (half points for close map taps), [`supabase/typed_spelling.sql`](../supabase/typed_spelling.sql), [`supabase/hide_leader.sql`](../supabase/hide_leader.sql) and [`supabase/session_modes.sql`](../supabase/session_modes.sql) (a type per question). Same model as the [leaderboard](leaderboard.md): tables have RLS on with no policies and no grants; the publishable key can only call the checked functions.
- Stored per result: the name typed (Rank/Rate Lastname, or "Anonymous"), a random device id, which places were right or wrong (and hinted), the score and the time. No accounts, emails or phone details.
- Leader tokens are random 64-character strings returned once at creation; only their hash is stored. They live on the leader's phone (`SessionStore`), so results can only be opened from that phone or with the admin key.
- The server checks every answer is one of the session's questions, once each, and counts the score itself. One result per phone per session; 300 results per session; 200 new sessions per hour overall.
- Names must start with a letter or number (letters, numbers, space . ' / -), which blocks spreadsheet formulas if results are ever exported.
- Sessions and their results are deleted 30 days after they start (each new session clears older ones; no scheduled job).

## Code
| Part | Job |
|---|---|
| `supabase/SupabaseRpc` | Shared REST call with timeout; never throws. Also used by the leaderboard. |
| `sessions/SessionClient` | One method per database function, plus plain-English error text. |
| `sessions/SessionStore` | This phone's name, groups, led sessions and tokens, results sent, results waiting to be sent, rounds left part way, admin key. |
| `sessions/SessionOutbox` | Saves each finished result first, sends it, and keeps it until the server answers. Never sends the same result twice at once. |
| `sessions/sessionReport` | Turns answers into the server format; `weakAreas` for the leader. |
| `sessions/groupProgress`, `ui/GroupProgressView` | Compares a group's sessions over time, from the existing results calls (no database change). |
| `modes/QuizBuilder`, `sessions/quizPlan` | The session's questions: see [Quizzes for group sessions](session-quizzes.md). |
| `modes/SessionMode` | Ties the views to the App: create, host, join, run the round, send results, admin. |
| `ui/SessionSetupView`, `SessionHostView`, `SessionJoinView`, `AdminView` | The four screens. The host view polls every 5 s and stops when you leave it or the session closes. |
