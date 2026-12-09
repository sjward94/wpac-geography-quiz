import { CATEGORY_IDS, REGIONS } from './categories.js';

const SHAPE_TYPES = new Set(['Point', 'LineString', 'MultiLineString', 'Polygon', 'MultiPolygon']);

/**
 * Checks one GeoJSON feature against the question-bank contract.
 * Countries may have null geometry (filled from the basemap by iso_a3 or id).
 * @returns {string[]} problems; empty when valid
 */
export function validateFeature(feature) {
  const p = feature?.properties ?? {};
  const errors = [];
  if (!p.id || typeof p.id !== 'string') errors.push('missing id');
  if (!p.name || typeof p.name !== 'string') errors.push('missing name');
  if (!CATEGORY_IDS.has(p.category)) errors.push(`unknown category "${p.category}"`);
  if (!REGIONS.has(p.region)) errors.push(`unknown region "${p.region}"`);
  if (p.aliases !== undefined && !Array.isArray(p.aliases)) errors.push('aliases must be an array');
  if (p.significance != null && typeof p.significance !== 'string') errors.push('significance must be text');
  if (p.mnemonic != null && typeof p.mnemonic !== 'string') errors.push('mnemonic must be text');

  const g = feature?.geometry;
  if (g == null) {
    if (p.category !== 'country') errors.push('missing geometry');
  } else if (!SHAPE_TYPES.has(g.type)) {
    errors.push(`unsupported geometry "${g.type}"`);
  }
  return errors;
}
