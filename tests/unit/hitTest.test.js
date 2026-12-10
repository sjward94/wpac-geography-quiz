import { describe, it, expect } from 'vitest';
import { rankHits, measureHits, insidePolygon, distToSegment } from '../../app/js/geo/hitTest.js';

const box = (x, y, s) => [[[x, y], [x + s, y], [x + s, y + s], [x, y + s], [x, y]]];
const sea = { id: 'sea', kind: 'area', polygons: [box(0, 0, 400)] };
const strait = { id: 'strait', kind: 'area', polygons: [box(100, 100, 6)] };
const base = { id: 'base', kind: 'point', at: [200, 200] };
const chain = { id: 'chain', kind: 'line', paths: [[[0, 300], [400, 300]]] };

describe('rankHits', () => {
  it('ranks a small shape inside a big one first, but returns both', () => {
    expect(rankHits([103, 103], [sea, strait])).toEqual(['strait', 'sea']);
  });

  it('snaps a near miss onto a tiny shape within the tolerance', () => {
    expect(rankHits([120, 103], [strait], { tolerance: 28 })).toEqual(['strait']);
    expect(rankHits([150, 103], [strait], { tolerance: 28 })).toEqual([]);
  });

  it('ranks a point above the area it sits in', () => {
    expect(rankHits([205, 200], [sea, base], { pointRadius: 10 })[0]).toBe('base');
  });

  it('picks the closer of two nearby points', () => {
    const other = { id: 'other', kind: 'point', at: [230, 200] };
    expect(rankHits([222, 200], [base, other], { pointRadius: 10 })[0]).toBe('other');
  });

  it('hits lines by distance to the nearest segment', () => {
    expect(rankHits([50, 315], [chain], { tolerance: 20 })).toEqual(['chain']);
  });

  it('treats holes as outside', () => {
    const ring = { id: 'ring', kind: 'area', polygons: [[...box(0, 0, 100), ...box(25, 25, 50)]] };
    expect(insidePolygon([50, 50], ring.polygons[0])).toBe(false);
    expect(insidePolygon([10, 10], ring.polygons[0])).toBe(true);
  });

  it('measures distance to a segment, clamped to its ends', () => {
    expect(distToSegment([5, 5], [0, 0], [10, 0])).toBe(5);
    expect(distToSegment([13, 4], [0, 0], [10, 0])).toBe(5);
  });
});

describe('measureHits', () => {
  const sq = (x, y, s) => [[[x, y], [x + s, y], [x + s, y + s], [x, y + s], [x, y]]];
  it('reports containment and ranks dots by distance from their centre', () => {
    const area = { id: 'area', kind: 'area', polygons: [sq(0, 0, 100)] };
    const dot = { id: 'dot', kind: 'point', at: [50, 50] };
    const hits = measureHits([52, 50], [area, dot], { pointRadius: 10 });
    expect(hits.map((h) => [h.id, h.contains, h.rank])).toEqual([['dot', false, -8], ['area', true, 0]]);
  });
});
