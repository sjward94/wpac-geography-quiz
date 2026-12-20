import { describe, it, expect, beforeEach } from 'vitest';
import { rankFor, RANKS, OLD_RANK_NAMES, migrateOldRankIndex, buildStats, nextRankLine, shareOf, scorePct } from '../../app/js/quiz/achievements.js';
import { JOURNEY_POINTS, journeyPoints } from '../../app/js/quiz/learningPath.js';
import { DailyStore } from '../../app/js/storage/DailyStore.js';
import { BadgeStore } from '../../app/js/storage/BadgeStore.js';
import { ProgressStore } from '../../app/js/storage/ProgressStore.js';
import { loc, masterOnSchedule, achievementStats } from '../helpers.js';

const stats = achievementStats;

describe('ranks', () => {
  // A most-possible score of 10,000 journey points keeps the numbers round: 1% = 100 points.
  const at = (journey) => stats({ journey, journeyMax: 10000 });

  it('starts at Seaman Recruit and says what the next rank takes', () => {
    expect(rankFor(at(0))).toEqual({ index: 0, name: 'Seaman Recruit', next: { name: 'Seaman Apprentice', abbr: 'SA', pct: 0.05, need: 5, progress: 0 } });
  });

  it('climbs every Navy rank from E-1 to O-10 on one score, then Fleet Admiral only at 100%', () => {
    expect(RANKS.map((r) => r.abbr)).toEqual(['SR', 'SA', 'SN', 'PO3', 'PO2', 'PO1', 'CPO', 'SCPO', 'MCPO',
      'ENS', 'LTJG', 'LT', 'LCDR', 'CDR', 'CAPT', 'RDML', 'RADM', 'VADM', 'ADM', 'FADM']);
    RANKS.slice(1).forEach((r, i) => expect(r.pct).toBeGreaterThan(RANKS[i].pct));
    for (const [journey, abbr] of [[4, 'SR'], [5, 'SA'], [20, 'SN'], [45, 'PO3'], [75, 'PO2'], [125, 'PO1'], [350, 'CPO'],
      [500, 'SCPO'], [750, 'MCPO'], [1000, 'ENS'], [7999, 'VADM'], [8000, 'ADM'], [9999, 'ADM'], [10000, 'FADM']]) {
      expect(RANKS[rankFor(at(journey)).index].abbr).toBe(abbr);
    }
    expect(rankFor(at(10000)).next).toBeNull();
  });

  it('goes down when the score drops', () => {
    expect(rankFor(at(1000)).name).toBe('Ensign');
    expect(rankFor(at(999)).name).toBe('Master Chief Petty Officer');
  });

  it('measures progress from this rank toward the next', () => {
    // PO3 at 45, PO2 at 75: 60 is halfway.
    expect(rankFor(at(60)).next).toEqual({ name: 'Petty Officer 2nd Class', abbr: 'PO2', pct: 0.75, need: 15, progress: 0.5 });
    expect(nextRankLine(rankFor(at(62)).next, at(62))).toBe('Mastery score 0.62% · Petty Officer 2nd Class at 0.75%');
    expect(nextRankLine(null, at(10000))).toBe('Mastery score 100% · top rank: every place mastered');
  });

  it('never shows the score at a rank\'s number before the rank is reached', () => {
    expect(scorePct({ journey: 74, journeyMax: 9999 })).toBe(0.74);
    expect(scorePct({ journey: 0, journeyMax: 0 })).toBe(0);
  });

  it('needs every point for Fleet Admiral even when the share rounds to 100%', () => {
    expect(rankFor({ journey: 98437, journeyMax: 98438 }).next).toMatchObject({ name: 'Fleet Admiral', need: 1 });
  });

  it('regression: float noise never asks for an extra point', () => {
    expect(shareOf(57, 100)).toBe(57);
    expect(shareOf(0.05, 10000)).toBe(5);
  });

  it('weighs a mastered place at 83 journey points, mostly in the long-term steps', () => {
    expect(JOURNEY_POINTS).toBe(83);
    const named = { k: { study: [1, 0, 0], cards: [1, 0, 0], 'multiple-choice': [3, 0, 0] } };
    expect(journeyPoints(named)).toBe(9);
    expect(journeyPoints({ k: { ...named.k, 'map-click': [5, 0, 0], 'type-name': [4, 0, 0] } })).toBe(9 + 37 + 15);
    expect(journeyPoints(null)).toBe(0);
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
      // Journey: 'a' (Level 5) mastered = 5 x 83; 'c' was answered off the path, so nothing. Most: (5 + 5 + 2) x 83.
      total: 3, mastered: 1, journey: 5 * 83, journeyMax: 12 * 83, seen: 2, right: 14, comebacks: 1, expert: { total: 2, mastered: 1 },
      byCategory: { strait: { total: 2, mastered: 1 }, sea: { total: 1, mastered: 0 } },
      dailyPlayed: 2, dailyPerfect: 1, routesTotal: 0,
    });
    expect(s.activeDays).toBeGreaterThan(1);
  });
});

