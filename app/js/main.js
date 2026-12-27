import * as L from '../vendor/leaflet/leaflet-src.esm.js';
import { LocationRepository } from './data/LocationRepository.js';
import { MapView } from './map/MapView.js';
import { ScoreStore } from './storage/ScoreStore.js';
import { ListsStore } from './storage/ListsStore.js';
import { ProgressBackup } from './storage/ProgressBackup.js';
import { Settings } from './storage/Settings.js';
import { ProgressStore } from './storage/ProgressStore.js';
import { DailyStore } from './storage/DailyStore.js';
import { BadgeStore } from './storage/BadgeStore.js';
import { PointsStore } from './storage/PointsStore.js';
import { BlitzStore } from './storage/BlitzStore.js';
import { RouteStore } from './storage/RouteStore.js';
import { loadRoutes } from './quiz/transit.js';
import { LEADERBOARD } from './leaderboard/config.js';
import { LeaderboardClient } from './leaderboard/LeaderboardClient.js';
import { StandingsClient } from './leaderboard/StandingsClient.js';
import { SessionClient } from './sessions/SessionClient.js';
import { QuizStore } from './storage/QuizStore.js';
import { SessionStore } from './sessions/SessionStore.js';
import { App } from './ui/App.js';
import { PanelSplitter } from './ui/PanelSplitter.js';
import { HomeButton } from './ui/HomeButton.js';
import { MapScreen } from './ui/MapScreen.js';
import { InstallPrompt } from './pwa/InstallPrompt.js';
import { Effects } from './ui/Effects.js';
import { OfflineWatcher } from './pwa/OfflineStatus.js';
import { Banner } from './ui/Banner.js';
import { UpdateManager } from './pwa/UpdateManager.js';
import { versionLabel, whatsNew, SeenVersionStore } from './pwa/version.js';

const SHARE_URL = new URL('./', location.href).href;

async function loadJSON(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not load ${url} (${res.status})`);
  return res.json();
}

function startUpdates() {
  const banner = new Banner();
  const updates = new UpdateManager(navigator.serviceWorker, {
    onUpdateAvailable: () => banner.show('A new version is available.', { actionText: 'Update', onAction: () => updates.applyUpdate() }),
  });
  updates.start().catch(() => {}); // offline support is optional
}

// Catch the browser's install offer early: it can fire before the app has loaded its data.
const installer = new InstallPrompt();

async function main() {
  const panel = document.getElementById('panel');
  try {
    const [basemap, locations, bathymetry, changelog, build, routeData, notes] = await Promise.all([
      loadJSON('data/basemap.geojson'),
      loadJSON('data/locations.geojson'),
      loadJSON('data/bathymetry.geojson').catch(() => null), // optional: app still works without it
      loadJSON('changelog.json').catch(() => []),
      loadJSON('build.json').catch(() => null),
      loadJSON('data/routes.json').catch(() => null),
      loadJSON('data/place-notes.json').catch(() => null), // optional: memory aids
    ]);
    const repo = LocationRepository.fromGeoJSON(locations, basemap, (msg) => console.warn(msg), notes);
    const mapView = new MapView(document.getElementById('map'), basemap, L, bathymetry);
    const settings = new Settings(window.localStorage);
    startSplitter(settings, mapView);
    const notices = new Banner();
    const app = new App({
      panel, repo, mapView, scores: new ScoreStore(window.localStorage), lists: new ListsStore(window.localStorage), settings, progress: new ProgressStore(window.localStorage), daily: new DailyStore(window.localStorage), effects: new Effects(settings),
      badges: new BadgeStore(window.localStorage), points: new PointsStore(window.localStorage), blitz: new BlitzStore(window.localStorage),
      routes: loadRoutes(routeData, repo, (msg) => console.warn(msg)), routeStore: new RouteStore(window.localStorage), installer,
      backup: new ProgressBackup(window.localStorage), reloadRestored,
      leaderboard: LEADERBOARD.url && LEADERBOARD.key ? new LeaderboardClient(LEADERBOARD) : null,
      standings: LEADERBOARD.url && LEADERBOARD.key ? new StandingsClient(LEADERBOARD) : null,
      sessions: LEADERBOARD.url && LEADERBOARD.key ? new SessionClient(LEADERBOARD) : null, sessionStore: new SessionStore(window.localStorage), quizzes: new QuizStore(window.localStorage),
      release: { label: versionLabel(changelog, build), changelog }, shareUrl: SHARE_URL, notify: (text) => notices.show(text),
    });
    new HomeButton({ button: document.getElementById('home-btn'), bar: document.getElementById('panel-top'), panel, onHome: () => app.showMenu() });
    new MapScreen({ layout: document.querySelector('.layout'), panel, map: document.getElementById('map'), onShow: () => mapView.refreshSize() });
    // A shared session link (#join=CODE) opens the join screen, #quiz=... a shared quiz, #restored the backup screen; the hash is then cleared so a reload shows the menu.
    const openLink = () => { if (app.openLink(location.hash)) { history.replaceState(null, '', location.pathname + location.search); return true; } return false; };
    if (!openLink()) app.showStart();
    window.addEventListener('hashchange', openLink);
    const offline = new OfflineWatcher((status) => app.menu.setOffline(status));
    offline.poll();
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { offline.retry(); app.onReturn(); app.sendWaiting(); } });
    window.addEventListener('online', () => app.sendWaiting());
    app.sendWaiting();
    // Installed apps can ask the browser not to clear their progress when space runs low.
    if (installer.installed()) navigator.storage?.persist?.().catch(() => {});
    showWhatsNewOnce(app, changelog);
    window.addEventListener('resize', () => mapView.refreshSize());
  } catch (err) {
    panel.textContent = `Failed to start: ${err.message}`;
    throw err;
  }
}

/** Starts again on the restored progress: every store read the old one at launch. */
function reloadRestored() {
  history.replaceState(null, '', '#restored');
  location.reload();
}

/** Lets phone users drag or tap the bar under the map to give the panel more room. */
function startSplitter(settings, mapView) {
  let pending = false;
  const redraw = () => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => { pending = false; mapView.refreshSize(); });
  };
  new PanelSplitter({ layout: document.querySelector('.layout'), handle: document.getElementById('panel-handle'), settings, onResize: redraw });
}

/** After an update, show the notes for versions this device has not seen yet. */
function showWhatsNewOnce(app, changelog) {
  const seen = new SeenVersionStore(window.localStorage);
  const latest = changelog[0]?.version;
  const fresh = whatsNew(changelog, seen.get());
  if (latest) seen.set(latest);
  if (fresh.length) app.showWhatsNew(fresh, "What's new");
}

startUpdates();
main();
