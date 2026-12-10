import { describe, it, expect, beforeEach } from 'vitest';
import { ProgressStore, BOX_INTERVALS, MASTERED_BOX } from '../../app/js/storage/ProgressStore.js';

describe('ProgressStore', () => {
  let t;
  const now = () => t;
  beforeEach(() => { localStorage.clear(); t = 1_000_000; });

  it('moves a place up one box per right answer and schedules it further out', () => {
    const p = new ProgressStore(localStorage, now);
    p.record('a', { correct: true });
    expect(p.get('a')).toMatchObject({ box: 1, seen: 1, right: 1, due: t + BOX_INTERVALS[1] });
    t = p.get('a').due;
    p.record('a', { correct: true });
    expect(p.get('a')).toMatchObject({ box: 2, due: t + BOX_INTERVALS[2] });
  });

  it('does not move a place up when it is answered right before it is due', () => {
    const p = new ProgressStore(localStorage, now);
    p.record('a', { correct: true });
    const { due } = p.get('a');
    t += BOX_INTERVALS[1] - 1;
    p.record('a', { correct: true });
    expect(p.get('a')).toMatchObject({ box: 1, seen: 2, right: 2, due });
    t = due;
    p.record('a', { correct: true });
    expect(p.get('a').box).toBe(2);
  });

  it('cannot be mastered in one sitting, only over the spaced gaps', () => {
    const p = new ProgressStore(localStorage, now);
    for (let i = 0; i < 10; i += 1) p.record('a', { correct: true });
    expect(p.get('a').box).toBe(1);
  });

  it('still sends an early miss back to box 0', () => {
    const p = new ProgressStore(localStorage, now);
    p.record('a', { correct: true });
    p.record('a', { correct: false });
    expect(p.get('a').box).toBe(0);
  });

  it('sends a missed place back to box 0', () => {
    const p = new ProgressStore(localStorage, now);
    p.record('a', { correct: true });
    p.record('a', { correct: true });
    p.record('a', { correct: false });
    expect(p.get('a')).toMatchObject({ box: 0, seen: 3, right: 2, due: t + BOX_INTERVALS[0] });
  });

  it('keeps the box when the answer was right only after a hint', () => {
    const p = new ProgressStore(localStorage, now);
    p.record('a', { correct: true });
    p.record('a', { correct: true, hinted: true });
    expect(p.get('a').box).toBe(1);
  });

  it('caps at the mastered box', () => {
    const p = new ProgressStore(localStorage, now);
    for (let i = 0; i < MASTERED_BOX + 3; i += 1) { p.record('a', { correct: true }); t = p.get('a').due; }
    expect(p.get('a').box).toBe(MASTERED_BOX);
  });

  it('reports due, mastered and never-seen counts', () => {
    const p = new ProgressStore(localStorage, now);
    p.record('missed', { correct: false });
    for (let i = 0; i < MASTERED_BOX; i += 1) { p.record('known', { correct: true }); if (i < MASTERED_BOX - 1) t = p.get('known').due; }
    p.record('missed', { correct: false });
    expect(p.summary(['missed', 'known', 'new'])).toEqual({ seen: 2, due: 0, mastered: 1, fresh: 1 });
    t += BOX_INTERVALS[0];
    expect(p.isDue('missed')).toBe(true);
    expect(p.isDue('known')).toBe(false);
    expect(p.summary(['missed', 'known', 'new'])).toEqual({ seen: 2, due: 1, mastered: 1, fresh: 1 });
  });

  it('persists across instances and survives corrupt storage', () => {
    new ProgressStore(localStorage, now).record('a', { correct: true });
    expect(new ProgressStore(localStorage, now).get('a').box).toBe(1);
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
});
