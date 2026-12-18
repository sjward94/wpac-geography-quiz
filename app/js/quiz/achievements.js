import { isMastered as masteredPlace, pathPosition, PATH_STEPS } from './learningPath.js';

/**
 * Ranks, plus the stats snapshot that ranks and medals (quiz/medals.js) read.
 * Pure functions, so they are easy to test and the rules live in one place.
 *
 * Stats: { total, mastered, seen, right, byCategory: {[cat]: {total, mastered}},
 *          expert: {total, mastered}, comebacks, streak, activeDays,
 *          dailyPlayed, dailyPerfect, blitzBest, routesTotal, routesCleared, lifetimePoints,
 *          steps (path steps cleared), totalSteps }
 */

/**
 * Two tracks (Stephen, 12-18), so people see promotions long before anything is mastered:
 * - Enlisted, E-1 to E-9: share of all learning-path steps cleared (15 per place, see
 *   quiz/learningPath.js). The first promotion comes in a first session or two, MCPO in
 *   about six weeks of daily practice.
 * - Officers, O-1 to Fleet Admiral: share of all places mastered. A commission (Ensign)
 *   needs 5% mastered; Fleet Admiral needs every place.
 * Rank follows current progress both ways: a miss that drops steps or un-masters a place
 * can cost a rank. Warrant officers are left out to keep one straight ladder.
 */
export const STEPS = 'steps';
export const MASTERED = 'mastered';

export const RANKS = Object.freeze([
  [0, 'Seaman Recruit', 'SR', 'E-1'], [0.25, 'Seaman Apprentice', 'SA', 'E-2'], [1, 'Seaman', 'SN', 'E-3'],
  [2, 'Petty Officer 3rd Class', 'PO3', 'E-4'], [3.5, 'Petty Officer 2nd Class', 'PO2', 'E-5'],
  [5, 'Petty Officer 1st Class', 'PO1', 'E-6'], [7, 'Chief Petty Officer', 'CPO', 'E-7'],
  [9.5, 'Senior Chief Petty Officer', 'SCPO', 'E-8'], [12, 'Master Chief Petty Officer', 'MCPO', 'E-9'],
  [5, 'Ensign', 'ENS', 'O-1'], [10, 'Lieutenant Junior Grade', 'LTJG', 'O-2'], [15, 'Lieutenant', 'LT', 'O-3'],
  [22, 'Lieutenant Commander', 'LCDR', 'O-4'], [30, 'Commander', 'CDR', 'O-5'], [40, 'Captain', 'CAPT', 'O-6'],
  [50, 'Rear Admiral (lower half)', 'RDML', 'O-7'], [60, 'Rear Admiral', 'RADM', 'O-8'],
  [70, 'Vice Admiral', 'VADM', 'O-9'], [85, 'Admiral', 'ADM', 'O-10'], [100, 'Fleet Admiral', 'FADM', 'O-11'],
].map(([pct, name, abbr, grade]) => Object.freeze({ pct, name, abbr, grade, track: grade.startsWith('E') ? STEPS : MASTERED })));

/** Index of Ensign, the first rank on the mastered track. */
export const FIRST_OFFICER = RANKS.findIndex((r) => r.track === MASTERED);

/** The 12-rank ladder before v1.26.0, by index, so a saved highest rank can be carried over. */
export const OLD_RANK_NAMES = Object.freeze(['Seaman Recruit', 'Seaman', 'Petty Officer 3rd Class', 'Petty Officer 1st Class',
  'Chief Petty Officer', 'Ensign', 'Lieutenant', 'Lieutenant Commander', 'Commander', 'Captain', 'Rear Admiral', 'Admiral']);

/** Index in RANKS of a rank on the old ladder (0 if unknown). */
export function migrateOldRankIndex(oldIndex) {
  return Math.max(0, RANKS.findIndex((r) => r.name === OLD_RANK_NAMES[oldIndex]));
}

/**
 * How much of `outOf` a rank needs: its share, rounded up. The small epsilon keeps float noise
 * (0.57 * 100 = 57.00000000000001) from rounding up a whole extra place.
 */
export const shareOf = (pct, outOf) => Math.ceil((pct * outOf) / 100 - 1e-9);

/** Places to master for a rank: its share of `total`, rounded up (officer track). */
export const placesFor = (rank, total) => shareOf(rank.pct, total);

/** Path steps to clear for a rank: its share of every step on the path (enlisted track). */
export const stepsFor = (rank, total) => shareOf(rank.pct, total * PATH_STEPS);

