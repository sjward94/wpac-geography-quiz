import { describe, it, expect } from 'vitest';
import { depthFromFilename, clipLayer } from '../../scripts/build-bathymetry.mjs';

describe('build-bathymetry', () => {
  it('reads the depth from Natural Earth file names', () => {
    expect(depthFromFilename('ne_10m_bathymetry_K_200.shp')).toBe(200);
    expect(depthFromFilename('ne_10m_bathymetry_A_10000.shp')).toBe(10000);
    expect(depthFromFilename('ne_10m_bathymetry_K_200.dbf')).toBeNull();
  });

  it('clips to the region and drops shapes outside it or too small to see', () => {
    const square = (x, y, s) => ({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[[x, y], [x + s, y], [x + s, y + s], [x, y + s], [x, y]]] } });
    const out = clipLayer([square(140, 10, 5), square(-30, 10, 5), square(140, 30, 0.05)], 4000);
    expect(out).toHaveLength(1);
    expect(out[0].properties.depth).toBe(4000);
  });
});
