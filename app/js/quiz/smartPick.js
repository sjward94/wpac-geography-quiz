import { shuffle } from './random.js';
import { readiness, weakness } from './learningPath.js';

/**
 * Chooses places for a Smart review round:
 * 1. places due for review (with a mode: the ones that mode serves now, so Study and
 *    Cards put just-missed places first and Name it skips steps it can't move); with a mode, the ones you miss most in that mode first
 *    (quiz/learningPath.js `weakness`), then the weakest (lowest step), then the most overdue;
 * 2. then places never seen, easiest first, so new users start with the basics;
 * 3. then the rest (not yet due, or on a step another mode serves), soonest due first.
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
  const due = [];
  const fresh = [];
  const later = [];
  for (const loc of pool) {
    const p = progress.get(loc.id);
    if (!p) fresh.push(loc);
    else if (readiness(p, now, mode) === 'due') due.push({ loc, p, w: mode ? weakness(p, mode) : 0 });
    else later.push({ loc, p });
  }
  due.sort((a, b) => b.w - a.w || a.p.box - b.p.box || a.p.due - b.p.due);
  const freshOrdered = shuffle(fresh, rng).sort((a, b) => a.difficulty - b.difficulty);
  later.sort((a, b) => a.p.due - b.p.due);
  const picked = [...due.map((d) => d.loc), ...freshOrdered, ...later.map((d) => d.loc)].slice(0, count);
  return shuffle(picked, rng);
}
