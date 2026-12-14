import { describe, it, expect, beforeEach } from 'vitest';
import { PointsStore } from '../../app/js/storage/PointsStore.js';

describe('PointsStore', () => {
  beforeEach(() => localStorage.clear());

  it('seeds once from the estimate, then only counts real points', () => {
    const store = new PointsStore(localStorage);
    expect(store.started).toBe(false);
    store.seed(() => 1234.7);
    store.seed(() => 99_999); // a second seed must not add the estimate again
    store.add(45);
    expect(store.total).toBe(1279);
    expect(new PointsStore(localStorage).total).toBe(1279); // kept across reloads
  });

  it('never seeds over a counter that already exists', () => {
    const first = new PointsStore(localStorage);
    first.add(100);
    const reloaded = new PointsStore(localStorage);
    reloaded.seed(() => 5000);
    expect(reloaded.total).toBe(100);
  });

  it('ignores zero, negative and bad values', () => {
    const store = new PointsStore(localStorage);
    store.seed(() => NaN);
    for (const v of [0, -50, 'x', null, undefined]) store.add(v);
    expect(store.total).toBe(0);
  });

  it('starts over from a corrupt save', () => {
    localStorage.setItem('wpac-quiz:lifetime-points', '{bad');
    const store = new PointsStore(localStorage);
    expect(store.started).toBe(false);
    store.seed(() => 10);
    expect(store.total).toBe(10);
  });
});
