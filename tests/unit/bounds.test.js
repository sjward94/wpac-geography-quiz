import { describe, it, expect } from 'vitest';
import { bbox, drawOrder } from '../../app/js/geo/bounds.js';
import { loc, square } from '../helpers.js';

describe('geo bounds', () => {
  it('computes bbox for polygons, multipolygons and lines', () => {
    expect(bbox(square(120, 10, 2))).toEqual([120, 10, 122, 12]);
    expect(bbox({ type: 'MultiPolygon', coordinates: [square(0, 0).coordinates, square(5, 5).coordinates] })).toEqual([0, 0, 6, 6]);
    expect(bbox({ type: 'LineString', coordinates: [[1, 2], [3, -4]] })).toEqual([1, -4, 3, 2]);
  });

  it('draws large shapes first so small ones stay tappable on top', () => {
    const sea = loc('sea', 'sea', { geometry: square(110, 0, 20) });
    const island = loc('island', 'island', { geometry: square(115, 5, 1) });
    const base = loc('base', 'base', { geometry: { type: 'Point', coordinates: [116, 6] } });
    expect(drawOrder([base, island, sea]).map((l) => l.id)).toEqual(['sea', 'island', 'base']);
  });
});
