# Architecture

The app is a static site with no backend. Modules are small and talk through plain interfaces so that everything except `MapView` can be tested without a browser map.

```mermaid
flowchart LR
  main[main.js] --> Repo[LocationRepository]
  main --> MapView
  main --> App
  App --> MenuView & QuizView & ResultsView & StudyView & SettingsView
  App --> Gen[QuestionGenerator]
  App --> Store[ScoreStore]
  App --> RC[RoundController]
  RC --> Session[QuizSession]
  RC --> MapView
  RC --> QuizView
  MapView --> Leaflet[(Leaflet)]
  Repo --> data[(basemap.geojson + locations.geojson)]
  Store --> LS[(localStorage)]
```

## Components
| Module | Job |
|---|---|
| `data/LocationRepository` | Loads and validates the question bank, fills country shapes from the basemap (by `iso_a3`, then `id`), answers lookups. Invalid items are skipped with a console warning rather than breaking the app. |
| `quiz/QuestionGenerator` | Picks targets and builds multiple-choice options. Distractors come from the same subcategory, then category, picked at random from the 6 nearest of that type (by label point or shape centre). Takes an injectable RNG for repeatable tests. |
| `quiz/QuizSession` | Pure state for one round: answers, points, skips, time limit. Takes an injectable clock. |
| `quiz/scoring` | The 5 difficulty levels, points (10 per level, times the mode's weight) and half points after a hint. See [scoring.md](scoring.md). |
| `quiz/modeRules` | Per mode: points weight (Name it ×1, Find it ×1.5, Type it ×2). |
| `quiz/learningPath` | The learning path (v1.35.0): each mode's ladder, unlocks, misses, mastered, migration from the old shared ladder, and what each mode's Smart review serves. See [ranks-and-mastery.md](ranks-and-mastery.md#mastered). |
| `ui/pathPips`, `ui/PathHelpView` | A place's path as dots and the answer-screen step line; the one-screen "How the learning path works". |
| `geo/distance` | Ground distance (km) from a tap to a shape, and a shape's size, for partial credit on close taps. |
| `quiz/tapJudge` | Decides what a map tap answers: nearest place wins, vague taps ask for a zoom. See [scoring.md](scoring.md). |
| `quiz/RoundController` | Connects a session to the map and quiz panel: draws shapes, colors right and wrong answers, advances, ends on time-out. |
| `quiz/learningPath` | The modes in learning order and what each mode's Smart review serves (steps, new places, due-only), plus per-mode `weakness`. See [smart-review.md](smart-review.md). |
| `quiz/smartPick` | Orders places for Smart review: due for review (with a mode: missed most in that mode first, then weakest, most overdue), then never-seen (easiest first), then those due soonest. The chosen set is shuffled. The Custom round's "Smart order" uses this on its whole pool. |
| `quiz/reviewQueue` | The Smart review preset (`dueOnly`): `reviewQueue` keeps only the places the chosen mode serves now (due, or never seen where the mode takes new places); `App.start` shows `ui/CaughtUpView` when none are left. `caughtUpPlan` finds another mode with places ready (`suggestMode`), the next Level with places to learn, whether every place has been seen, and (`nextBatches`) when the next place and a full round of 10 come due. |
| `quiz/daily` | Daily challenge: `dailyPick` seeds a shuffle from the local date (FNV-1a hash into Mulberry32), over places sorted by id, so every device gets the same 10 in the same order (4 Basic, 4 Intermediate, 2 Advanced). `dailyModes` asks them as 4 Name it, 3 Find it, 3 Type it (each question carries its `mode`; `RoundController.qMode` switches per question), and `dailySeed` also seeds the Name it options, so everyone gets the same choices. Also builds the share text (stored as colored squares for the leaderboard, shown as ✓ ~ ✗). No backend: everyone needs the same question-bank version. |
| `quiz/answerMatch` | Type-the-name checking: normalizes case, accents, punctuation and a leading "the"; accepts the name, other names, bracketed parts and the exact ICAO code; forgives 1 typo in names of 5–9 letters and 2 in longer ones. `similarity` grades the spelling 0-1 for `scoring.spellingPoints` (sliding Type it points); key words outweigh generic ones (`GENERIC_WORDS`), and `buildNameIndex` refuses another place's name. |
| `quiz/progressReport` | Pure summaries of `ProgressStore` for the Progress screen: seen and mastered per category, and the places missed most: by share of answers missed, with places under `MIN_ANSWERS` (4) answers split out as `early`. |
| `geo/inView` | "This map view" drill: points must be on screen; areas need a quarter of their bounding box on screen. `App` stores the view in the round config (`region: 'view'`, `view`) so the round and New round keep the same area. |
| `map/MapView` | The only Leaflet code. Draws depth shading, the unlabeled basemap and quiz shapes, and turns map taps into ranked hits. After a wrong Name it pick, `addLabel` and `fitAll` show the pick beside the answer. |
| `map/LongPress` + `map/Magnifier` | Touch-and-hold (350 ms, under 10 px of movement, one finger) opens a round loupe 2 zoom levels deeper, above the finger. It's a second, non-interactive Leaflet map with the same basemap, depth shading and quiz shapes in their current colours. Lifting picks what's under the cross using the normal hit test. The map can't pan while aiming, and the browser's follow-up click is ignored. Mouse and pen are unaffected. |
| `geo/hitTest` | Pure pixel-space hit testing: `measureHits` ranks every shape within reach of a tap (inside an area = 0 px; dots by distance from their centre; smaller areas win ties). `MapView` sets the reach: 28 px, capped at 40 km on the ground. |
| `storage/ListsStore` | The player's named lists of place ids in localStorage (migrates the v1.3 single list). Each list is a menu pseudo-category `list:<id>`; `App.poolFor` merges the chosen lists' places, and `App.contextFor` draws and picks distractors from every place in the targets' categories. Ids come from a stored counter so a deleted list's id (and best score) is never reused. |
| `storage/ProgressStore` | Per-place learning history on the device: `seen`, `right`, per-mode answer counts (`m`) and a ladder per mode (`k`, rules in `quiz/learningPath`). `record` applies an answer; `gotIt` clears Study or Cards. Records from before v1.35.0 (one Leitner `box`) are converted on load. `RoundController.onAnswer` feeds it every answer, in every round type. Also keeps the local days with practice for the streak (a streak stays alive until the end of today). |
| `pwa/OfflineStatus` | "Ready offline" badge: ready when a service worker controls the page and the essential files are in the cache. The worker only takes control once **every** file has downloaded (`sw.js` install tries each file 3 times, then fails as a whole). Re-checks every 4 s for 2 minutes, then says it isn't saved yet; `UpdateManager` tries the download again when the app comes back to the front. |
| `storage/StoredJson` | One JSON value in localStorage that several open tabs may share. Stores keep their data in memory, so each checks `changed()` and reloads before every change; otherwise an older tab's save would wipe a newer one's. `App.refreshStores` does the same whenever the menu opens. Blocked storage never counts as changed. |
| `App.onReturn`, `App.sendWaiting` | When the app comes back to the front: redraws the menu if it's showing (unless a form is open and the day is the same), and sends waiting session results and standings changes. |
| `storage/DailyStore` | First daily-challenge result per local day (score, total, marks); replays don't overwrite it. Keeps 60 days. Also holds the first try in progress, so leaving part way resumes it (`QuizSession.snapshot` and `resume`). |
| `storage/Settings` | Per-device preferences: larger text, theme (Auto follows the system light/dark setting via `prefers-color-scheme`; Light/Dark set `data-theme` on `<html>`), sound, quick-start mode, panel size. Colours are CSS variables, so a theme only swaps variables; the map keeps its sea colours. |
| `storage/ScoreStore` | Best score (points) per mode and category set. Retries, Missed most and Smart reviews shorter than asked for and "This map view" rounds don't count (`App.countsForBest`). Tolerates blocked storage (private browsing). |
| `ui/ProgressView` | Progress screen: a rank card (tap for `RanksView`), streak, % mastered, places seen, the learning-path bar, the places missed most by miss rate with "Practice these" (barely answered ones in a "Too soon to tell" fold), a bar per category started (others under a "Not started yet" fold), then medals: earned families plus the 3 closest to earning (`medalHighlights`), with every family under an "All medals" fold. Reset places opens `ResetPlacesView`, which also holds "Reset everything" (with confirmation) since v1.51.0, away from everyday buttons. |
| `ui/ResetPlacesView` | Reset places screen: tick started places (old-rule mastered ones tagged) and send them back to a chosen learning-path level, never up. See [ranks-and-mastery.md](ranks-and-mastery.md#resetting-places-v1450). |
| `ui/Effects` | Short Web Audio tones and vibration (where supported) for right and wrong answers; skips and give-ups are silent. Switched off in Settings & help (`Settings.effects`). |
| `ui/placeDetails` | Category, other names, ICAO code, fact and (for straits) "Why it matters" for a place. Shared by Study mode and the quiz, which shows it after every answer (right, wrong or gave up). |
| `ui/PanelSplitter` | The bar between map and panel on phones. Drag to resize (map 25–80% of the screen), tap to step through 35/58/72%, or use arrow keys. Sets the `--map-share` CSS variable on `.layout`, saves it in `Settings`, and redraws the map. Hidden on wide screens, where the panel sits beside the map. |
| `ui/HomeButton` | The "Menu" button in the row above the panel (`#panel-top`, beside the resize handle on phones; a slim bar at the top of the side panel on wide screens). A `MutationObserver` on `#panel` shows it on every screen except those whose top-level element carries `data-no-home` (the menu and first-run tips), so views need no wiring. Tapping it calls `App.showMenu()` (it also ends a round). Since v1.51.0 no screen has a second Menu, Done or Quit button of its own; Back buttons remain where they go somewhere other than the menu (Ranks, Learning path, Reset places) and moves focus to the panel. |
| `App.roundTitle` | The round's name on the status line ("Daily · Name it · 1/10"): Daily, Group session, the preset (Quick 10, Smart review, Continue, Start here, Missed most, Retry missed) or Custom round; blitz and transit pass their own and hide the mode. `RoundController.label()` adds the question's mode. |
| `ui/MapScreen` | Hides the map on phones while the panel shows a screen that doesn't use it, so the menu, progress, results, settings and the rest get the whole height. Same pattern as `HomeButton`: a `MutationObserver` on `#panel` looks for a top-level element with `data-map` (QuizView, StudyView, CardsView, OnboardingView, AreaPickView). Without one it adds `.no-map` to `.layout` and makes `#map` inert. The CSS keeps the hidden map at its normal size (fixed, `visibility: hidden`), so Leaflet never re-measures and zooms set while hidden stay right. Wide screens (900 px+) and phones held sideways (landscape, 500 px tall or less) use the side-by-side layout and always keep the map; `WIDE_QUERY` must match the media queries in `styles.css`. |
| `ui/StudyDoneView` | The wrap-up at the end of Start here (smart Study): how many places were studied and one button into Cards on those same places (`App.cardsNext`, due-only Cards). |
| `storage/ProgressBackup` + `ui/BackupView` | Back up or move progress as a pasted code. See [progress-backup.md](progress-backup.md). |
| `ui/InstallTip` + `pwa/InstallPrompt` | A one-time "Keep it on your home screen" tip, added above the buttons of the first results screen or Start here wrap-up. `InstallPrompt` (created in `main.js` before data loads) keeps the browser's `beforeinstallprompt` offer so the tip can show an Install button on Android/Chrome; iPhone gets the Share, then Add to Home Screen steps. Never shown when running installed (`display-mode: standalone`); `Settings.installTipSeen` remembers it was shown. |
| `ui/AreaPickView` | "This map view" rounds (and Area: An area I pick on the map): shows the map with a Start button, so the user zooms to an area first. `App.start` routes here when `region` is `view` and no `view` is set yet; Start passes `mapView.viewBounds()`. |
| `modes/BlitzMode` | 60-second blitz: Name it questions from everything, auto-advancing (`RoundController.autoAdvanceMs`), no hints. Best kept in `storage/BlitzStore`. |
| `modes/TransitMode` + `quiz/transit` | Transit challenge: routes in `app/data/routes.json` (question-bank ids, in order, with `accept` stand-ins). Each step is a map-click question with its own `prompt` (never names the answer) and `marks` (route so far in green). Best per route in `storage/RouteStore`. |
| `modes/CardsMode` + `ui/CardsView` | Flashcards: map side, flip for the name with Again / Got it! right under it (facts folded below, so the buttons stay in view on phones), which feed `ProgressStore`; an Again card returns once at the end. |
| `ui/RanksView` | Ranks & mastery screen: the mastery rules (`MASTERY_RULES`) and the full ladder with your rank marked. Opened from the Progress rank card and from Settings & help. See [ranks-and-mastery.md](ranks-and-mastery.md). |
| `quiz/medals` | Medal rules: 28 families x bronze/silver/gold (incl. lifetime points) over the `buildStats` snapshot (`earnedMedalIds`, `medalRows` for display, `migrateBadges` for pre-1.27 badges). See [ranks-and-mastery.md](ranks-and-mastery.md). |
| `ui/insignia` + `ui/medalArt` | SVG rank collar insignia and original medal artwork, built with `dom.svg` (no image files, works offline). |
| `quiz/stepReport` | `StepTracker`: per-round box before/after for each place (fed by `App.recordAnswer`), summed by topic for the results screen's Mastery steps. |
| `storage/PointsStore` + `quiz/lifetimePoints` | Lifetime points for the points medals: added per answer in scored rounds (`App.runRound`), seeded once from past right answers. See [ranks-and-mastery.md](ranks-and-mastery.md#lifetime-points). |
| `quiz/achievements` + `storage/BadgeStore` | Ranks (20 Navy ranks by one mastery score: journey points per place weighted by Level; Fleet Admiral = every place mastered) and medals, as pure rules over a stats snapshot (`buildStats`). `BadgeStore` keeps medals once earned (saved with `medals: 1`; old badge ids are converted) and the rank now (saved with `ladder: 4`; older saves are re-ranked once, quietly), so results can announce a promotion or a lost rank. |
| `sessions/*`, `modes/SessionMode`, `ui/Session*View`, `ui/AdminView` | Group quiz sessions with join codes and live weak-area results. See [group-sessions.md](group-sessions.md). |
| `modes/QuizBuilder`, `sessions/quizPlan`, `sessions/quizLink`, `storage/QuizStore` | Leaders' own quizzes: deal, edit, save, share. See [session-quizzes.md](session-quizzes.md). |
| `leaderboard/*` + `ui/LeaderboardView` | Optional weekly unit leaderboard over Supabase RPC functions; hidden while the URL and key in `leaderboard/config.js` are empty. See [leaderboard.md](leaderboard.md). |
| `leaderboard/Standings*` + `ui/StandingsView` | Opt-in rank & medal standings (the leaderboard's Ranks & medals tab), synced after each round. See [standings.md](standings.md). |
| `ui/*` | DOM views. All text goes through `textContent`, never `innerHTML`. |

## Round sequence (map-click)
```mermaid
sequenceDiagram
  participant U as User
  participant M as MapView
  participant R as RoundController
  participant S as QuizSession
  participant Q as QuizView
  R->>M: showLocations(pool, onSelect)
  R->>Q: renderQuestion("Tap: Luzon Strait")
  U->>M: tap shape
  M->>R: onSelect(id)
  R->>S: answer(id)
  R->>M: setState(wrong/correct), focus(correct)
  R->>Q: showResult
  U->>Q: Next
  Q->>R: next()
```

## Tapping and overlaps
Shapes are not clickable on their own. A tap on the map is projected to pixels and `measureHits` returns every shape within reach, best first. Reach is 28 px (easy for fingers on small straits and bases) but never more than 40 km on the ground, so zooming out doesn't widen it.

- **Quiz:** `tapJudge.judgeTap` decides. A tap inside the target area counts (a strait inside the target sea still counts as the sea). Otherwise the target must be the nearest place; if two places are about equally near, the player is asked to zoom in and the tap isn't scored. Details in [scoring.md](scoring.md).
- **Study:** the top hit is shown, and other shapes under the same tap are listed as "Also here" buttons.
- **Study search** (`quiz/placeSearch.searchPlaces`): ranks exact, starts-with, word-start, contains, then typo matches over names, aliases and ICAO codes (same `normalize` as Type it). It searches every place, and `App.studyFind` adds a hit outside the current set before focusing it. No hits shows a feedback link pre-filled as a Feature request with the typed name.

## Menu, filters and accessibility
- The menu has four groups, most used first: **Today** (daily challenge, plus a leaderboard strip with your weekly rank from `App.weeklyStanding`, cached 60 s), **Practice** (mode switch, Level switch 1-5 stored in `Settings.level` (default 3 Proficient) that sets `maxDifficulty` for every preset and the Custom round's default, `MenuView.PRESETS` for one-tap rounds, "Custom round" for topics, area, length and timer, reusing the Mode and Level switches), a "New here? Start here" card until the first answer (`App.startHere`: 5 easiest Name it questions), **Challenges** (blitz, transit), **Group training** (Join / Run a session; a "Session open" strip tops Today when a joined group has one running), then equal **tiles** for Progress, My lists and Settings & help. Small settings buttons no longer sit on the menu.
- `ui/SettingsView` holds theme, text size and sound as `segmented()` switches (`ui/segmented.js`, also used for the quick-start mode), plus How to use, Share & install, What's new and feedback.
- `LocationRepository.filter` narrows by `difficulty` (1-5 from the question bank) and `region`. Places in a user's lists are never filtered out.
- Best scores are keyed by `scoreKey(config)`: categories plus level and area, so an easier round can't overwrite a harder best.
- Bases, capitals and ports are drawn as `divIcon` markers (`markerKind`): a CSS shape per base operator (`.base-marker.op-*`), a star for capitals and a dark dot for ports (`.place-marker.*`), plus state classes, so colour is not the only cue.
- `storage/Settings` holds the larger-text setting (`html.large-text`) and the first-run tips flag.

## Visual design
- **Type scale:** every text size is one of five CSS variables (`--fs-xs` 0.75, `--fs-sm` 0.875, `--fs-md` 1, `--fs-lg` 1.15, `--fs-xl` 1.3 rem), or one of three display sizes for the narrower display font (`--fd-sm` 1.25, `--fd-md` 1.5, `--fd-lg` 1.75 rem), set on `:root` in `styles.css`. Use these rather than new sizes. The join code is the one exception.
- **Display font:** Barlow Condensed 600/700 (`--display`, SIL OFL, `app/fonts/`, cached by the service worker) for screen titles, questions, card names, the menu header and the score ring. Body text stays the system font.
- **Cards:** menu cards, settings rows, answer choices and the rank card are filled (`--card`) with a soft shadow (`--shadow`) and no outline. A colored strip on the left edge marks Today (gold), Continue (blue) and Start here (green). Borders are transparent, so right/wrong answers can still color them.
- **Menu header:** `MenuView.hero` shows the compass, the name and, once you've started, rank, streak and places seen (`App.heroStats`, read-only so medals are still announced where they're earned).
- **Score ring:** points rounds open their results on `.scorecard`: a conic-gradient ring with the percentage beside the points (`ResultsView.headline`). Blitz, transit and cards keep their own headings.
- **Headings:** `h2` is the screen title; every `h3` is a section label in small grey capitals (the menu's TODAY / PRACTICE style). Card headings that need normal text (the install tip) override it locally.
- **Gold on the menu means Today:** only the daily challenge and leaderboard strip use `--gold`. Challenges and group training cards are neutral. Elsewhere gold marks hints, close answers, ranks and medals.
- **Round bar:** QuizView's Hint / Give up / Next row (`.round-bar`) is `position: sticky` at the bottom of the panel, so it stays in the same place even when the place notes after an answer are long.
- **Icons:** `ui/icons.js` draws the menu tile icons (line art in `currentColor`, `aria-hidden`) and the compass mark beside the app title (same drawing as `icons/icon.svg`). No icon font, no emoji.

## Hints and giving up
One hint per question. Map-click zooms toward the target's general area (offset so it is not dead centre). Multiple choice removes two wrong options. A right answer after a hint earns half points; the results screen shows how many hints were used. "Give up" reveals the answer and counts as missed, so it appears in "Retry missed". Skip (moves on without showing the answer) appears only when a clock runs: timed rounds and the blitz (`canSkip` in `QuizView.renderQuestion`).

## Design decisions
- **Depth shading.** Natural Earth 1:10m bathymetry (public domain), 8 bands from 200 m to 10,000 m, drawn on a canvas under the land. No labels. Built by `scripts/build-bathymetry.mjs`; about 470 KB gzipped.
- **Map extent.** Land and depth data cover 60°E to 120°W (written as 240°E) and 45°S to 75°N, from India to Hawaii and Alaska. Shapes west of the date line are shifted by +360° so the Pacific is one continuous map.
- **No tiles, no labels.** A labeled basemap would give away answers, and third-party tiles would add tracking and need network. The basemap is a 170 KB GeoJSON.
- **No build step.** Native ES modules keep hosting trivial (any static host) and the code easy for others in the unit to edit.
- **Offline first.** `sw.js` caches the app and data and serves cache-first. The deploy stamps a new cache name each time; new files must be listed in `ASSETS` (a test checks the scripts).
- **Security.** A strict Content-Security-Policy allows only same-origin scripts, styles and data.
