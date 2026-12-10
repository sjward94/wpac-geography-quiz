import { describe, it, expect } from 'vitest';
import { LEVELS, MAX_LEVEL, pointsFor, awardFor, legacyBand, fromLegacyLevel, isLevel, closeMarginKm } from '../../app/js/quiz/scoring.js';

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

  it('gives half points for a close miss, a quarter (in steps of 5, at least 5) if hinted too', () => {
    expect(awardFor({ correct: false, close: true }, 3)).toBe(15);
    expect(awardFor({ correct: false, close: true, hinted: true }, 5)).toBe(10); // 12.5 -> 10
    expect(awardFor({ correct: false, close: true, hinted: true }, 1)).toBe(5); // 2.5 -> at least 5
    expect(awardFor({ correct: true, close: true }, 2)).toBe(20); // right is right
    for (const { level } of LEVELS) expect(awardFor({ correct: false, close: true, hinted: true }, level) % 5).toBe(0);
  });

  it('counts as close within 50 km, more for big places, at most 150 km', () => {
    expect(closeMarginKm(0)).toBe(50);
    expect(closeMarginKm(400)).toBe(100);
    expect(closeMarginKm(3000)).toBe(150);
  });

  it('maps levels to the old 1-3 bands and old settings to new levels', () => {
    expect([1, 2, 3, 4, 5].map(legacyBand)).toEqual([1, 2, 2, 3, 3]);
    expect([1, 2, 3, 7].map(fromLegacyLevel)).toEqual([1, 3, 5, null]);
  });
});
