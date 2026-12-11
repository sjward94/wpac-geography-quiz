import { describe, it, expect, beforeEach } from 'vitest';
import { reviewQueue, nextBatches, caughtUpPlan, formatWait, readyText } from '../../app/js/quiz/reviewQueue.js';
import { ProgressStore, BOX_INTERVALS } from '../../app/js/storage/ProgressStore.js';
import { loc } from '../helpers.js';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

describe('reviewQueue', () => {
  let t;
  let progress;
  beforeEach(() => {
    localStorage.clear();
    t = 0;
    progress = new ProgressStore(localStorage, () => t);
  });

  it('holds only places that are due or never seen', () => {
    const pool = ['due', 'later', 'new'].map((id) => loc(id));
    progress.record('due', { correct: false });
    progress.record('later', { correct: true });
    t += BOX_INTERVALS[0];
    const q = reviewQueue(pool, progress);
    expect(q.ready.map((l) => l.id).sort()).toEqual(['due', 'new']);
    expect(q).toMatchObject({ due: 1, fresh: 1, total: 3, waiting: [DAY] });
  });

  it('says when the next place and a full round come due', () => {
    const pool = Array.from({ length: 12 }, (_, i) => loc(`p${i}`));
    pool.forEach((l, i) => { t = i * HOUR; progress.record(l.id, { correct: true }); });
    t = 11 * HOUR;
    const b = nextBatches(reviewQueue(pool, progress));
    expect(b.next).toEqual({ count: 1, inMs: DAY - 11 * HOUR });
    expect(b.round).toEqual({ count: 10, inMs: DAY - 2 * HOUR });
  });

  it('counts places that come due together and caps the round at what is waiting', () => {
    const pool = ['a', 'b', 'c'].map((id) => loc(id));
    pool.forEach((l) => progress.record(l.id, { correct: true }));
    const b = nextBatches(reviewQueue(pool, progress));
    expect(b.next).toEqual({ count: 3, inMs: DAY });
    expect(b.round).toEqual({ count: 3, inMs: DAY });
  });

  it('has no batches when nothing is waiting', () => {
    expect(nextBatches(reviewQueue([loc('new')], progress))).toBeNull();
  });
});

describe('caughtUpPlan', () => {
  let progress;
  const pool = [loc('l1', 'sea', { difficulty: 1 }), loc('l2', 'sea', { difficulty: 2 }), loc('l4', 'sea', { difficulty: 4 })];
  const queueAt = (level) => reviewQueue(pool.filter((l) => l.difficulty <= level), progress);
  beforeEach(() => {
    localStorage.clear();
    progress = new ProgressStore(localStorage, () => 0);
  });

  it('recommends the next level that has places to learn, skipping empty ones', () => {
    progress.record('l1', { correct: true });
    progress.record('l2', { correct: true });
    const plan = caughtUpPlan(2, queueAt);
    expect(plan).toMatchObject({ level: 2, seen: 2, seenEverything: false, bumpTo: { level: 4, fresh: 1, due: 0 } });
    expect(plan.batches.round).toEqual({ count: 2, inMs: DAY });
  });

  it('says when every place has been seen and offers no level', () => {
    pool.forEach((l) => progress.record(l.id, { correct: true }));
    expect(caughtUpPlan(5, queueAt)).toMatchObject({ seenEverything: true, bumpTo: null });
  });
});

describe('wait text', () => {
  it('rounds up so the places are ready by then', () => {
    expect(formatWait(30_000)).toBe('under a minute');
    expect(formatWait(7.5 * MIN)).toBe('8 min');
    expect(formatWait(2.2 * HOUR)).toBe('3 h');
    expect(formatWait(3 * DAY)).toBe('3 days');
    expect(readyText({ count: 1, inMs: 10 * MIN })).toBe('1 place ready in 10 min');
    expect(readyText({ count: 10, inMs: DAY })).toBe('10 places ready in 24 h');
  });
});
