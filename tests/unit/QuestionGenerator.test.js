import { describe, it, expect } from 'vitest';
import { QuestionGenerator, MODES } from '../../app/js/quiz/QuestionGenerator.js';
import { loc, seededRng } from '../helpers.js';

const seas = ['a', 'b', 'c', 'd', 'e'].map((id) => loc(id, 'sea'));
const straits = ['s1', 's2'].map((id) => loc(id, 'strait'));

describe('QuestionGenerator', () => {
  const gen = new QuestionGenerator(seededRng(7));

  it('caps the round at the number of targets and never repeats a target', () => {
    const round = gen.buildRound({ targets: seas, mode: MODES.MAP_CLICK, count: 50 });
    expect(round).toHaveLength(5);
    expect(new Set(round.map((q) => q.target.id)).size).toBe(5);
    expect(round[0].choices).toBeUndefined();
  });

  it('gives multiple-choice questions four unique options including the answer', () => {
    for (const q of gen.buildRound({ targets: seas, mode: MODES.MULTIPLE_CHOICE })) {
      const ids = q.choices.map((c) => c.id);
      expect(ids).toHaveLength(4);
      expect(new Set(ids).size).toBe(4);
      expect(ids).toContain(q.target.id);
    }
  });

  it('prefers distractors from the same category', () => {
    const pool = [...straits, ...seas];
    const q = gen.buildRound({ targets: [straits[0]], pool, mode: MODES.MULTIPLE_CHOICE })[0];
    expect(q.choices.map((c) => c.id)).toContain('s2');
  });

  it('prefers the same subcategory, e.g. capitals over undersea features', () => {
    const capitals = ['tokyo', 'seoul', 'manila', 'hanoi'].map((id) => loc(id, 'other', { subcategory: 'capital' }));
    const undersea = ['trench-1', 'trench-2', 'trench-3'].map((id) => loc(id, 'other', { subcategory: 'undersea' }));
    const q = gen.buildRound({ targets: [capitals[0]], pool: [...undersea, ...capitals], mode: MODES.MULTIPLE_CHOICE })[0];
    expect(q.choices.every((c) => c.subcategory === 'capital')).toBe(true);
  });

  it('draws distractors from the wider pool when retrying a few missed items', () => {
    const q = gen.buildRound({ targets: [seas[0]], pool: seas, mode: MODES.MULTIPLE_CHOICE })[0];
    expect(q.choices).toHaveLength(4);
  });

  it('returns fewer options when the pool is small', () => {
    const q = gen.buildRound({ targets: straits, mode: MODES.MULTIPLE_CHOICE })[0];
    expect(q.choices).toHaveLength(2);
  });
});
