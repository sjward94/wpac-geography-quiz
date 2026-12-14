import { LEARNING_PATH, readiness, nextDue, modeStatus, pathStep } from './learningPath.js';

/** A full Smart review round; the "caught up" note says when this many places will be ready. */
export const ROUND_SIZE = 10;
const TOP_LEVEL = 5;
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/**
 * Splits a pool for Smart review in one mode: `ready` is every place the mode serves now
 * (due, or never seen in Study, see quiz/learningPath.js); `waiting` holds the due times of
 * places open in this mode that aren't due yet, soonest first; `other` counts the rest,
 * split into `locked` (an earlier mode hasn't cleared the step) and `done` (finished here).
 *
 * @param {object[]} pool locations
 * @param {import('../storage/ProgressStore.js').ProgressStore} progress
 * @param {string|null} [mode] null = any mode (due or never seen)
 */
export function reviewQueue(pool, progress, mode = null) {
  const now = progress.now();
  const ready = [];
  const waiting = [];
  let fresh = 0;
  let locked = 0;
  let done = 0;
  const onPath = !!pathStep(mode);
  for (const loc of pool) {
    const p = progress.get(loc.id);
    const r = readiness(p, now, mode);
    if (r === 'fresh') { fresh += 1; ready.push(loc); } else if (r === 'due') ready.push(loc);
    else if (r === 'waiting') waiting.push(nextDue(p, onPath ? mode : null, now));
    else if (onPath && p && modeStatus(p, mode, now) === 'done') done += 1;
    else locked += 1;
  }
  waiting.sort((a, b) => a - b);
  return { now, total: pool.length, ready, fresh, due: ready.length - fresh, waiting, other: locked + done, locked, done };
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
 * What to tell someone with nothing left to review in `mode` at `level`: another mode
 * with places ready at this level (`nextMode`), the next level with places
 * to learn in this mode, and when more come due here.
 *
 * @param {number} level 1-5
 * @param {(level: number, mode?: string|null) => ReturnType<typeof reviewQueue>} queueAt
 * @param {string|null} [mode]
 */
export function caughtUpPlan(level, queueAt, mode = null) {
  const here = queueAt(level, mode);
  const all = mode ? queueAt(level, null) : here;
  let bumpTo = null;
  for (let l = level + 1; l <= TOP_LEVEL && !bumpTo; l++) {
    const q = queueAt(l, mode);
    if (q.ready.length) bumpTo = { level: l, fresh: q.fresh, due: q.due };
  }
  const nextMode = mode ? suggestMode(mode, (m) => queueAt(level, m).ready.length) : null;
  return {
    level,
    mode,
    seen: here.total - all.fresh,
    total: here.total,
    other: here.other,
    locked: here.locked,
    done: here.done,
    seenEverything: queueAt(TOP_LEVEL, null).fresh === 0,
    bumpTo,
    nextMode,
    batches: nextBatches(here),
  };
}

/**
 * Another mode with places ready: the first one further along the learning path, else
 * the nearest earlier one.
 *
 * @param {string} mode
 * @param {(mode: string) => number} readyIn
 * @returns {{mode: string, label: string, ready: number} | null}
 */
export function suggestMode(mode, readyIn) {
  const at = LEARNING_PATH.findIndex((m) => m.id === mode);
  const later = LEARNING_PATH.slice(at + 1);
  const earlier = LEARNING_PATH.slice(0, Math.max(at, 0)).reverse();
  for (const m of [...later, ...earlier]) {
    const ready = readyIn(m.id);
    if (ready) return { mode: m.id, label: m.label, ready };
  }
  return null;
}

/**
 * Where "Continue learning" goes, from each mode's counts in path order: the first mode with
 * places already started that are ready (`ready - fresh`: reviews before new places), else the
 * first with any ready (new places in Study). Null when nothing is ready.
 * @template {{ready: number, fresh: number}} T
 * @param {T[]} modes
 * @returns {T|null}
 */
export function continueMode(modes) {
  return modes.find((m) => m.ready - m.fresh > 0) ?? modes.find((m) => m.ready > 0) ?? null;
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
