import * as L from '../vendor/leaflet/leaflet-src.esm.js';
import { LocationRepository } from './data/LocationRepository.js';
import { MapView } from './map/MapView.js';
import { ScoreStore } from './storage/ScoreStore.js';
import { App } from './ui/App.js';

async function loadJSON(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not load ${url} (${res.status})`);
  return res.json();
}

async function main() {
  const panel = document.getElementById('panel');
  try {
    const [basemap, locations, bathymetry] = await Promise.all([
      loadJSON('data/basemap.geojson'),
      loadJSON('data/locations.geojson'),
      loadJSON('data/bathymetry.geojson').catch(() => null), // optional: app still works without it
    ]);
    const repo = LocationRepository.fromGeoJSON(locations, basemap, (msg) => console.warn(msg));
    const mapView = new MapView(document.getElementById('map'), basemap, L, bathymetry);
    const app = new App({ panel, repo, mapView, scores: new ScoreStore(window.localStorage) });
    app.showMenu();
    window.addEventListener('resize', () => mapView.refreshSize());
  } catch (err) {
    panel.textContent = `Failed to start: ${err.message}`;
    throw err;
  }
}

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
main();
