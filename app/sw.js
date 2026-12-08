// Offline support: cache the app shell and data, serve cache-first,
// and refresh data in the background so updates arrive on the next visit.
const CACHE = 'wpac-quiz-v7';
const ASSETS = [
  './', 'index.html', 'css/styles.css', 'manifest.webmanifest', 'icons/icon.svg',
  'vendor/leaflet/leaflet.css', 'vendor/leaflet/leaflet-src.esm.js',
  'data/basemap.geojson', 'data/locations.geojson', 'data/bathymetry.geojson',
  'js/main.js', 'js/feedback.js', 'js/data/categories.js', 'js/data/Location.js', 'js/data/validateFeature.js',
  'js/data/LocationRepository.js', 'js/geo/bounds.js', 'js/map/styles.js', 'js/map/MapView.js',
  'js/quiz/random.js', 'js/quiz/QuestionGenerator.js', 'js/quiz/QuizSession.js', 'js/quiz/RoundController.js',
  'js/storage/ScoreStore.js', 'js/ui/dom.js', 'js/ui/MenuView.js', 'js/ui/QuizView.js',
  'js/ui/ResultsView.js', 'js/ui/StudyView.js', 'js/ui/App.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async (cache) => {
    const cached = await cache.match(e.request);
    const fresh = fetch(e.request).then((res) => {
      if (res.ok) cache.put(e.request, res.clone());
      return res;
    }).catch(() => cached);
    return cached ?? fresh;
  }));
});
