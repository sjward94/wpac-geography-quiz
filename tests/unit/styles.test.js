import { describe, it, expect } from 'vitest';
import { depthColor, DEPTH_BANDS, SHELF_COLOR } from '../../app/js/map/styles.js';

describe('depthColor', () => {
  it('uses the shelf colour above the first band', () => {
    expect(depthColor(0)).toBe(SHELF_COLOR);
  });

  it('maps each band start to its own colour and gets darker with depth', () => {
    expect(depthColor(200)).toBe(DEPTH_BANDS[0][1]);
    expect(depthColor(4500)).toBe(DEPTH_BANDS[4][1]);
    expect(depthColor(11000)).toBe(DEPTH_BANDS.at(-1)[1]);
  });
});
