# Back up or move progress

Progress is saved only in the browser's storage on each device. **Settings & help → Back up or move progress** copies it as one code, and restores it from a pasted code.

```mermaid
flowchart LR
  A[Old phone, or Safari] -->|Copy code| B[Notes, message or clipboard]
  B -->|Paste and Restore| C[New phone, or home screen app]
  C --> D[App reloads on the restored progress]
```

## Why it exists
- On iPhone, the home screen app and Safari keep separate storage. Progress made in Safari doesn't carry over by itself.
- Safari can clear a site's data after 7 days of browser use without a visit. Home screen apps are exempt.
- So iPhone browser users see "First, add it to your home screen" before the welcome cards (`ui/OnboardingView`), and the tip after the first round explains how to bring progress along.

## What a code holds

| In the code | Stays on the device |
|---|---|
| Learning progress, active days, medals, lifetime points | Group session details: real name, leader tokens, admin key |
| Daily results, best scores, routes, lists, saved session quizzes | Leaderboard device id |
| Leaderboard nickname, sharing choice, level | Display settings and tips already seen |

The lists are `BACKED_UP` and `DEVICE_ONLY` in `storage/ProgressBackup.js`. A test fails if the app saves a key that is in neither, so new stores need a decision.

## Rules
- Restoring **replaces** the progress on the device, after a confirm. It doesn't merge.
- A code that was cut short is refused. Extra text and line breaks around it are fine.
- If the backup doesn't fit in storage, the old progress is put back.
- The code isn't encrypted. It holds quiz results and a nickname, no real name.
- Sessions you led can't be reopened from the new device (the admin key still can).

## Format
`WPG1.z.<base64url of gzipped JSON>`, or `WPG1.j.<base64url of JSON>` where the browser has no `CompressionStream`. The JSON is `{ "at": ISO time, "data": { storage key: string } }`.
