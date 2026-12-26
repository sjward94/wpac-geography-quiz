import { describe, it, expect, beforeEach } from 'vitest';
import { rankFor, RANKS, OLD_RANK_NAMES, migrateOldRankIndex, buildStats, nextRankLine, shareOf, scorePct, levelGate } from '../../app/js/quiz/achievements.js';
import { JOURNEY_POINTS, journeyPoints } from '../../app/js/quiz/learningPath.js';
import { DailyStore } from '../../app/js/storage/DailyStore.js';
import { BadgeStore } from '../../app/js/storage/BadgeStore.js';
import { ProgressStore } from '../../app/js/storage/ProgressStore.js';
import { loc, masterOnSchedule, achievementStats } from '../helpers.js';

const stats = achievementStats;

describe('ranks', () => {
  // A most-possible score of 10,000 journey points keeps the numbers round: 1% = 100 points.
  // Every Level mastered (gate 5), so only the score counts; the Level gate tests below set their own.
  const allLevels = { 1: { total: 1, mastered: 1 } };
  const at = (journey, levels = allLevels) => stats({ journey, journeyMax: 10000, levels });

  it('starts at Seaman Recruit and says what the next rank takes', () => {
    expect(rankFor(at(0))).toEqual({ index: 0, name: 'Seaman Recruit', next: { name: 'Seaman Apprentice', abbr: 'SA', pct: 0.15, need: 15, gate: null, progress: 0 } });
  });

  it('climbs every Navy rank from E-1 to O-10 on one score, then Fleet Admiral only at 100%', () => {
    expect(RANKS.map((r) => r.abbr)).toEqual(['SR', 'SA', 'SN', 'PO3', 'PO2', 'PO1', 'CPO', 'SCPO', 'MCPO',
      'ENS', 'LTJG', 'LT', 'LCDR', 'CDR', 'CAPT', 'RDML', 'RADM', 'VADM', 'ADM', 'FADM']);
    RANKS.slice(1).forEach((r, i) => expect(r.pct).toBeGreaterThan(RANKS[i].pct));
    for (const [journey, abbr] of [[14, 'SR'], [15, 'SA'], [100, 'SN'], [200, 'PO3'], [350, 'PO2'], [550, 'PO1'], [800, 'CPO'],
      [1100, 'SCPO'], [1500, 'MCPO'], [2000, 'ENS'], [8699, 'VADM'], [8700, 'ADM'], [9999, 'ADM'], [10000, 'FADM']]) {
      expect(RANKS[rankFor(at(journey)).index].abbr).toBe(abbr);
    }
    expect(rankFor(at(10000)).next).toBeNull();
  });

  it('goes down when the score drops', () => {
    expect(rankFor(at(2000)).name).toBe('Ensign');
    expect(rankFor(at(1999)).name).toBe('Master Chief Petty Officer');
  });

  it('measures progress from this rank toward the next', () => {
    // PO3 at 200, PO2 at 350: 275 is halfway.
    expect(rankFor(at(275)).next).toEqual({ name: 'Petty Officer 2nd Class', abbr: 'PO2', pct: 3.5, need: 75, gate: null, progress: 0.5 });
    expect(nextRankLine(rankFor(at(262)).next, at(262))).toBe('Mastery score 2.62% · Petty Officer 2nd Class at 3.5%');
    expect(nextRankLine(null, at(10000))).toBe('Mastery score 100% · top rank: every place mastered');
  });

  it('holds each band until its Levels are mastered, counting up from Level 1', () => {
    const lv = (...mastered) => Object.fromEntries([10, 10, 10, 10, 10].map((total, i) => [i + 1, { total, mastered: mastered[i] ?? 0 }]));
    expect(levelGate(lv(10, 10, 9, 10, 10))).toBe(2);
    expect(levelGate(lv())).toBe(0);
    expect(levelGate({})).toBe(5); // no places at any Level: nothing to master
    for (const [levels, abbr] of [[lv(9), 'PO1'], [lv(10), 'MCPO'], [lv(10, 10), 'LCDR'], [lv(10, 10, 10), 'CAPT'], [lv(10, 10, 10, 10), 'ADM'], [lv(10, 10, 10, 10, 10), 'FADM']]) {
      expect(RANKS[rankFor(at(10000, levels)).index].abbr).toBe(abbr);
    }
    expect(rankFor(at(10000, lv(0, 10, 10, 10, 10))).name).toBe('Petty Officer 1st Class'); // Level 1 first
    expect(rankFor(at(300, lv(10, 10))).name).toBe('Petty Officer 3rd Class'); // the score still has to get there
  });

  it('says which Level a held rank needs, and the score too when that is short', () => {
    const lv1 = (mastered) => ({ 1: { total: 72, mastered }, 2: { total: 82, mastered: 0 } });
    const held = rankFor(at(1200, lv1(52)));
    expect(held).toMatchObject({ name: 'Petty Officer 1st Class', next: { name: 'Chief Petty Officer', need: 0, gate: { level: 1, mastered: 52, total: 72 } } });
    expect(held.next.progress).toBeCloseTo(52 / 72);
    expect(nextRankLine(held.next, at(1200))).toBe('Mastery score 12% · Master all Level 1 places for Chief Petty Officer (52 of 72)');
    expect(nextRankLine(rankFor(at(600, lv1(52))).next, at(600))).toBe('Mastery score 6% · Master all Level 1 places and reach 8% for Chief Petty Officer (52 of 72)');
  });

  it('never shows the score at a rank\'s number before the rank is reached', () => {
    expect(scorePct({ journey: 74, journeyMax: 9999 })).toBe(0.74);
    expect(scorePct({ journey: 0, journeyMax: 0 })).toBe(0);
  });

  it('needs every point for Fleet Admiral even when the share rounds to 100%', () => {
    expect(rankFor({ journey: 98437, journeyMax: 98438, levels: {} }).next).toMatchObject({ name: 'Fleet Admiral', need: 1 });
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
    const at = (journey, over = {}) => stats({ journey, journeyMax: 10000, levels: {}, ...over });
    const store = new BadgeStore(localStorage, () => 42);
    expect(store.update(at(15, { streak: 7 }))).toEqual({ badges: ['streak:bronze', 'streak:silver'], rankUp: 'Seaman Apprentice', rankDown: null });
    expect(store.update(at(15))).toEqual({ badges: [], rankUp: null, rankDown: null });
    const again = new BadgeStore(localStorage);
    expect(again.earnedAt('streak:silver')).toBe(42);
    expect(again.update(at(200)).rankUp).toBe('Petty Officer 3rd Class');
    expect(again.update(at(199))).toMatchObject({ rankUp: null, rankDown: 'Seaman' });
    expect(again.update(at(199)).rankDown).toBeNull();
    expect(again.update(at(200)).rankUp).toBe('Petty Officer 3rd Class'); // earned back: announced again
  });

  it('still announces a medal and promotion that were recorded quietly first', () => {
    // Regression: opening Progress or posting standings swallowed the news.
    const now = stats({ journey: 15, journeyMax: 10000, levels: {}, streak: 3 });
    const store = new BadgeStore(localStorage);
    store.record(now);
    expect(store.earnedAt('streak:bronze')).not.toBeNull();
    const again = new BadgeStore(localStorage);
    expect(again.update(now)).toEqual({ badges: ['streak:bronze'], rankUp: 'Seaman Apprentice', rankDown: null });
    expect(again.update(now).badges).toEqual([]);
  });

  it('turns badges from before medals into the matching medals, lower tiers included', () => {
    localStorage.setItem('wpac-quiz:badges', JSON.stringify({ earned: { straits: 7, century: 8, streak30: 9 }, rank: 2, ladder: 2 }));
    const store = new BadgeStore(localStorage);
    expect(['strait:bronze', 'strait:silver', 'strait:gold', 'mastered:bronze', 'mastered:silver', 'longhaul:bronze'].map((id) => store.earnedAt(id))).toEqual([7, 7, 7, 8, 8, 9]);
    expect(store.earnedAt('mastered:gold')).toBeNull();
    expect(store.update(stats({ mastered: 3, byCategory: { strait: { total: 3, mastered: 3 } } })).badges).toEqual([]);
  });

  it('re-ranks a save from an older rank rule quietly: promotions announced, no lost-rank notice', () => {
    const at = (journey) => stats({ journey, journeyMax: 10000, levels: {} });
    localStorage.setItem('wpac-quiz:badges', JSON.stringify({ earned: {}, rank: 8, ladder: 3 })); // MCPO under the two-track rule
    const store = new BadgeStore(localStorage);
    expect(store.update(at(200))).toMatchObject({ rankUp: null, rankDown: null }); // now PO3
    expect(store.update(at(100)).rankDown).toBe('Seaman'); // later drops are told
    localStorage.setItem('wpac-quiz:badges', JSON.stringify({ earned: {}, rank: 1, ladder: 3 }));
    expect(new BadgeStore(localStorage).update(at(200)).rankUp).toBe('Petty Officer 3rd Class');
  });

  it('maps a rank saved on the old 12-rank ladder before re-ranking', () => {
    localStorage.setItem('wpac-quiz:badges', JSON.stringify({ earned: {}, rank: 4 })); // old index 4 = Chief Petty Officer
    const store = new BadgeStore(localStorage);
    expect(store.update(stats({ journey: 800, journeyMax: 10000, levels: {} })).rankUp).toBeNull(); // still CPO
    expect(new BadgeStore(localStorage).update(stats({ journey: 1100, journeyMax: 10000, levels: {} })).rankUp).toBe('Senior Chief Petty Officer');
  });
});
