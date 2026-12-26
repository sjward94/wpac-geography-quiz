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
    expect(s.score).toBe(20); // one Intermediate place
    expect(s.correctCount).toBe(1);
  });

  it('counts a skipped question as missed', () => {
    const s = new QuizSession(questions);
    s.next();
    s.answer('b');
    s.next();
    s.answer('c');
    s.next();
    expect(s.isFinished).toBe(true);
    expect(s.summary()).toMatchObject({ score: 40, total: 60, correct: 2, questions: 3, missed: ['a'] });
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

  it('carries on from a snapshot, and ignores one for other questions', () => {
    const c = clock();
    const first = new QuizSession(questions, { now: c.now });
    first.answer('a');
    first.next();
    first.useHint();
    c.t = 5_000;
    const saved = JSON.parse(JSON.stringify(first.snapshot()));
    c.t = 99_000;
    const s = new QuizSession(questions, { now: c.now });
    expect(s.resume(saved)).toBe(true);
    expect(s.current.target.id).toBe('b');
    expect(s.elapsedMs()).toBe(5_000);
    expect(s.answer('b')).toMatchObject({ correct: true, hinted: true });
    expect(new QuizSession([...questions].reverse()).resume(saved)).toBe(false);
  });

  it('has no remaining time without a limit', () => {
    expect(new QuizSession(questions).remainingMs()).toBeNull();
  });

  it('refuses an empty round', () => {
    expect(() => new QuizSession([])).toThrow();
  });

  describe('points', () => {
    const weighted = [1, 3, 5].map((d) => ({ target: loc(`p${d}`, 'sea', { difficulty: d }) }));

    it('weighs each place by its level: 10 points per level', () => {
      const s = new QuizSession(weighted);
      for (const q of weighted) { s.answer(q.target.id); s.next(); }
      expect(s.summary()).toMatchObject({ score: 90, total: 90, correct: 3 });
    });

    it('multiplies by the round\'s points mode, and keeps level points with none', () => {
      const typed = new QuizSession(weighted, { pointsMode: 'type-name' });
      expect(typed.answer('p1')).toMatchObject({ points: 20, maxPoints: 20 });
      typed.next();
      typed.useHint();
      expect(typed.answer('p3')).toMatchObject({ points: 30, maxPoints: 60 });
      expect(typed.maxScore).toBe(180);
      expect(typed.summary()).toMatchObject({ pointsMode: 'type-name', total: 180 });
      expect(new QuizSession(weighted).maxScore).toBe(90);
    });

    it('slides typed points with the spelling and marks an alike miss close', () => {
      const s = new QuizSession(weighted, { pointsMode: 'type-name' });
      expect(s.answer('p1', { spelling: 0.8 })).toMatchObject({ correct: true, points: 15, maxPoints: 20, spelling: 0.8 });
      s.next();
      const miss = s.answer('(typed)', { spelling: 0.7 });
      expect(miss).toMatchObject({ correct: false, close: true, points: 40 }); // 60 x 0.7 = 42 -> 40
      s.next();
      expect(s.answer('(typed)', { spelling: 0.3 })).toMatchObject({ correct: false, points: 0 });
      expect(s.answers[2].close).toBeUndefined();
      expect(s.summary()).toMatchObject({ correct: 1, close: 1, score: 55 });
    });

    it('gives nothing for a give-up even with a spelling', () => {
      const s = new QuizSession(weighted);
      expect(s.answer(null, { gaveUp: true, spelling: 0.9 })).toMatchObject({ points: 0 });
    });

    it('gives half points for a right answer after a hint, none for a miss or give-up', () => {
      const s = new QuizSession(weighted);
      s.useHint();
      expect(s.answer('p1')).toMatchObject({ correct: true, hinted: true, points: 5, maxPoints: 10 });
      s.next();
      expect(s.answer('wrong')).toMatchObject({ points: 0, maxPoints: 30 });
      s.next();
      expect(s.giveUp()).toMatchObject({ points: 0, maxPoints: 50 });
      expect(s.score).toBe(5);
      expect(s.maxScore).toBe(90);
    });
  });
});
