import { describe, it, expect } from 'vitest';
import { searchPlaces } from '../../app/js/quiz/placeSearch.js';

const place = (id, name, aliases = [], icao = null) => ({ id, name, aliases, icao });
const PLACES = [
  place('malacca', 'Strait of Malacca', ['Malacca Strait']),
  place('makassar', 'Makassar Strait'),
  place('yokosuka', 'Yokosuka', ['Fleet Activities Yokosuka']),
  place('iwakuni', 'MCAS Iwakuni', [], 'RJOI'),
  place('ss', 'South China Sea', ['West Philippine Sea']),
];
const ids = (q) => searchPlaces(PLACES, q).map((h) => h.loc.id);

describe('searchPlaces', () => {
  it('puts exact and starts-with matches before matches inside a name', () => {
    expect(ids('ma')).toEqual(['makassar', 'malacca']);
    expect(ids('malacca')[0]).toBe('malacca');
  });

  it('finds other names and ICAO codes, and says which one matched', () => {
    expect(searchPlaces(PLACES, 'west philippine')[0]).toMatchObject({ loc: { id: 'ss' }, via: 'West Philippine Sea' });
    expect(searchPlaces(PLACES, 'rjoi')[0]).toMatchObject({ loc: { id: 'iwakuni' }, via: 'RJOI' });
    expect(searchPlaces(PLACES, 'yokosuka')[0].via).toBeNull();
  });

  it('forgives small typos', () => {
    expect(ids('malaca')).toContain('malacca');
    expect(ids('yokoska')).toEqual(['yokosuka']);
  });

  it('returns nothing for one letter or a place that is not there', () => {
    expect(ids('m')).toEqual([]);
    expect(ids('Diego Garcia')).toEqual([]);
  });
});
