import { MASTERED_BOX } from '../app/js/storage/ProgressStore.js';
import { Location } from '../app/js/data/Location.js';

export function square(lon, lat, size = 1) {
  return { type: 'Polygon', coordinates: [[[lon, lat], [lon + size, lat], [lon + size, lat + size], [lon, lat + size], [lon, lat]]] };
}

export function loc(id, category = 'sea', extra = {}) {
  return new Location({ id, name: id.toUpperCase(), category, region: 'wpac', geometry: square(120, 10), ...extra });
}

export function feature(props, geometry = square(120, 10)) {
  return { type: 'Feature', properties: { region: 'wpac', category: 'sea', ...props }, geometry };
}

/** Deterministic pseudo-random source for repeatable shuffles. */
export function seededRng(seed = 1) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

/** Records MapView calls without Leaflet. */
export function fakeMapView() {
  const calls = [];
  const rec = (name) => (...args) => calls.push([name, ...args]);
  return {
    calls,
    states: new Map(),
    onSelect: null,
    showLocations(locs, opts = {}) { calls.push(['showLocations', locs.map((l) => l.id), opts.state]); this.onSelect = opts.onSelect; },
    view: [100, 0, 160, 50],
    viewBounds() { return this.view; },
    setState(id, state) { this.states.set(id, state); calls.push(['setState', id, state]); },
    setAllStates: rec('setAllStates'),
    focus: rec('focus'),
    focusArea: rec('focusArea'),
    showLabel: rec('showLabel'),
    clearLabel: rec('clearLabel'),
    showRegion: rec('showRegion'),
    refreshSize: rec('refreshSize'),
  };
}

/**
 * Answers a place right each time it comes due until it is mastered.
 * `clock.t` must be the time the ProgressStore reads; it is moved forward.
 */
export function masterOnSchedule(progress, clock, id) {
  for (let i = 0; i < MASTERED_BOX; i++) {
    progress.record(id, { correct: true });
    clock.t = progress.get(id).due;
  }
}
