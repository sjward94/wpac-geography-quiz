import { MASTERED_BOX } from '../storage/ProgressStore.js';

/**
 * Ranks and badges. Pure functions over a stats snapshot (see App.stats), so they
 * are easy to test and the rules live in one place.
 *
 * Stats: { total, mastered, byCategory: {[cat]: {total, mastered}}, streak,
 *          perfectDaily: boolean, blitzBest: number, routesTotal, routesCleared }
 */

/**
 * Rank by share of all places mastered: every Navy rank from Seaman Recruit (E-1)
 * to Admiral (O-10), then Fleet Admiral for mastering every place. Warrant officers
 * are left out to keep one straight ladder. The original 12 ranks kept their
 * thresholds (Admiral is still 85%), so existing players stay about where they were.
 */
export const RANKS = Object.freeze([
  [0, 'Seaman Recruit', 'SR', 'E-1'], [1, 'Seaman Apprentice', 'SA', 'E-2'], [2, 'Seaman', 'SN', 'E-3'],
  [3, 'Petty Officer 3rd Class', 'PO3', 'E-4'], [4, 'Petty Officer 2nd Class', 'PO2', 'E-5'],
  [6, 'Petty Officer 1st Class', 'PO1', 'E-6'], [8, 'Chief Petty Officer', 'CPO', 'E-7'],
  [10, 'Senior Chief Petty Officer', 'SCPO', 'E-8'], [12, 'Master Chief Petty Officer', 'MCPO', 'E-9'],
  [15, 'Ensign', 'ENS', 'O-1'], [18, 'Lieutenant Junior Grade', 'LTJG', 'O-2'], [23, 'Lieutenant', 'LT', 'O-3'],
  [30, 'Lieutenant Commander', 'LCDR', 'O-4'], [38, 'Commander', 'CDR', 'O-5'], [48, 'Captain', 'CAPT', 'O-6'],
  [57, 'Rear Admiral (lower half)', 'RDML', 'O-7'], [66, 'Rear Admiral', 'RADM', 'O-8'],
  [75, 'Vice Admiral', 'VADM', 'O-9'], [85, 'Admiral', 'ADM', 'O-10'], [100, 'Fleet Admiral', 'FADM', 'O-11'],
].map(([pct, name, abbr, grade]) => Object.freeze({ pct, name, abbr, grade })));

/** The 12-rank ladder before v1.26.0, by index, so a saved highest rank can be carried over. */
export const OLD_RANK_NAMES = Object.freeze(['Seaman Recruit', 'Seaman', 'Petty Officer 3rd Class', 'Petty Officer 1st Class',
  'Chief Petty Officer', 'Ensign', 'Lieutenant', 'Lieutenant Commander', 'Commander', 'Captain', 'Rear Admiral', 'Admiral']);

/** Index in RANKS of a rank on the old ladder (0 if unknown). */
export function migrateOldRankIndex(oldIndex) {
  return Math.max(0, RANKS.findIndex((r) => r.name === OLD_RANK_NAMES[oldIndex]));
}

/** Places to master for a rank: its share of `total`, rounded up. */
export const placesFor = (rank, total) => Math.ceil((rank.pct / 100) * total);

/**
 * Plain-language rules for "mastered", shown on the Ranks screen. Keep in step
 * with ProgressStore.record and BOX_INTERVALS.
 */
export const MASTERY_RULES = Object.freeze([
  'Every place climbs 4 steps. A right answer with no hint, when the place is due, moves it up one step.',
  'After each step the place waits before it is due again: 1 day, then 3 days, then 7 days. Right answers before then still score points but don\'t move it up.',
  'A right answer after a hint keeps it on the same step. A miss sends it back to the start, even once mastered.',
  'On the 4th step the place is mastered. That takes at least 11 days, so it sticks. Smart review picks the places that are due.',
]);

/** @returns {{index: number, name: string, next: {name: string, need: number}|null}} need = more places to master */
export function rankFor({ total, mastered }) {
  const pct = total ? (mastered / total) * 100 : 0;
  let index = 0;
  RANKS.forEach((r, i) => { if (pct >= r.pct) index = i; });
  const nextRank = RANKS[index + 1];
  const next = nextRank ? { name: nextRank.name, need: Math.max(1, placesFor(nextRank, total) - mastered) } : null;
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
