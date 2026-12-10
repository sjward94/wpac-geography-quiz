import { describe, it, expect } from 'vitest';
import { tapReachPx, MAX_MISS_KM } from '../../app/js/map/MapView.js';

describe('tapReachPx', () => {
  it('gives the full finger allowance when zoomed in', () => {
    expect(tapReachPx(0.5)).toBe(28);
  });

  it('caps the reach on the ground when zoomed out, so a fingertip covers no more than MAX_MISS_KM', () => {
    expect(tapReachPx(4)).toBe(MAX_MISS_KM / 4);
    expect(tapReachPx(4) * 4).toBeLessThanOrEqual(MAX_MISS_KM);
  });

  it('keeps a small minimum so lines can still be hit at all', () => {
    expect(tapReachPx(100)).toBe(6);
  });
});
