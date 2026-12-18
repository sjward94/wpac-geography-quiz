import { describe, it, expect } from 'vitest';
import { LEVELS, MAX_LEVEL, pointsFor, awardFor, legacyBand, fromLegacyLevel, isLevel, closeMarginKm, spellingPoints, SPELLING_MIN } from '../../app/js/quiz/scoring.js';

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

  it('multiplies points by the mode: Name it x1, On map x1.5, Type it x2', () => {
    expect([1, 3, 5].map((d) => pointsFor(d, 'multiple-choice'))).toEqual([10, 30, 50]);
    expect([1, 3, 5].map((d) => pointsFor(d, 'map-click'))).toEqual([15, 45, 75]);
    expect([1, 3, 5].map((d) => pointsFor(d, 'type-name'))).toEqual([20, 60, 100]);
    expect(pointsFor(3)).toBe(30); // no mode (daily, group sessions): level only
  });

  it('applies hint and close shares to the weighted points, still in whole steps of 5', () => {
    expect(awardFor({ correct: true, hinted: true }, 3, 'type-name')).toBe(30);
    expect(awardFor({ correct: true, hinted: true }, 1, 'map-click')).toBe(5); // 7.5 -> 5
    expect(awardFor({ correct: false, close: true }, 3, 'map-click')).toBe(20); // 22.5 -> 20
    expect(awardFor({ correct: false, close: true, hinted: true }, 5, 'map-click')).toBe(15); // 18.75 -> 15
    for (const mode of ['multiple-choice', 'map-click', 'type-name']) {
      for (const { level } of LEVELS) {
        for (const a of [{ correct: true }, { correct: true, hinted: true }, { correct: false, close: true }, { correct: false, close: true, hinted: true }]) {
          expect(awardFor(a, level, mode) % 5).toBe(0);
        }
      }
    }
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

  describe('Type it sliding scale', () => {
    it('gives full points only for an exact spelling', () => {
      expect(spellingPoints(60, 1)).toBe(60);
      expect(spellingPoints(60, 0.99)).toBe(60); // 59.4 rounds to 60: a one-letter slip in a long name
      expect(spellingPoints(100, 0.94)).toBe(95);
    });

    it('rounds to the nearest 5, at least 5, and gives none under the minimum', () => {
      expect(spellingPoints(20, 0.8)).toBe(15); // 16 -> 15
      expect(spellingPoints(20, 0.88)).toBe(20); // 17.6 -> 20
      expect(spellingPoints(10, 0.75)).toBe(10); // 7.5 -> 10 (halves round up, as on the server)
      expect(spellingPoints(10, 0.6)).toBe(5);
      expect(spellingPoints(100, SPELLING_MIN - 0.01)).toBe(0);
    });

    it('halves the slid points after a hint, and ignores "correct" when spelling is given', () => {
      expect(awardFor({ correct: false, spelling: 0.8 }, 3, 'type-name')).toBe(50); // 60 x 0.8 = 48 -> 50
      expect(awardFor({ correct: true, hinted: true, spelling: 0.8 }, 3, 'type-name')).toBe(25);
      expect(awardFor({ correct: true, hinted: true, spelling: 1 }, 3, 'type-name')).toBe(30);
      expect(awardFor({ correct: false, hinted: true, spelling: 0.5 }, 3, 'type-name')).toBe(0);
    });
  });
});
