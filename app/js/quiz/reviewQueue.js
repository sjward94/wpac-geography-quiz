/** A full Smart review round; the "caught up" note says when this many places will be ready. */
export const ROUND_SIZE = 10;
const TOP_LEVEL = 5;
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/**
 * Splits a pool for Smart review: `ready` is every place that is due or never seen;
 * `waiting` holds the due times of the rest, soonest first.
 *
 * @param {object[]} pool locations
 * @param {import('../storage/ProgressStore.js').ProgressStore} progress
 */
export function reviewQueue(pool, progress) {
  const now = progress.now();
  const ready = [];
  const waiting = [];
  let fresh = 0;
  for (const loc of pool) {
    const p = progress.get(loc.id);
    if (!p) { fresh += 1; ready.push(loc); } else if (p.due <= now) ready.push(loc);
    else waiting.push(p.due);
  }
  waiting.sort((a, b) => a - b);
  return { now, total: pool.length, ready, fresh, due: ready.length - fresh, waiting };
}

/**
 * When the next places come due: the soonest group, and when a full round's worth
 * (or every place, if there are fewer) will be ready. Times are ms from now.
 *
 * @returns {{next: {count: number, inMs: number}, round: {count: number, inMs: number}} | null}
 */
export function nextBatches({ now, waiting }, size = ROUND_SIZE) {
  if (!waiting.length) return null;
  const first = waiting[0];
  const next = { count: waiting.filter((t) => t === first).length, inMs: first - now };
  const n = Math.min(size, waiting.length);
  return { next, round: { count: n, inMs: waiting[n - 1] - now } };
}

/**
 * What to tell someone with nothing left to review at `level`.
 * Nothing ready means every place at this level has been seen.
 *
 * @param {number} level 1-5
 * @param {(level: number) => ReturnType<typeof reviewQueue>} queueAt
 */
export function caughtUpPlan(level, queueAt) {
  const here = queueAt(level);
  let bumpTo = null;
  for (let l = level + 1; l <= TOP_LEVEL && !bumpTo; l++) {
    const q = queueAt(l);
    if (q.ready.length) bumpTo = { level: l, fresh: q.fresh, due: q.due };
  }
  return {
    level,
    seen: here.total,
    seenEverything: queueAt(TOP_LEVEL).fresh === 0,
    bumpTo,
    batches: nextBatches(here),
  };
}

/** "8 min", "3 h", "2 days": rounded up so the places are ready by then. */
export function formatWait(ms) {
  if (ms < MINUTE) return 'under a minute';
  if (ms < HOUR) return `${Math.ceil(ms / MINUTE)} min`;
  if (ms < 2 * DAY) return `${Math.ceil(ms / HOUR)} h`;
  return `${Math.ceil(ms / DAY)} days`;
}

/** "1 place ready in 8 min" */
export function readyText({ count, inMs }) {
  return `${count} ${count === 1 ? 'place' : 'places'} ready in ${formatWait(inMs)}`;
}
