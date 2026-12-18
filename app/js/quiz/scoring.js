import { pointsWeight } from './modeRules.js';

/**
 * Difficulty levels and points. One place for the scale so rounds, the daily
 * challenge, the leaderboard and group sessions all score the same way.
 * See docs/scoring.md.
 */

/** Five levels; each place is worth 10 points per level. */
export const LEVELS = Object.freeze([
  Object.freeze({ level: 1, label: 'Basic', hint: 'The essentials', points: 10 }),
  Object.freeze({ level: 2, label: 'Intermediate', hint: 'Well-known places', points: 20 }),
  Object.freeze({ level: 3, label: 'Proficient', hint: 'Less familiar places', points: 30 }),
  Object.freeze({ level: 4, label: 'Advanced', hint: 'Specialist places', points: 40 }),
  Object.freeze({ level: 5, label: 'Expert', hint: 'Every place', points: 50 }),
]);

export const MAX_LEVEL = LEVELS.length;

/** Share of the points kept when a hint was used and the answer was still right. */
export const HINT_SHARE = 0.5;

/** Share of the points for a wrong map tap that was close to the right place. */
export const CLOSE_SHARE = 0.5;

/** "Close" on the map: within this margin of the place, growing with its size (a quarter of its extent). */
export const CLOSE_KM = Object.freeze({ min: 50, max: 150, shareOfSize: 0.25 });

/** How near (km) a wrong tap must be to a place of this size (km across) to count as close. */
/** Type it: spelling less alike than this (see answerMatch.similarity) earns nothing. */
export const SPELLING_MIN = 0.6;

/**
 * Type it points before any hint: full for the exact name, otherwise full x similarity rounded to the
 * nearest 5 (at least 5), and none under SPELLING_MIN. Worked in whole hundredths so it matches the server.
 */
export function spellingPoints(full, similarity) {
  const pct = Math.floor(similarity * 100 + 1e-9);
  if (pct >= 100) return full;
  if (pct < SPELLING_MIN * 100) return 0;
  return Math.min(full, Math.max(5, Math.round((full * pct) / 500) * 5));
}

export function closeMarginKm(sizeKm) {
  return Math.min(CLOSE_KM.max, Math.max(CLOSE_KM.min, sizeKm * CLOSE_KM.shareOfSize));
}

export function isLevel(n) {
  return Number.isInteger(n) && n >= 1 && n <= MAX_LEVEL;
}

export function levelInfo(level) {
  return LEVELS[(isLevel(level) ? level : 2) - 1];
}

/**
 * Full points for a place of this difficulty, times the mode's weight (Name it x1, Find it x1.5,
 * Type it x2; see modeRules.js). No mode = level points only (the daily and group sessions,
 * where everyone plays the same way). Unknown difficulty counts as Intermediate.
 * Weighted points stay multiples of 5.
 */
export function pointsFor(difficulty, mode = null) {
  return levelInfo(difficulty).points * pointsWeight(mode);
}

/**
 * Points earned for one answer: full when right, half when right after a hint or when a map
 * tap was close (see closeMarginKm), a quarter when close after a hint, none otherwise.
 * Typed answers pass `spelling` (0 to 1) instead: points slide with it (see spellingPoints),
 * then halve after a hint.
 * Partial points are rounded down to a multiple of 5, but never below 5, so they stay
 * whole numbers the leaderboard and sessions accept.
 */
export function awardFor({ correct, hinted = false, close = false, spelling = null }, difficulty, mode = null) {
  const full = pointsFor(difficulty, mode);
  const halve = (pts) => Math.max(5, Math.floor((pts * HINT_SHARE) / 5) * 5);
  if (spelling != null) {
    const pts = spellingPoints(full, spelling);
    return pts && hinted ? halve(pts) : pts;
  }
  if (!correct && !close) return 0;
  const share = (correct ? 1 : CLOSE_SHARE) * (hinted ? HINT_SHARE : 1);
  if (share === 1) return full;
  return Math.max(5, Math.floor((full * share) / 5) * 5);
}

/**
 * The 1-3 band a level had before the 5-level scale (1 -> 1, 2-3 -> 2, 4-5 -> 3).
 * The daily challenge mixes by band so its picks didn't change with the new scale.
 */
export function legacyBand(level) {
  return level <= 1 ? 1 : level <= 3 ? 2 : 3;
}

/** A saved 1-3 level setting on the new scale: Basic stays Basic, the old top level still means everything. */
export function fromLegacyLevel(old) {
  return { 1: 1, 2: 3, 3: 5 }[old] ?? null;
}
