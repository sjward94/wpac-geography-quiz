import { describe, it, expect } from 'vitest';
import { medalHighlights } from '../../app/js/ui/ProgressView.js';

const row = (id, { best = null, value = 0, target = 10 } = {}) => ({ id, best, value, next: target ? { target } : null });

describe('medalHighlights', () => {
  it('keeps every family with a tier earned, and the 3 unearned ones furthest along', () => {
    const rows = [
      row('a', { best: { id: 'bronze' }, value: 12, target: 25 }),
      row('b', { value: 1 }),
      row('c', { value: 9 }),
      row('d', { value: 5, target: 5 }), // already at its target counts as 100%
      row('e', { value: 0 }),
      row('f', { value: 30, target: 100 }),
    ];
    const { earned, closest } = medalHighlights(rows);
    expect(earned.map((m) => m.id)).toEqual(['a']);
    expect(closest.map((m) => m.id)).toEqual(['d', 'c', 'f']);
  });

  it('breaks ties in list order and skips families with nothing left to earn', () => {
    const rows = [row('x'), row('y'), row('z', { target: 0 }), row('w')];
    expect(medalHighlights(rows, 2).closest.map((m) => m.id)).toEqual(['x', 'y']);
  });
});
