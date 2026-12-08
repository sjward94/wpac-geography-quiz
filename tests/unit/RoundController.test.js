import { describe, it, expect, vi } from 'vitest';
import { RoundController } from '../../app/js/quiz/RoundController.js';
import { QuizSession } from '../../app/js/quiz/QuizSession.js';
import { MODES } from '../../app/js/quiz/QuestionGenerator.js';
import { loc, fakeMapView } from '../helpers.js';

const a = loc('a');
const b = loc('b');
const byId = new Map([[a.id, a], [b.id, b]]);

function setup({ mode = MODES.MAP_CLICK, questions = [{ target: a }, { target: b }], timeLimitMs = null, now } = {}) {
  const mapView = fakeMapView();
  const quizView = { renderQuestion: vi.fn(), showResult: vi.fn(), setTimer: vi.fn() };
  const onFinish = vi.fn();
  const session = new QuizSession(questions, { timeLimitMs, now });
  const round = new RoundController({ session, mode, pool: [a, b], mapView, quizView, lookup: (id) => byId.get(id), onFinish });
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

  it('in multiple-choice mode, shows only the target and offers choices', () => {
    const { mapView, quizView } = setup({ mode: MODES.MULTIPLE_CHOICE, questions: [{ target: a, choices: [a, b] }] });
    expect(mapView.calls).toContainEqual(['showLocations', ['a'], 'target']);
    expect(quizView.renderQuestion).toHaveBeenCalledWith(expect.objectContaining({ choices: [a, b] }));
  });

  it('finishes once after the last question', () => {
    const { round, onFinish } = setup();
    round.choose('a');
    round.next();
    round.choose('b');
    round.next();
    round.next();
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish.mock.calls[0][0]).toMatchObject({ score: 2, total: 2 });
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
});
