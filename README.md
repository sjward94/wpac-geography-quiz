# Western Pacific Geography Quiz

A small web app to practice **unclassified** geography of the Western and Northwestern Pacific: straits, seas, islands, island chains, countries, and publicly known naval bases. It runs on phones and computers, works offline after the first visit, and needs no accounts.

> Unofficial study aid. Not endorsed by the U.S. Navy or the Department of Defense. Built from public sources only.

> All content comes from public sources. Do not add anything from work systems or anything that is not already public.

## Features
- Resizable panel on phones: drag or tap the bar under the map to give the questions more room. The size is remembered.
- Group sessions for training: a leader starts a timed quiz with a join code, everyone takes it on their phone, and the leader sees live results and the group's weak areas, then reviews missed places on the map ([how it works](docs/group-sessions.md)).
- Custom session quizzes: draw random questions from topics, your lists and exact levels with a set number of each question type, then shuffle, replace or hand-pick any of them. Save them to reuse and share them as a link ([details](docs/session-quizzes.md)).
- Unit leaderboard for the daily challenge: weekly totals, nicknames only, stored in a free Supabase project ([setup](docs/leaderboard.md)).
- Opt-in rank & medal standings beside the weekly board: who holds which rank, mastery % and medal counts, plus recent promotions ([details](docs/standings.md)).
- Every Navy rank from Seaman Recruit (E-1) to Admiral (O-10), then Fleet Admiral for mastering every place, with collar insignia, and 84 medals (bronze, silver, gold for every topic, streaks, dailies, blitz, transit, lifetime points up to 1,000,000 and more; was 12 badges: all straits, 7-day streak, perfect daily...), on the Progress screen. Tap your rank for the full ladder and what "mastered" means ([docs/ranks-and-mastery.md](docs/ranks-and-mastery.md)).
- 60-second blitz with a personal best.
- Transit challenge: name the chokepoints in order along 10 real routes (e.g. Qingdao to the Philippine Sea).
- Flashcards: map first, flip for the name and facts.
- Memory tips for places that are easy to mix up.
- Magnifier: touch and hold the map for a zoomed loupe, then lift to pick. Handy for small islands and narrow straits.
- "Ready offline" badge on the menu once everything is saved for use with no signal.
- Light and dark themes: Auto follows your phone; change it in ⚙️ Settings & help.
- "Why it matters" notes on every strait (shipping, submarine transit, ASW), from public sources.
- Name it options come from nearby places of the same type, so you can't guess by region.
- Type the name mode: other names and ICAO codes count, small typos still count as right, points slide with how alike the spelling is, and the key words alone ("Kadena") are enough when no other place shares them ([scoring](docs/scoring.md#type-it-sliding-scale-v1390)).
- Drill one area: tap This map view (or pick Area: An area I pick on the map), zoom the map to the area, then tap Start.
- Sound and vibration on answers, with an on/off switch in ⚙️ Settings & help.
- Daily challenge: the same 10 places for everyone each day, asked as 4 Name it, 3 Find it and 3 Type it, with a score to share in a group chat (no server needed).
- Progress screen: day streak, % mastered per category and the places you miss the largest share of the time, with one tap to practice them. Places answered fewer than 4 times are listed apart under "Too soon to tell".
- Mode switch in learning order (Study / Cards / Name it / Find it / Type it), each with a badge for places ready or 🔒 and Level switch (1 Basic to 5 Expert, each includes the easier ones) above the quick-start buttons, both remembered per device.
- Every answer, right or wrong, shows the place's category, other names and a short fact.
- Smart review: a 10-question round at your chosen Level and mode with only the places that mode can help with now: due for review (the ones you miss most in that mode first, spaced out over days as you get them right) and, except in Type it, places you have never seen (easiest first). When nothing is left it says you are caught up, offers the next mode or Level with places ready and says when the next places will be ready. Progress stays on the device. See [docs/smart-review.md](docs/smart-review.md).
- First run: 3 short cards ending in **Start here** (5 easy places to study, ending with a wrap-up that leads into Cards); the menu keeps a "New here? Start here" card until the first answer. After that it leads with **Continue learning**, with modes, levels, presets and Custom round under **Pick your own practice**.
- Quick-start presets plus a Custom round that adds topics, area, length and timer to the Mode and Level switches.
- Memory aids for each place: how to say it, what the name means, a "did you know" fact and why it matters, shown with every answer and in Study ([details](docs/place-notes.md)).
- Colourblind-safe answer colours with dashed/solid/dotted outlines, screen-reader headings and labels, large tap targets ([details](docs/accessibility.md)).
- The answer's name is shown on the map after each question; first-run tips; larger-text option; bases use shape as well as colour.
- **Find it on the map**: tap the named place among the outlined shapes.
- **Name the highlighted place**: multiple choice with plausible options from the same category.
- **Study**: tap any shape to see its name, other names, and a short fact. Search by name, other name or ICAO code (small typos are fine); if a place isn't in the app, a pre-filled "Request it be added" feedback link appears.
- Points weighted by difficulty: 10 per level (Basic 10 up to Expert 50), half points after a hint or for a map tap close to the right place. See [docs/scoring.md](docs/scoring.md).
- Learning path (v1.35.0): every place goes Study → Cards → Name it → Find it + Type it, with its own spaced steps in each mode; mastered = the 21-day step in both Find it and Type it. Path dots after every answer, Continue learning button, and a one-screen explainer ([mastery](docs/ranks-and-mastery.md#mastered), [smart review](docs/smart-review.md)). Points by mode: Name it ×1, Find it ×1.5, Type it ×2 ([scoring](docs/scoring.md#points-by-mode-v1310)).
- Keyboard on a computer: 1 to 4 pick an answer, H for a hint, Enter for next.
- Hint and "Give up" buttons on every question; Skip only in timed rounds and the blitz. The Menu button above the panel ends a round.
- **My lists**: save places to named lists (Study mode, after an answer, or all missed items) and study or quiz on one list or several. Rename and delete under My lists…. Saved on the device.
- Sea-floor depth shading (unlabeled) so trenches, ridges and shelves are visible.
- **Seabed features** category: trenches, basins, rises and seamount groups drawn as shapes traced from the same public depth contours (dashed sky-blue outline), ridges and seamount chains as lines.
- Taps snap to the nearest shape, so small straits and bases are easy to hit on a phone. Zoomed out, the snap shrinks and a vague tap asks you to zoom in, so tapping the general area doesn't score.
- Version and last-updated date on the menu; an Update banner and What's new notes when a new version is deployed.
- Share & install screen with a QR code and Add to Home Screen steps (in ⚙️ Settings & help).
- Menu in labelled groups: Today (daily challenge and your leaderboard rank), Practice, Challenges, then Progress, My lists and Settings & help tiles.
- Optional 2 or 5 minute timer, "retry missed" after each round, best score saved on the device.
- Back up or move progress with one code ([details](docs/progress-backup.md)).
- Installable to a phone home screen (PWA). In an iPhone browser, the first screen asks for this before anything else. A one-time tip after the first round offers it (Install button on Android, Share steps on iPhone).
- Works on phones held sideways: the map moves beside the questions.
- Link previews (Open Graph tags and `icons/share-card.jpg`) when the app's link is shared. No map tiles or trackers; everything is served from the site itself.

## Quick start
```bash
npm install          # dev tools only (tests, data scripts)
npm run serve        # http://localhost:8080
npm test             # unit + integration tests
npm run check:data   # validate app/data/locations.geojson
```
The site in `app/` is plain HTML, CSS and ES modules. There is no build step.

## Project structure
```
app/                     # the deployable static site
  index.html, sw.js, manifest.webmanifest
  css/styles.css
  data/basemap.geojson   # Natural Earth countries, clipped to the region
  data/bathymetry.geojson # Natural Earth depth bands, clipped to the region
  data/locations.geojson # quiz items (question bank)
  js/data/               # Location, validation, repository
  js/geo/                # bounding boxes and draw order
  js/map/                # Leaflet wrapper and styles
  js/quiz/               # question generation, session, round controller
  js/storage/            # best scores in localStorage
  js/ui/                 # menu, quiz, results, study views and App controller
  vendor/leaflet/        # vendored Leaflet 1.9.4 (BSD-2-Clause)
  vendor/qrcode-generator/ # vendored QR encoder 2.0.4 (MIT), for session join codes
scripts/                 # basemap build, data check, Leaflet vendoring
tests/unit, tests/integration
docs/                    # architecture, data format, deployment
```

## Docs
- [Unit leaderboard setup](docs/leaderboard.md)
- [Rank & medal standings](docs/standings.md)
- [Group sessions](docs/group-sessions.md)
- [Quizzes for group sessions](docs/session-quizzes.md)
- [Accessibility and small screens](docs/accessibility.md)
- [Architecture](docs/architecture.md)
- [Data format and updating questions](docs/data-format.md)
- [Deployment](docs/deployment.md)

## Data and licences
- Basemap: [Natural Earth](https://www.naturalearthdata.com/) 1:50m admin-0 countries and 1:10m bathymetry, public domain.
- Map library: [Leaflet](https://leafletjs.com/), BSD-2-Clause (see `app/vendor/leaflet/LICENSE`).
- Display font: [Barlow Condensed](https://github.com/jpt/barlow), SIL Open Font License 1.1 (see `app/fonts/LICENSE-barlow-condensed.txt`).
- Session QR codes: [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) by Kazuhiko Arase, MIT (see `app/vendor/qrcode-generator/LICENSE`). QR Code is a registered trademark of DENSO WAVE INCORPORATED.
- Quiz items: compiled from public sources listed per item in `sources`.
