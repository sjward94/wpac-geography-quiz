import { describe, it, expect } from 'vitest';
import { StepTracker, stepLabel } from '../../app/js/quiz/stepReport.js';
import { loc, placeAt } from '../helpers.js';

const MC = 'multiple-choice';
const MAP = 'map-click';
const locs = [loc('a', 'strait'), loc('b', 'strait'), loc('c', 'sea'), loc('d', 'sea'), loc('e', 'island')];
const byId = (id) => locs.find((l) => l.id === id);
const mastered = placeAt({ study: 1, cards: 1, [MC]: 3, [MAP]: 5, 'type-name': 5 });
const progress = { get: (id) => (id === 'a' ? mastered : null) };

describe('StepTracker', () => {
  it('sums path changes by mode and topic, using the first before and the last after for a place', () => {
    const t = new StepTracker();
    t.note('a', MAP, 'mastered', 4, 5);
    t.note('b', MAP, 'back', 2, 1);
    t.note('c', MAP, 'up', 0, 1);
    t.note('c', MAP, 'early', 1, 1); // same round again: before (0) is kept, so still "up"
    t.note('d', MAP, 'locked', 0, 0);
    t.note('e', MC, 'sentBack', 1, 0);
    const r = t.report(byId, progress, locs);
    expect(r.totals).toMatchObject({ mastered: 1, up: 1, back: 1, locked: 1, sentBack: 1, early: 0 });
    expect(r.modes.map((m) => [m.label, m.mastered + m.up + m.back + m.locked + m.sentBack])).toEqual([['Find it', 4], ['Name it', 1]]);
    expect(r.topics.map((x) => [x.id, x.masteredNow, x.total])).toEqual([['strait', 1, 2], ['sea', 0, 2], ['island', 0, 1]]);
    expect(r.places.find((p) => p.id === 'c')).toMatchObject({ before: 0, after: 1, change: 'up' });
  });

  it('keeps the same place in two modes apart', () => {
    const t = new StepTracker();
    t.note('a', MAP, 'up', 1, 2);
    t.note('a', 'type-name', 'hinted', 1, 1);
    const r = t.report(byId, progress, locs);
    expect(r.places.map((p) => p.change).sort()).toEqual(['hinted', 'up']);
  });

  it('labels steps in plain words', () => {
    expect([stepLabel(0, MAP), stepLabel(2, MAP), stepLabel(5, MAP), stepLabel(1, 'study')]).toEqual(['not started', 'step 2 of 5', 'all steps done', 'all steps done']);
  });
});
