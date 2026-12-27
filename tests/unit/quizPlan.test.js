import { describe, it, expect } from 'vitest';
import { countProblem, dealQuestions, knownQuestions, reshuffleOne, sessionQuestions, sourceOf, sourcePlaces, typeSummary } from '../../app/js/sessions/quizPlan.js';
import { loc, seededRng } from '../helpers.js';

const places = [loc('a', 'strait', { difficulty: 1 }), loc('b', 'strait', { difficulty: 3 }), loc('c', 'sea', { difficulty: 1 }), loc('d', 'sea', { difficulty: 5 }), loc('e', 'port', { difficulty: 3 })];
const repo = { locations: places, get: (id) => places.find((l) => l.id === id) };
const lists = { idsIn: (id) => (id === 'l1' ? ['d', 'e'] : []) };
const ids = (xs) => xs.map((x) => x.id);

describe('sourcePlaces', () => {
  it('joins topics and lists, and keeps only the exact levels ticked', () => {
    expect(ids(sourcePlaces({ categories: ['strait'], lists: ['l1'], levels: [1, 3, 5] }, repo, lists))).toEqual(['a', 'b', 'd', 'e']);
    expect(ids(sourcePlaces({ categories: ['strait'], lists: ['l1'], levels: [3] }, repo, lists))).toEqual(['b', 'e']); // level 1 isn't implied
    expect(sourcePlaces({ categories: ['strait'], lists: [], levels: [] }, repo, lists)).toEqual([]);
  });
});

describe('dealQuestions', () => {
  it('gives the asked number of each type, easiest type first, with no place twice', () => {
    const q = dealQuestions(places, { 'type-name': 1, 'multiple-choice': 2, 'map-click': 1 }, seededRng(3));
    expect(q.map((x) => x.mode)).toEqual(['multiple-choice', 'multiple-choice', 'map-click', 'type-name']);
    expect(new Set(ids(q)).size).toBe(4);
  });
});

describe('reshuffleOne', () => {
  it('changes only that place, to one not in the quiz, and keeps its type', () => {
    const quiz = [{ id: 'a', mode: 'map-click' }, { id: 'b', mode: 'type-name' }];
    const out = reshuffleOne(quiz, 1, places.slice(0, 3), () => 0.99);
    expect(out).toEqual([{ id: 'a', mode: 'map-click' }, { id: 'c', mode: 'type-name' }]);
    expect(reshuffleOne(out, 0, [places[0], places[2]])).toBeNull(); // nothing left to swap in
  });
});

describe('sourceOf', () => {
  it('finds the topics and levels a quiz uses', () => {
    expect(sourceOf([{ id: 'e' }, { id: 'a' }, { id: 'gone' }], repo)).toEqual({ categories: ['port', 'strait'], lists: [], levels: [1, 3] });
    expect(sourceOf([], repo).levels).toEqual([1, 2, 3, 4, 5]);
  });
});

describe('sessionQuestions', () => {
  it('sends a type per question only when they differ', () => {
    const same = sessionQuestions([{ id: 'a', mode: 'type-name' }, { id: 'd', mode: 'type-name' }], repo);
    expect(same).toEqual({ ids: ['a', 'd'], points: [10, 50], level: 5, mode: 'type-name' });
    const mixed = sessionQuestions([{ id: 'a', mode: 'multiple-choice' }, { id: 'b', mode: 'map-click' }, { id: 'c', mode: 'map-click' }], repo);
    expect(mixed).toMatchObject({ mode: 'map-click', modes: ['multiple-choice', 'map-click', 'map-click'] });
  });
});

describe('countProblem and summaries', () => {
  it('keeps to what the server takes and what is available', () => {
    expect(countProblem(4)).toContain('at least 5');
    expect(countProblem(51)).toContain('at most 50');
    expect(countProblem(10, 1)).toContain('Only 1 place fits');
    expect(countProblem(50, 50)).toBeNull();
  });

  it('describes types and drops places the app no longer has', () => {
    expect(typeSummary(['type-name', 'multiple-choice', 'type-name'])).toBe('1 Name it, 2 Type it');
    expect(knownQuestions([{ id: 'a' }, { id: 'gone' }], repo)).toEqual({ questions: [{ id: 'a' }], missing: 1 });
  });
});
