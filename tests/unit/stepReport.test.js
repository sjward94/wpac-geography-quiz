import { describe, it, expect } from 'vitest';
import { StepTracker, stepLabel } from '../../app/js/quiz/stepReport.js';
import { loc } from '../helpers.js';

const locs = [loc('a', 'strait'), loc('b', 'strait'), loc('c', 'sea'), loc('d', 'sea'), loc('e', 'island')];
const byId = (id) => locs.find((l) => l.id === id);
const boxes = { a: 4, b: 0, c: 2, d: 1 };
const progress = { get: (id) => (id in boxes ? { box: boxes[id] } : null) };

describe('StepTracker', () => {
  it('sums step changes by topic, using the first before and the last after for a place', () => {
    const t = new StepTracker();
    t.note('a', 3, 4, { correct: true }); // newly mastered
    t.note('b', 2, 0, { correct: false }); // back to start
    t.note('c', null, 1, { correct: true }); // new place, up
    t.note('c', 1, 2, { correct: true }); // same round, again: first before (null) is kept
    t.note('d', 1, 1, { correct: true }); // right but not due
    t.note('e', null, 0, { correct: false }); // new place missed: still at start
    const r = t.report(byId, progress, locs);
    expect(r.totals).toEqual({ up: 2, mastered: 1, back: 1, waiting: 1, stuck: 1, capped: 0, practice: 0 });
    expect(r.topics).toEqual([
      { id: 'strait', label: 'Straits', up: 1, mastered: 1, back: 1, waiting: 0, stuck: 0, capped: 0, practice: 0, masteredNow: 1, total: 2 },
      { id: 'sea', label: 'Seas', up: 1, mastered: 0, back: 0, waiting: 1, stuck: 0, capped: 0, practice: 0, masteredNow: 0, total: 2 },
      { id: 'island', label: 'Islands', up: 0, mastered: 0, back: 0, waiting: 0, stuck: 1, capped: 0, practice: 0, masteredNow: 0, total: 1 },
    ]);
    expect(r.places.find((p) => p.id === 'c')).toMatchObject({ before: null, after: 2, change: 'up' });
  });

  it('reports a right Name it answer held at step 3 as capped, and flashcards as practice', () => {
    const t = new StepTracker();
    t.note('a', 3, 3, { correct: true, capped: true, mode: 'multiple-choice' }); // due, but Name it can't master
    t.note('c', 1, 1, { correct: true, mode: 'cards' }); // cards never move a place up
    t.note('d', 2, 0, { correct: false, mode: 'cards' }); // "Again" still sends it back
    const r = t.report(byId, progress, locs);
    expect(r.totals).toMatchObject({ capped: 1, practice: 1, back: 1, up: 0, waiting: 0 });
    expect(r.places.find((p) => p.id === 'a').change).toBe('capped');
  });

  it('labels steps in plain words', () => {
    expect([null, 0, 1, 3, 4].map(stepLabel)).toEqual(['start', 'start', 'step 1 of 4', 'step 3 of 4', 'mastered']);
  });
});
