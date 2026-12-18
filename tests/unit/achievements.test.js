import { describe, it, expect, beforeEach } from 'vitest';
import { rankFor, RANKS, OLD_RANK_NAMES, migrateOldRankIndex, buildStats, STEPS, MASTERED, FIRST_OFFICER, nextRankLine, shareOf } from '../../app/js/quiz/achievements.js';
import { PATH_STEPS } from '../../app/js/quiz/learningPath.js';
import { DailyStore } from '../../app/js/storage/DailyStore.js';
import { BadgeStore } from '../../app/js/storage/BadgeStore.js';
import { ProgressStore } from '../../app/js/storage/ProgressStore.js';
import { loc, masterOnSchedule, achievementStats } from '../helpers.js';

const stats = achievementStats;

describe('ranks', () => {
  // 100 places x 15 path steps = 1,500 steps.
  it('starts at Seaman Recruit and says how many path steps to the next rank', () => {
    expect(rankFor(stats())).toEqual({ index: 0, name: 'Seaman Recruit', next: { name: 'Seaman Apprentice', need: 4, unit: 'step', progress: 0 } });
  });

  it('climbs every Navy rank from E-1 to O-10, then Fleet Admiral only at 100%', () => {
    expect(RANKS.map((r) => r.abbr)).toEqual(['SR', 'SA', 'SN', 'PO3', 'PO2', 'PO1', 'CPO', 'SCPO', 'MCPO',
      'ENS', 'LTJG', 'LT', 'LCDR', 'CDR', 'CAPT', 'RDML', 'RADM', 'VADM', 'ADM', 'FADM']);
    for (const track of [STEPS, MASTERED]) {
      const ladder = RANKS.filter((r) => r.track === track);
      ladder.slice(1).forEach((r, i) => expect(r.pct).toBeGreaterThan(ladder[i].pct));
    }
    expect(RANKS.slice(0, FIRST_OFFICER).every((r) => r.grade.startsWith('E'))).toBe(true);
    expect(rankFor(stats({ mastered: 85, steps: 1500 }))).toMatchObject({ name: 'Admiral', next: { name: 'Fleet Admiral', need: 15, unit: 'place' } });
    expect(rankFor(stats({ mastered: 99, steps: 1500 })).name).toBe('Admiral');
    expect(rankFor(stats({ mastered: 100, steps: 1500 }))).toMatchObject({ name: 'Fleet Admiral', next: null });
  });

  it('gives enlisted ranks for path steps, long before anything is mastered', () => {
    for (const [steps, abbr] of [[3, 'SR'], [4, 'SA'], [15, 'SN'], [30, 'PO3'], [53, 'PO2'], [75, 'PO1'], [105, 'CPO'], [143, 'SCPO'], [180, 'MCPO'], [1499, 'MCPO']]) {
      expect(RANKS[rankFor(stats({ steps })).index].abbr).toBe(abbr);
    }
  });

  it('needs places mastered for a commission, whatever the steps', () => {
    expect(rankFor(stats({ steps: 1400, mastered: 4 }))).toMatchObject({ name: 'Master Chief Petty Officer', next: { name: 'Ensign', need: 1, unit: 'place', progress: 0.8 } });
    expect(rankFor(stats({ steps: 75, mastered: 5 })).name).toBe('Ensign');
    expect(rankFor(stats({ steps: 1500, mastered: 10 })).name).toBe('Lieutenant Junior Grade');
  });

  it('goes down when steps or mastered places are lost', () => {
    expect(rankFor(stats({ steps: 200, mastered: 5 })).name).toBe('Ensign');
    expect(rankFor(stats({ steps: 196, mastered: 4 })).name).toBe('Master Chief Petty Officer');
    expect(rankFor(stats({ steps: 100, mastered: 0 })).name).toBe('Petty Officer 1st Class');
  });

  it('measures progress from this rank toward the next on the same track', () => {
    // PO3 at 30 steps, PO2 at 53: 41 steps is 11 of 23 along.
    expect(rankFor(stats({ steps: 41 })).next).toEqual({ name: 'Petty Officer 2nd Class', need: 12, unit: 'step', progress: 11 / 23 });
    expect(nextRankLine(rankFor(stats({ steps: 41 })).next)).toBe('Clear 12 more path steps for Petty Officer 2nd Class');
    expect(nextRankLine(rankFor(stats({ steps: 1400, mastered: 4 })).next)).toBe('Master 1 more place for Ensign');
    expect(nextRankLine(null)).toBe('Top rank: every place mastered');
  });

  it('needs every place for Fleet Admiral even when the share rounds to 100%', () => {
    expect(rankFor(stats({ total: 354, mastered: 353, steps: 354 * 15 - 1 })).next).toMatchObject({ name: 'Fleet Admiral', need: 1 });
  });

  it('regression: float noise never asks for an extra place or step', () => {
    expect(shareOf(57, 100)).toBe(57);
    expect(shareOf(0.25, 1500)).toBe(4);
    expect(shareOf(12, 5310)).toBe(638);
  });

  it('counts 15 steps per place along the path', () => {
    expect(PATH_STEPS).toBe(15);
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
      total: 3, mastered: 1, steps: 15, totalSteps: 45, // 'c' was answered off the path, so no steps seen: 2, right: 14, comebacks: 1, expert: { total: 2, mastered: 1 },
      byCategory: { strait: { total: 2, mastered: 1 }, sea: { total: 1, mastered: 0 } },
      dailyPlayed: 2, dailyPerfect: 1, routesTotal: 0,
    });
    expect(s.activeDays).toBeGreaterThan(1);
  });
});

