import { describe, it, expect, vi } from 'vitest';
import { RoundController } from '../../app/js/quiz/RoundController.js';
import { QuizSession } from '../../app/js/quiz/QuizSession.js';
import { MODES } from '../../app/js/quiz/QuestionGenerator.js';
import { loc, fakeMapView } from '../helpers.js';
import { buildNameIndex } from '../../app/js/quiz/answerMatch.js';

const a = loc('a');
const b = loc('b');
const byId = new Map([[a.id, a], [b.id, b]]);
const hit = (id, { rank = 0, contains = false, size = -1 } = {}) => ({ id, kind: contains ? 'area' : 'point', rank, contains, size });

function setup({ mode = MODES.MAP_CLICK, questions = [{ target: a }, { target: b }], timeLimitMs = null, now, onAnswer } = {}) {
  const mapView = fakeMapView();
  const quizView = { renderQuestion: vi.fn(), showResult: vi.fn(), setTimer: vi.fn(), showHint: vi.fn(), eliminate: vi.fn() };
  const onFinish = vi.fn();
  const session = new QuizSession(questions, { timeLimitMs, now });
  const round = new RoundController({ session, mode, pool: [a, b], mapView, quizView, lookup: (id) => byId.get(id), onFinish, onAnswer });
  round.start();
  return { round, mapView, quizView, onFinish };
}

