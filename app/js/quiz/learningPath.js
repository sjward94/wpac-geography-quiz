import { MODES } from './QuestionGenerator.js';

/**
 * The learning path (v1.35.0): every place climbs a ladder in each mode, in order.
 *
 *   Study → Cards → Name it ─┬→ Find it (on the map)
 *                            └→ Type it
 *
 * - Study and Cards are one step each, cleared with "Got it!".
 * - Name it has 3 steps: a first right answer, then right answers 1 and 3 days later.
 * - Find it and Type it have 5: a first right answer, then 1, 3, 7 and 21 days later.
 * - Step k of a mode opens once the mode before it has cleared step k (or all its steps,
 *   if it has fewer). It comes due when its own wait in this mode has passed.
 * - Mastered: the 21-day step cleared in both Find it and Type it. A mastered place is
 *   checked again every 21 days.
 * - A miss shows the answer and drops the place one step in that mode. Two misses in a row
 *   in a mode also drop it one step in the mode before (Study is the floor).
 * - A missed place comes back within a day (MISS_CHECK_MS), however long its step waits. When the
 *   step's own wait is longer, that next-day check only brings the place back into play: right
 *   starts the step's normal wait, so a long step still has to be earned over its full wait.
 *
 * Pure functions on a place's record, so the rules live in one place and are easy to test.
 * docs/ranks-and-mastery.md has the diagram; docs/smart-review.md how rounds are picked.
 */
export const STUDY = 'study';
export const CARDS = 'cards';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
/** After a miss, the earliest the place comes back, so the answer you were just shown isn't the next question. */
export const RETRY_MS = 10 * MINUTE;
/** After a miss, the latest the place comes back. */
export const MISS_CHECK_MS = DAY;
/** A mastered place is checked again this long after its last check. */
export const RECHECK_MS = 21 * DAY;

/**
 * Per mode, in path order:
 * - `gaps`: wait before each step, in ms (step 0, the first right answer, has none).
 * - `prev`: the mode whose steps open this mode's steps.
 * - `recheck`: whether the mode keeps checking a place after its last step (mastery modes).
 * - `color`: the mode's color on buttons, pips and badges (also in css/styles.css as --mode-*).
 * - `tagline`: shown beside the Mode switch. `hint`: on the Smart review button until there's history.
 */
export const LEARNING_PATH = Object.freeze([
  mode({ id: STUDY, label: 'Study', gaps: [0], prev: null, color: '#5b7a99',
    tagline: 'Read the facts, then tap Got it!', hint: 'New places, one at a time' }),
  mode({ id: CARDS, label: 'Cards', gaps: [0], prev: STUDY, color: '#8a5cc2',
    tagline: 'Flip and check yourself, then Got it!', hint: 'Places you have studied' }),
  mode({ id: MODES.MULTIPLE_CHOICE, label: 'Name it', gaps: [0, DAY, 3 * DAY], prev: CARDS, color: '#1f8a8a',
    tagline: 'Pick the name · 3 steps over 4 days', hint: 'Places you have done in Cards' }),
  mode({ id: MODES.MAP_CLICK, label: 'Find it', gaps: [0, DAY, 3 * DAY, 7 * DAY, 21 * DAY], prev: MODES.MULTIPLE_CHOICE, color: '#d0701c', recheck: true,
    tagline: 'Find it on the map · 5 steps over 32 days', hint: 'Places you can name' }),
  mode({ id: MODES.TYPE_NAME, label: 'Type it', gaps: [0, DAY, 3 * DAY, 7 * DAY, 21 * DAY], prev: MODES.MULTIPLE_CHOICE, color: '#2e8b3e', recheck: true,
    tagline: 'Spell it from memory · 5 steps over 32 days', hint: 'Places you can name' }),
]);

function mode(m) {
  return Object.freeze({ recheck: false, ...m, steps: m.gaps.length, gaps: Object.freeze(m.gaps) });
}

const BY_ID = new Map(LEARNING_PATH.map((m, i) => [m.id, Object.freeze({ ...m, step: i + 1 })]));
/** The two modes whose last steps make a place mastered. */
export const MASTERY_MODES = Object.freeze([MODES.MAP_CLICK, MODES.TYPE_NAME]);

/** The path entry for a mode, with its `step` (1-5). Unknown modes (e.g. blitz) get null. */
export function pathStep(id) {
  return BY_ID.get(id) ?? null;
}

