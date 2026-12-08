import { describe, it, expect } from 'vitest';
import { QuizSession } from '../../app/js/quiz/QuizSession.js';
import { loc } from '../helpers.js';

const questions = ['a', 'b', 'c'].map((id) => ({ target: loc(id) }));

function clock(start = 0) {
  const c = { t: start, now: () => c.t };
  return c;
}

describe('QuizSession', () => {
  it('scores correct answers and ignores a second answer to the same question', () => {
    const s = new QuizSession(questions);
    expect(s.answer('a').correct).toBe(true);
    expect(s.answer('x')).toBeNull();
    s.next();
    expect(s.answer('x').correct).toBe(false);
    expect(s.score).toBe(1);
  });

  it('counts a skipped question as missed', () => {
    const s = new QuizSession(questions);
    s.next();
    s.answer('b');
    s.next();
    s.answer('c');
    s.next();
    expect(s.isFinished).toBe(true);
    expect(s.summary()).toMatchObject({ score: 2, total: 3, missed: ['a'] });
  });

  it('ends the round when the time limit passes', () => {
    const c = clock();
    const s = new QuizSession(questions, { timeLimitMs: 60_000, now: c.now });
    c.t = 59_000;
    expect(s.remainingMs()).toBe(1_000);
    expect(s.isFinished).toBe(false);
    c.t = 61_000;
    expect(s.isFinished).toBe(true);
    expect(s.answer('a')).toBeNull();
    expect(s.summary()).toMatchObject({ timedOut: true, elapsedMs: 60_000 });
  });

  it('tracks hints per question and still scores a hinted correct answer', () => {
    const s = new QuizSession(questions);
    expect(s.useHint()).toBe(true);
    expect(s.useHint()).toBe(false);
    expect(s.answer('a')).toMatchObject({ correct: true, hinted: true });
    expect(s.useHint()).toBe(false); // already answered
    expect(s.summary().hintsUsed).toBe(1);
  });

  it('has no remaining time without a limit', () => {
    expect(new QuizSession(questions).remainingMs()).toBeNull();
  });

  it('refuses an empty round', () => {
    expect(() => new QuizSession([])).toThrow();
  });
});
