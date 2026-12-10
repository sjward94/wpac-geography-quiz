import { MASTERED_BOX } from '../storage/ProgressStore.js';

/**
 * Ranks and badges. Pure functions over a stats snapshot (see App.stats), so they
 * are easy to test and the rules live in one place.
 *
 * Stats: { total, mastered, byCategory: {[cat]: {total, mastered}}, streak,
 *          perfectDaily: boolean, blitzBest: number, routesTotal, routesCleared }
 */

/** Rank by share of all places mastered, Seaman Recruit to Admiral. */
export const RANKS = Object.freeze([
  [0, 'Seaman Recruit'], [1, 'Seaman'], [3, 'Petty Officer 3rd Class'], [6, 'Petty Officer 1st Class'],
  [10, 'Chief Petty Officer'], [15, 'Ensign'], [22, 'Lieutenant'], [30, 'Lieutenant Commander'],
  [40, 'Commander'], [52, 'Captain'], [66, 'Rear Admiral'], [85, 'Admiral'],
].map(([pct, name]) => Object.freeze({ pct, name })));

/** @returns {{index: number, name: string, next: {name: string, need: number}|null}} need = more places to master */
export function rankFor({ total, mastered }) {
  const pct = total ? (mastered / total) * 100 : 0;
  let index = 0;
  RANKS.forEach((r, i) => { if (pct >= r.pct) index = i; });
  const nextRank = RANKS[index + 1];
  const next = nextRank ? { name: nextRank.name, need: Math.max(1, Math.ceil((nextRank.pct / 100) * total) - mastered) } : null;
  return { index, name: RANKS[index].name, next };
}

const allOf = (cat) => (s) => (s.byCategory[cat]?.total ?? 0) > 0 && s.byCategory[cat].mastered >= s.byCategory[cat].total;
const countOf = (cat, s) => s.byCategory[cat]?.total ?? 0;

/** Badge rules. `how` takes the stats so counts match the current question bank. */
export const BADGES = Object.freeze([
  { id: 'straits', icon: '⚓', name: 'Strait master', how: (s) => `Master all ${countOf('strait', s)} straits`, earned: allOf('strait') },
  { id: 'seas', icon: '🌊', name: 'Blue water', how: (s) => `Master all ${countOf('sea', s)} seas`, earned: allOf('sea') },
  { id: 'chains', icon: '🏝️', name: 'Island hopper', how: (s) => `Master all ${countOf('island_chain', s)} island chains`, earned: allOf('island_chain') },
  { id: 'base_cn', icon: '🟥', name: 'PLAN watcher', how: () => 'Master every Chinese base', earned: allOf('base_cn') },
  { id: 'base_ru', icon: '🟪', name: 'Pacific Fleet watcher', how: () => 'Master every Russian base', earned: allOf('base_ru') },
  { id: 'base_us', icon: '🔷', name: 'Home ports', how: () => 'Master every US base', earned: allOf('base_us') },
  { id: 'century', icon: '💯', name: 'Century', how: () => 'Master 100 places', earned: (s) => s.mastered >= 100 },
  { id: 'streak7', icon: '🔥', name: '7-day streak', how: () => 'Practice 7 days in a row', earned: (s) => s.streak >= 7 },
  { id: 'streak30', icon: '🌋', name: '30-day streak', how: () => 'Practice 30 days in a row', earned: (s) => s.streak >= 30 },
  { id: 'daily10', icon: '🏆', name: 'Perfect daily', how: () => 'Full points on a daily challenge (first try, no hints)', earned: (s) => s.perfectDaily },
  { id: 'blitz20', icon: '⚡', name: 'Lightning', how: () => 'Get 20 right in one 60-second blitz', earned: (s) => s.blitzBest >= 20 },
  { id: 'navigator', icon: '🧭', name: 'Navigator', how: (s) => `Clear all ${s.routesTotal} transit routes with no misses`, earned: (s) => s.routesTotal > 0 && s.routesCleared >= s.routesTotal },
]);

/** Badges whose rule is met now. */
export function earnedBadgeIds(stats) {
  return BADGES.filter((b) => b.earned(stats)).map((b) => b.id);
}

/**
 * Snapshot of everything the rank and badges look at.
 * @param {{locations: object[], progress: object, daily?: object, blitz?: object, routes?: object[], routeStore?: object}} src
 */
export function buildStats({ locations, progress, daily = null, blitz = null, routes = [], routeStore = null }) {
  const byCategory = {};
  let mastered = 0;
  for (const loc of locations) {
    const row = (byCategory[loc.category] ??= { total: 0, mastered: 0 });
    row.total += 1;
    if ((progress.get(loc.id)?.box ?? -1) >= MASTERED_BOX) { row.mastered += 1; mastered += 1; }
  }
  return {
    total: locations.length, mastered, byCategory, streak: progress.streak(),
    perfectDaily: daily?.hasPerfect() ?? false, blitzBest: blitz?.best ?? 0,
    routesTotal: routes.length, routesCleared: routeStore?.clearedCount(routes) ?? 0,
  };
}
