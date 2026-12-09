import { describe, it, expect } from 'vitest';
import { studyOrder } from '../../app/js/ui/App.js';
import { loc } from '../helpers.js';

describe('studyOrder', () => {
  it('groups by menu category order, then sorts by name', () => {
    const items = [loc('b', 'base_ru', { name: 'Avacha' }), loc('a', 'strait', { name: 'Tsugaru' }), loc('c', 'base_cn', { name: 'Yulin' }), loc('d', 'strait', { name: 'Luzon' })];
    expect(studyOrder(items).map((l) => l.name)).toEqual(['Luzon', 'Tsugaru', 'Yulin', 'Avacha']);
  });
});
