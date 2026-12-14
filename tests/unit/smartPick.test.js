import { describe, it, expect, beforeEach } from 'vitest';
import { smartPick } from '../../app/js/quiz/smartPick.js';
import { ProgressStore, BOX_INTERVALS } from '../../app/js/storage/ProgressStore.js';
import { loc, seededRng } from '../helpers.js';

describe('smartPick', () => {
  let t;
  let progress;
  const ids = (locs) => locs.map((l) => l.id).sort();
  beforeEach(() => {
    localStorage.clear();
    t = 0;
    progress = new ProgressStore(localStorage, () => t);
  });

  it('puts missed places that are due ahead of new and not-yet-due places', () => {
    const pool = ['missed', 'known', 'new1', 'new2'].map((id) => loc(id));
    progress.record('missed', { correct: false });
    progress.record('known', { correct: true });
    t += BOX_INTERVALS[0];
    expect(ids(smartPick(pool, progress, 1, seededRng(1)))).toEqual(['missed']);
    expect(ids(smartPick(pool, progress, 3, seededRng(1)))).toEqual(['missed', 'new1', 'new2']);
  });

  it('orders due places weakest first', () => {
    const pool = ['strong', 'weak'].map((id) => loc(id));
    progress.record('strong', { correct: true });
    progress.record('weak', { correct: false });
    t += BOX_INTERVALS[1];
    expect(ids(smartPick(pool, progress, 1))).toEqual(['weak']);
  });

  it('offers easy new places before hard ones', () => {
    const pool = [loc('hard', 'sea', { difficulty: 3 }), loc('easy', 'sea', { difficulty: 1 }), loc('mid', 'sea', { difficulty: 2 })];
    expect(ids(smartPick(pool, progress, 2, seededRng(4)))).toEqual(['easy', 'mid']);
  });

  it('falls back to the places due soonest when nothing is due or new', () => {
    const pool = ['soon', 'later'].map((id) => loc(id));
    progress.record('soon', { correct: true });
    progress.record('later', { correct: true });
    progress.record('later', { correct: true });
    expect(ids(smartPick(pool, progress, 1))).toEqual(['soon']);
  });

  it('never returns more than the pool holds', () => {
    expect(smartPick([loc('a')], progress, 10)).toHaveLength(1);
  });

  it('puts places missed most in the chosen mode first', () => {
    const pool = ['mapMiss', 'mapRight'].map((id) => loc(id));
    progress.record('mapMiss', { correct: true, mode: 'multiple-choice' });
    progress.record('mapRight', { correct: true, mode: 'multiple-choice' });
    t += BOX_INTERVALS[1];
    progress.record('mapMiss', { correct: false, mode: 'map-click' });
    progress.record('mapRight', { correct: false, mode: 'multiple-choice' });
    t += BOX_INTERVALS[0];
    // Both on step 0 and due: the map miss comes first on the map, the Name it miss in Name it.
    expect(ids(smartPick(pool, progress, 1, seededRng(1), 'map-click'))).toEqual(['mapMiss']);
    expect(ids(smartPick(pool, progress, 1, seededRng(1), 'multiple-choice'))).toEqual(['mapRight']);
  });

  it('puts a just-missed place first in Cards, before it is due', () => {
    const pool = ['missed', 'new1'].map((id) => loc(id));
    progress.record('missed', { correct: false });
    expect(ids(smartPick(pool, progress, 1, seededRng(1), 'cards'))).toEqual(['missed']);
  });
});
