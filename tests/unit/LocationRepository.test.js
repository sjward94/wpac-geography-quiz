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

  it('merges memory-aid notes and warns about notes for unknown places', () => {
    const warnings = [];
    const repo = LocationRepository.fromGeoJSON(
      fc(feature({ id: 'a', name: 'A', significance: 'Bank says so.' })), basemap, (w) => warnings.push(w),
      { notes: { a: { say: 'AY', origin: 'Letter A.', trivia: 'First.', why: 'Note says so.' }, ghost: { say: 'BOO' } } },
    );
    const a = repo.get('a');
    expect([a.pronunciation, a.nameOrigin, a.trivia, a.significance]).toEqual(['AY', 'Letter A.', 'First.', 'Bank says so.']);
    expect(warnings).toEqual(['Note for unknown place "ghost"']);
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

  it('puts North Korean bases in their own group, not with allied and other bases', () => {
    const pt = { type: 'Point', coordinates: [128, 40] };
    const repo = LocationRepository.fromGeoJSON(fc(
      feature({ id: 'sinpo', name: 'Sinpo', category: 'base', subcategory: 'dprk_base' }, pt),
      feature({ id: 'nampo', name: 'Nampo', category: 'base', subcategory: 'dprk_base', operator: 'kp' }, pt),
      feature({ id: 'jinhae', name: 'Jinhae', category: 'base', subcategory: 'allied_base' }, pt),
    ), basemap);
    expect(repo.locations.map((l) => l.category)).toEqual(['base_kp', 'base_kp', 'base_other']);
  });

  it('keeps difficulty and a label point, shifting it across the date line', () => {
    const repo = LocationRepository.fromGeoJSON(fc(
      feature({ id: 'a', name: 'A', difficulty: 1, lon: -157.9, lat: 21.3 }),
      feature({ id: 'b', name: 'B', difficulty: 'hard' }),
    ), basemap);
    expect(repo.get('a')).toMatchObject({ difficulty: 1, labelAt: [202.1, 21.3] });
    expect(repo.get('b')).toMatchObject({ difficulty: 2, labelAt: null });
  });

  it('filters by maximum difficulty and region', () => {
    const repo = LocationRepository.fromGeoJSON(fc(
      feature({ id: 'easy-n', name: 'x', difficulty: 1, region: 'nwpac' }),
      feature({ id: 'hard-n', name: 'x', difficulty: 3, region: 'nwpac' }),
      feature({ id: 'easy-w', name: 'x', difficulty: 1, region: 'wpac' }),
    ), basemap);
    const ids = (f) => LocationRepository.filter(repo.locations, f).map((l) => l.id);
    expect(ids({ maxDifficulty: 1 })).toEqual(['easy-n', 'easy-w']);
    expect(ids({ region: 'nwpac' })).toEqual(['easy-n', 'hard-n']);
    expect(ids({})).toHaveLength(3);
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
