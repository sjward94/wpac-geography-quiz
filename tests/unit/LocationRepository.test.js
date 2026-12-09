import { describe, it, expect } from 'vitest';
import { LocationRepository } from '../../app/js/data/LocationRepository.js';
import { feature, square } from '../helpers.js';

const basemap = {
  type: 'FeatureCollection',
  features: [
    { type: 'Feature', properties: { id: 'japan', name: 'Japan', iso_a3: 'JPN' }, geometry: square(130, 30, 5) },
    { type: 'Feature', properties: { id: 'philippines', name: 'Philippines', iso_a3: 'PHL' }, geometry: square(120, 10, 5) },
  ],
};
const fc = (...features) => ({ type: 'FeatureCollection', features });

describe('LocationRepository.fromGeoJSON', () => {
  it('fills country geometry from the basemap by iso_a3', () => {
    const repo = LocationRepository.fromGeoJSON(fc(feature({ id: 'nihon', name: 'Japan', category: 'country', iso_a3: 'JPN' }, null)), basemap);
    expect(repo.get('nihon').geometry).toEqual(square(130, 30, 5));
  });

  it('falls back to matching the basemap by id', () => {
    const repo = LocationRepository.fromGeoJSON(fc(feature({ id: 'philippines', name: 'Philippines', category: 'country' }, null)), basemap);
    expect(repo.get('philippines').geometry).toEqual(square(120, 10, 5));
  });

  it('skips invalid, duplicate and unmatched features with a warning', () => {
    const warnings = [];
    const repo = LocationRepository.fromGeoJSON(fc(
      feature({ id: 'a', name: 'A' }),
      feature({ id: 'a', name: 'A again' }),
      feature({ id: 'b', name: 'B', category: 'volcano' }),
      feature({ id: 'atlantis', name: 'Atlantis', category: 'country' }, null),
    ), basemap, (w) => warnings.push(w));

    expect(repo.locations.map((l) => l.id)).toEqual(['a']);
    expect(warnings).toHaveLength(3);
    expect(warnings.join('\n')).toMatch(/duplicate id/);
    expect(warnings.join('\n')).toMatch(/no basemap country/);
  });

  it('splits bases by operator: explicit operator first, then subcategory', () => {
    const pt = { type: 'Point', coordinates: [120, 20] };
    const repo = LocationRepository.fromGeoJSON(fc(
      feature({ id: 'yulin', name: 'Yulin', category: 'base', subcategory: 'plan_base' }, pt),
      feature({ id: 'rybachiy', name: 'Rybachiy', category: 'base', subcategory: 'rfn_base' }, pt),
      feature({ id: 'guam', name: 'Guam', category: 'base', subcategory: 'us_sub_base' }, pt),
      feature({ id: 'subic', name: 'Subic', category: 'base', subcategory: 'edca_site' }, pt),
      feature({ id: 'x', name: 'X', category: 'base', subcategory: 'allied_base', operator: 'us' }, pt),
    ), basemap);
    expect(repo.locations.map((l) => l.category)).toEqual(['base_cn', 'base_ru', 'base_us', 'base_other', 'base_us']);
  });

  it('filters by category and lists available categories', () => {
    const repo = LocationRepository.fromGeoJSON(fc(
      feature({ id: 's1', name: 'S1', category: 'strait' }),
      feature({ id: 'b1', name: 'B1', category: 'base' }, { type: 'Point', coordinates: [120, 20] }),
    ), basemap);
    expect(repo.inCategories(['base_other']).map((l) => l.id)).toEqual(['b1']);
    expect([...repo.availableCategories()].sort()).toEqual(['base_other', 'strait']);
  });
});
