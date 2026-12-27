import { describe, it, expect, beforeEach } from 'vitest';
import { QuizStore } from '../../app/js/storage/QuizStore.js';

const questions = [{ id: 'guam', mode: 'map-click' }];

describe('QuizStore', () => {
  beforeEach(() => localStorage.clear());

  it('saves new quizzes newest first, and changes one in place by id', () => {
    const s = new QuizStore(localStorage);
    const { quiz } = s.save({ name: '  Week   1 ', questions, source: null });
    s.save({ name: '', questions });
    s.save({ ...quiz, name: 'Week 1b' });
    expect(new QuizStore(localStorage).all().map((q) => q.name)).toEqual(['Quiz 2', 'Week 1b']);
  });

  it('makes a new quiz when the one being edited was deleted', () => {
    const s = new QuizStore(localStorage);
    const { quiz } = s.save({ name: 'A', questions });
    s.remove(quiz.id);
    expect(s.save(quiz).quiz.id).not.toBe(quiz.id);
    expect(s.all()).toHaveLength(1);
  });

  it('keeps what another open tab saved', () => {
    const one = new QuizStore(localStorage);
    const two = new QuizStore(localStorage);
    one.save({ name: 'A', questions });
    two.save({ name: 'B', questions });
    expect(new QuizStore(localStorage).all().map((q) => q.name)).toEqual(['B', 'A']);
  });

  it('says when the phone would not keep it, and skips broken entries', () => {
    const blocked = new QuizStore({ getItem: () => null, setItem: () => { throw new Error('full'); } });
    expect(blocked.save({ name: 'A', questions }).stored).toBe(false);
    localStorage.setItem('wpac-quiz:quizzes', JSON.stringify([{ id: 'x' }, { id: 'q1', name: 'OK', questions }]));
    expect(new QuizStore(localStorage).all().map((q) => q.name)).toEqual(['OK']);
  });
});
