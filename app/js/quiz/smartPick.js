import { shuffle } from './random.js';

/**
 * Chooses places for a Smart review round:
 * 1. places due for review, weakest (lowest box) and most overdue first;
 * 2. then places never seen, easiest first, so new users start with the basics;
 * 3. then places not yet due, soonest first.
 * The chosen set is shuffled so the order isn't predictable.
 *
 * @param {object[]} pool locations
 * @param {import('../storage/ProgressStore.js').ProgressStore} progress
 * @param {number} count
 * @param {() => number} [rng]
 */
export function smartPick(pool, progress, count, rng = Math.random) {
  const now = progress.now();
  const due = [];
  const fresh = [];
  const later = [];
  for (const loc of pool) {
    const p = progress.get(loc.id);
    if (!p) fresh.push(loc);
    else if (p.due <= now) due.push({ loc, p });
    else later.push({ loc, p });
  }
  due.sort((a, b) => a.p.box - b.p.box || a.p.due - b.p.due);
  const freshOrdered = shuffle(fresh, rng).sort((a, b) => a.difficulty - b.difficulty);
  later.sort((a, b) => a.p.due - b.p.due);
  const picked = [...due.map((d) => d.loc), ...freshOrdered, ...later.map((d) => d.loc)].slice(0, count);
  return shuffle(picked, rng);
}
