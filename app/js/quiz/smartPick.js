import { shuffle } from './random.js';
import { readiness, weakness, pathPosition, nextDue, pathStep } from './learningPath.js';

/**
 * Chooses places for a Smart review round:
 * 1. places due for review (with a mode: the ones that mode serves now, see
 *    quiz/learningPath.js); with a mode, the ones you miss most in that mode first
 *    (`weakness`), then the least far along the path, then the most overdue;
 * 2. then places never seen, easiest first, so new users start with the basics;
 * 3. then the rest (not yet due, locked, or finished in this mode), soonest due first.
 * The chosen set is shuffled so the order isn't predictable.
 *
 * @param {object[]} pool locations
 * @param {import('../storage/ProgressStore.js').ProgressStore} progress
 * @param {number} count
 * @param {() => number} [rng]
 * @param {string|null} [mode] the mode the round is played in
 */
export function smartPick(pool, progress, count, rng = Math.random, mode = null) {
  const now = progress.now();
  const key = pathStep(mode) ? mode : null;
  const when = (p) => nextDue(p, key, now) ?? Infinity;
  const due = [];
  const fresh = [];
  const later = [];
  for (const loc of pool) {
    const p = progress.get(loc.id);
    if (!p) fresh.push(loc);
    else if (readiness(p, now, mode) === 'due') due.push({ loc, p, w: mode ? weakness(p, mode) : 0, pos: pathPosition(p), at: when(p) });
    else later.push({ loc, p, at: when(p) });
  }
  due.sort((a, b) => b.w - a.w || a.pos - b.pos || a.at - b.at);
  const freshOrdered = shuffle(fresh, rng).sort((a, b) => a.difficulty - b.difficulty);
  later.sort((a, b) => a.at - b.at);
  const picked = [...due.map((d) => d.loc), ...freshOrdered, ...later.map((d) => d.loc)].slice(0, count);
  return shuffle(picked, rng);
}
