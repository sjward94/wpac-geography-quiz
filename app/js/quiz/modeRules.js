import { MODES } from './QuestionGenerator.js';
import { MASTERED_BOX } from '../storage/ProgressStore.js';
import { CARDS } from '../modes/CardsMode.js';

/**
 * How much each way of answering counts. Harder ways earn more points, and only
 * finding a place on the map or typing its name can take it to mastered.
 * See docs/scoring.md ("Points by mode") and docs/ranks-and-mastery.md.
 */

/**
 * Per mode: `weight` multiplies a place's level points; `maxBox` is the highest mastery
 * step a right answer in this mode can move a place up to (0 = never moves it up).
 */
export const MODE_RULES = Object.freeze({
  [MODES.MULTIPLE_CHOICE]: Object.freeze({ label: 'Name it', weight: 1, maxBox: MASTERED_BOX - 1 }),
  [MODES.MAP_CLICK]: Object.freeze({ label: 'On map', weight: 1.5, maxBox: MASTERED_BOX }),
  [MODES.TYPE_NAME]: Object.freeze({ label: 'Type it', weight: 2, maxBox: MASTERED_BOX }),
  // Flashcards are self-graded: "Knew it" never moves a place up ("Again" still sends it back).
  [CARDS]: Object.freeze({ label: 'Cards', weight: 0, maxBox: 0 }),
});

/** Points multiplier for a mode. Unknown modes (or none) score by level only. */
export function pointsWeight(mode) {
  const w = MODE_RULES[mode]?.weight;
  return w ? w : 1;
}

/** Highest step a right answer in this mode can move a place up to. Unknown modes count fully. */
export function masteryCap(mode) {
  return MODE_RULES[mode]?.maxBox ?? MASTERED_BOX;
}

/** "Type it ×2" for the results screen, or null when the mode has no points weight. */
export function weightLabel(mode) {
  const r = MODE_RULES[mode];
  return r && r.weight ? `${r.label} ×${r.weight}` : null;
}
