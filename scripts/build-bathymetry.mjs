// Builds app/data/bathymetry.geojson from Natural Earth 1:10m bathymetry
// (public domain): one layer per depth, clipped to the quiz region and simplified.
// Each polygon is "sea floor deeper than `depth` metres", so layers nest.
// Usage: node scripts/build-bathymetry.mjs <folder with ne_10m_bathymetry_*.shp>
import { readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { read } from 'shapefile';
import simplify from '@turf/simplify';
import truncate from '@turf/truncate';
import { REGION_BBOX, clipAcrossDateLine } from './build-basemap.mjs';
import { bboxArea } from '../app/js/geo/bounds.js';

// 5000, 7000 and 9000 m are left out to keep the file small; the remaining bands still show shelves, slopes, basins and trenches.
export const DEPTHS = [200, 1000, 2000, 3000, 4000, 6000, 8000, 10000];
const TOLERANCE = 0.06; // degrees; about 6 km
const MIN_PART_AREA = 0.1; // square degrees; drops specks invisible at quiz zoom

/** Natural Earth names files like ne_10m_bathymetry_K_200.shp. */
export function depthFromFilename(name) {
  const m = /^ne_10m_bathymetry_[A-L]_(\d+)\.shp$/.exec(name);
  return m ? Number(m[1]) : null;
}

export function clipLayer(features, depth, bbox = REGION_BBOX) {
  const out = [];
  for (const f of features) {
    const kept = clipAcrossDateLine(f, bbox).filter((rings) => bboxArea({ type: 'Polygon', coordinates: rings }) >= MIN_PART_AREA);
    if (!kept.length) continue;
    const geometry = { type: 'MultiPolygon', coordinates: kept };
    const small = truncate(simplify({ type: 'Feature', properties: {}, geometry }, { tolerance: TOLERANCE }), { precision: 2 });
    out.push({ type: 'Feature', properties: { depth }, geometry: small.geometry });
  }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const dir = process.argv[2];
  const features = [];
  for (const name of readdirSync(dir)) {
    const depth = depthFromFilename(name);
    if (!DEPTHS.includes(depth)) continue;
    const { features: raw } = await read(join(dir, name));
    features.push(...clipLayer(raw, depth));
  }
  features.sort((a, b) => a.properties.depth - b.properties.depth);
  const out = JSON.stringify({ type: 'FeatureCollection', features });
  writeFileSync(new URL('../app/data/bathymetry.geojson', import.meta.url), out);
  console.log(`${features.length} polygons, ${(out.length / 1024).toFixed(0)} KB`);
}
