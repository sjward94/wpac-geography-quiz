import { describe, it, expect } from 'vitest';
import { LEARNING_PATH, STUDY, CARDS, pathStep, modeNote, readiness, weakness } from '../../app/js/quiz/learningPath.js';
import { CARDS as CARDS_MODE } from '../../app/js/modes/CardsMode.js';
import { STUDY as STUDY_MENU } from '../../app/js/ui/MenuView.js';
import { MODE_RULES } from '../../app/js/quiz/modeRules.js';
import { MODES } from '../../app/js/quiz/QuestionGenerator.js';
import { MASTERED_BOX } from '../../app/js/storage/ProgressStore.js';

const NOW = 1_000;
const due = (box) => ({ box, due: NOW - 1 });
const later = (box) => ({ box, due: NOW + 1 });

describe('learning path', () => {
  it('runs Study, Cards, Name it, On map, Type it, using the ids the app uses', () => {
    expect(LEARNING_PATH.map((m) => m.label)).toEqual(['Study', 'Cards', 'Name it', 'On map', 'Type it']);
    expect(CARDS).toBe(CARDS_MODE);
    expect(STUDY).toBe(STUDY_MENU);
    expect(modeNote(MODES.MULTIPLE_CHOICE)).toBe('3 of 5 · Pick the name · takes places up to step 3');
    expect(pathStep('blitz')).toBeNull();
  });

  it('has Name it serve only the steps a right Name it answer can move up', () => {
    const top = pathStep(MODES.MULTIPLE_CHOICE).boxes[1];
    expect(top).toBe(MODE_RULES[MODES.MULTIPLE_CHOICE].maxBox - 1);
    expect(readiness(due(top), NOW, MODES.MULTIPLE_CHOICE)).toBe('due');
    expect(readiness(due(top + 1), NOW, MODES.MULTIPLE_CHOICE)).toBe('other');
  });

  it('has Type it skip new places and early steps, but renew mastered ones', () => {
    expect(readiness(null, NOW, MODES.TYPE_NAME)).toBe('other');
    expect(readiness(due(1), NOW, MODES.TYPE_NAME)).toBe('other');
    expect(readiness(due(2), NOW, MODES.TYPE_NAME)).toBe('due');
    expect(readiness(due(MASTERED_BOX), NOW, MODES.TYPE_NAME)).toBe('due');
    expect(readiness(later(3), NOW, MODES.TYPE_NAME)).toBe('waiting');
  });

  it('has Study and Cards serve just-missed places at once, and nothing already moving up', () => {
    for (const mode of [STUDY, CARDS]) {
      expect(readiness(null, NOW, mode)).toBe('fresh');
      expect(readiness(later(0), NOW, mode)).toBe('due');
      expect(readiness(due(1), NOW, mode)).toBe('other');
    }
  });

  it('keeps the old rule (due or new) with no mode', () => {
    expect(readiness(null, NOW)).toBe('fresh');
    expect(readiness(due(4), NOW)).toBe('due');
    expect(readiness(later(0), NOW)).toBe('waiting');
  });

  it('rates places missed in a mode weakest, untried ones next, right ones last', () => {
    const missed = { m: { 'map-click': [2, 0] } };
    const untried = { m: { 'multiple-choice': [3, 3] } };
    const right = { m: { 'map-click': [1, 1] } };
    const w = (p) => weakness(p, 'map-click');
    expect(w(missed)).toBeGreaterThan(w(untried));
    expect(w(untried)).toBe(0.5);
    expect(w({})).toBe(0.5); // records from before v1.34.0
    expect(w(untried)).toBeGreaterThan(w(right));
  });
});
