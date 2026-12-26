import { describe, it, expect } from 'vitest';
import {
  LEARNING_PATH, STUDY, CARDS, RETRY_MS, RECHECK_MS, pathStep, modeNote, nextModes, readiness, weakness,
  modeStatus, isOpen, isMastered, applyAnswer, applyGotIt, migrateBox, cleared, stageOf, pathPosition, nextDue,
} from '../../app/js/quiz/learningPath.js';
import { CARDS as CARDS_MODE } from '../../app/js/modes/CardsMode.js';
import { STUDY as STUDY_MENU } from '../../app/js/ui/MenuView.js';
import { MODES } from '../../app/js/quiz/QuestionGenerator.js';
import { placeAt } from '../helpers.js';

const DAY = 24 * 3600 * 1000;
const NOW = 100 * DAY;
const MC = MODES.MULTIPLE_CHOICE;
const MAP = MODES.MAP_CLICK;
const TYPE = MODES.TYPE_NAME;
/** Applies answers ([mode, correct, now, hinted]) in order; returns the record and the last outcome. */
function play(p, steps) {
  let rec = p;
  let outcome;
  for (const [mode, correct, now = NOW, hinted = false] of steps) {
    const r = applyAnswer(rec, mode, { correct, hinted, now });
    rec = { ...rec, k: r.k };
    outcome = r.outcome;
  }
  return { p: rec, outcome };
}

