// Builds app/data/basemap.geojson: Natural Earth 1:50m countries clipped to the
// quiz region, simplified and truncated so it loads quickly on phones.
// Usage: node scripts/build-basemap.mjs <ne_50m_admin_0_countries.geojson>
import { readFileSync, writeFileSync } from 'node:fs';
import bboxClip from '@turf/bbox-clip';
import simplify from '@turf/simplify';
import truncate from '@turf/truncate';

// [west, south, east, north]. East goes past 180 so the Pacific stays one piece:
// features west of the date line are shifted by +360 (see shiftedCopies).
export const REGION_BBOX = [60, -45, 240, 75];

/** A feature and its copy moved east by 360 degrees, so both sides of the date line can be clipped. */
export function shiftedCopies(feature) {
  const shift = (c) => (typeof c[0] === 'number' ? [c[0] + 360, ...c.slice(1)] : c.map(shift));
  return [feature, { ...feature, geometry: { ...feature.geometry, coordinates: shift(feature.geometry.coordinates) } }];
}

/** Clips a feature to the box, trying both sides of the date line; returns parts with area. */
export function clipAcrossDateLine(feature, bbox) {
  const polys = [];
  for (const f of shiftedCopies(feature)) {
    const g = bboxClip(f, bbox).geometry;
    const parts = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
    polys.push(...parts.filter((rings) => rings[0]?.length >= 4));
  }
  return polys;
}

export function buildBasemap(source, bbox = REGION_BBOX) {
  const features = [];
  for (const f of source.features) {
    if (!f.geometry) continue;
    const parts = clipAcrossDateLine(f, bbox);
    if (!parts.length) continue;
    const clipped = { type: 'Feature', properties: {}, geometry: { type: 'MultiPolygon', coordinates: parts } };
    const small = truncate(simplify(clipped, { tolerance: 0.02, highQuality: true }), { precision: 3 });
    features.push({
      type: 'Feature',
      properties: { id: slug(countryName(f.properties)), name: countryName(f.properties), iso_a3: isoCode(f.properties) },
      geometry: small.geometry,
    });
  }
  return { type: 'FeatureCollection', features };
}

const NAME_FIXES = { 'Marshall Is.': 'Marshall Islands', 'N. Mariana Is.': 'Northern Mariana Islands', 'Solomon Is.': 'Solomon Islands' };

export function countryName(props) {
  const name = props.NAME ?? props.NAME_EN;
  return NAME_FIXES[name] ?? name;
}

// Natural Earth uses -99 for ISO_A3 on some countries; ADM0_A3 is always set.
export function isoCode(props) {
  return props.ISO_A3 && props.ISO_A3 !== '-99' ? props.ISO_A3 : props.ADM0_A3;
}


export function slug(s) {
  return s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const src = JSON.parse(readFileSync(process.argv[2], 'utf8'));
  const out = buildBasemap(src);
  writeFileSync(new URL('../app/data/basemap.geojson', import.meta.url), JSON.stringify(out));
  console.log(`${out.features.length} countries written`);
}
