# Unit leaderboard

A weekly leaderboard for the daily challenge. Scores are kept in a Google Sheet the unit owns, written by a small Google Apps Script web app. There is no other server.

```mermaid
sequenceDiagram
  participant P as Phone (app)
  participant S as Apps Script web app
  participant G as Google Sheet "Scores"
  P->>S: POST {day, nickname, score, total, marks, device}
  S->>S: check nickname, day, score; one per phone per day
  S->>G: append row
  P->>S: GET (this week)
  S->>G: read rows
  S-->>P: totals per nickname, best first
```

## What is stored
Each row holds the time, the day, the ISO week, the nickname, the score, the total, the 🟩🟨🟥 squares, and a random device id. The device id is made on the phone and isn't linked to the person; it only stops a phone posting twice a day. No names, emails or accounts are stored.

## Rules
- Only the **first try** of today's daily challenge can be posted, once per phone per day. The app keeps that rule, and the script checks it again.
- Points for the week are the sum of the daily scores, Monday to Sunday (ISO weeks, by the phone's date). Ties go to whoever played fewer days.
- Nicknames are 2 to 20 letters, numbers, spaces, dots, underscores or apostrophes. They must start with a letter or number, which also blocks spreadsheet formulas.
- Anyone with the app could post a fake score, as with any open leaderboard. The sheet owner can delete rows, and the change shows on the board right away.

## Setup (sheet owner, about 5 minutes)
1. Create a new Google Sheet, e.g. "WPAC quiz leaderboard".
2. **Extensions → Apps Script**. Delete the sample code, paste in [`leaderboard/Code.gs`](../leaderboard/Code.gs), and save.
3. **Deploy → New deployment → Select type: Web app**.
   - Execute as: **Me**
   - Who has access: **Anyone**
4. Click **Deploy** and authorise it. Google warns that the app isn't verified; choose Advanced → Go to project, because it is your own script.
5. Copy the **Web app URL** (it starts with `https://script.google.com/macros/s/` and ends with `/exec`).
6. Put the URL in `app/js/leaderboard/config.js` (`LEADERBOARD_URL`) and release. The 🏅 Leaderboard button and the "Post today's score" box then appear.

When `Code.gs` changes, update it in the editor, then use **Deploy → Manage deployments → Edit → Version: New version** so the URL stays the same.

## App parts
- `leaderboard/LeaderboardClient.js`: sends POST as `text/plain`, so the browser doesn't send a CORS preflight, which Apps Script can't answer. It follows Google's redirect and has a 10-second timeout.
- `ui/LeaderboardView.js`: the weekly table (your nickname is highlighted) and the post form.
- `App.postDaily`: posts today's unposted first try and marks it posted in `DailyStore`.
- The CSP `connect-src` allows `script.google.com` and `script.googleusercontent.com`.
