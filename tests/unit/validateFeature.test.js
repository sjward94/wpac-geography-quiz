import { describe, it, expect } from 'vitest';
import { validateFeature } from '../../app/js/data/validateFeature.js';
import { feature } from '../helpers.js';

describe('validateFeature', () => {
  it('accepts a well-formed sea polygon', () => {
    expect(validateFeature(feature({ id: 'x', name: 'X' }))).toEqual([]);
  });

  it('allows a country without geometry, since the basemap supplies it', () => {
    expect(validateFeature(feature({ id: 'jp', name: 'Japan', category: 'country' }, null))).toEqual([]);
  });

  it('rejects a non-country without geometry', () => {
    expect(validateFeature(feature({ id: 'x', name: 'X' }, null))).toContain('missing geometry');
  });

  it('accepts line concepts such as the First Island Chain', () => {
    const line = { type: 'LineString', coordinates: [[120, 20], [125, 25]] };
    expect(validateFeature(feature({ id: 'fic', name: 'First Island Chain', category: 'other' }, line))).toEqual([]);
  });

  it('accepts seabed features as their own category', () => {
    expect(validateFeature(feature({ id: 'japan-trench', name: 'Japan Trench', category: 'seabed' }))).toEqual([]);
  });

  it('reports every contract problem at once', () => {
    const errors = validateFeature(feature({ id: '', name: 5, category: 'lake', region: 'atl', aliases: 'a' }));
    expect(errors).toEqual(expect.arrayContaining([
      'missing id', 'missing name', 'unknown category "lake"', 'unknown region "atl"', 'aliases must be an array',
    ]));
  });

  it('rejects unsupported geometry types', () => {
    const g = { type: 'GeometryCollection', geometries: [] };
    expect(validateFeature(feature({ id: 'x', name: 'X' }, g))).toContain('unsupported geometry "GeometryCollection"');
  });

  it('allows an optional text "why it matters" note', () => {
    expect(validateFeature(feature({ id: 'x', name: 'X', significance: 'Main exit for submarines.' }))).toEqual([]);
    expect(validateFeature(feature({ id: 'x', name: 'X', significance: 5 }))).toContain('significance must be text');
  });
});