/** "3 of 5 · Pick the name · 3 steps over 4 days" */
export function modeNote(id) {
  const m = pathStep(id);
  return m ? `${m.step} of ${LEARNING_PATH.length} · ${m.tagline}` : '';
}

/** Modes that open from this one (Name it opens both Find it and Type it). */
export function nextModes(id) {
  return LEARNING_PATH.filter((m) => m.prev === id);
}

/**
 * A place's state in one mode: `cleared` steps (0..steps), when the next step is `due`
 * (ms), and `misses` in a row. `relearn`: missed at a long step, so the next check brings it back
 * into play without clearing the step. A mode never answered in is 0 cleared, due now.
 * @param {{k?: Object<string, [number, number, number, 1?]>}|null} p
 */
export function modeState(p, id) {
  const [cleared = 0, due = 0, misses = 0, relearn = 0] = p?.k?.[id] ?? [];
  return { cleared, due, misses, relearn: Boolean(relearn) };
}

/** The stored form of a mode's state; `relearn` is kept only when set. */
function pack({ cleared, due, misses, relearn }) {
  return relearn ? [cleared, due, misses, 1] : [cleared, due, misses];
}

/** A mode's state after a miss that leaves `cleared` steps: back within a day, or sooner if its wait is shorter. */
function missed(m, cleared, misses, now) {
  const gap = Math.max(m.gaps[Math.min(cleared, m.steps - 1)], RETRY_MS);
  return pack({ cleared, due: now + Math.min(gap, MISS_CHECK_MS), misses, relearn: gap > MISS_CHECK_MS });
}

/** Steps cleared in a mode. */
export const cleared = (p, id) => modeState(p, id).cleared;

/** Whether the mode has cleared all its steps for this place. */
export function isDone(p, id) {
  return cleared(p, id) >= pathStep(id).steps;
}

/** Mastered: the last (21-day) step cleared in both Find it and Type it. */
export function isMastered(p) {
  return !!p && MASTERY_MODES.every((id) => isDone(p, id));
}

/**
 * Whether the mode before has cleared enough for this mode's next step:
 * step k needs step k there, or all of that mode's steps if it has fewer.
 */
export function isOpen(p, id) {
  const m = pathStep(id);
  if (!m?.prev) return true;
  const need = Math.min(cleared(p, id) + 1, pathStep(m.prev).steps);
  return cleared(p, m.prev) >= need;
}

/**
 * Whether Smart review in this mode asks about the place now, and why not:
 * `due` (ask now), `waiting` (open, its wait isn't over), `locked` (the mode before
 * hasn't cleared this step), `done` (all steps cleared and no rechecks: it's waiting on a later mode).
 */
export function modeStatus(p, id, now) {
  const m = pathStep(id);
  const s = modeState(p, id);
  if (s.cleared >= m.steps && !m.recheck) return 'done';
  if (!isOpen(p, id)) return 'locked';
  return s.due <= now ? 'due' : 'waiting';
}

/**
 * Whether Smart review in `id` serves this place now.
 * @param {object|null} p the place's progress record, or null if never seen
 * @param {number} now
 * @param {string|null} id null = any mode
 * @returns {'fresh'|'due'|'waiting'|'other'} `waiting`: will be served once due;
 *   `other`: locked, or done in this mode
 */
export function readiness(p, now, id = null) {
  if (!id) {
    if (!p) return 'fresh';
    const all = LEARNING_PATH.map((m) => modeStatus(p, m.id, now));
    return all.includes('due') ? 'due' : all.includes('waiting') ? 'waiting' : 'other';
  }
  if (!pathStep(id)) return readiness(p, now, null);
  if (!p) return id === STUDY ? 'fresh' : 'other';
  const s = modeStatus(p, id, now);
  return s === 'due' || s === 'waiting' ? s : 'other';
}

/** When the place's next step in this mode is due (ms). */
export function dueAt(p, id) {
  return modeState(p, id).due;
}

/**
 * When the place's next step comes due: in `id`, or with no mode the soonest among modes
 * that are open and waiting. Null when nothing is waiting.
 */
export function nextDue(p, id, now) {
  if (id) return dueAt(p, id);
  const waits = LEARNING_PATH.filter((m) => modeStatus(p, m.id, now) === 'waiting').map((m) => dueAt(p, m.id));
  return waits.length ? Math.min(...waits) : null;
}

