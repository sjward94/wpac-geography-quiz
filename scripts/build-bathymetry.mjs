// Builds app/data/bathymetry.geojson from Natural Earth 1:10m bathymetry
// (public domain): one layer per depth, clipped to the quiz region and simplified.
// Each polygon is "sea floor deeper than `depth` metres", so layers nest.
// Usage: node scripts/build-bathymetry.mjs <folder with ne_10m_bathymetry_*.shp>
import { readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { read } from 'shapefile';
import bboxClip from '@turf/bbox-clip';
import simplify from '@turf/simplify';
import truncate from '@turf/truncate';
import { REGION_BBOX } from './build-basemap.mjs';
import { bboxArea } from '../app/js/geo/bounds.js';

export const DEPTHS = [200, 1000, 2000, 3000, 4000, 5000, 6000, 7000, 8000, 9000, 10000];
const TOLERANCE = 0.04; // degrees; about 4 km
const MIN_PART_AREA = 0.04; // square degrees; drops specks invisible at quiz zoom

/** Natural Earth names files like ne_10m_bathymetry_K_200.shp. */
export function depthFromFilename(name) {
  const m = /^ne_10m_bathymetry_[A-L]_(\d+)\.shp$/.exec(name);
  return m ? Number(m[1]) : null;
}

export function clipLayer(features, depth, bbox = REGION_BBOX) {
  const out = [];
  for (const f of features) {
    const clipped = bboxClip(f, bbox);
    const parts = clipped.geometry.type === 'Polygon' ? [clipped.geometry.coordinates] : clipped.geometry.coordinates;
    const kept = parts.filter((rings) => rings[0]?.length >= 4 && bboxArea({ type: 'Polygon', coordinates: rings }) >= MIN_PART_AREA);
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
