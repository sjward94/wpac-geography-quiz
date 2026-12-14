import { describe, it, expect } from 'vitest';
import { MODE_RULES, pointsWeight, weightLabel } from '../../app/js/quiz/modeRules.js';
import { MODES } from '../../app/js/quiz/QuestionGenerator.js';
import { CARDS } from '../../app/js/modes/CardsMode.js';

describe('mode rules', () => {
  it('weighs points by how hard the mode is: Name it x1, Find it x1.5, Type it x2', () => {
    expect(pointsWeight(MODES.MULTIPLE_CHOICE)).toBe(1);
    expect(pointsWeight(MODES.MAP_CLICK)).toBe(1.5);
    expect(pointsWeight(MODES.TYPE_NAME)).toBe(2);
  });

  it('scores by level only when there is no mode, an unknown one, or a mode without points', () => {
    expect([null, undefined, 'something-new', CARDS].map(pointsWeight)).toEqual([1, 1, 1, 1]);
  });

  it('keeps every weighted level score a multiple of 5', () => {
    for (const { weight } of Object.values(MODE_RULES).filter((r) => r.weight)) {
      for (const level of [1, 2, 3, 4, 5]) expect((10 * level * weight) % 5).toBe(0);
    }
  });

  it('labels the weight for the results screen, and nothing for cards', () => {
    expect(weightLabel(MODES.TYPE_NAME)).toBe('Type it ×2');
    expect(weightLabel(MODES.MAP_CLICK)).toBe('Find it ×1.5');
    expect(weightLabel(CARDS)).toBeNull();
    expect(weightLabel(null)).toBeNull();
  });
});
