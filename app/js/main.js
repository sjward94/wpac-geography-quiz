import * as L from '../vendor/leaflet/leaflet-src.esm.js';
import { LocationRepository } from './data/LocationRepository.js';
import { MapView } from './map/MapView.js';
import { ScoreStore } from './storage/ScoreStore.js';
import { ListsStore } from './storage/ListsStore.js';
import { Settings } from './storage/Settings.js';
import { ProgressStore } from './storage/ProgressStore.js';
import { App } from './ui/App.js';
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

async function main() {
  const panel = document.getElementById('panel');
  try {
    const [basemap, locations, bathymetry, changelog, build] = await Promise.all([
      loadJSON('data/basemap.geojson'),
      loadJSON('data/locations.geojson'),
      loadJSON('data/bathymetry.geojson').catch(() => null), // optional: app still works without it
      loadJSON('changelog.json').catch(() => []),
      loadJSON('build.json').catch(() => null),
    ]);
    const repo = LocationRepository.fromGeoJSON(locations, basemap, (msg) => console.warn(msg));
    const mapView = new MapView(document.getElementById('map'), basemap, L, bathymetry);
    const app = new App({
      panel, repo, mapView, scores: new ScoreStore(window.localStorage), lists: new ListsStore(window.localStorage), settings: new Settings(window.localStorage), progress: new ProgressStore(window.localStorage),
      release: { label: versionLabel(changelog, build), changelog }, shareUrl: SHARE_URL,
    });
    app.showStart();
    showWhatsNewOnce(app, changelog);
    window.addEventListener('resize', () => mapView.refreshSize());
  } catch (err) {
    panel.textContent = `Failed to start: ${err.message}`;
    throw err;
  }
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
