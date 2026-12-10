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

export function isLevel(n) {
  return Number.isInteger(n) && n >= 1 && n <= MAX_LEVEL;
}

export function levelInfo(level) {
  return LEVELS[(isLevel(level) ? level : 2) - 1];
}

/** Full points for a place of this difficulty. Unknown difficulty counts as Intermediate. */
export function pointsFor(difficulty) {
  return levelInfo(difficulty).points;
}

/**
 * Points earned for one answer: full when right, half when right after a hint, none otherwise.
 * Always a whole number because every level is a multiple of 10.
 */
export function awardFor({ correct, hinted = false }, difficulty) {
  if (!correct) return 0;
  const full = pointsFor(difficulty);
  return hinted ? full * HINT_SHARE : full;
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