describe('RoundController', () => {
  it('in map-click mode, marks a wrong tap red and the right shape green', () => {
    const { round, mapView, quizView } = setup();
    expect(quizView.renderQuestion).toHaveBeenCalledWith(expect.objectContaining({ prompt: 'Tap: A', choices: null }));
    mapView.onSelect('b');
    expect(mapView.states.get('b')).toBe('wrong');
    expect(mapView.states.get('a')).toBe('correct');
    expect(quizView.showResult).toHaveBeenCalledWith(expect.objectContaining({ correct: false, message: 'That was B. This is A.' }));
    round.choose('a'); // a second tap must not change the answer
    expect(quizView.showResult).toHaveBeenCalledTimes(1);
  });

  it('includes the ICAO code in feedback when the place has one', () => {
    const yokota = loc('yokota', 'base', { name: 'Yokota Air Base', icao: 'RJTY' });
    const mapView = fakeMapView();
    const quizView = { renderQuestion: vi.fn(), showResult: vi.fn(), setTimer: vi.fn(), showHint: vi.fn(), eliminate: vi.fn() };
    const session = new QuizSession([{ target: yokota }]);
    new RoundController({ session, mode: MODES.MAP_CLICK, pool: [yokota], mapView, quizView, lookup: () => yokota, onFinish: vi.fn() }).start();
    mapView.onSelect('yokota');
    expect(quizView.showResult).toHaveBeenCalledWith(expect.objectContaining({ message: 'Correct: Yokota Air Base (RJTY)' }));
  });

  // Overlaps: tapping a strait that sits inside the target sea must still count as the sea.
  it('accepts a tap inside the target area even when a smaller place under it ranks first', () => {
    const { mapView, quizView } = setup();
    mapView.onSelect('b', ['b', 'a'], { hits: [hit('b', { contains: true, size: 1 }), hit('a', { contains: true, size: 9 })], canZoomIn: true });
    expect(quizView.showResult).toHaveBeenCalledWith(expect.objectContaining({ correct: true, chosenId: 'a' }));
  });

  // Regression: zoomed out, a finger-sized tap reached the target and a nearer place; it used to count.
  it('does not count the target when another place is nearer the tap', () => {
    const { mapView, quizView } = setup();
    mapView.onSelect('b', ['b', 'a'], { hits: [hit('b', { rank: 1 }), hit('a', { rank: 20 })], canZoomIn: true });
    expect(quizView.showResult).toHaveBeenCalledWith(expect.objectContaining({ correct: false, chosenId: 'b' }));
  });

  it('gives half points for a wrong tap close to the target, and says how far off it was', () => {
    const { mapView, quizView, round } = setup();
    // a is the 1-degree square at 120-121 E, 10-11 N; this tap is about 33 km east of it.
    mapView.onSelect('b', ['b'], { hits: [hit('b', { rank: 1 })], at: [121.3, 10.5], canZoomIn: true });
    const shown = quizView.showResult.mock.calls[0][0];
    expect(shown).toMatchObject({ correct: false, close: true, missKm: 33, points: 10 });
    expect(shown.message).toMatch(/^Close: 33 km off\./);
    expect(round.session.answers[0].correct).toBe(false); // still a miss for review
  });

  it('gives nothing for a wrong tap far from the target', () => {
    const { mapView, quizView } = setup();
    mapView.onSelect('b', ['b'], { hits: [hit('b', { rank: 1 })], at: [126, 10.5], canZoomIn: true });
    expect(quizView.showResult.mock.calls[0][0]).toMatchObject({ correct: false, points: 0 });
    expect(quizView.showResult.mock.calls[0][0].close).toBeUndefined();
  });

  it('asks to zoom in when the tap is too vague, without scoring it', () => {
    const { mapView, quizView, round } = setup();
    quizView.showNotice = vi.fn();
    mapView.onSelect('b', ['b', 'a'], { hits: [hit('b', { rank: -3 }), hit('a', { rank: -1 })], canZoomIn: true });
    expect(quizView.showNotice).toHaveBeenCalledWith(expect.stringMatching(/zoom in/i));
    expect(quizView.showResult).not.toHaveBeenCalled();
    expect(round.session.hasAnsweredCurrent).toBe(false);
  });

  it('zooms in around a crowded tap, not toward the target, and lets the user tap again', () => {
    const { mapView, quizView, round } = setup();
    quizView.showNotice = vi.fn();
    mapView.onSelect('b', ['b', 'a'], { hits: [hit('b', { rank: -3 }), hit('a', { rank: -1 })], at: [140.2, 35.1], canZoomIn: true });
    expect(mapView.calls.filter((c) => c[0] === 'zoomAt')).toEqual([['zoomAt', [140.2, 35.1]]]);
    expect(mapView.calls.some((c) => c[0] === 'focus' || c[0] === 'focusArea')).toBe(false);
    expect(quizView.showNotice).toHaveBeenCalledWith(expect.stringMatching(/zoomed in where you tapped/));
    expect(round.session.hasAnsweredCurrent).toBe(false);
  });

  it('map-click hint zooms toward the target, once per question', () => {
    const { round, mapView, quizView } = setup();
    round.hint();
    round.hint();
    expect(mapView.calls.filter((c) => c[0] === 'focusArea')).toEqual([['focusArea', 'a']]);
    expect(quizView.showHint).toHaveBeenCalledTimes(1);
  });

  it('multiple-choice hint removes two wrong options and never the answer', () => {
    const c = loc('c');
    const d = loc('d');
    const { round, quizView } = setup({ mode: MODES.MULTIPLE_CHOICE, questions: [{ target: a, choices: [b, a, c, d] }] });
    round.hint();
    const removed = quizView.eliminate.mock.calls[0][0];
    expect(removed).toHaveLength(2);
    expect(removed).not.toContain('a');
  });

  it('giving up reveals the answer and counts as missed', () => {
    const { round, mapView, quizView, onFinish } = setup({ questions: [{ target: a }] });
    round.giveUp();
    expect(mapView.states.get('a')).toBe('correct');
    expect(quizView.showResult).toHaveBeenCalledWith(expect.objectContaining({ correct: false, gaveUp: true, message: 'Answer: A' }));
    mapView.onSelect('a'); // tapping the right answer afterwards must not score
    round.next();
    expect(onFinish.mock.calls[0][0]).toMatchObject({ score: 0, missed: ['a'] });
  });

  it('labels the right answer on the map after answering, and clears it for the next question', () => {
    const { round, mapView } = setup();
    mapView.onSelect('b');
    expect(mapView.calls).toContainEqual(['showLabel', 'a']);
    round.next();
    expect(mapView.calls.at(-1)).not.toEqual(['showLabel', 'a']);
    expect(mapView.calls.filter((c) => c[0] === 'clearLabel').length).toBeGreaterThanOrEqual(2);
  });

  it('in multiple-choice mode, shows only the target and offers choices', () => {
    const { mapView, quizView } = setup({ mode: MODES.MULTIPLE_CHOICE, questions: [{ target: a, choices: [a, b] }] });
    expect(mapView.calls).toContainEqual(['showLocations', ['a'], 'target']);
    expect(quizView.renderQuestion).toHaveBeenCalledWith(expect.objectContaining({ choices: [a, b] }));
  });

  it('in multiple choice, a wrong pick is drawn and labelled next to the answer, and the view fits both', () => {
    const { mapView, round } = setup({ mode: MODES.MULTIPLE_CHOICE, questions: [{ target: a, choices: [a, b] }] });
    round.choose('b');
    expect(mapView.calls).toContainEqual(['showLocations', ['a', 'b'], 'correct']);
    expect(mapView.states.get('b')).toBe('wrong');
    expect(mapView.calls).toContainEqual(['showLabel', 'a']);
    expect(mapView.calls).toContainEqual(['addLabel', 'b', { text: 'Your pick: B', variant: 'pick' }]);
    expect(mapView.calls).toContainEqual(['fitAll', ['a', 'b']]);
  });

  it('in multiple choice, a right pick shows only the answer, turned teal', () => {
    const { mapView, round } = setup({ mode: MODES.MULTIPLE_CHOICE, questions: [{ target: a, choices: [a, b] }] });
    round.choose('a');
    expect(mapView.states.get('a')).toBe('correct');
    expect(mapView.calls.filter((c) => c[0] === 'showLocations')).toHaveLength(1);
    expect(mapView.calls.some((c) => c[0] === 'addLabel' || c[0] === 'fitAll')).toBe(false);
  });

  it('in multiple choice, the next question draws only its own target again', () => {
    const { mapView, round } = setup({ mode: MODES.MULTIPLE_CHOICE, questions: [{ target: a, choices: [a, b] }, { target: b, choices: [a, b] }] });
    round.choose('b');
    round.next();
    expect(mapView.calls.filter((c) => c[0] === 'showLocations').at(-1)).toEqual(['showLocations', ['b'], 'target']);
  });

  it('finishes once after the last question', () => {
    const { round, onFinish } = setup();
    round.choose('a');
    round.next();
    round.choose('b');
    round.next();
    round.next();
    expect(onFinish).toHaveBeenCalledTimes(1);
    // Points: two Intermediate places (20 each).
    expect(onFinish.mock.calls[0][0]).toMatchObject({ score: 40, total: 40, correct: 2, questions: 2 });
  });

  it('finishes when the timer runs out', () => {
    let t = 0;
    const { round, onFinish } = setup({ timeLimitMs: 1000, now: () => t });
    t = 1500;
    round.tick();
    round.tick();
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish.mock.calls[0][0].timedOut).toBe(true);
  });

  // Smart review learns from every outcome: right, wrong, gave up, or skipped.
  it('reports each answer once, counting give-ups and skips as misses', () => {
    const onAnswer = vi.fn();
    const { round, mapView } = setup({ onAnswer, questions: [{ target: a }, { target: b }, { target: a }] });
    mapView.onSelect('a');
    round.choose('a');
    round.next();
    round.giveUp();
    round.next();
    round.next(); // skip the last question
    expect(onAnswer.mock.calls.map(([r]) => [r.correctId, r.correct])).toEqual([['a', true], ['b', false], ['a', false]]);
  });

  describe('mixed-mode rounds (the daily)', () => {
    const mixed = (onAnswer = vi.fn()) => setup({
      mode: MODES.MULTIPLE_CHOICE, onAnswer,
      questions: [{ target: a, mode: MODES.MAP_CLICK }, { target: b, mode: MODES.TYPE_NAME }, { target: a, mode: MODES.MAP_CLICK }],
    });

    it('asks each question in its own mode and records that mode with the answer', () => {
      const onAnswer = vi.fn();
      const { round, mapView, quizView } = mixed(onAnswer);
      expect(quizView.renderQuestion).toHaveBeenLastCalledWith(expect.objectContaining({ prompt: 'Tap: A' }));
      mapView.onSelect('a');
      expect(onAnswer).toHaveBeenLastCalledWith(expect.objectContaining({ correct: true, mode: MODES.MAP_CLICK }));
      round.next();
      expect(quizView.renderQuestion).toHaveBeenLastCalledWith(expect.objectContaining({ typing: true }));
      round.typeAnswer('b');
      expect(onAnswer).toHaveBeenLastCalledWith(expect.objectContaining({ correct: true, mode: MODES.TYPE_NAME }));
    });

    it('draws the tap map again after a non-map question', () => {
      const { round, mapView } = mixed();
      const tapMaps = () => mapView.calls.filter((c) => c[0] === 'showRegion').length;
      expect(tapMaps()).toBe(1);
      mapView.onSelect('a');
      round.next(); // Type it: only the target is shown
      round.typeAnswer('b');
      round.next(); // Find it again: every place must be tappable once more
      expect(tapMaps()).toBe(2);
    });

    it('records a skip under the skipped question\'s mode', () => {
      const onAnswer = vi.fn();
      const { round } = mixed(onAnswer);
      round.next();
      expect(onAnswer).toHaveBeenLastCalledWith(expect.objectContaining({ correct: false, mode: MODES.MAP_CLICK }));
    });
  });

  describe('type the name', () => {
    const typed = (onAnswer = vi.fn()) => setup({ mode: MODES.TYPE_NAME, onAnswer });

    it('asks to type, with no choices, and accepts the name', () => {
      const onAnswer = vi.fn();
      const { round, quizView } = typed(onAnswer);
      expect(quizView.renderQuestion).toHaveBeenCalledWith(expect.objectContaining({ typing: true, choices: null }));
      round.typeAnswer('  a ');
      expect(quizView.showResult).toHaveBeenCalledWith(expect.objectContaining({ correct: true, message: 'Correct: A' }));
      expect(onAnswer).toHaveBeenCalledWith(expect.objectContaining({ correct: true }));
    });

    it('marks a wrong name as missed and shows the right one', () => {
      const onAnswer = vi.fn();
      const { round, quizView, mapView } = typed(onAnswer);
      round.typeAnswer('Zed');
      expect(quizView.showResult).toHaveBeenCalledWith(expect.objectContaining({ correct: false, message: 'You typed "Zed". This is A.' }));
      expect(onAnswer.mock.calls[0][0]).toMatchObject({ correct: false, chosenId: '(typed)' });
      expect(mapView.calls).toContainEqual(['showLabel', 'a']);
    });

    it('slides points with the spelling and says how alike it was', () => {
      const malacca = loc('m', 'strait', { name: 'Strait of Malacca', difficulty: 3 });
      const mapView = fakeMapView();
      const quizView = { renderQuestion: vi.fn(), showResult: vi.fn(), setTimer: vi.fn(), showHint: vi.fn(), eliminate: vi.fn() };
      const onAnswer = vi.fn();
      const session = new QuizSession([{ target: malacca }, { target: malacca }], { pointsMode: MODES.TYPE_NAME });
      const round = new RoundController({ session, mode: MODES.TYPE_NAME, pool: [malacca], mapView, quizView, lookup: () => malacca, onFinish: vi.fn(), onAnswer });
      round.start();
      round.typeAnswer('Strait of Malaca'); // 1 typo in 17: right, 94% alike
      expect(quizView.showResult).toHaveBeenLastCalledWith(expect.objectContaining({
        correct: true, points: 55, message: 'Correct. Spelled: Strait of Malacca (94% alike)' }));
      round.next();
      round.typeAnswer('Strait of Molukka'); // 4 edits: a miss for review, but close
      expect(quizView.showResult).toHaveBeenLastCalledWith(expect.objectContaining({
        correct: false, close: true, points: 45, message: 'Close: you typed "Strait of Molukka" (76% alike). This is Strait of Malacca.' }));
      expect(onAnswer).toHaveBeenLastCalledWith(expect.objectContaining({ correct: false, chosenId: '(typed)' }));
    });

    it('says Correct with full points for the key words alone', () => {
      const kadena = loc('k', 'base', { name: 'Kadena Air Base', difficulty: 2 });
      const quizView = { renderQuestion: vi.fn(), showResult: vi.fn(), setTimer: vi.fn(), showHint: vi.fn(), eliminate: vi.fn() };
      const session = new QuizSession([{ target: kadena }], { pointsMode: MODES.TYPE_NAME });
      const round = new RoundController({ session, mode: MODES.TYPE_NAME, pool: [kadena], mapView: fakeMapView(), quizView, lookup: () => kadena, onFinish: vi.fn(), names: buildNameIndex([kadena]) });
      round.start();
      round.typeAnswer('kadena');
      expect(quizView.showResult).toHaveBeenCalledWith(expect.objectContaining({ correct: true, points: 40, message: 'Correct: Kadena Air Base' }));
    });

    it('ignores an empty answer and gives a spelling hint', () => {
      const { round, quizView } = typed();
      round.typeAnswer('   ');
      expect(quizView.showResult).not.toHaveBeenCalled();
      round.hint();
      expect(quizView.showHint).toHaveBeenCalledWith('Starts with "A", 1 letter (half points)');
    });
  });

  describe('route questions and blitz', () => {
    it('uses the question prompt, keeps marks, and accepts stand-in ids', () => {
      const questions = [{ target: a, prompt: 'Step 1: next waters', accept: ['b'], marks: { b: 'selected' } }];
      const { mapView, quizView } = setup({ questions });
      expect(quizView.renderQuestion).toHaveBeenCalledWith(expect.objectContaining({ prompt: 'Step 1: next waters' }));
      expect(mapView.states.get('b')).toBe('selected');
      mapView.onSelect('b', ['b']);
      expect(quizView.showResult).toHaveBeenCalledWith(expect.objectContaining({ correct: true }));
    });

    it('moves on by itself in a blitz, later after a miss', () => {
      vi.useFakeTimers();
      const mapView = fakeMapView();
      const quizView = { renderQuestion: vi.fn(), showResult: vi.fn(), setTimer: vi.fn(), showHint: vi.fn(), eliminate: vi.fn() };
      const session = new QuizSession([{ target: a, choices: [a, b] }, { target: b, choices: [a, b] }, { target: a, choices: [a, b] }]);
      const round = new RoundController({ session, mode: MODES.MULTIPLE_CHOICE, pool: [a, b], mapView, quizView, lookup: (id) => byId.get(id), onFinish: vi.fn(), autoAdvanceMs: { right: 100, wrong: 300 } });
      round.start();
      expect(quizView.renderQuestion).toHaveBeenLastCalledWith(expect.objectContaining({ compact: true }));
      round.choose('a');
      vi.advanceTimersByTime(100);
      expect(session.index).toBe(1);
      round.choose('a'); // wrong
      vi.advanceTimersByTime(100);
      expect(session.index).toBe(1);
      vi.advanceTimersByTime(200);
      expect(session.index).toBe(2);
      vi.useRealTimers();
    });
  });
});
