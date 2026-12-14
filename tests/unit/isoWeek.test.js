import { describe, it, expect } from 'vitest';
import { isoWeek } from '../../app/js/time/day.js';

describe('isoWeek', () => {
  it('runs Monday to Sunday', () => {
    expect(isoWeek('2026-12-07')).toBe('2026-W50');
    expect(isoWeek('2026-12-13')).toBe('2026-W50');
    expect(isoWeek('2026-12-14')).toBe('2026-W51');
  });

  it('puts days near New Year in the week that holds that week\'s Thursday', () => {
    expect(isoWeek('2026-12-31')).toBe('2026-W53');
    expect(isoWeek('2027-01-03')).toBe('2026-W53');
    expect(isoWeek('2027-01-04')).toBe('2027-W01');
    expect(isoWeek('2024-12-30')).toBe('2025-W01');
    expect(isoWeek('2021-01-03')).toBe('2020-W53');
  });
});
