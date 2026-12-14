import { describe, it, expect, beforeEach } from 'vitest';
import { reviewQueue, nextBatches, caughtUpPlan, suggestMode, continueMode, formatWait, readyText } from '../../app/js/quiz/reviewQueue.js';
import { ProgressStore } from '../../app/js/storage/ProgressStore.js';
import { loc, placeAt } from '../helpers.js';

const MC = 'multiple-choice';
/** Got it! in Study and Cards, then one right Name it answer: Name it waits a day. */
const learn = (progress, id) => { progress.gotIt(id, 'study'); progress.gotIt(id, 'cards'); progress.record(id, { correct: true, mode: MC }); };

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

  it('holds only places that are due in the mode or, in Study, never seen', () => {
    const pool = ['due', 'later', 'new'].map((id) => loc(id));
    progress.gotIt('due', 'study');
    progress.gotIt('due', 'cards');
    learn(progress, 'later');
    const q = reviewQueue(pool, progress, MC);
    expect(q.ready.map((l) => l.id)).toEqual(['due']);
    expect(q).toMatchObject({ due: 1, fresh: 0, total: 3, waiting: [DAY], locked: 1, done: 0 });
    expect(reviewQueue(pool, progress, 'study')).toMatchObject({ fresh: 1, done: 2 });
  });

  it('says when the next place and a full round come due', () => {
    const pool = Array.from({ length: 12 }, (_, i) => loc(`p${i}`));
    pool.forEach((l, i) => { t = i * HOUR; learn(progress, l.id); });
    t = 11 * HOUR;
    const b = nextBatches(reviewQueue(pool, progress, MC));
    expect(b.next).toEqual({ count: 1, inMs: DAY - 11 * HOUR });
    expect(b.round).toEqual({ count: 10, inMs: DAY - 2 * HOUR });
  });

  it('counts places that come due together and caps the round at what is waiting', () => {
    const pool = ['a', 'b', 'c'].map((id) => loc(id));
    pool.forEach((l) => learn(progress, l.id));
    const b = nextBatches(reviewQueue(pool, progress, MC));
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
  const queueAt = (level, mode = MC) => reviewQueue(pool.filter((l) => l.difficulty <= level), progress, mode);
  beforeEach(() => {
    localStorage.clear();
    progress = new ProgressStore(localStorage, () => 0);
  });

  it('recommends the next level that has places to learn, skipping empty ones', () => {
    learn(progress, 'l1');
    learn(progress, 'l2');
    const plan = caughtUpPlan(2, (level) => queueAt(level, 'study'), null);
    expect(plan).toMatchObject({ level: 2, seen: 2, seenEverything: false, bumpTo: { level: 4, fresh: 1, due: 0 } });
    expect(caughtUpPlan(2, queueAt, MC).batches.round).toEqual({ count: 2, inMs: DAY });
  });

  it('says when every place has been seen and offers no level', () => {
    pool.forEach((l) => learn(progress, l.id));
    expect(caughtUpPlan(5, queueAt, MC)).toMatchObject({ seenEverything: true, bumpTo: null });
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

describe('Smart review per mode', () => {
  let progress;
  const pool = ['studied', 'carded', 'named', 'new'].map((id) => loc(id, 'sea', { difficulty: 1 }));
  const queueAt = (level, mode) => reviewQueue(pool, progress, mode);
  beforeEach(() => {
    localStorage.clear();
    progress = new ProgressStore(localStorage, () => 0);
    progress.items = {
      studied: placeAt({ study: 1 }),
      carded: placeAt({ study: 1, cards: 1 }),
      named: placeAt({ study: 1, cards: 1, [MC]: 3 }),
    };
  });
  const ready = (mode) => reviewQueue(pool, progress, mode).ready.map((l) => l.id).sort();

  it('serves each mode the places waiting on it', () => {
    expect(ready('study')).toEqual(['new']);
    expect(ready('cards')).toEqual(['studied']);
    expect(ready(MC)).toEqual(['carded']);
    expect(ready('map-click')).toEqual(['named']);
    expect(ready('type-name')).toEqual(['named']);
    expect(reviewQueue(pool, progress, 'type-name')).toMatchObject({ fresh: 0, due: 1, other: 3, locked: 3, done: 0 });
    expect(reviewQueue(pool, progress, MC)).toMatchObject({ locked: 2, done: 1 });
  });

  it('suggests the next mode on the path, else the nearest earlier one', () => {
    const counts = { study: 5, cards: 0, [MC]: 0, 'map-click': 3, 'type-name': 0 };
    expect(suggestMode(MC, (m) => counts[m])).toEqual({ mode: 'map-click', label: 'Find it', ready: 3 });
    counts['map-click'] = 0;
    expect(suggestMode('type-name', (m) => counts[m])).toEqual({ mode: 'study', label: 'Study', ready: 5 });
  });

  it('tells a caught-up Type it player what is ready elsewhere and how much they have seen', () => {
    progress.items = { studied: placeAt({ study: 1 }) };
    const plan = caughtUpPlan(1, queueAt, 'type-name');
    expect(plan).toMatchObject({ mode: 'type-name', seen: 1, total: 4, locked: 4, done: 0, batches: null });
    expect(plan.nextMode).toEqual({ mode: 'cards', label: 'Cards', ready: 1 }); // the nearest earlier mode with places
  });
});

describe('continueMode', () => {
  it('goes to the earliest mode with places to review before new places in Study', () => {
    const row = (id, ready, fresh = 0) => ({ id, ready, fresh });
    expect(continueMode([row('study', 300, 300), row('cards', 0), row('multiple-choice', 24)]).id).toBe('multiple-choice');
    expect(continueMode([row('study', 300, 299), row('multiple-choice', 24)]).id).toBe('study'); // a place sent back to Study
    expect(continueMode([row('study', 5, 5), row('cards', 0)]).id).toBe('study');
    expect(continueMode([row('study', 0), row('cards', 0)])).toBeNull();
  });
});
