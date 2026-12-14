import { describe, it, expect, beforeEach } from 'vitest';
import { progressByCategory, mostMissed, pathStages } from '../../app/js/quiz/progressReport.js';
import { ProgressStore } from '../../app/js/storage/ProgressStore.js';
import { loc, masterOnSchedule } from '../helpers.js';

describe('progress report', () => {
  let progress;
  const clock = { t: 0 };
  beforeEach(() => { localStorage.clear(); clock.t = 0; progress = new ProgressStore(localStorage, () => clock.t); });

  it('counts seen and mastered per category, in menu order, skipping empty ones', () => {
    const locs = [loc('s1', 'sea'), loc('s2', 'sea'), loc('t1', 'strait')];
    masterOnSchedule(progress, clock, 's1');
    progress.gotIt('t1', 'study');
    expect(progressByCategory(locs, progress)).toEqual([
      { id: 'strait', label: 'Straits', total: 1, seen: 1, mastered: 0 },
      { id: 'sea', label: 'Seas', total: 2, seen: 1, mastered: 1 },
    ]);
  });

  it('lists places missed most, worst first, and leaves out ones never missed', () => {
    const locs = ['a', 'b', 'c'].map((id) => loc(id));
    progress.record('a', { correct: false });
    progress.record('b', { correct: false });
    progress.record('b', { correct: false });
    progress.record('c', { correct: true });
    expect(mostMissed(locs, progress).map((m) => [m.loc.id, m.missed, m.seen])).toEqual([['b', 2, 2], ['a', 1, 1]]);
  });

  it('counts places at each stage of the learning path', () => {
    const locs = ['new', 'studied', 'named', 'master'].map((id) => loc(id));
    progress.gotIt('studied', 'study');
    progress.items.named = { k: { study: [1, 0, 0], cards: [1, 0, 0], 'multiple-choice': [3, 0, 0], 'map-click': [5, 0, 0] } };
    masterOnSchedule(progress, clock, 'master');
    expect(pathStages(locs, progress).map((s) => [s.label, s.count])).toEqual([
      ['New', 1], ['Study', 0], ['Cards', 1], ['Name it', 0], ['Find & Type', 1], ['Mastered', 1]]);
  });
});
