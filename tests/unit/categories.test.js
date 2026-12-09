import { describe, it, expect } from 'vitest';
import { studyOrder, scoreKey } from '../../app/js/ui/App.js';
import { loc } from '../helpers.js';

describe('studyOrder', () => {
  it('groups by menu category order, then sorts by name', () => {
    const items = [loc('b', 'base_ru', { name: 'Avacha' }), loc('a', 'strait', { name: 'Tsugaru' }), loc('c', 'base_cn', { name: 'Yulin' }), loc('d', 'strait', { name: 'Luzon' })];
    expect(studyOrder(items).map((l) => l.name)).toEqual(['Luzon', 'Tsugaru', 'Yulin', 'Avacha']);
  });
});

describe('scoreKey', () => {
  it('keeps best scores separate for easier levels and smaller areas', () => {
    expect(scoreKey({ categories: ['sea'] })).toEqual(['sea']);
    expect(scoreKey({ categories: ['sea'], maxDifficulty: 1, region: 'nwpac' })).toEqual(['sea', 'level<=1', 'area:nwpac']);
  });
});