describe('BadgeStore', () => {
  beforeEach(() => localStorage.clear());

  it('announces each medal, promotion and lost rank once, and keeps medals after a streak ends', () => {
    const at = (journey, over = {}) => stats({ journey, journeyMax: 10000, ...over });
    const store = new BadgeStore(localStorage, () => 42);
    expect(store.update(at(5, { streak: 7 }))).toEqual({ badges: ['streak:bronze', 'streak:silver'], rankUp: 'Seaman Apprentice', rankDown: null });
    expect(store.update(at(5))).toEqual({ badges: [], rankUp: null, rankDown: null });
    const again = new BadgeStore(localStorage);
    expect(again.earnedAt('streak:silver')).toBe(42);
    expect(again.update(at(45)).rankUp).toBe('Petty Officer 3rd Class');
    expect(again.update(at(44))).toMatchObject({ rankUp: null, rankDown: 'Seaman' });
    expect(again.update(at(44)).rankDown).toBeNull();
    expect(again.update(at(45)).rankUp).toBe('Petty Officer 3rd Class'); // earned back: announced again
  });

  it('turns badges from before medals into the matching medals, lower tiers included', () => {
    localStorage.setItem('wpac-quiz:badges', JSON.stringify({ earned: { straits: 7, century: 8, streak30: 9 }, rank: 2, ladder: 2 }));
    const store = new BadgeStore(localStorage);
    expect(['strait:bronze', 'strait:silver', 'strait:gold', 'mastered:bronze', 'mastered:silver', 'longhaul:bronze'].map((id) => store.earnedAt(id))).toEqual([7, 7, 7, 8, 8, 9]);
    expect(store.earnedAt('mastered:gold')).toBeNull();
    expect(store.update(stats({ mastered: 3, byCategory: { strait: { total: 3, mastered: 3 } } })).badges).toEqual([]);
  });

  it('re-ranks a save from an older rank rule quietly: promotions announced, no lost-rank notice', () => {
    const at = (journey) => stats({ journey, journeyMax: 10000 });
    localStorage.setItem('wpac-quiz:badges', JSON.stringify({ earned: {}, rank: 8, ladder: 3 })); // MCPO under the two-track rule
    const store = new BadgeStore(localStorage);
    expect(store.update(at(45))).toMatchObject({ rankUp: null, rankDown: null }); // now PO3
    expect(store.update(at(20)).rankDown).toBe('Seaman'); // later drops are told
    localStorage.setItem('wpac-quiz:badges', JSON.stringify({ earned: {}, rank: 1, ladder: 3 }));
    expect(new BadgeStore(localStorage).update(at(45)).rankUp).toBe('Petty Officer 3rd Class');
  });

  it('maps a rank saved on the old 12-rank ladder before re-ranking', () => {
    localStorage.setItem('wpac-quiz:badges', JSON.stringify({ earned: {}, rank: 4 })); // old index 4 = Chief Petty Officer
    const store = new BadgeStore(localStorage);
    expect(store.update(stats({ journey: 350, journeyMax: 10000 })).rankUp).toBeNull(); // still CPO
    expect(new BadgeStore(localStorage).update(stats({ journey: 500, journeyMax: 10000 })).rankUp).toBe('Senior Chief Petty Officer');
  });
});
