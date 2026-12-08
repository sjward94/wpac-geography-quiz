import { describe, it, expect, beforeEach } from 'vitest';
import { ScoreStore } from '../../app/js/storage/ScoreStore.js';

describe('ScoreStore', () => {
  let store;
  beforeEach(() => {
    localStorage.clear();
    store = new ScoreStore(localStorage);
  });

  it('keys by mode and an order-independent category set', () => {
    store.record('map-click', ['sea', 'strait'], { score: 5, total: 10, elapsedMs: 1000 });
    expect(store.best('map-click', ['strait', 'sea'])).toMatchObject({ score: 5, total: 10 });
    expect(store.best('multiple-choice', ['sea', 'strait'])).toBeNull();
  });

  it('keeps the higher percentage, then the faster time on a tie', () => {
    expect(store.record('m', ['sea'], { score: 8, total: 10, elapsedMs: 5000 })).toBe(true);
    expect(store.record('m', ['sea'], { score: 7, total: 10, elapsedMs: 1000 })).toBe(false);
    expect(store.record('m', ['sea'], { score: 8, total: 10, elapsedMs: 4000 })).toBe(true);
    expect(store.best('m', ['sea'])).toMatchObject({ score: 8, elapsedMs: 4000 });
  });

  it('survives blocked or corrupt storage', () => {
    const broken = { getItem: () => '{bad json', setItem: () => { throw new Error('quota'); } };
    const s = new ScoreStore(broken);
    expect(s.best('m', ['sea'])).toBeNull();
    expect(s.record('m', ['sea'], { score: 1, total: 1, elapsedMs: 1 })).toBe(false);
  });
});
