import { MODES } from './QuestionGenerator.js';
import { MASTERED_BOX } from '../storage/ProgressStore.js';

/**
 * The modes in the order people usually learn a place: look at it, test yourself,
 * pick its name, find it on the map, then name it from memory. Each mode's Smart review
 * serves only the places that mode can help with now (see docs/smart-review.md).
 *
 * Ids match ui/MenuView.js STUDY and modes/CardsMode.js CARDS (kept as strings here so
 * this module has no UI imports; a test checks they match).
 */
export const STUDY = 'study';
export const CARDS = 'cards';

/**
 * Per mode, in path order:
 * - `boxes`: [lowest, highest] mastery step a seen place may be on to be served.
 * - `fresh`: whether never-seen places are served.
 * - `dueOnly`: false for Study and Cards, which serve missed places straight away
 *   (they don't move places up, so there's nothing to space out).
 * - `scope`: the steps it serves, for the caught-up screen. `tagline`: shown beside the Mode switch. `hint`: shown on the Smart review button
 *   until there's history.
 */
export const LEARNING_PATH = Object.freeze([
  Object.freeze({ id: STUDY, label: 'Study', boxes: [0, 0], fresh: true, dueOnly: false,
    scope: 'new places and ones on step 0', tagline: 'Look around and read the facts', hint: 'New places and ones you just missed' }),
  Object.freeze({ id: CARDS, label: 'Cards', boxes: [0, 0], fresh: true, dueOnly: false,
    scope: 'new places and ones on step 0', tagline: 'Test yourself, no score', hint: 'New places and ones you just missed' }),
  // Name it can move a place up to step 3, so it serves places on steps 0-2.
  Object.freeze({ id: MODES.MULTIPLE_CHOICE, label: 'Name it', boxes: [0, MASTERED_BOX - 2], fresh: true, dueOnly: true,
    scope: 'places on steps 0-2', tagline: 'Pick the name · takes places up to step 3', hint: 'Due places on steps 0-2, then new ones' }),
  Object.freeze({ id: MODES.MAP_CLICK, label: 'On map', boxes: [0, MASTERED_BOX], fresh: true, dueOnly: true,
    scope: 'places on every step', tagline: 'Find it on the map · can master', hint: 'Due places, the ones you miss on the map first' }),
  // Typing from memory is for places you already know a little: step 2 and up.
  Object.freeze({ id: MODES.TYPE_NAME, label: 'Type it', boxes: [2, MASTERED_BOX], fresh: false, dueOnly: true,
    scope: 'places on step 2 and up', tagline: 'Spell it from memory · can master', hint: 'Due places from step 2 up' }),
]);

const BY_ID = new Map(LEARNING_PATH.map((m, i) => [m.id, { ...m, step: i + 1 }]));

/** The path entry for a mode, with its `step` (1-5). Unknown modes (e.g. blitz) get null. */
export function pathStep(mode) {
  return BY_ID.get(mode) ?? null;
}

/** "3 · Pick the name · takes places up to step 3" */
export function modeNote(mode) {
  const m = pathStep(mode);
  return m ? `${m.step} of ${LEARNING_PATH.length} · ${m.tagline}` : '';
}

/**
 * Whether Smart review in `mode` serves this place now.
 * @param {{box: number, due: number}|null} p the place's progress record, or null if never seen
 * @param {number} now
 * @param {string|null} mode null = any mode (the old, mode-blind rule: due or new)
 * @returns {'fresh'|'due'|'waiting'|'other'} `waiting`: will be served once due;
 *   `other`: on a step this mode doesn't serve
 */
export function readiness(p, now, mode = null) {
  const m = mode ? pathStep(mode) : null;
  if (!p) return !m || m.fresh ? 'fresh' : 'other';
  if (m && (p.box < m.boxes[0] || p.box > m.boxes[1])) return 'other';
  if (m && !m.dueOnly) return 'due';
  return p.due <= now ? 'due' : 'waiting';
}

/**
 * How weak a place is in one mode, 0-1: misses in that mode, smoothed so a place never
 * tried in this mode (0.5) comes before one you got right here (0.25 after one right).
 * @param {{m?: Object<string, [number, number]>}|null} p
 */
export function weakness(p, mode) {
  const [seen, right] = p?.m?.[mode] ?? [0, 0];
  return (seen - right + 0.5) / (seen + 1);
}
