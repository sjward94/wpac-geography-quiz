import { describe, it, expect, beforeEach } from 'vitest';
import {
  RESET_LEVELS, resetTo, isCarriedOver, isMastered, migrateBox, cleared, readiness, stageOf, journeyPoints, JOURNEY_POINTS,
} from '../../app/js/quiz/learningPath.js';
import { resetCandidates } from '../../app/js/quiz/progressReport.js';
import { ProgressStore } from '../../app/js/storage/ProgressStore.js';
import { MODES } from '../../app/js/quiz/QuestionGenerator.js';
import { loc, masterOnSchedule } from '../helpers.js';

const DAY = 24 * 3600 * 1000;
const NOW = 100 * DAY;
const MC = MODES.MULTIPLE_CHOICE;
const MAP = MODES.MAP_CLICK;
const TYPE = MODES.TYPE_NAME;
/** A place mastered under the old shared box (before v1.35.0), never answered since. */
const oldMastered = () => ({ seen: 4, right: 4, k: migrateBox({ box: 4, due: NOW + 5 * DAY }) });

describe('resetTo', () => {
  it('offers New, Cards, Name it and each Find & Type step, lowest first', () => {
    expect(RESET_LEVELS.map((l) => l.id)).toEqual(['new', 'cards', 'name-it', 'find-type-1', 'find-type-2', 'find-type-3', 'find-type-4', 'find-type-5']);
  });

  it('un-masters a place sent to the 21-day check and makes it due now', () => {
    const { k, moved } = resetTo(oldMastered(), 'find-type-5', NOW);
    expect(moved).toBe(true);
    const p = { k };
    expect(isMastered(p)).toBe(false);
    expect(k[MAP]).toEqual([4, NOW, 0]);
    expect(k[TYPE]).toEqual([4, NOW, 0]);
    expect(cleared(p, MC)).toBe(3);
    expect(readiness(p, NOW, MAP)).toBe('due');
  });

  it('sends a place back to Name it with Study and Cards still done', () => {
    const { k } = resetTo(oldMastered(), 'name-it', NOW);
    const p = { k };
    expect(stageOf(p)).toBe(MC);
    expect([cleared(p, 'study'), cleared(p, 'cards'), cleared(p, MC), cleared(p, MAP), cleared(p, TYPE)]).toEqual([1, 1, 0, 0, 0]);
    expect(readiness(p, NOW, MC)).toBe('due');
    expect(journeyPoints(p)).toBe(2);
  });

  it('starts over at Study for New', () => {
    const { k } = resetTo(oldMastered(), 'new', NOW);
    expect(journeyPoints({ k })).toBe(0);
    expect(readiness({ k }, NOW, 'study')).toBe('due');
  });

  it('never moves a place up, and keeps the state of modes already below the level', () => {
    const p = { k: { study: [1, 5, 0], cards: [1, 6, 0], [MC]: [1, NOW + DAY, 1] } };
    const { k, moved } = resetTo(p, 'find-type-3', NOW);
    expect(moved).toBe(false);
    expect(k).toEqual(p.k);
  });

  it('only drops the modes above the level', () => {
    const p = { k: { study: [1, 5, 0], cards: [1, 6, 0], [MC]: [3, 0, 0], [MAP]: [5, NOW + DAY, 0], [TYPE]: [1, NOW + DAY, 1] } };
    const { k } = resetTo(p, 'find-type-3', NOW);
    expect(k[MAP]).toEqual([2, NOW, 0]);
    expect(k[TYPE]).toEqual([1, NOW + DAY, 1]);
  });

  it('rejects an unknown level', () => {
    expect(() => resetTo(oldMastered(), 'admiral', NOW)).toThrow(/Unknown reset level/);
  });
});

describe('isCarriedOver', () => {
  let progress;
  const clock = { t: 0 };
  beforeEach(() => { localStorage.clear(); clock.t = 0; progress = new ProgressStore(localStorage, () => clock.t); });

  it('marks places mastered under the old box rule, not ones mastered on the path', () => {
    expect(isCarriedOver(oldMastered())).toBe(true);
    masterOnSchedule(progress, clock, 'a');
    expect(isMastered(progress.get('a'))).toBe(true);
    expect(isCarriedOver(progress.get('a'))).toBe(false);
  });

  it('does not mark places that are not mastered', () => {
    expect(isCarriedOver({ k: migrateBox({ box: 3, due: NOW }) })).toBe(false);
    expect(isCarriedOver(null)).toBe(false);
  });
});

describe('ProgressStore.resetPlaces', () => {
  let t;
  beforeEach(() => { localStorage.clear(); t = NOW; });

  it('moves chosen places back, keeps answer counts, saves, and skips places already lower', () => {
    localStorage.setItem('wpac-quiz:progress', JSON.stringify({ a: { seen: 4, right: 4, box: 4, due: NOW }, b: { seen: 1, right: 1, box: 1, due: NOW } }));
    const p = new ProgressStore(localStorage, () => t);
    expect(journeyPoints(p.get('a'))).toBe(JOURNEY_POINTS);
    expect(p.resetPlaces(['a', 'b', 'missing'], 'name-it')).toBe(2);
    expect(p.resetPlaces(['b'], 'name-it')).toBe(0);
    const again = new ProgressStore(localStorage, () => t);
    expect(again.get('a')).toMatchObject({ seen: 4, right: 4 });
    expect(stageOf(again.get('a'))).toBe(MC);
    expect(again.summary(['a', 'b']).mastered).toBe(0);
  });
});

describe('resetCandidates', () => {
  let progress;
  const clock = { t: 0 };
  beforeEach(() => { localStorage.clear(); clock.t = 0; });

  it('lists started places: old-rule mastered first, then mastered, then furthest along', () => {
    localStorage.setItem('wpac-quiz:progress', JSON.stringify({ old: { seen: 4, right: 4, box: 4, due: 0 } }));
    progress = new ProgressStore(localStorage, () => clock.t);
    masterOnSchedule(progress, clock, 'path');
    progress.gotIt('early', 'study');
    const locs = ['early', 'never', 'path', 'old'].map((id) => loc(id, 'sea'));
    const rows = resetCandidates(locs, progress);
    expect(rows.map((r) => [r.loc.id, r.carriedOver, r.mastered])).toEqual([['old', true, true], ['path', false, true], ['early', false, false]]);
  });
});
