import { describe, it, expect } from 'vitest';
import { weakAreas, sessionAnswers, pickSessionPlaces } from '../../app/js/sessions/sessionReport.js';

const PLACES = {
  a: { id: 'a', name: 'Alpha Strait', category: 'strait', difficulty: 1 },
  b: { id: 'b', name: 'Bravo Strait', category: 'strait', difficulty: 3 },
  c: { id: 'c', name: 'Charlie Sea', category: 'sea', difficulty: 1 },
};
const lookup = (id) => PLACES[id];

describe('weakAreas', () => {
  const ids = ['a', 'b', 'c'];
  const results = [
    { name: 'STS2 Smith', score: 1, total: 3, elapsedMs: 1, answers: [{ id: 'a', ok: true }, { id: 'b', ok: false }] }, // ran out of time on c
    { name: 'ET1 Jones', score: 2, total: 3, elapsedMs: 1, answers: [{ id: 'a', ok: true }, { id: 'b', ok: false }, { id: 'c', ok: true }] },
  ];

  it('averages scores and counts unanswered questions as missed', () => {
    const r = weakAreas(ids, results, lookup);
    expect(r.count).toBe(2);
    expect(r.avgPct).toBe(50); // 33% and 67%
    expect(r.mostMissed.map((p) => [p.loc.id, p.missed])).toEqual([['b', 2], ['c', 1]]);
  });

  it('lists categories worst first', () => {
    const worse = [...results, { name: 'MM3 Lee', score: 1, total: 3, elapsedMs: 1, answers: [{ id: 'c', ok: true }] }];
    expect(weakAreas(ids, worse, lookup).byCategory.map((c) => [c.id, c.pct])).toEqual([['strait', 33], ['sea', 67]]);
  });

  it('copes with no results yet', () => {
    expect(weakAreas(ids, [], lookup)).toMatchObject({ count: 0, avgPct: 0, mostMissed: [] });
  });
});

describe('sessionAnswers', () => {
  it('sends only the place id, right or wrong, and whether a hint was used', () => {
    expect(sessionAnswers([
      { correctId: 'a', correct: true, hinted: false, chosenId: 'a', gaveUp: false, questionIndex: 0 },
      { correctId: 'b', correct: false, hinted: true, chosenId: null, gaveUp: true, questionIndex: 1 },
    ])).toEqual([{ id: 'a', ok: true }, { id: 'b', ok: false, hint: true }]);
  });

  it('flags a close map tap so the server can give partial points', () => {
    expect(sessionAnswers([{ correctId: 'c', correct: false, close: true, missKm: 20 }])).toEqual([{ id: 'c', ok: false, close: true }]);
  });

  it('sends how alike a typed name was instead of close, and nothing extra for an exact one', () => {
    expect(sessionAnswers([
      { correctId: 'a', correct: true, spelling: 1 },
      { correctId: 'b', correct: true, hinted: true, spelling: 0.9 },
      { correctId: 'c', correct: false, close: true, spelling: 0.7 },
    ])).toEqual([{ id: 'a', ok: true }, { id: 'b', ok: true, hint: true, spell: 0.9 }, { id: 'c', ok: false, spell: 0.7 }]);
  });
});

describe('pickSessionPlaces', () => {
  it('keeps to the chosen topics and level', () => {
    const repo = { inCategories: (cats) => Object.values(PLACES).filter((p) => cats.includes(p.category)) };
    const picked = pickSessionPlaces(repo, { categories: ['strait'], level: 1, count: 10 }, () => 0.5);
    expect(picked.map((p) => p.id)).toEqual(['a']);
  });
});
