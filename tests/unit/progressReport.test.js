import { describe, it, expect, beforeEach } from 'vitest';
import { progressByCategory, mostMissed } from '../../app/js/quiz/progressReport.js';
import { ProgressStore, MASTERED_BOX } from '../../app/js/storage/ProgressStore.js';
import { loc } from '../helpers.js';

describe('progress report', () => {
  let progress;
  beforeEach(() => { localStorage.clear(); progress = new ProgressStore(localStorage, () => 0); });

  it('counts seen and mastered per category, in menu order, skipping empty ones', () => {
    const locs = [loc('s1', 'sea'), loc('s2', 'sea'), loc('t1', 'strait')];
    for (let i = 0; i < MASTERED_BOX; i++) progress.record('s1', { correct: true });
    progress.record('t1', { correct: false });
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
});
