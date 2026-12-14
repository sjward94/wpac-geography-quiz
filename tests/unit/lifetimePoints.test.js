import { describe, it, expect } from 'vitest';
import { estimateLifetimePoints, formatPoints } from '../../app/js/quiz/lifetimePoints.js';

describe('lifetime points', () => {
  it('estimates past points as right answers times level points', () => {
    const locations = [{ id: 'a', difficulty: 1 }, { id: 'b', difficulty: 5 }, { id: 'c', difficulty: 3 }];
    const rows = { a: { right: 3 }, b: { right: 2 } }; // c never seen
    const progress = { get: (id) => rows[id] ?? null };
    expect(estimateLifetimePoints(locations, progress)).toBe(3 * 10 + 2 * 50);
  });

  it('formats with thousands separators', () => {
    expect(formatPoints(999)).toBe('999');
    expect(formatPoints(1000)).toBe('1,000');
    expect(formatPoints(1_000_000)).toBe('1,000,000');
  });
});
