import { MODES } from './QuestionGenerator.js';

/**
 * Runs one round: connects a QuizSession to the map and quiz panel.
 * Knows nothing about the DOM beyond the view interfaces it is given.
 */
export class RoundController {
  /**
   * @param {object} deps
   * @param {import('./QuizSession.js').QuizSession} deps.session
   * @param {string} deps.mode
   * @param {object[]} deps.pool locations drawn on the map in map-click mode
   * @param {object} deps.mapView MapView-like: showLocations, setState, setAllStates, focus, showRegion
   * @param {object} deps.quizView QuizView-like: renderQuestion, showResult, setTimer
   * @param {(id: string) => object} deps.lookup id -> Location
   * @param {(summary: object) => void} deps.onFinish
   */
  constructor({ session, mode, pool, mapView, quizView, lookup, onFinish }) {
    Object.assign(this, { session, mode, pool, mapView, quizView, lookup, onFinish });
    this.finished = false;
  }

  start() {
    if (this.mode === MODES.MAP_CLICK) {
      this.mapView.showLocations(this.pool, { onSelect: (id) => this.choose(id) });
      this.mapView.showRegion();
    }
    this.showQuestion();
  }

  showQuestion() {
    const q = this.session.current;
    const { index, questions, score } = this.session;
    const isMapClick = this.mode === MODES.MAP_CLICK;
    if (isMapClick) {
      this.mapView.setAllStates('idle');
    } else {
      this.mapView.showLocations([q.target], { state: 'target' });
      this.mapView.focus(q.target.id);
    }
    this.quizView.renderQuestion({
      prompt: isMapClick ? `Tap: ${q.target.name}` : 'What is the highlighted place?',
      choices: isMapClick ? null : q.choices,
      progress: `${index + 1}/${questions.length}`,
      score,
    });
    this.tick();
  }

  choose(id) {
    if (this.finished) return;
    const result = this.session.answer(id);
    if (!result) return; // already answered; wait for Next
    const correct = this.lookup(result.correctId);
    const chosen = this.lookup(id);
    if (this.mode === MODES.MAP_CLICK) {
      if (!result.correct) this.mapView.setState(id, 'wrong');
      this.mapView.setState(result.correctId, 'correct');
      if (!result.correct) this.mapView.focus(result.correctId);
    }
    this.quizView.showResult({
      ...result,
      message: result.correct ? `Correct: ${correct.name}` : `That was ${chosen?.name ?? 'not it'}. This is ${correct.name}.`,
      isLast: this.session.index === this.session.questions.length - 1,
    });
  }

  next() {
    if (this.finished) return;
    this.session.next();
    if (this.session.isFinished) this.finish();
    else this.showQuestion();
  }

  /** Call regularly (e.g. every 250 ms) to update the timer and end on time-out. */
  tick() {
    if (this.finished) return;
    this.quizView.setTimer(this.session.remainingMs());
    if (this.session.isTimedOut) this.finish();
  }

  finish() {
    if (this.finished) return;
    this.finished = true;
    this.onFinish(this.session.summary());
  }
}
