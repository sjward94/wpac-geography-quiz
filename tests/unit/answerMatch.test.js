import { describe, it, expect } from 'vitest';
import { normalize, editDistance, matchAnswer, acceptedNames, typingHint, similarity } from '../../app/js/quiz/answerMatch.js';
import { loc } from '../helpers.js';

const malacca = loc('malacca', 'strait', { name: 'Strait of Malacca', aliases: ['Malacca Strait'] });
const qingdao = loc('qingdao', 'base', { name: 'Qingdao (Jianggezhuang)' });
const yokota = loc('yokota', 'base', { name: 'Yokota Air Base', icao: 'RJTY' });
const guam = loc('guam', 'island', { name: 'Guam' });

describe('answer matching', () => {
  it('ignores case, accents, punctuation and a leading "the"', () => {
    expect(normalize('  The Strait of  Malacca! ')).toBe('strait of malacca');
    expect(normalize('Pohnpéi')).toBe('pohnpei');
  });

  it('accepts the name, other names and each part of a bracketed name', () => {
    expect(matchAnswer(malacca, 'malacca strait')).toMatchObject({ correct: true, exact: true });
    expect(acceptedNames(qingdao)).toEqual(['qingdao jianggezhuang', 'qingdao', 'jianggezhuang']);
    expect(matchAnswer(qingdao, 'Qingdao').correct).toBe(true);
  });

  it('forgives small typos in long names, not in short ones', () => {
    expect(matchAnswer(malacca, 'strait of malaca')).toMatchObject({ correct: true, exact: false });
    expect(matchAnswer(malacca, 'strait of mlaaca').correct).toBe(true); // 2 edits in a long name
    expect(matchAnswer(guam, 'guan').correct).toBe(false);
  });

  it('needs ICAO codes exactly (a near miss is another airfield)', () => {
    expect(matchAnswer(yokota, 'rjty')).toMatchObject({ correct: true, exact: true });
    expect(matchAnswer(yokota, 'RJTT').correct).toBe(false);
  });

  it('rejects blank and wrong answers', () => {
    expect(matchAnswer(guam, '   ').correct).toBe(false);
    expect(matchAnswer(malacca, 'Sunda Strait').correct).toBe(false);
  });

  describe('similarity (for sliding points)', () => {
    it('is 1 for an exact name or ICAO code, and the best match over all names otherwise', () => {
      expect(matchAnswer(malacca, 'Strait of Malacca').similarity).toBe(1);
      expect(matchAnswer(yokota, 'RJTY').similarity).toBe(1);
      // "malaca strait" is 1 edit from the alias (14 letters), 6+ from the name
      expect(matchAnswer(malacca, 'malaca strait').similarity).toBe(0.92);
    });

    it('grades a wrong but alike spelling without counting it right', () => {
      expect(matchAnswer(guam, 'guan')).toEqual({ correct: false, exact: false, similarity: 0.75 });
      expect(matchAnswer(malacca, 'strait of molukka')).toMatchObject({ correct: false, similarity: 0.76 });
    });

    it('scores a different name low', () => {
      expect(matchAnswer(malacca, 'Sunda Strait').similarity).toBeLessThan(0.6);
      expect(matchAnswer(yokota, 'RJTT').similarity).toBeLessThan(0.6);
    });

    it('rounds down to whole hundredths without float error', () => {
      expect(similarity('abcdefghij', 'abcdefghix')).toBe(0.9);
      expect(matchAnswer(loc('x', 'sea', { name: 'abcdefghijklmnopq' }), 'abcdefghijklmnopz').similarity).toBe(0.94);
    });
  });

  it('computes edit distance with an early stop', () => {
    expect(editDistance('kitten', 'sitting')).toBe(3);
    expect(editDistance('abc', 'abcdefgh', 2)).toBe(3);
  });

  it('hints with the first two letters and the letter count', () => {
    expect(typingHint('Strait of Malacca')).toBe('Starts with "St", 15 letters');
  });
});