describe('BadgeStore', () => {
  beforeEach(() => localStorage.clear());

  it('announces each medal, promotion and lost rank once, and keeps medals after a streak ends', () => {
    const store = new BadgeStore(localStorage, () => 42);
    expect(store.update(stats({ streak: 7, steps: 4 }))).toEqual({ badges: ['streak:bronze', 'streak:silver'], rankUp: 'Seaman Apprentice', rankDown: null });
    expect(store.update(stats({ streak: 0, steps: 4 }))).toEqual({ badges: [], rankUp: null, rankDown: null });
    const again = new BadgeStore(localStorage);
    expect(again.earnedAt('streak:silver')).toBe(42);
    expect(again.update(stats({ steps: 30 })).rankUp).toBe('Petty Officer 3rd Class');
    expect(again.update(stats({ steps: 29 }))).toMatchObject({ rankUp: null, rankDown: 'Seaman' });
    expect(again.update(stats({ steps: 29 })).rankDown).toBeNull();
    expect(again.update(stats({ steps: 30 })).rankUp).toBe('Petty Officer 3rd Class'); // earned back: announced again
  });

  it('turns badges from before medals into the matching medals, lower tiers included', () => {
    localStorage.setItem('wpac-quiz:badges', JSON.stringify({ earned: { straits: 7, century: 8, streak30: 9 }, rank: 2, ladder: 2 }));
    const store = new BadgeStore(localStorage);
    expect(['strait:bronze', 'strait:silver', 'strait:gold', 'mastered:bronze', 'mastered:silver', 'longhaul:bronze'].map((id) => store.earnedAt(id))).toEqual([7, 7, 7, 8, 8, 9]);
    expect(store.earnedAt('mastered:gold')).toBeNull();
    expect(store.update(stats({ mastered: 3, byCategory: { strait: { total: 3, mastered: 3 } } })).badges).toEqual([]);
  });

  it('re-ranks a save from before two-track ranks quietly: promotions announced, no lost-rank notice', () => {
    localStorage.setItem('wpac-quiz:badges', JSON.stringify({ earned: {}, rank: 9, ladder: 2 })); // ENS under the old rule
    const store = new BadgeStore(localStorage);
    expect(store.update(stats({ steps: 180, mastered: 4 }))).toMatchObject({ rankUp: null, rankDown: null }); // now MCPO
    expect(store.update(stats({ steps: 105, mastered: 4 })).rankDown).toBe('Chief Petty Officer'); // later drops are told
    localStorage.setItem('wpac-quiz:badges', JSON.stringify({ earned: {}, rank: 1, ladder: 2 }));
    expect(new BadgeStore(localStorage).update(stats({ steps: 30 })).rankUp).toBe('Petty Officer 3rd Class');
  });

  it('maps a rank saved on the old 12-rank ladder before re-ranking', () => {
    localStorage.setItem('wpac-quiz:badges', JSON.stringify({ earned: {}, rank: 4 })); // old index 4 = Chief Petty Officer
    const store = new BadgeStore(localStorage);
    expect(store.update(stats({ steps: 105 })).rankUp).toBeNull(); // still CPO
    expect(new BadgeStore(localStorage).update(stats({ steps: 143 })).rankUp).toBe('Senior Chief Petty Officer');
  });
});
