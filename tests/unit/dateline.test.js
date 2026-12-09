import { describe, it, expect } from 'vitest';
import { toPacificLongitudes } from '../../app/js/geo/dateline.js';

describe('toPacificLongitudes', () => {
  it('moves points west of the date line east by 360', () => {
    expect(toPacificLongitudes({ type: 'Point', coordinates: [-157.95, 21.35] }).coordinates).toEqual([202.05, 21.35]);
    expect(toPacificLongitudes({ type: 'Point', coordinates: [144.8, 13.4] }).coordinates).toEqual([144.8, 13.4]);
  });

  it('joins a line split at 180 into one continuous run', () => {
    const trench = { type: 'MultiLineString', coordinates: [[[170, 51], [180, 51.5]], [[-180, 51.5], [-170, 51.8]]] };
    expect(toPacificLongitudes(trench).coordinates).toEqual([[[170, 51], [180, 51.5]], [[180, 51.5], [190, 51.8]]]);
  });

  it('handles multipolygons', () => {
    const g = { type: 'MultiPolygon', coordinates: [[[[-175, 52], [-174, 52], [-174, 53], [-175, 52]]]] };
    expect(toPacificLongitudes(g).coordinates[0][0][0]).toEqual([185, 52]);
  });
});