describe('learning path', () => {
  it('runs Study, Cards, Name it, Find it, Type it, using the ids the app uses', () => {
    expect(LEARNING_PATH.map((m) => m.label)).toEqual(['Study', 'Cards', 'Name it', 'Find it', 'Type it']);
    expect(LEARNING_PATH.map((m) => m.steps)).toEqual([1, 1, 3, 5, 5]);
    expect(CARDS).toBe(CARDS_MODE);
    expect(STUDY).toBe(STUDY_MENU);
    expect(modeNote(MC)).toBe('3 of 5 · Pick the name · 3 steps over 4 days');
    expect(pathStep('blitz')).toBeNull();
    expect(nextModes(MC).map((m) => m.label)).toEqual(['Find it', 'Type it']);
  });

  describe('unlocking', () => {
    it('opens step k of a mode once the mode before has cleared step k', () => {
      expect(isOpen(null, STUDY)).toBe(true);
      expect(isOpen(null, CARDS)).toBe(false);
      expect(isOpen(placeAt({ study: 1 }), CARDS)).toBe(true);
      expect(isOpen(placeAt({ study: 1, cards: 1 }), MC)).toBe(true);
      expect(isOpen(placeAt({ study: 1, cards: 1, [MC]: 1 }), MC)).toBe(true); // Cards has 1 step: all of it is enough
      expect(isOpen(placeAt({ [MC]: 1 }), MAP)).toBe(true);
      expect(isOpen(placeAt({ [MC]: 1, [MAP]: 1 }), MAP)).toBe(false); // step 2 needs Name it's step 2
      expect(isOpen(placeAt({ [MC]: 2, [MAP]: 1 }), MAP)).toBe(true);
      expect(isOpen(placeAt({ [MC]: 3, [TYPE]: 4 }), TYPE)).toBe(true); // Name it done: its 3 steps open the rest
    });

    it('has no test-out: a right answer in a locked mode moves nothing', () => {
      const r = applyAnswer(placeAt({ study: 1 }), MAP, { correct: true, now: NOW });
      expect(r.outcome).toBe('locked');
      expect(r.k[MAP]).toBeUndefined();
      expect(applyAnswer(null, TYPE, { correct: false, now: NOW }).outcome).toBe('locked');
    });

    it('clears Study and Cards with Got it!, in order', () => {
      expect(applyGotIt(null, CARDS, NOW).outcome).toBe('locked');
      const study = applyGotIt(null, STUDY, NOW);
      expect(study).toEqual({ outcome: 'up', k: { study: [1, NOW, 0] } });
      expect(applyGotIt({ k: study.k }, STUDY, NOW).outcome).toBe('done');
      expect(applyGotIt({ k: study.k }, CARDS, NOW).k.cards).toEqual([1, NOW, 0]);
    });
  });

  describe('steps and waits', () => {
    it('clears a step on a right, unhinted answer when due, then waits that mode\'s next gap', () => {
      const p = placeAt({ study: 1, cards: 1 });
      const first = play(p, [[MC, true]]);
      expect(first.outcome).toBe('up');
      expect(first.p.k[MC]).toEqual([1, NOW + DAY, 0]);
      expect(play(first.p, [[MC, true, NOW + DAY - 1]]).outcome).toBe('early');
      expect(play(first.p, [[MC, true, NOW + DAY, true]]).outcome).toBe('hinted');
      const second = play(first.p, [[MC, true, NOW + DAY]]);
      expect(second.p.k[MC]).toEqual([2, NOW + 4 * DAY, 0]);
      const done = play(second.p, [[MC, true, NOW + 4 * DAY]]);
      expect(done.p.k[MC][0]).toBe(3);
      expect(modeStatus(done.p, MC, NOW + 99 * DAY)).toBe('done'); // Name it stops asking
    });

    it('opens the next mode\'s step right away, but each mode waits its own gap', () => {
      const p = play(placeAt({ study: 1, cards: 1 }), [[MC, true], [MAP, true], [MC, true, NOW + DAY]]).p;
      expect(modeStatus(p, MAP, NOW + DAY)).toBe('due');
      expect(modeStatus(p, TYPE, NOW + DAY)).toBe('due'); // Type it's first step: open since Name it's step 1
      const late = play(placeAt({ study: 1, cards: 1 }), [[MC, true], [MC, true, NOW + DAY], [MAP, true, NOW + DAY]]).p;
      expect(modeStatus(late, MAP, NOW + DAY)).toBe('waiting');
      expect(modeStatus(late, MAP, NOW + 2 * DAY)).toBe('due');
    });

    it('masters a place only when both Find it and Type it clear the 21-day step, at least 32 days in', () => {
      let p = placeAt({ study: 1, cards: 1, [MC]: 3 });
      let t = NOW;
      for (const gap of [0, 1, 3, 7]) {
        t += gap * DAY;
        p = play(p, [[MAP, true, t], [TYPE, true, t]]).p;
      }
      expect(cleared(p, MAP)).toBe(4);
      expect(isMastered(p)).toBe(false);
      t += 21 * DAY;
      const half = play(p, [[MAP, true, t]]);
      expect(half.outcome).toBe('up');
      expect(isMastered(half.p)).toBe(false);
      const both = play(half.p, [[TYPE, true, t]]);
      expect(both.outcome).toBe('mastered');
      expect(t - NOW).toBe(32 * DAY);
      expect(both.p.k[TYPE][1]).toBe(t + RECHECK_MS);
      const renewed = play(both.p, [[TYPE, true, t + RECHECK_MS]]);
      expect(renewed.outcome).toBe('renewed');
      expect(isMastered(renewed.p)).toBe(true);
    });
  });

  describe('misses', () => {
    it('drops one step in that mode, due again within a day (10 minutes on a first step)', () => {
      const p = placeAt({ study: 1, cards: 1, [MC]: 3, [MAP]: 3 });
      const r = play(p, [[MAP, false]]);
      expect(r.outcome).toBe('back');
      expect(r.p.k[MAP]).toEqual([2, NOW + DAY, 1, 1]);
      const first = play(placeAt({ study: 1, cards: 1 }), [[MC, false]]);
      expect(first.outcome).toBe('miss');
      expect(first.p.k[MC]).toEqual([0, NOW + RETRY_MS, 1]);
    });

    it('drops a mastered place below mastered, so the 21-day step has to be cleared again', () => {
      const p = placeAt({ study: 1, cards: 1, [MC]: 3, [MAP]: 5, [TYPE]: 5 });
      expect(isMastered(p)).toBe(true);
      const r = play(p, [[TYPE, false]]);
      expect(isMastered(r.p)).toBe(false);
      expect(r.p.k[TYPE]).toEqual([4, NOW + DAY, 1, 1]);
    });

    it('asks a missed place again the next day, then makes the long step wait its full time', () => {
      const start = placeAt({ study: 1, cards: 1, [MC]: 3, [MAP]: 5, [TYPE]: 5 });
      const next = NOW + DAY;
      const back = play(start, [[TYPE, false], [TYPE, true, next]]);
      expect(back.outcome).toBe('relearned');
      expect(back.p.k[TYPE]).toEqual([4, next + 21 * DAY, 0]);
      expect(isMastered(back.p)).toBe(false); // one right answer a day later doesn't win mastery back
      expect(play(back.p, [[TYPE, true, next + 21 * DAY]]).outcome).toBe('mastered');
    });

    it('still needs that next-day check after an early, hinted or close answer', () => {
      const missed = play(placeAt({ study: 1, cards: 1, [MC]: 3, [MAP]: 4 }), [[MAP, false]]).p;
      for (const answer of [{ correct: true }, { correct: true, hinted: true }, { correct: false, close: true }]) {
        const k = applyAnswer(missed, MAP, { ...answer, now: NOW + 1 }).k;
        expect(applyAnswer({ k }, MAP, { correct: true, now: NOW + DAY }).outcome).toBe('relearned');
      }
    });

    it('clears a step with a wait of a day or less at the check itself', () => {
      const missed = play(placeAt({ study: 1, cards: 1, [MC]: 3, [MAP]: 2 }), [[MAP, false]]).p;
      expect(missed.k[MAP]).toEqual([1, NOW + DAY, 1]);
      expect(play(missed, [[MAP, true, NOW + DAY]]).outcome).toBe('up');
    });

    it('sends a place back one mode after two misses in a row there', () => {
      const p = placeAt({ study: 1, cards: 1, [MC]: 3, [MAP]: 3 });
      const r = play(p, [[MAP, false], [MAP, false]]);
      expect(r.outcome).toBe('sentBack');
      expect(r.p.k[MAP][0]).toBe(1);
      expect(r.p.k[MC]).toEqual([2, NOW, 0]);
      expect(modeStatus(r.p, MC, NOW)).toBe('due'); // Name it asks again
      expect(play(p, [[MAP, false], [MAP, true], [MAP, false]]).outcome).toBe('back'); // a right answer breaks the run
    });

    it('holds the step on a close map tap: no drop, same wait, and it does not count toward a send-back', () => {
      const p = placeAt({ study: 1, cards: 1, [MC]: 3, [MAP]: 3 });
      const close = applyAnswer(p, MAP, { correct: false, close: true, now: NOW });
      expect(close.outcome).toBe('close');
      expect(close.k[MAP]).toEqual(p.k[MAP]);
      expect(close.k[MC]).toEqual(p.k[MC]);
      const after = { ...p, k: close.k };
      expect(play(after, [[MAP, false]]).outcome).toBe('back'); // a later real miss is still the first in a row
      const mastered = placeAt({ study: 1, cards: 1, [MC]: 3, [MAP]: 5, [TYPE]: 5 });
      expect(isMastered({ k: applyAnswer(mastered, MAP, { correct: false, close: true, now: NOW }).k })).toBe(true);
    });

    it('sends Cards back to Study, and Study is the floor', () => {
      const r = play(placeAt({ study: 1, cards: 1 }), [[CARDS, false], [CARDS, false]]);
      expect(r.p.k.study[0]).toBe(0);
      expect(applyAnswer(null, STUDY, { correct: false, now: NOW }).outcome).toBe('miss');
    });
  });

  it('keeps places mastered before v1.35.0 mastered and maps other boxes to the matching step', () => {
    const mastered = { k: migrateBox({ box: 4, due: NOW + 5 * DAY }) };
    expect(isMastered(mastered)).toBe(true);
    expect(mastered.k[TYPE]).toEqual([5, NOW + 5 * DAY, 0]);
    const two = { k: migrateBox({ box: 2, due: NOW }) };
    expect([STUDY, CARDS, MC, MAP, TYPE].map((m) => cleared(two, m))).toEqual([1, 1, 2, 2, 2]);
    expect(modeStatus(two, MC, NOW)).toBe('due');
    expect(modeStatus(two, MAP, NOW)).toBe('locked'); // waits for Name it's 3-day step
    expect(cleared({ k: migrateBox({ box: 0, due: NOW }) }, MC)).toBe(0);
  });

  it('serves each mode the places it can move now', () => {
    expect(readiness(null, NOW, STUDY)).toBe('fresh');
    expect(readiness(null, NOW, MC)).toBe('other');
    expect(readiness(placeAt({ study: 1 }), NOW, CARDS)).toBe('due');
    expect(readiness(placeAt({ study: 1 }), NOW, STUDY)).toBe('other');
    expect(readiness(placeAt({ study: 1, cards: 1, [MC]: 1 }, NOW + 1), NOW, MC)).toBe('waiting');
    expect(readiness(placeAt({ study: 1, cards: 1, [MC]: 3, [MAP]: 5 }, NOW), NOW, MAP)).toBe('due'); // recheck
    expect(readiness(null, NOW)).toBe('fresh');
    expect(readiness(placeAt({ study: 1, cards: 1, [MC]: 1 }, NOW + 1), NOW)).toBe('due'); // Find it's first step is open
  });

  it('places a record on the path for Progress and ordering', () => {
    expect(stageOf(null)).toBeNull();
    expect(stageOf(placeAt({ study: 1 }))).toBe(CARDS);
    expect(stageOf(placeAt({ study: 1, cards: 1, [MC]: 3, [MAP]: 5 }))).toBe(MAP);
    expect(stageOf(placeAt({ study: 1, cards: 1, [MC]: 3, [MAP]: 5, [TYPE]: 5 }))).toBe('mastered');
    expect(pathPosition(placeAt({ study: 1, cards: 1, [MC]: 2 }))).toBe(4);
    expect(nextDue(placeAt({ study: 1, cards: 1, [MC]: 1 }, NOW + 5), null, NOW)).toBe(NOW + 5);
  });

  it('rates places missed in a mode weakest, untried ones next, right ones last', () => {
    const missed = { m: { 'map-click': [2, 0] } };
    const untried = { m: { 'multiple-choice': [3, 3] } };
    const right = { m: { 'map-click': [1, 1] } };
    const w = (p) => weakness(p, 'map-click');
    expect(w(missed)).toBeGreaterThan(w(untried));
    expect(w(untried)).toBe(0.5);
    expect(w({})).toBe(0.5);
    expect(w(untried)).toBeGreaterThan(w(right));
  });
});
