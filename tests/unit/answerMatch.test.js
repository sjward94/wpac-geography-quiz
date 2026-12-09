import { describe, it, expect } from 'vitest';
import { normalize, editDistance, matchAnswer, acceptedNames, typingHint } from '../../app/js/quiz/answerMatch.js';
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
    expect(matchAnswer(malacca, 'malacca strait')).toEqual({ correct: true, exact: true });
    expect(acceptedNames(qingdao)).toEqual(['qingdao jianggezhuang', 'qingdao', 'jianggezhuang']);
    expect(matchAnswer(qingdao, 'Qingdao').correct).toBe(true);
  });

  it('forgives small typos in long names, not in short ones', () => {
    expect(matchAnswer(malacca, 'strait of malaca')).toEqual({ correct: true, exact: false });
    expect(matchAnswer(malacca, 'strait of mlaaca').correct).toBe(true); // 2 edits in a long name
    expect(matchAnswer(guam, 'guan').correct).toBe(false);
  });

  it('needs ICAO codes exactly (a near miss is another airfield)', () => {
    expect(matchAnswer(yokota, 'rjty')).toEqual({ correct: true, exact: true });
    expect(matchAnswer(yokota, 'RJTT').correct).toBe(false);
  });

  it('rejects blank and wrong answers', () => {
    expect(matchAnswer(guam, '   ').correct).toBe(false);
    expect(matchAnswer(malacca, 'Sunda Strait').correct).toBe(false);
  });

  it('computes edit distance with an early stop', () => {
    expect(editDistance('kitten', 'sitting')).toBe(3);
    expect(editDistance('abc', 'abcdefgh', 2)).toBe(3);
  });

  it('hints with the first two letters and the letter count', () => {
    expect(typingHint('Strait of Malacca')).toBe('Starts with "St", 15 letters');
  });
});
