import { describe, it, expect } from 'vitest';
import { LEVELS, MAX_LEVEL, pointsFor, awardFor, legacyBand, fromLegacyLevel, isLevel } from '../../app/js/quiz/scoring.js';

describe('scoring', () => {
  it('has five levels worth 10 points per level', () => {
    expect(MAX_LEVEL).toBe(5);
    expect(LEVELS.map((l) => [l.label, l.points])).toEqual([['Basic', 10], ['Intermediate', 20], ['Proficient', 30], ['Advanced', 40], ['Expert', 50]]);
  });

  it('treats an unknown difficulty as Intermediate', () => {
    expect(pointsFor(undefined)).toBe(20);
    expect(pointsFor(9)).toBe(20);
    expect(isLevel(0)).toBe(false);
  });

  it('awards full points when right, half after a hint, none when wrong', () => {
    expect(awardFor({ correct: true }, 5)).toBe(50);
    expect(awardFor({ correct: true, hinted: true }, 5)).toBe(25);
    expect(awardFor({ correct: false, hinted: true }, 5)).toBe(0);
    // Half points stay whole numbers at every level (the server stores integers).
    for (const { level } of LEVELS) expect(Number.isInteger(awardFor({ correct: true, hinted: true }, level))).toBe(true);
  });

  it('maps levels to the old 1-3 bands and old settings to new levels', () => {
    expect([1, 2, 3, 4, 5].map(legacyBand)).toEqual([1, 2, 2, 3, 3]);
    expect([1, 2, 3, 7].map(fromLegacyLevel)).toEqual([1, 3, 5, null]);
  });
});