/** What a rank is measured in, for this player: [have, need]. */
function measure(rank, { total, mastered, steps }) {
  return rank.track === STEPS ? [steps, stepsFor(rank, total)] : [mastered, placesFor(rank, total)];
}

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

/**
 * Rank now: the highest officer rank the places mastered reach, else the highest enlisted
 * rank the path steps reach. `next` says what the next rank takes: `need` more steps or
 * places (`unit`), and `progress` (0-1) from this rank toward it, for a progress bar.
 * @param {{total: number, mastered: number, steps?: number}} stats
 * @returns {{index: number, name: string, next: {name: string, need: number, unit: 'step'|'place', progress: number}|null}}
 */
export function rankFor({ total, mastered, steps = 0 }) {
  const have = { total, mastered, steps };
  const reached = (r) => { const [v, need] = measure(r, have); return v >= need; };
  let index = 0;
  RANKS.forEach((r, i) => { if (r.track === STEPS && reached(r)) index = i; });
  RANKS.forEach((r, i) => { if (r.track === MASTERED && reached(r)) index = i; });
  const nextRank = RANKS[index + 1];
  return { index, name: RANKS[index].name, next: nextRank ? nextGoal(RANKS[index], nextRank, have) : null };
}

/** How far along to the next rank. Crossing to Ensign starts the bar over on the mastered track. */
function nextGoal(rank, nextRank, have) {
  const [value, target] = measure(nextRank, have);
  const from = rank.track === nextRank.track ? measure(rank, have)[1] : 0;
  const progress = target > from ? Math.min(1, Math.max(0, (value - from) / (target - from))) : 0;
  return { name: nextRank.name, need: Math.max(1, target - value), unit: nextRank.track === STEPS ? 'step' : 'place', progress };
}

/** "Clear 12 more path steps for Petty Officer 2nd Class", "Master 3 more places for Ensign". */
export function nextRankLine(next) {
  if (!next) return 'Top rank: every place mastered';
  const plural = next.need === 1 ? '' : 's';
  return next.unit === 'step'
    ? `Clear ${next.need} more path step${plural} for ${next.name}`
    : `Master ${next.need} more place${plural} for ${next.name}`;
}

/** How ranks are earned, for the Ranks screen. Keep in step with RANKS and rankFor. */
export const RANK_RULES = Object.freeze([
  'Enlisted ranks (E-1 to E-9) come from path steps. Every place has 15: Study 1, Cards 1, Name it 3, Find it 5 and Type it 5. Each step you clear counts.',
  'Officer ranks (Ensign and up) come from places mastered. Ensign needs 5% of all places mastered; Fleet Admiral needs every place.',
  'Your rank follows where you stand now. A miss that sends places back a step can cost a rank, and reviewing them earns it back.',
]);

/**
 * Snapshot of everything the rank and badges look at.
 * @param {{locations: object[], progress: object, daily?: object, blitz?: object, routes?: object[], routeStore?: object, points?: {total: number}}} src
 */
export function buildStats({ locations, progress, daily = null, blitz = null, routes = [], routeStore = null, points = null }) {
  const byCategory = {};
  const expert = { total: 0, mastered: 0 };
  let mastered = 0;
  let steps = 0;
  let seen = 0;
  let right = 0;
  let comebacks = 0;
  for (const loc of locations) {
    const row = (byCategory[loc.category] ??= { total: 0, mastered: 0 });
    const p = progress.get(loc.id);
    const isMastered = masteredPlace(p);
    row.total += 1;
    if (loc.difficulty === 5) expert.total += 1;
    if (p) { seen += 1; right += p.right ?? 0; steps += pathPosition(p); }
    if (!isMastered) continue;
    row.mastered += 1;
    mastered += 1;
    if (loc.difficulty === 5) expert.mastered += 1;
    if ((p.seen ?? 0) - (p.right ?? 0) >= 3) comebacks += 1;
  }
  return {
    total: locations.length, mastered, steps, totalSteps: locations.length * PATH_STEPS, seen, right, byCategory, expert, comebacks,
    streak: progress.streak(), activeDays: progress.activeDayCount(),
    dailyPlayed: daily?.playedCount() ?? 0, dailyPerfect: daily?.perfectCount() ?? 0, blitzBest: blitz?.best ?? 0,
    routesTotal: routes.length, routesCleared: routeStore?.clearedCount(routes) ?? 0,
    lifetimePoints: points?.total ?? 0,
  };
}
