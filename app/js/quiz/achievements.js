import { isMastered as masteredPlace, journeyPoints, JOURNEY_POINTS } from './learningPath.js';

/**
 * Ranks, plus the stats snapshot that ranks and medals (quiz/medals.js) read.
 * Pure functions, so they are easy to test and the rules live in one place.
 *
 * Stats: { total, mastered, seen, right, byCategory: {[cat]: {total, mastered}},
 *          expert: {total, mastered}, comebacks, streak, activeDays,
 *          dailyPlayed, dailyPerfect, blitzBest, routesTotal, routesCleared, lifetimePoints,
 *          journey (weighted journey points), journeyMax }
 */

/**
 * Rank by mastery score (Stephen, 12-19): one weighted share of the way to mastering every place.
 * Each place earns journey points for the steps it has cleared (quiz/learningPath.js STEP_WEIGHTS,
 * 83 when mastered), times its Level (1-5), so harder places and long-term steps count most.
 * Score = sum of those / the most possible. Fleet Admiral needs every place mastered.
 * Thresholds (Stephen 12-20: spread out, E-8 at 5% was too fast) climb steadily: enlisted up to 15%,
 * officers from 20%. At about 20 answers a day: SA in a week, PO3 about 6 weeks, CPO 3-4 months,
 * MCPO about 6 months, ENS 8-9 months. Rank follows the score both ways.
 * Warrant officers are left out to keep one straight ladder.
 */
export const RANKS = Object.freeze([
  [0, 'Seaman Recruit', 'SR', 'E-1'], [0.15, 'Seaman Apprentice', 'SA', 'E-2'], [1, 'Seaman', 'SN', 'E-3'],
  [2, 'Petty Officer 3rd Class', 'PO3', 'E-4'], [3.5, 'Petty Officer 2nd Class', 'PO2', 'E-5'],
  [5.5, 'Petty Officer 1st Class', 'PO1', 'E-6'], [8, 'Chief Petty Officer', 'CPO', 'E-7'],
  [11, 'Senior Chief Petty Officer', 'SCPO', 'E-8'], [15, 'Master Chief Petty Officer', 'MCPO', 'E-9'],
  [20, 'Ensign', 'ENS', 'O-1'], [25, 'Lieutenant Junior Grade', 'LTJG', 'O-2'], [30, 'Lieutenant', 'LT', 'O-3'],
  [36, 'Lieutenant Commander', 'LCDR', 'O-4'], [42, 'Commander', 'CDR', 'O-5'], [50, 'Captain', 'CAPT', 'O-6'],
  [58, 'Rear Admiral (lower half)', 'RDML', 'O-7'], [66, 'Rear Admiral', 'RADM', 'O-8'],
  [75, 'Vice Admiral', 'VADM', 'O-9'], [87, 'Admiral', 'ADM', 'O-10'], [100, 'Fleet Admiral', 'FADM', 'O-11'],
].map(([pct, name, abbr, grade]) => Object.freeze({ pct, name, abbr, grade })));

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

/** Journey points a rank needs: its share of the most possible, rounded up. */
export const pointsFor = (rank, journeyMax) => shareOf(rank.pct, journeyMax);

/** A place's weight in the score: its Level, 1-5. */
export const placeWeight = (loc) => Math.min(5, Math.max(1, Number(loc.difficulty) || 1));

/** The score as a percentage, floored to hundredths so it never shows a rank's number early. */
export const scorePct = ({ journey, journeyMax }) => (journeyMax ? Math.floor((journey * 10000) / journeyMax) / 100 : 0);

/** "0.62%", "12%" */
export const formatPct = (pct) => `${Number(pct.toFixed(2))}%`;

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
 * Rank now, from the mastery score. `next` says what the next rank takes: `need` more journey
 * points, its `pct`, and `progress` (0-1) from this rank toward it, for a progress bar.
 * @param {{journey?: number, journeyMax?: number}} stats
 * @returns {{index: number, name: string, next: {name: string, abbr: string, pct: number, need: number, progress: number}|null}}
 */
export function rankFor({ journey = 0, journeyMax = 0 }) {
  let index = 0;
  RANKS.forEach((r, i) => { if (journeyMax && journey >= pointsFor(r, journeyMax)) index = i; });
  const rank = RANKS[index];
  const nextRank = RANKS[index + 1];
  if (!nextRank) return { index, name: rank.name, next: null };
  const from = pointsFor(rank, journeyMax);
  const target = pointsFor(nextRank, journeyMax);
  const progress = target > from ? Math.min(1, Math.max(0, (journey - from) / (target - from))) : 0;
  return { index, name: rank.name, next: { name: nextRank.name, abbr: nextRank.abbr, pct: nextRank.pct, need: Math.max(1, target - journey), progress } };
}

/** "Mastery score 0.62% · Petty Officer 2nd Class at 0.75%" */
export function nextRankLine(next, stats) {
  const score = `Mastery score ${formatPct(scorePct(stats))}`;
  return next ? `${score} · ${next.name} at ${formatPct(next.pct)}` : `${score} · top rank: every place mastered`;
}

/** How ranks are earned, for the Ranks screen. Keep in step with RANKS, rankFor and STEP_WEIGHTS. */
export const RANK_RULES = Object.freeze([
  'Your rank comes from your mastery score: how far every place is along its path to mastered, as a share of all places.',
  'Later steps count more, because they prove you remember. Study 1 point, Cards 1, Name it 1, 2 and 4, Find it and Type it 1, 2, 4, 8 and 22 each. A mastered place has 83.',
  'Harder places count more: each place\'s points are multiplied by its Level, 1 to 5.',
  'Fleet Admiral needs every place mastered. Your rank follows your score both ways: a miss that sends a place back a step can cost a rank, and reviewing earns it back.',
]);

/**
 * Snapshot of everything the rank and badges look at.
 * @param {{locations: object[], progress: object, daily?: object, blitz?: object, routes?: object[], routeStore?: object, points?: {total: number}}} src
 */
export function buildStats({ locations, progress, daily = null, blitz = null, routes = [], routeStore = null, points = null }) {
  const byCategory = {};
  const expert = { total: 0, mastered: 0 };
  let mastered = 0;
  let journey = 0;
  let journeyMax = 0;
  let seen = 0;
  let right = 0;
  let comebacks = 0;
  for (const loc of locations) {
    const row = (byCategory[loc.category] ??= { total: 0, mastered: 0 });
    const p = progress.get(loc.id);
    const isMastered = masteredPlace(p);
    row.total += 1;
    if (loc.difficulty === 5) expert.total += 1;
    journeyMax += placeWeight(loc) * JOURNEY_POINTS;
    if (p) { seen += 1; right += p.right ?? 0; journey += placeWeight(loc) * journeyPoints(p); }
    if (!isMastered) continue;
    row.mastered += 1;
    mastered += 1;
    if (loc.difficulty === 5) expert.mastered += 1;
    if ((p.seen ?? 0) - (p.right ?? 0) >= 3) comebacks += 1;
  }
  return {
    total: locations.length, mastered, journey, journeyMax, seen, right, byCategory, expert, comebacks,
    streak: progress.streak(), activeDays: progress.activeDayCount(),
    dailyPlayed: daily?.playedCount() ?? 0, dailyPerfect: daily?.perfectCount() ?? 0, blitzBest: blitz?.best ?? 0,
    routesTotal: routes.length, routesCleared: routeStore?.clearedCount(routes) ?? 0,
    lifetimePoints: points?.total ?? 0,
  };
}
