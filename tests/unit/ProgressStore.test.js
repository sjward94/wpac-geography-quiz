import { describe, it, expect, beforeEach } from 'vitest';
import { ProgressStore } from '../../app/js/storage/ProgressStore.js';
import { masterOnSchedule } from '../helpers.js';

describe('ProgressStore', () => {
  let t;
  const now = () => t;
  beforeEach(() => { localStorage.clear(); t = 1_000_000; });

  const MC = 'multiple-choice';
  const MAP = 'map-click';
  const DAY = 24 * 3600 * 1000;

  it('clears Study and Cards with Got it!, without counting an answer', () => {
    const p = new ProgressStore(localStorage, now);
    expect(p.gotIt('a', 'cards')).toBe('locked');
    expect(p.get('a')).toBeNull();
    expect(p.gotIt('a', 'study')).toBe('up');
    expect(p.gotIt('a', 'cards')).toBe('up');
    expect(p.get('a')).toMatchObject({ seen: 0, right: 0, k: { study: [1, t, 0], cards: [1, t, 0] } });
    expect(p.streak()).toBe(1);
  });

  it('moves a place along a mode\'s ladder and counts every answer', () => {
    const p = new ProgressStore(localStorage, now);
    p.gotIt('a', 'study');
    p.gotIt('a', 'cards');
    expect(p.record('a', { correct: true, mode: MC })).toBe('up');
    expect(p.record('a', { correct: true, mode: MC })).toBe('early');
    expect(p.get('a')).toMatchObject({ seen: 2, right: 2, k: { [MC]: [1, t + DAY, 0] }, m: { [MC]: [2, 2] } });
    expect(p.record('a', { correct: false, mode: MC })).toBe('back');
    expect(p.get('a').k[MC][0]).toBe(0);
  });

  it('does not move a place in a mode that is not open yet, and ignores modes off the path', () => {
    const p = new ProgressStore(localStorage, now);
    expect(p.record('a', { correct: true, mode: MAP })).toBe('locked');
    expect(p.record('a', { correct: true, mode: 'blitz' })).toBe('off-path');
    expect(p.get('a')).toMatchObject({ seen: 2, right: 2, k: {} });
  });

  it('reports due (in any mode), mastered and never-seen counts', () => {
    const clock = { get t() { return t; }, set t(v) { t = v; } };
    const p = new ProgressStore(localStorage, now);
    masterOnSchedule(p, clock, 'known');
    p.gotIt('studied', 'study');
    expect(p.summary(['studied', 'known', 'new'])).toEqual({ seen: 2, due: 1, mastered: 1, fresh: 1 });
  });

  it('converts records from the old shared ladder on load, keeping mastered places mastered', () => {
    localStorage.setItem('wpac-quiz:progress', JSON.stringify({
      top: { box: 4, seen: 9, right: 8, due: t + 5 * DAY, m: { [MAP]: [3, 3] } },
      mid: { box: 2, seen: 3, right: 2, due: t - 1 },
    }));
    const p = new ProgressStore(localStorage, now);
    expect(p.summary(['top', 'mid'])).toMatchObject({ seen: 2, mastered: 1 });
    expect(p.get('top')).toEqual({ seen: 9, right: 8, m: { [MAP]: [3, 3] }, k: expect.objectContaining({ [MAP]: [5, t + 5 * DAY, 0] }) });
    expect(p.get('mid').k[MC]).toEqual([2, t - 1, 0]);
    expect(JSON.parse(localStorage.getItem('wpac-quiz:progress')).mid.box).toBeUndefined(); // saved once converted
  });

  it('persists across instances and survives corrupt storage', () => {
    new ProgressStore(localStorage, now).gotIt('a', 'study');
    expect(new ProgressStore(localStorage, now).get('a').k.study[0]).toBe(1);
    localStorage.setItem('wpac-quiz:progress', '{not json');
    expect(new ProgressStore(localStorage, now).get('a')).toBeNull();
    localStorage.setItem('wpac-quiz:progress', '[1,2]');
    expect(new ProgressStore(localStorage, now).summary(['a'])).toEqual({ seen: 0, due: 0, mastered: 0, fresh: 1 });
  });

  it('counts a streak of days in a row, still alive until today ends', () => {
    const DAY = 24 * 3600 * 1000;
    t = new Date(2026, 11, 1, 12).getTime();
    const p = new ProgressStore(localStorage, now);
    expect(p.streak()).toBe(0);
    p.record('a', { correct: true });
    t += DAY; p.record('a', { correct: true });
    t += DAY; p.record('a', { correct: true });
    expect(p.streak()).toBe(3);
    t += DAY; // nothing played yet today
    expect(p.streak()).toBe(3);
    t += DAY; // missed a whole day
    expect(new ProgressStore(localStorage, now).streak()).toBe(0);
  });

  describe('answers per mode', () => {
    it('counts each mode separately, and a hinted right answer as not right', () => {
      const p = new ProgressStore(localStorage, now);
      p.record('a', { correct: true, mode: 'map-click' });
      p.record('a', { correct: false, mode: 'map-click' });
      p.record('a', { correct: true, hinted: true, mode: 'type-name' });
      p.record('a', { correct: true });
      expect(p.get('a').m).toEqual({ 'map-click': [2, 1], 'type-name': [1, 0] });
      expect(new ProgressStore(localStorage, now).get('a').m).toEqual(p.get('a').m);
    });

    it('keeps records saved before per-mode counts and adds to them', () => {
      localStorage.setItem('wpac-quiz:progress', JSON.stringify({ old: { box: 2, seen: 4, right: 3, due: t - 1 } }));
      const p = new ProgressStore(localStorage, now);
      expect(p.record('old', { correct: true, mode: 'multiple-choice' })).toBe('up');
      expect(p.get('old')).toMatchObject({ seen: 5, right: 4, m: { 'multiple-choice': [1, 1] } });
      expect(p.get('old').k['multiple-choice'][0]).toBe(3);
    });
  });
});
