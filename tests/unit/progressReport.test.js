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

  describe('mostMissed', () => {
    const answer = (id, missed, right) => {
      for (let i = 0; i < missed; i += 1) progress.record(id, { correct: false });
      for (let i = 0; i < right; i += 1) progress.record(id, { correct: true });
    };
    const ids = (rows) => rows.map((m) => m.loc.id);
    const report = (names, limit) => mostMissed(names.map((id) => loc(id)), progress, limit);

    it('ranks by share of answers missed, not by how many misses', () => {
      answer('often', 6, 14); // 30%, most misses
      answer('weak', 3, 1); // 75%
      answer('never', 0, 5);
      const { ranked, early } = report(['often', 'weak', 'never', 'unseen']);
      expect(ranked.map((m) => [m.loc.id, m.missed, m.seen, m.rate])).toEqual([['weak', 3, 4, 0.75], ['often', 6, 20, 0.3]]);
      expect(early).toEqual([]);
    });

    it('puts more misses first when the share is the same', () => {
      answer('a', 2, 2);
      answer('b', 4, 4);
      expect(ids(report(['a', 'b']).ranked)).toEqual(['b', 'a']);
    });

    it('keeps places with fewer than 4 answers apart, however high their share', () => {
      answer('once', 1, 0);
      answer('three', 2, 1);
      answer('enough', 1, 3);
      const { ranked, early } = report(['three', 'once', 'enough']);
      expect(ids(ranked)).toEqual(['enough']);
      expect(ids(early)).toEqual(['once', 'three']);
    });

    it('limits each list on its own', () => {
      ['a', 'b'].forEach((id) => answer(id, 4, 0));
      ['c', 'd'].forEach((id) => answer(id, 1, 0));
      const { ranked, early } = report(['a', 'b', 'c', 'd'], 1);
      expect([ids(ranked), ids(early)]).toEqual([['a'], ['c']]);
    });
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
