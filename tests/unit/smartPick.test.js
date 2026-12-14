import { describe, it, expect, beforeEach } from 'vitest';
import { smartPick } from '../../app/js/quiz/smartPick.js';
import { ProgressStore } from '../../app/js/storage/ProgressStore.js';
import { loc, seededRng, placeAt } from '../helpers.js';

const MC = 'multiple-choice';
const DAY = 24 * 3600 * 1000;

describe('smartPick', () => {
  let t;
  let progress;
  const ids = (locs) => locs.map((l) => l.id).sort();
  beforeEach(() => {
    localStorage.clear();
    t = 0;
    progress = new ProgressStore(localStorage, () => t);
  });

  it('puts places due in the mode ahead of new and not-yet-due places', () => {
    const pool = ['due', 'waiting', 'new1', 'new2'].map((id) => loc(id));
    progress.items = { due: placeAt({ study: 1, cards: 1 }), waiting: placeAt({ study: 1, cards: 1, [MC]: 1 }, DAY) };
    expect(ids(smartPick(pool, progress, 1, seededRng(1), MC))).toEqual(['due']);
    expect(ids(smartPick(pool, progress, 3, seededRng(1), MC))).toEqual(['due', 'new1', 'new2']);
  });

  it('orders due places least far along the path first', () => {
    const pool = ['strong', 'weak'].map((id) => loc(id));
    progress.items = { strong: placeAt({ study: 1, cards: 1, [MC]: 2 }), weak: placeAt({ study: 1, cards: 1, [MC]: 1 }) };
    expect(ids(smartPick(pool, progress, 1, seededRng(1), MC))).toEqual(['weak']);
  });

  it('offers easy new places before hard ones', () => {
    const pool = [loc('hard', 'sea', { difficulty: 3 }), loc('easy', 'sea', { difficulty: 1 }), loc('mid', 'sea', { difficulty: 2 })];
    expect(ids(smartPick(pool, progress, 2, seededRng(4)))).toEqual(['easy', 'mid']);
  });

  it('falls back to the places due soonest when nothing is due or new', () => {
    const pool = ['soon', 'later'].map((id) => loc(id));
    progress.items = { soon: placeAt({ study: 1, cards: 1, [MC]: 1 }, DAY), later: placeAt({ study: 1, cards: 1, [MC]: 1 }, 2 * DAY) };
    expect(ids(smartPick(pool, progress, 1, seededRng(1), MC))).toEqual(['soon']);
  });

  it('never returns more than the pool holds', () => {
    expect(smartPick([loc('a')], progress, 10)).toHaveLength(1);
  });

  it('puts places missed most in the chosen mode first', () => {
    const pool = ['mapMiss', 'mcMiss'].map((id) => loc(id));
    const at = placeAt({ study: 1, cards: 1, [MC]: 3 });
    progress.items = { mapMiss: { ...at, m: { 'map-click': [1, 0] } }, mcMiss: { ...at, m: { [MC]: [1, 0] } } };
    expect(ids(smartPick(pool, progress, 1, seededRng(1), 'map-click'))).toEqual(['mapMiss']);
    expect(ids(smartPick(pool, progress, 1, seededRng(1), 'type-name'))).toHaveLength(1);
  });
});
