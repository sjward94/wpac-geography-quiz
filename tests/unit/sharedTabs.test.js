import { describe, it, expect, beforeEach } from 'vitest';
import { ProgressStore } from '../../app/js/storage/ProgressStore.js';
import { DailyStore } from '../../app/js/storage/DailyStore.js';
import { BadgeStore } from '../../app/js/storage/BadgeStore.js';
import { PointsStore } from '../../app/js/storage/PointsStore.js';
import { BlitzStore } from '../../app/js/storage/BlitzStore.js';
import { RouteStore } from '../../app/js/storage/RouteStore.js';
import { ListsStore } from '../../app/js/storage/ListsStore.js';
import { SessionStore } from '../../app/js/sessions/SessionStore.js';
import { achievementStats } from '../helpers.js';

/** Two tabs open on the same storage, both loaded before either changes anything. */
const tabs = (Store) => [new Store(localStorage), new Store(localStorage)];

// Regression: each tab kept its own copy, so the older tab's next save wiped the other's answers.
describe('two open tabs', () => {
  beforeEach(() => localStorage.clear());

  it('keeps the answers and days given in both', () => {
    const [a, b] = tabs(ProgressStore);
    a.record('guam', { correct: true, mode: 'map-click' });
    b.record('hainan', { correct: true, mode: 'map-click' });
    a.gotIt('palau', 'study');
    expect(Object.keys(new ProgressStore(localStorage).items).sort()).toEqual(['guam', 'hainan', 'palau']);
    b.refresh();
    expect(b.get('palau')).not.toBeNull();
  });

  it('keeps the first daily result, whichever tab finished first', () => {
    const [a, b] = tabs(DailyStore);
    expect(a.record('2026-12-26', { score: 50, total: 240, marks: '' })).toBe(true);
    expect(b.record('2026-12-26', { score: 240, total: 240, marks: '' })).toBe(false);
    expect(b.get('2026-12-26').score).toBe(50);
  });

  it('adds up points, medals, bests, lists and session details from both', () => {
    const [p1, p2] = tabs(PointsStore);
    p1.add(10);
    p2.add(20);
    expect(new PointsStore(localStorage).total).toBe(30);
    const [m1, m2] = tabs(BadgeStore);
    m1.update(achievementStats({ streak: 3 }));
    m2.update(achievementStats({}));
    expect(new BadgeStore(localStorage).earnedAt('streak:bronze')).not.toBeNull();
    const [z1, z2] = tabs(BlitzStore);
    z1.record(12);
    expect(z2.record(5)).toBe(false);
    const [r1, r2] = tabs(RouteStore);
    r1.record('x', { score: 3, total: 3 });
    r2.record('y', { score: 1, total: 3 });
    expect(Object.keys(new RouteStore(localStorage).best)).toEqual(['x', 'y']);
    const [l1, l2] = tabs(ListsStore);
    l1.create('One');
    l2.create('Two');
    expect(new ListsStore(localStorage).all().map((l) => l.name)).toEqual(['One', 'Two']);
    const [s1, s2] = tabs(SessionStore);
    s1.addLed({ code: 'AAAAA', token: 't', title: 'Drill', group: 'G' });
    s2.setName('STS2 Smith');
    expect(new SessionStore(localStorage).tokenFor('AAAAA')).toBe('t');
  });

  it('keeps answers in memory when storage is full or blocked', () => {
    const full = { getItem: () => null, setItem: () => { throw new Error('quota'); } };
    const p = new ProgressStore(full);
    p.record('guam', { correct: true, mode: 'map-click' });
    p.record('hainan', { correct: true, mode: 'map-click' });
    expect(Object.keys(p.items)).toEqual(['guam', 'hainan']);
  });
});
