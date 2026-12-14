import { describe, it, expect, beforeEach } from 'vitest';
import { rankFor, RANKS, OLD_RANK_NAMES, migrateOldRankIndex, buildStats } from '../../app/js/quiz/achievements.js';
import { DailyStore } from '../../app/js/storage/DailyStore.js';
import { BadgeStore } from '../../app/js/storage/BadgeStore.js';
import { ProgressStore } from '../../app/js/storage/ProgressStore.js';
import { loc, masterOnSchedule, achievementStats } from '../helpers.js';

const stats = achievementStats;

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

describe('stats', () => {
  it('builds stats from progress, per category, with expert places, comebacks and dailies', () => {
    localStorage.clear();
    const clock = { t: 0 };
    const progress = new ProgressStore(localStorage, () => clock.t);
    for (let i = 0; i < 3; i++) progress.record('a', { correct: false });
    masterOnSchedule(progress, clock, 'a');
    progress.record('c', { correct: true }); // 13 right answers master a place (3 Name it + 5 Find it + 5 Type it), plus this one
    const daily = new DailyStore(localStorage);
    daily.record('2026-12-01', { score: 100, total: 100 });
    daily.record('2026-12-02', { score: 50, total: 100 });
    const s = buildStats({ locations: [loc('a', 'strait', { difficulty: 5 }), loc('b', 'strait', { difficulty: 5 }), loc('c', 'sea')], progress, daily });
    expect(s).toMatchObject({
      total: 3, mastered: 1, seen: 2, right: 14, comebacks: 1, expert: { total: 2, mastered: 1 },
      byCategory: { strait: { total: 2, mastered: 1 }, sea: { total: 1, mastered: 0 } },
      dailyPlayed: 2, dailyPerfect: 1, routesTotal: 0,
    });
    expect(s.activeDays).toBeGreaterThan(1);
  });
});

describe('BadgeStore', () => {
  beforeEach(() => localStorage.clear());

  it('announces each medal and promotion once, and keeps medals after a streak ends', () => {
    const store = new BadgeStore(localStorage, () => 42);
    expect(store.update(stats({ streak: 7, mastered: 1 }))).toEqual({ badges: ['streak:bronze', 'streak:silver'], rankUp: 'Seaman Apprentice' });
    expect(store.update(stats({ streak: 0, mastered: 1 }))).toEqual({ badges: [], rankUp: null });
    const again = new BadgeStore(localStorage);
    expect(again.earnedAt('streak:silver')).toBe(42);
    expect(again.update(stats({ mastered: 3 })).rankUp).toBe('Petty Officer 3rd Class');
  });

  it('turns badges from before medals into the matching medals, lower tiers included', () => {
    localStorage.setItem('wpac-quiz:badges', JSON.stringify({ earned: { straits: 7, century: 8, streak30: 9 }, rank: 2, ladder: 2 }));
    const store = new BadgeStore(localStorage);
    expect(['strait:bronze', 'strait:silver', 'strait:gold', 'mastered:bronze', 'mastered:silver', 'longhaul:bronze'].map((id) => store.earnedAt(id))).toEqual([7, 7, 7, 8, 8, 9]);
    expect(store.earnedAt('mastered:gold')).toBeNull();
    expect(store.update(stats({ mastered: 3, byCategory: { strait: { total: 3, mastered: 3 } } })).badges).toEqual([]);
  });

  it('does not announce a false promotion for a rank saved on the old ladder', () => {
    localStorage.setItem('wpac-quiz:badges', JSON.stringify({ earned: {}, rank: 4 })); // old index 4 = Chief Petty Officer
    const store = new BadgeStore(localStorage);
    expect(store.update(stats({ mastered: 9 })).rankUp).toBeNull(); // still CPO on the new ladder
    expect(store.update(stats({ mastered: 10 })).rankUp).toBe('Senior Chief Petty Officer');
    expect(new BadgeStore(localStorage).update(stats({ mastered: 10 })).rankUp).toBeNull();
  });
});
