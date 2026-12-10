import { describe, it, expect } from 'vitest';
import { distanceKm, extentKm } from '../../app/js/geo/distance.js';
import { square } from '../helpers.js';

describe('distanceKm', () => {
  it('measures to a point (one degree of latitude is about 111 km)', () => {
    expect(distanceKm([140, 35], { type: 'Point', coordinates: [140, 36] })).toBeCloseTo(110.6, 0);
  });

  it('is 0 inside an area and measures to the nearest edge outside it', () => {
    const sq = square(120, 10); // 120-121 E, 10-11 N
    expect(distanceKm([120.5, 10.5], sq)).toBe(0);
    expect(distanceKm([121.5, 10.5], sq)).toBeCloseTo(0.5 * 111.32 * Math.cos((10.5 * Math.PI) / 180), 0);
  });

  it('measures to the nearest segment of a line', () => {
    const line = { type: 'LineString', coordinates: [[130, 20], [135, 20]] };
    expect(distanceKm([132, 20.5], line)).toBeCloseTo(55.3, 0);
  });
});

describe('extentKm', () => {
  it('is 0 for a point and the bounding-box diagonal for a shape', () => {
    expect(extentKm({ type: 'Point', coordinates: [140, 35] })).toBe(0);
    expect(extentKm(square(120, 10))).toBeCloseTo(156, -1);
  });
});
