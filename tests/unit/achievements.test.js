import { describe, it, expect, beforeEach } from 'vitest';
import { rankFor, RANKS, earnedBadgeIds, buildStats } from '../../app/js/quiz/achievements.js';
import { BadgeStore } from '../../app/js/storage/BadgeStore.js';
import { ProgressStore, MASTERED_BOX } from '../../app/js/storage/ProgressStore.js';
import { loc } from '../helpers.js';

const stats = (over = {}) => ({
  total: 100, mastered: 0, byCategory: { strait: { total: 3, mastered: 0 } }, streak: 0,
  perfectDaily: false, blitzBest: 0, routesTotal: 2, routesCleared: 0, ...over,
});

describe('ranks', () => {
  it('starts at Seaman Recruit and says how many more places to the next rank', () => {
    expect(rankFor(stats())).toEqual({ index: 0, name: 'Seaman Recruit', next: { name: 'Seaman', need: 1 } });
  });

  it('reaches Admiral at 85% mastered, with no next rank', () => {
    expect(rankFor(stats({ mastered: 84 })).name).toBe('Rear Admiral');
    expect(rankFor(stats({ mastered: 85 }))).toMatchObject({ name: 'Admiral', next: null });
    expect(RANKS.at(-1).name).toBe('Admiral');
  });
});

describe('badges', () => {
  it('awards category, streak, daily, blitz and route badges by their rules', () => {
    expect(earnedBadgeIds(stats())).toEqual([]);
    const ids = earnedBadgeIds(stats({
      byCategory: { strait: { total: 3, mastered: 3 } }, streak: 7, perfectDaily: true, blitzBest: 20, routesCleared: 2, mastered: 100,
    }));
    expect(ids).toEqual(['straits', 'century', 'streak7', 'daily10', 'blitz20', 'navigator']);
  });

  it('builds stats from progress, per category', () => {
    localStorage.clear();
    const progress = new ProgressStore(localStorage, () => 0);
    for (let i = 0; i < MASTERED_BOX; i++) progress.record('a', { correct: true });
    const s = buildStats({ locations: [loc('a', 'strait'), loc('b', 'strait'), loc('c', 'sea')], progress });
    expect(s).toMatchObject({ total: 3, mastered: 1, byCategory: { strait: { total: 2, mastered: 1 }, sea: { total: 1, mastered: 0 } }, routesTotal: 0 });
  });
});

describe('BadgeStore', () => {
  beforeEach(() => localStorage.clear());

  it('announces each badge and promotion once, and keeps badges after a streak ends', () => {
    const store = new BadgeStore(localStorage, () => 42);
    expect(store.update(stats({ streak: 7, mastered: 1 }))).toEqual({ badges: ['streak7'], rankUp: 'Seaman' });
    expect(store.update(stats({ streak: 0, mastered: 1 }))).toEqual({ badges: [], rankUp: null });
    const again = new BadgeStore(localStorage);
    expect(again.earnedAt('streak7')).toBe(42);
    expect(again.update(stats({ mastered: 3 })).rankUp).toBe('Petty Officer 3rd Class');
  });
});
