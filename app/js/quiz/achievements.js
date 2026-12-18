import { isMastered as masteredPlace } from './learningPath.js';

/**
 * Ranks, plus the stats snapshot that ranks and medals (quiz/medals.js) read.
 * Pure functions, so they are easy to test and the rules live in one place.
 *
 * Stats: { total, mastered, seen, right, byCategory: {[cat]: {total, mastered}},
 *          expert: {total, mastered}, comebacks, streak, activeDays,
 *          dailyPlayed, dailyPerfect, blitzBest, routesTotal, routesCleared, lifetimePoints }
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
 * Plain-language rules for "mastered", shown on the Ranks screen and in Settings & help.
 * Keep in step with quiz/learningPath.js.
 */
export const MASTERY_RULES = Object.freeze([
  'Every place follows one path: Study → Cards → Name it → then Find it and Type it side by side.',
  'Study and Cards: read it or flip it, then tap Got it!. Name it: right 3 times, the 2nd after 1 day and the 3rd after 3 more days.',
  'Find it and Type it: right 5 times each, after waits of 1, 3, 7 and 21 days. Clearing a step in one mode opens the same step in the next.',
  'Mastered = the 21-day step cleared in both Find it and Type it, so at least 32 days. Mastered places are checked again every 21 days.',
  'Right answers before a place is due, or after a hint, score points but don\'t move it. A miss shows the answer and drops it one step in that mode; two misses in a row also drop it one step in the mode before.',
  'Points: Name it ×1, Find it ×1.5, Type it ×2. Study and Cards earn no points.',
  'Type it points slide with your spelling: exact = full, 80% alike = about 80%, under 60% alike = none.',
]);

/** @returns {{index: number, name: string, next: {name: string, need: number}|null}} need = more places to master */
export function rankFor({ total, mastered }) {
  // mastered * 100 / total, not (mastered / total) * 100: the latter gives 56.99999999999999 for 57 of 100.
  const pct = total ? (mastered * 100) / total : 0;
  let index = 0;
  RANKS.forEach((r, i) => { if (pct >= r.pct) index = i; });
  const nextRank = RANKS[index + 1];
  const next = nextRank ? { name: nextRank.name, need: Math.max(1, placesFor(nextRank, total) - mastered) } : null;
  return { index, name: RANKS[index].name, next };
}

/**
 * Snapshot of everything the rank and badges look at.
 * @param {{locations: object[], progress: object, daily?: object, blitz?: object, routes?: object[], routeStore?: object, points?: {total: number}}} src
 */
export function buildStats({ locations, progress, daily = null, blitz = null, routes = [], routeStore = null, points = null }) {
  const byCategory = {};
  const expert = { total: 0, mastered: 0 };
  let mastered = 0;
  let seen = 0;
  let right = 0;
  let comebacks = 0;
  for (const loc of locations) {
    const row = (byCategory[loc.category] ??= { total: 0, mastered: 0 });
    const p = progress.get(loc.id);
    const isMastered = masteredPlace(p);
    row.total += 1;
    if (loc.difficulty === 5) expert.total += 1;
    if (p) { seen += 1; right += p.right ?? 0; }
    if (!isMastered) continue;
    row.mastered += 1;
    mastered += 1;
    if (loc.difficulty === 5) expert.mastered += 1;
    if ((p.seen ?? 0) - (p.right ?? 0) >= 3) comebacks += 1;
  }
  return {
    total: locations.length, mastered, seen, right, byCategory, expert, comebacks,
    streak: progress.streak(), activeDays: progress.activeDayCount(),
    dailyPlayed: daily?.playedCount() ?? 0, dailyPerfect: daily?.perfectCount() ?? 0, blitzBest: blitz?.best ?? 0,
    routesTotal: routes.length, routesCleared: routeStore?.clearedCount(routes) ?? 0,
    lifetimePoints: points?.total ?? 0,
  };
}