/**
 * Journey points per step, by mode (Stephen, 12-19): a step counts by how long it proves the place
 * was remembered, so the 21-day steps carry most of the weight. One place's journey is 83 points.
 */
export const STEP_WEIGHTS = Object.freeze({
  [STUDY]: Object.freeze([1]),
  [CARDS]: Object.freeze([1]),
  [MODES.MULTIPLE_CHOICE]: Object.freeze([1, 2, 4]),
  [MODES.MAP_CLICK]: Object.freeze([1, 2, 4, 8, 22]),
  [MODES.TYPE_NAME]: Object.freeze([1, 2, 4, 8, 22]),
});

/** Journey points for a fully mastered place (83). */
export const JOURNEY_POINTS = LEARNING_PATH.reduce((n, m) => n + STEP_WEIGHTS[m.id].reduce((a, b) => a + b, 0), 0);

/** Journey points a place has earned: the weights of the steps it has cleared in every mode (0-83). */
export function journeyPoints(p) {
  return LEARNING_PATH.reduce((n, m) => n + STEP_WEIGHTS[m.id].slice(0, Math.min(cleared(p, m.id), m.steps)).reduce((a, b) => a + b, 0), 0);
}

/** Total steps cleared along the whole path (0-15), for "weakest first" ordering. */
export function pathPosition(p) {
  return LEARNING_PATH.reduce((s, m) => s + Math.min(cleared(p, m.id), m.steps), 0);
}

/** The furthest mode the place has reached, for Progress: the first mode not done (Find it/Type it share a stage). */
export function stageOf(p) {
  if (!p) return null;
  if (isMastered(p)) return 'mastered';
  for (const m of LEARNING_PATH) if (!isDone(p, m.id)) return m.id === MODES.TYPE_NAME ? MODES.MAP_CLICK : m.id;
  return 'mastered';
}

/**
 * Applies one answer in `id` to a record's ladders and returns the new `k` and what happened:
 * - `up` (step cleared), `mastered` (that made it mastered), `renewed` (a mastered place's recheck),
 * - `relearned` (right at the next-day check after a miss: the step's normal wait starts again),
 * - `early` (right, but not due), `hinted` (right after a hint: no step), `locked` (mode not open yet),
 *   `done` (mode finished: nothing left to clear here),
 * - `close` (a close miss: a map tap in partial-credit range or a 60%+ alike spelling; holds the step, its wait and the misses count),
 * - `back` (miss: one step down), `sentBack` (second miss in a row: also one step down in the mode before),
 *   `miss` (missed on the first step: nowhere to drop).
 * Modes off the path (blitz, null) change nothing.
 */
export function applyAnswer(p, id, { correct, hinted = false, close = false, now }) {
  const m = pathStep(id);
  const k = { ...(p?.k ?? {}) };
  if (!m) return { k, outcome: 'off-path' };
  const s = modeState(p, id);
  const status = modeStatus(p, id, now);
  if (status === 'locked') return { k, outcome: 'locked' };
  if (correct) {
    if (status === 'done') return { k, outcome: 'done' };
    if (hinted) { k[id] = pack({ ...s, misses: 0 }); return { k, outcome: 'hinted' }; }
    if (s.due > now) { k[id] = pack({ ...s, misses: 0 }); return { k, outcome: 'early' }; }
    if (s.relearn) { k[id] = [s.cleared, now + m.gaps[s.cleared], 0]; return { k, outcome: 'relearned' }; }
    if (s.cleared >= m.steps) { k[id] = [m.steps, now + RECHECK_MS, 0]; return { k, outcome: 'renewed' }; }
    const next = Math.min(s.cleared + 1, m.steps);
    const due = next < m.steps ? now + m.gaps[next] : now + RECHECK_MS;
    k[id] = [next, due, 0];
    return { k, outcome: isMastered({ k }) ? 'mastered' : 'up' };
  }
  if (close) { k[id] = pack(s); return { k, outcome: 'close' }; }
  const down = Math.max(s.cleared - 1, 0);
  const misses = s.misses + 1;
  if (misses >= 2 && m.prev) {
    const before = modeState(p, m.prev);
    k[m.prev] = [Math.max(before.cleared - 1, 0), now, 0];
    k[id] = missed(m, down, 0, now);
    return { k, outcome: 'sentBack' };
  }
  k[id] = missed(m, down, misses, now);
  return { k, outcome: s.cleared ? 'back' : 'miss' };
}

