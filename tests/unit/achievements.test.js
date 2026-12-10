import { describe, it, expect, beforeEach } from 'vitest';
import { rankFor, RANKS, OLD_RANK_NAMES, migrateOldRankIndex, earnedBadgeIds, buildStats } from '../../app/js/quiz/achievements.js';
import { BadgeStore } from '../../app/js/storage/BadgeStore.js';
import { ProgressStore } from '../../app/js/storage/ProgressStore.js';
import { loc, masterOnSchedule } from '../helpers.js';

const stats = (over = {}) => ({
  total: 100, mastered: 0, byCategory: { strait: { total: 3, mastered: 0 } }, streak: 0,
  perfectDaily: false, blitzBest: 0, routesTotal: 2, routesCleared: 0, ...over,
});

describe('ranks', () => {
  it('starts at Seaman Recruit and says how many more places to the next rank', () => {
    expect(rankFor(stats())).toEqual({ index: 0, name: 'Seaman Recruit', next: { name: 'Seaman Apprentice', need: 1 } });
  });

  it('climbs every Navy rank from E-1 to O-10, then Fleet Admiral only at 100%', () => {
    expect(RANKS.map((r) => r.abbr)).toEqual(['SR', 'SA', 'SN', 'PO3', 'PO2', 'PO1', 'CPO', 'SCPO', 'MCPO',
      'ENS', 'LTJG', 'LT', 'LCDR', 'CDR', 'CAPT', 'RDML', 'RADM', 'VADM', 'ADM', 'FADM']);
    RANKS.slice(1).forEach((r, i) => expect(r.pct).toBeGreaterThan(RANKS[i].pct));
    expect(rankFor(stats({ mastered: 85 }))).toMatchObject({ name: 'Admiral', next: { name: 'Fleet Admiral', need: 15 } });
    expect(rankFor(stats({ mastered: 99 })).name).toBe('Admiral');
    expect(rankFor(stats({ mastered: 100 }))).toMatchObject({ name: 'Fleet Admiral', next: null });
  });

  it('keeps the old ranks at their old thresholds so players stay about where they were', () => {
    for (const [mastered, name] of [[3, 'Petty Officer 3rd Class'], [6, 'Petty Officer 1st Class'], [15, 'Ensign'], [30, 'Lieutenant Commander'], [66, 'Rear Admiral'], [85, 'Admiral']]) {
      expect(rankFor(stats({ mastered })).name).toBe(name);
    }
  });

  it('needs every place for Fleet Admiral even when the share rounds to 100%', () => {
    expect(rankFor(stats({ total: 354, mastered: 353 })).next).toEqual({ name: 'Fleet Admiral', need: 1 });
  });

  it('maps a saved rank on the old 12-rank ladder to the same rank on the new one', () => {
    OLD_RANK_NAMES.forEach((name, i) => expect(RANKS[migrateOldRankIndex(i)].name).toBe(name));
    expect(migrateOldRankIndex(99)).toBe(0);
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
    const clock = { t: 0 };
    const progress = new ProgressStore(localStorage, () => clock.t);
    masterOnSchedule(progress, clock, 'a');
    const s = buildStats({ locations: [loc('a', 'strait'), loc('b', 'strait'), loc('c', 'sea')], progress });
    expect(s).toMatchObject({ total: 3, mastered: 1, byCategory: { strait: { total: 2, mastered: 1 }, sea: { total: 1, mastered: 0 } }, routesTotal: 0 });
  });
});

describe('BadgeStore', () => {
  beforeEach(() => localStorage.clear());

  it('announces each badge and promotion once, and keeps badges after a streak ends', () => {
    const store = new BadgeStore(localStorage, () => 42);
    expect(store.update(stats({ streak: 7, mastered: 1 }))).toEqual({ badges: ['streak7'], rankUp: 'Seaman Apprentice' });
    expect(store.update(stats({ streak: 0, mastered: 1 }))).toEqual({ badges: [], rankUp: null });
    const again = new BadgeStore(localStorage);
    expect(again.earnedAt('streak7')).toBe(42);
    expect(again.update(stats({ mastered: 3 })).rankUp).toBe('Petty Officer 3rd Class');
  });

  it('does not announce a false promotion for a rank saved on the old ladder', () => {
    localStorage.setItem('wpac-quiz:badges', JSON.stringify({ earned: {}, rank: 4 })); // old index 4 = Chief Petty Officer
    const store = new BadgeStore(localStorage);
    expect(store.update(stats({ mastered: 9 })).rankUp).toBeNull(); // still CPO on the new ladder
    expect(store.update(stats({ mastered: 10 })).rankUp).toBe('Senior Chief Petty Officer');
    expect(new BadgeStore(localStorage).update(stats({ mastered: 10 })).rankUp).toBeNull();
  });
});
