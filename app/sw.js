// Offline support. The deploy workflow replaces __BUILD__ with the commit id, so every
// deploy installs a fresh cache. The new worker waits until the page asks it to take over
// (the "Update" banner), then old caches are deleted.
const CACHE = 'wpac-quiz-__BUILD__';
const ASSETS = [
  './', 'index.html', 'css/styles.css', 'manifest.webmanifest', 'icons/icon.svg', 'icons/qr.svg',
  'changelog.json', 'build.json',
  'vendor/leaflet/leaflet.css', 'vendor/leaflet/leaflet-src.esm.js', 'vendor/qrcode-generator/qrcode.js', 'fonts/barlow-condensed-latin-600-normal.woff2', 'fonts/barlow-condensed-latin-700-normal.woff2', 'js/ui/qrSvg.js',
  'data/basemap.geojson', 'data/locations.geojson', 'data/bathymetry.geojson', 'data/routes.json', 'data/place-notes.json',
  'js/main.js', 'js/feedback.js', 'js/data/categories.js', 'js/data/Location.js', 'js/data/validateFeature.js',
  'js/data/LocationRepository.js', 'js/data/placeNotes.js', 'js/geo/bounds.js', 'js/geo/hitTest.js', 'js/geo/distance.js', 'js/geo/dateline.js', 'js/map/styles.js', 'js/map/MapView.js',
  'js/quiz/random.js', 'js/quiz/QuestionGenerator.js', 'js/quiz/QuizSession.js', 'js/quiz/RoundController.js', 'js/quiz/scoring.js', 'js/quiz/modeRules.js', 'js/quiz/tapJudge.js',
  'js/storage/ScoreStore.js', 'js/storage/ListsStore.js', 'js/storage/Settings.js', 'js/storage/ProgressStore.js', 'js/quiz/smartPick.js', 'js/quiz/reviewQueue.js', 'js/quiz/learningPath.js', 'js/ui/CaughtUpView.js', 'js/ui/OnboardingView.js', 'js/ui/ListPicker.js', 'js/ui/ListsView.js', 'js/pwa/version.js', 'js/pwa/UpdateManager.js',
  'js/ui/dom.js', 'js/ui/MenuView.js', 'js/ui/QuizView.js', 'js/ui/ResultsView.js', 'js/ui/StudyView.js',
  'js/ui/ShareView.js', 'js/ui/WhatsNewView.js', 'js/ui/Banner.js', 'js/ui/App.js', 'js/ui/PanelSplitter.js', 'js/ui/HomeButton.js', 'js/ui/MapScreen.js', 'js/ui/AreaPickView.js', 'js/ui/StudyDoneView.js', 'js/ui/icons.js', 'js/ui/InstallTip.js', 'js/pwa/InstallPrompt.js', 'js/storage/ProgressBackup.js', 'js/ui/BackupView.js', 'js/ui/placeDetails.js', 'js/ui/ProgressView.js', 'js/ui/RanksView.js', 'js/ui/ResetPlacesView.js', 'js/quiz/daily.js', 'js/quiz/progressReport.js', 'js/storage/DailyStore.js', 'js/time/day.js', 'js/quiz/answerMatch.js', 'js/geo/inView.js', 'js/ui/Effects.js', 'js/map/LongPress.js', 'js/map/Magnifier.js', 'js/pwa/OfflineStatus.js', 'js/modes/BlitzMode.js', 'js/modes/TransitMode.js', 'js/modes/CardsMode.js', 'js/quiz/transit.js', 'js/quiz/achievements.js', 'js/quiz/medals.js', 'js/quiz/stepReport.js', 'js/ui/insignia.js', 'js/ui/medalArt.js', 'js/storage/BadgeStore.js', 'js/storage/PointsStore.js', 'js/quiz/lifetimePoints.js', 'js/storage/BlitzStore.js', 'js/storage/RouteStore.js', 'js/ui/RoutesView.js', 'js/ui/CardsView.js', 'js/leaderboard/config.js', 'js/leaderboard/LeaderboardClient.js', 'js/ui/LeaderboardView.js', 'js/ui/StandingsView.js', 'js/leaderboard/StandingsClient.js', 'js/leaderboard/StandingsSync.js', 'js/leaderboard/standingsText.js', 'js/ui/SettingsView.js', 'js/ui/segmented.js', 'js/quiz/placeSearch.js', 'js/supabase/SupabaseRpc.js', 'js/sessions/SessionClient.js', 'js/sessions/SessionStore.js', 'js/sessions/SessionOutbox.js', 'js/sessions/quizPlan.js', 'js/sessions/quizLink.js', 'js/storage/QuizStore.js', 'js/modes/QuizBuilder.js', 'js/ui/stepper.js', 'js/ui/QuizEditView.js', 'js/ui/PlacePickView.js', 'js/ui/QuizListView.js', 'js/sessions/groupProgress.js', 'js/ui/GroupProgressView.js', 'js/ui/celebration.js', 'js/storage/StoredJson.js', 'js/sessions/sessionReport.js', 'js/modes/SessionMode.js', 'js/ui/SessionSetupView.js', 'js/ui/SessionHostView.js', 'js/ui/SessionJoinView.js', 'js/ui/AdminView.js', 'js/ui/pathPips.js', 'js/ui/PathHelpView.js',
];

const TRIES = 3;
const RETRY_MS = 1000;

// All or nothing: one missing file would stop the app opening with no signal. A failed install
// leaves the version already on the phone (if any) in charge, and UpdateManager tries again later.
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE)
    .then((c) => Promise.all(ASSETS.map((a) => save(c, a))))
    .catch(async (err) => { await caches.delete(CACHE); throw err; }));
});

/** Downloads one file into the cache, trying a few times before giving up. */
async function save(cache, asset, tries = TRIES) {
  try {
    // cache: 'reload' bypasses the HTTP cache so the new version never mixes in stale files.
    const res = await fetch(new Request(asset, { cache: 'reload' }));
    if (!res.ok) throw new Error(`${asset}: ${res.status}`);
    await cache.put(asset, res);
  } catch (err) {
    if (tries <= 1) throw err;
    await new Promise((done) => { setTimeout(done, RETRY_MS); });
    await save(cache, asset, tries - 1);
  }
}

self.addEventListener('message', (e) => {
  if (e.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Cache-first from this version's cache; network for anything not cached.
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async (cache) => {
    const cached = await cache.match(e.request, { ignoreSearch: true });
    return cached ?? fetch(e.request);
  }));
});