/**
 * "Got it!" in Study or Cards: clears the mode's one step when it's open.
 * @returns {{k: object, outcome: 'up'|'locked'|'done'}}
 */
export function applyGotIt(p, id, now) {
  const k = { ...(p?.k ?? {}) };
  if (isDone(p, id)) return { k, outcome: 'done' };
  if (!isOpen(p, id)) return { k, outcome: 'locked' };
  k[id] = [1, now, 0];
  return { k, outcome: 'up' };
}

/**
 * Ladders for a record saved before v1.35.0 (one shared Leitner box 0-4): every mode starts
 * at the matching step, so nobody starts from zero. Box b meant b spaced right answers, so
 * Name it gets min(b, 3) and Find it and Type it get b. Box 4 (mastered) stays mastered:
 * both get the 21-day step, due on the old 21-day date.
 * @param {{box?: number, due?: number}} old
 */
export function migrateBox(old) {
  const box = Math.max(0, Math.min(4, Number(old.box) || 0));
  const due = Number(old.due) || 0;
  const top = box >= 4 ? 5 : box;
  const nameIt = Math.min(box, 3);
  return {
    [STUDY]: [1, 0, 0],
    [CARDS]: [1, 0, 0],
    [MODES.MULTIPLE_CHOICE]: [nameIt, nameIt >= 3 ? 0 : due, 0],
    [MODES.MAP_CLICK]: [top, due, 0],
    [MODES.TYPE_NAME]: [top, due, 0],
  };
}

/**
 * Levels a place can be reset to (Stephen, 12-20), lowest first. `k` gives the steps cleared per mode
 * at that level: everything before it done, nothing from it on. Find & Type steps 2-5 keep the
 * earlier Find it and Type it steps.
 */
export const RESET_LEVELS = Object.freeze([
  resetLevel('new', 'New: start over at Study', { }),
  resetLevel('cards', 'Cards', { [STUDY]: 1 }),
  resetLevel('name-it', 'Name it', { [STUDY]: 1, [CARDS]: 1 }),
  ...['first answer', '1-day check', '3-day check', '7-day check', '21-day check'].map((what, i) => resetLevel(
    `find-type-${i + 1}`, `Find & Type step ${i + 1} (${what})`,
    { [STUDY]: 1, [CARDS]: 1, [MODES.MULTIPLE_CHOICE]: 3, [MODES.MAP_CLICK]: i, [MODES.TYPE_NAME]: i },
  )),
]);

function resetLevel(id, label, steps) {
  return Object.freeze({ id, label, steps: Object.freeze(steps) });
}

/**
 * Sends a place back to a reset level. It never moves a place up: each mode keeps the lower of
 * its steps and the level's. A mode that drops comes due now with its misses cleared; a mode
 * that doesn't keep its state.
 * @returns {{k: object, moved: boolean}} the new `k`, and whether any mode dropped
 */
export function resetTo(p, levelId, now) {
  const level = RESET_LEVELS.find((l) => l.id === levelId);
  if (!level) throw new Error(`Unknown reset level: ${levelId}`);
  const k = {};
  let moved = false;
  for (const m of LEARNING_PATH) {
    const s = modeState(p, m.id);
    const target = level.steps[m.id] ?? 0;
    if (s.cleared > target) { k[m.id] = [target, now, 0]; moved = true; } else if (p?.k?.[m.id]) k[m.id] = pack(s);
  }
  return { k, moved };
}

/** Right answers a place needs in each of Find it and Type it to be mastered on the current path. */
const PATH_RIGHTS = 5;

/**
 * Mastered under the rules before v1.35.0: kept as mastered when the path came in, but with fewer
 * right answers in Find it or Type it than the path needs (counts per mode began in v1.34.0).
 */
export function isCarriedOver(p) {
  return isMastered(p) && MASTERY_MODES.some((id) => (p.m?.[id]?.[1] ?? 0) < PATH_RIGHTS);
}

/**
 * How weak a place is in one mode, 0-1: misses in that mode, smoothed so a place never
 * tried in this mode (0.5) comes before one you got right here (0.25 after one right).
 * @param {{m?: Object<string, [number, number]>}|null} p
 */
export function weakness(p, id) {
  const [seen, right] = p?.m?.[id] ?? [0, 0];
  return (seen - right + 0.5) / (seen + 1);
}
