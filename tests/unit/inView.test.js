import { describe, it, expect } from 'vitest';
import { locationsInView, isInView } from '../../app/js/geo/inView.js';
import { loc, square } from '../helpers.js';

const view = [120, 20, 130, 30];

describe('locationsInView', () => {
  it('keeps points on screen only', () => {
    expect(isInView({ type: 'Point', coordinates: [125, 25] }, view)).toBe(true);
    expect(isInView({ type: 'Point', coordinates: [131, 25] }, view)).toBe(false);
  });

  it('keeps areas with at least a quarter of their box on screen', () => {
    expect(isInView(square(124, 24, 2), view)).toBe(true); // fully inside
    expect(isInView(square(128, 24, 4), view)).toBe(true); // half inside
    expect(isInView(square(129, 24, 10), view)).toBe(false); // a sliver at the edge
    expect(isInView(square(100, 0, 60), view)).toBe(false); // huge sea around a zoomed-in view
  });

  it('skips places with no shape', () => {
    const places = [loc('in', 'sea', { geometry: square(124, 24, 2) }), loc('none', 'country', { geometry: null })];
    expect(locationsInView(places, view).map((l) => l.id)).toEqual(['in']);
  });
});
