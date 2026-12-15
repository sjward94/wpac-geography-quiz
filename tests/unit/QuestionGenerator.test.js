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

  it('in a mixed round, gives each question its own mode and options only to Name it', () => {
    const modes = [MODES.MULTIPLE_CHOICE, MODES.MAP_CLICK, MODES.TYPE_NAME];
    const round = gen.buildRound({ targets: seas, mode: MODES.MULTIPLE_CHOICE, count: 3, modes });
    expect(round.map((q) => q.mode)).toEqual(modes);
    expect(round[0].choices).toHaveLength(4);
    expect(round[1].choices).toBeUndefined();
    expect(round[2].choices).toBeUndefined();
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

  it('picks wrong options from places of the same type near the target', () => {
    const at = (id, lon, lat) => loc(id, 'strait', { labelAt: [lon, lat] });
    const target = at('miyako', 125, 25);
    const near = ['tokara', 'osumi', 'yonaguni', 'tsushima', 'tsugaru', 'soya'].map((id, i) => at(id, 126 + i, 26 + i));
    const far = ['malacca', 'sunda', 'lombok', 'makassar'].map((id, i) => at(id, 100 + i, -5 - i));
    const gen = new QuestionGenerator(seededRng(9));
    for (let i = 0; i < 10; i++) {
      const ids = gen.choicesFor(target, [target, ...far, ...near], 4).map((c) => c.id);
      expect(ids.filter((id) => far.some((f) => f.id === id))).toEqual([]);
    }
  });

  it('still varies the nearby options between rounds', () => {
    const at = (id, lon, lat) => loc(id, 'sea', { labelAt: [lon, lat] });
    const target = at('t', 130, 30);
    const others = Array.from({ length: 8 }, (_, i) => at(`n${i}`, 130 + i * 0.5, 30));
    const gen = new QuestionGenerator(seededRng(2));
    const seen = new Set();
    for (let i = 0; i < 20; i++) gen.choicesFor(target, [target, ...others], 4).forEach((c) => seen.add(c.id));
    expect(seen.size).toBe(7); // target + the 6 nearest, never the 2 farthest
  });
});
