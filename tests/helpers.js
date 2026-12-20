import { isMastered, modeStatus, nextDue } from '../app/js/quiz/learningPath.js';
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
    zoomAt: rec('zoomAt'),
    showLabel: rec('showLabel'),
    addLabel: rec('addLabel'),
    fitAll: rec('fitAll'),
    clearLabel: rec('clearLabel'),
    showRegion: rec('showRegion'),
    refreshSize: rec('refreshSize'),
  };
}

const ANSWER_MODES = ['multiple-choice', 'map-click', 'type-name'];

/**
 * Walks a place along the whole learning path: Got it! in Study and Cards, then a right
 * answer in each mode whenever it comes due, until it is mastered.
 * `clock.t` must be the time the ProgressStore reads; it is moved forward.
 */
export function masterOnSchedule(progress, clock, id) {
  progress.gotIt(id, 'study');
  progress.gotIt(id, 'cards');
  for (let guard = 0; guard < 100 && !isMastered(progress.get(id)); guard++) {
    const due = ANSWER_MODES.filter((m) => modeStatus(progress.get(id), m, clock.t) === 'due');
    for (const m of due) progress.record(id, { correct: true, mode: m });
    if (!due.length) clock.t = nextDue(progress.get(id), null, clock.t);
  }
}

/** A progress record at given steps: `{ study: 1, 'map-click': 2, ... }`, every mode due at `due`. */
export function placeAt(steps, due = 0) {
  return { seen: 1, right: 1, k: Object.fromEntries(Object.entries(steps).map(([m, c]) => [m, [c, due, 0]])) };
}

/** A stats snapshot for rank and medal rules (see achievements.buildStats), all zero unless overridden. */
export const achievementStats = (over = {}) => ({
  total: 100, mastered: 0, seen: 0, right: 0, byCategory: { strait: { total: 3, mastered: 0 } }, expert: { total: 0, mastered: 0 },
  comebacks: 0, streak: 0, activeDays: 0, dailyPlayed: 0, dailyPerfect: 0, blitzBest: 0, routesTotal: 2, routesCleared: 0, ...over,
});
