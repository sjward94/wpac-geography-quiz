import { MODES } from './QuestionGenerator.js';
import { CARDS } from './learningPath.js';

/**
 * Points per way of answering: harder ways earn more. How far an answer moves a place
 * is set by the learning path (quiz/learningPath.js), not here.
 * See docs/scoring.md ("Points by mode").
 */

/** Per mode: `weight` multiplies a place's level points (0 = no points). */
export const MODE_RULES = Object.freeze({
  [MODES.MULTIPLE_CHOICE]: Object.freeze({ label: 'Name it', weight: 1 }),
  [MODES.MAP_CLICK]: Object.freeze({ label: 'Find it', weight: 1.5 }),
  [MODES.TYPE_NAME]: Object.freeze({ label: 'Type it', weight: 2 }),
  [CARDS]: Object.freeze({ label: 'Cards', weight: 0 }),
});

/** Points multiplier for a mode. Unknown modes (or none) score by level only. */
export function pointsWeight(mode) {
  const w = MODE_RULES[mode]?.weight;
  return w ? w : 1;
}

/** "Type it ×2" for the results screen, or null when the mode has no points weight. */
export function weightLabel(mode) {
  const r = MODE_RULES[mode];
  return r && r.weight ? `${r.label} ×${r.weight}` : null;
}
