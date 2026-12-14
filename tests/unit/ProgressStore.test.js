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

  describe('mastery cap by mode (maxBox)', () => {
    /** Puts a place in a box and makes it due now. */
    const at = (p, box) => { p.items.a = { box, seen: box, right: box, due: t }; };

    it('holds a right answer at the cap, keeping the box and the due time so it stays due', () => {
      const p = new ProgressStore(localStorage, now);
      at(p, MASTERED_BOX - 1);
      expect(p.record('a', { correct: true, maxBox: MASTERED_BOX - 1 })).toBe('capped');
      expect(p.get('a')).toMatchObject({ box: MASTERED_BOX - 1, due: t, seen: MASTERED_BOX, right: MASTERED_BOX });
      expect(p.isDue('a')).toBe(true);
      expect(p.record('a', { correct: true })).toBe('up');
      expect(p.get('a').box).toBe(MASTERED_BOX);
    });

    it('moves up below the cap as usual', () => {
      const p = new ProgressStore(localStorage, now);
      at(p, 1);
      expect(p.record('a', { correct: true, maxBox: MASTERED_BOX - 1 })).toBe('up');
      expect(p.get('a').box).toBe(2);
    });

    it('never moves a place down on a right answer, and a capped mode does not renew a mastered place', () => {
      const p = new ProgressStore(localStorage, now);
      at(p, MASTERED_BOX);
      expect(p.record('a', { correct: true, maxBox: MASTERED_BOX - 1 })).toBe('capped');
      expect(p.get('a')).toMatchObject({ box: MASTERED_BOX, due: t });
    });

    it('with maxBox 0 (flashcards) never moves a place up, but a miss still sends it back', () => {
      const p = new ProgressStore(localStorage, now);
      expect(p.record('new', { correct: true, maxBox: 0 })).toBe('capped');
      expect(p.get('new')).toMatchObject({ box: 0, seen: 1, right: 1 });
      at(p, 2);
      expect(p.record('a', { correct: false, maxBox: 0 })).toBe('miss');
      expect(p.get('a').box).toBe(0);
    });

    it('reports early and hinted answers as such, whatever the cap', () => {
      const p = new ProgressStore(localStorage, now);
      p.record('a', { correct: true });
      expect(p.record('a', { correct: true, maxBox: 0 })).toBe('early');
      t = p.get('a').due;
      expect(p.record('a', { correct: true, hinted: true, maxBox: 0 })).toBe('hinted');
    });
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
      p.record('old', { correct: true, mode: 'multiple-choice' });
      expect(p.get('old')).toMatchObject({ box: 3, seen: 5, right: 4, m: { 'multiple-choice': [1, 1] } });
    });
  });
});
