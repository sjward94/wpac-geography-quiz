import { MODES } from './QuestionGenerator.js';
import { matchAnswer, normalize, typingHint } from './answerMatch.js';
import { judgeTap } from './tapJudge.js';
import { closeMarginKm, SPELLING_MIN } from './scoring.js';
import { distanceKm, extentKm } from '../geo/distance.js';
import { pathStep } from './learningPath.js';

/** Stands in for the chosen id when typed text doesn't match. */
const TYPED_WRONG = '(typed)';

/** Feedback for a typed answer: exact, a forgiven typo, close spelling or wrong, with how alike it was. */
export function typedMessage(text, target, { correct, exact, similarity }) {
  const alike = `${Math.round(similarity * 100)}% alike`;
  if (exact || similarity >= 1) return `Correct: ${target.displayName}`; // the name, or its key words
  if (correct) return `Correct. Spelled: ${target.displayName} (${alike})`;
  if (similarity >= SPELLING_MIN) return `Close: you typed "${text.trim()}" (${alike}). This is ${target.displayName}.`;
  return `You typed "${text.trim()}". This is ${target.displayName}.`;
}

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
  /**
   * Extra options: `regionBounds` keeps a drilled map view; `autoAdvanceMs` ({right, wrong})
   * moves on by itself after an answer (the 60-second blitz) and hides Hint and Give up.
   * Questions may carry `prompt` (instead of "Tap: name"), `accept` (other ids that count,
   * e.g. a channel inside a strait) and `marks` ({id: state} kept on the map, e.g. the
   * route so far in the transit challenge). `countOnly` shows right answers instead of points
   * while playing (blitz and transit count, they don't weigh).
   */
  constructor({ session, mode, pool, mapView, quizView, lookup, onFinish, onAnswer = () => {}, onHint = () => {}, regionBounds = null, autoAdvanceMs = null, countOnly = false, timers = globalThis, names = null, title = null, showMode = true }) {
    // `names` (answerMatch.buildNameIndex over every place) lets Type it refuse another place's name.
    Object.assign(this, { session, mode, pool, mapView, quizView, lookup, onFinish, onAnswer, onHint, regionBounds, autoAdvanceMs, countOnly, timers, names, title, showMode });
    this.finished = false;
  }

  /**
   * A map tap. `detail.hits` (from MapView) are judged by judgeTap: the target must be the
   * nearest place, and a tap too vague to judge zooms in around the tap instead of scoring.
   * Without detail (a direct pick), the best id is the answer. A stand-in id counts as the target.
   */
  tap(best, detail = null) {
    const q = this.session.current;
    if (!q) return this.choose(best);
    const verdict = detail ? judgeTap(detail.hits, { accept: [q.target.id, ...(q.accept ?? [])], canZoomIn: detail.canZoomIn }) : { id: best };
    if (!verdict) return undefined;
    if (verdict.zoomIn) {
      // Zoom in around the finger (never toward the target, so it gives nothing away) and ask again.
      if (detail.at && this.mapView.zoomAt) {
        this.mapView.zoomAt(detail.at);
        return this.quizView.showNotice?.('Too many places there to tell apart, so the map zoomed in where you tapped. Tap again.');
      }
      return this.quizView.showNotice?.('Too many places under your finger. Zoom in and tap again.');
    }
    const counts = verdict.id === q.target.id || (q.accept ?? []).includes(verdict.id);
    if (counts) return this.choose(q.target.id);
    return this.choose(verdict.id, detail?.at ? this.nearness(q.target, detail.at) : {});
  }

  /** How far a wrong tap at [lon, lat] was from the target, and whether that's close enough for partial points. */
  nearness(target, at) {
    const missKm = Math.round(distanceKm(at, target.geometry));
    return { missKm, close: missKm <= closeMarginKm(extentKm(target.geometry)) };
  }

  /** "Daily · Name it": the round's title and this question's mode (each question's own in the daily). */
  label() {
    const mode = this.showMode ? pathStep(this.qMode)?.label : null;
    return [this.title, mode].filter(Boolean).join(' · ') || null;
  }

  /** The current question's mode: its own in a mixed round (the daily), else the round's. */
  get qMode() {
    return this.session.current?.mode ?? this.mode;
  }

  start() {
    if (this.session.isFinished) { this.finish(); return; } // resumed with nothing left to ask, or no time
    this.showQuestion();
    // Resumed on a question whose hint was already used: show it again, it's paid for.
    if (this.session.hinted.has(this.session.index)) this.showHint();
  }

  /** Draws every place in the pool for tapping. Overlaps: if the target is anywhere under the tap (e.g. a sea around a tapped strait), it counts. */
  showTapMap() {
    this.mapView.showLocations(this.pool, {
      onSelect: (best, _ids, detail) => this.tap(best, detail),
    });
    this.mapView.showRegion(this.regionBounds ?? undefined);
    this.tapMapShown = true;
  }

  showQuestion() {
    const q = this.session.current;
    const { index, questions, score } = this.session;
    const isMapClick = this.qMode === MODES.MAP_CLICK;
    this.mapView.clearLabel();
    if (isMapClick) {
      if (!this.tapMapShown) this.showTapMap();
      this.mapView.setAllStates('idle');
      for (const [id, state] of Object.entries(q.marks ?? {})) this.mapView.setState(id, state);
    } else {
      this.tapMapShown = false;
      this.mapView.showLocations([q.target], { state: 'target' });
      this.mapView.focus(q.target.id);
    }
    const typing = this.qMode === MODES.TYPE_NAME;
    this.quizView.renderQuestion({
      prompt: q.prompt ?? (isMapClick ? `Tap: ${q.target.name}` : typing ? 'Type the name of the highlighted place' : 'What is the highlighted place?'),
      compact: !!this.autoAdvanceMs,
      canSkip: !!this.autoAdvanceMs || this.session.timeLimitMs != null,
      choices: isMapClick || typing ? null : q.choices,
      typing,
      progress: `${index + 1}/${questions.length}`,
      label: this.label(),
      score: this.countOnly ? null : score,
      right: this.session.correctCount,
    });
    this.tick();
  }

  choose(id, nearness = {}) {
    if (this.finished) return;
    const result = this.session.answer(id, nearness);
    if (!result) return; // already answered; wait for Next
    this.onAnswer({ ...result, mode: this.qMode });
    const correct = this.lookup(result.correctId);
    const chosen = this.lookup(id);
    if (this.qMode === MODES.MAP_CLICK) {
      if (!result.correct) this.mapView.setState(id, 'wrong');
      this.mapView.setState(result.correctId, 'correct');
      if (!result.correct) this.mapView.focus(result.correctId);
      this.mapView.showLabel(result.correctId); // learn where it is, right or wrong
    } else {
      this.revealChoice(correct, result.correct ? null : chosen);
    }
    this.quizView.showResult({
      ...result,
      points: this.countOnly ? null : result.points,
      target: correct,
      message: result.correct ? `Correct: ${correct.displayName}`
        : result.close ? `Close: ${result.missKm} km off. That was ${chosen?.displayName ?? 'not it'}. This is ${correct.displayName}.`
          : `That was ${chosen?.displayName ?? 'not it'}. This is ${correct.displayName}.`,
      isLast: this.isLast(),
    });
    this.scheduleNext(result);
  }

  /**
   * Multiple choice: the answer turns teal and is labelled. After a wrong pick, the picked place
   * is drawn too (pink, dotted, labelled "Your pick") and the view fits both, so you see where
   * the place you thought it was really is.
   */
  revealChoice(correct, picked) {
    if (!picked || picked.id === correct.id) {
      this.mapView.setState(correct.id, 'correct');
      this.mapView.showLabel(correct.id);
      return;
    }
    this.mapView.showLocations([correct, picked], { state: 'correct' });
    this.mapView.setState(picked.id, 'wrong');
    this.mapView.showLabel(correct.id);
    this.mapView.addLabel(picked.id, { text: `Your pick: ${picked.name}`, variant: 'pick' });
    this.mapView.fitAll([correct.id, picked.id]);
  }

  /**
   * Type-the-name: checks the text against the name, other names and ICAO code.
   * Empty input is ignored. Points slide with how alike the spelling is (see spellingPoints);
   * a forgiven typo still counts as right, and the right spelling is always shown.
   */
  typeAnswer(text) {
    if (this.finished || this.session.hasAnsweredCurrent) return;
    if (!normalize(text)) return;
    const target = this.session.current.target;
    const { correct, exact, similarity } = matchAnswer(target, text, { names: this.names });
    const result = this.session.answer(correct ? target.id : TYPED_WRONG, { spelling: similarity });
    if (!result) return;
    this.onAnswer({ ...result, mode: this.qMode });
    this.mapView.showLabel(target.id);
    this.quizView.showResult({ ...result, points: this.countOnly ? null : result.points, target, message: typedMessage(text, target, { correct, exact, similarity }), isLast: this.isLast() });
    this.scheduleNext(result);
  }

  /**
   * One hint per question; a right answer after it earns half points (see scoring.js).
   * Map-click: zoom toward the target's area. Multiple choice: remove two wrong options.
   */
  hint() {
    if (this.finished || !this.session.useHint()) return;
    this.onHint();
    this.showHint();
  }

  showHint() {
    const q = this.session.current;
    if (this.qMode === MODES.MAP_CLICK) {
      this.mapView.focusArea(q.target.id);
      this.quizView.showHint('Zoomed in to the general area. A right answer now earns half points.');
    } else if (this.qMode === MODES.TYPE_NAME) {
      this.quizView.showHint(`${typingHint(q.target.name)} (half points)`);
    } else {
      const wrong = q.choices.filter((c) => c.id !== q.target.id).slice(0, Math.max(0, q.choices.length - 2));
      this.quizView.eliminate(wrong.map((c) => c.id));
      this.quizView.showHint(`Removed ${wrong.length} wrong answer${wrong.length === 1 ? '' : 's'}. A right answer now earns half points.`);
    }
  }

  /** Shows the answer and counts the question as missed. */
  giveUp() {
    if (this.finished) return;
    const result = this.session.giveUp();
    if (!result) return;
    this.onAnswer({ ...result, mode: this.qMode });
    const target = this.lookup(result.correctId);
    if (this.qMode === MODES.MAP_CLICK) {
      this.mapView.setState(result.correctId, 'correct');
      this.mapView.focus(result.correctId);
    }
    this.mapView.showLabel(result.correctId);
    this.quizView.showResult({ ...result, target, message: `Answer: ${target.displayName}`, isLast: this.isLast() });
  }

  /** Blitz: go on to the next question by itself, a little later after a miss so the answer can sink in. */
  scheduleNext(result) {
    if (!this.autoAdvanceMs) return;
    const index = this.session.index;
    const delay = result.correct ? this.autoAdvanceMs.right : this.autoAdvanceMs.wrong;
    this.timers.setTimeout(() => { if (!this.finished && this.session.index === index) this.next(); }, delay);
  }

  isLast() {
    return this.session.index === this.session.questions.length - 1;
  }

  next() {
    if (this.finished) return;
    const skipped = !this.session.hasAnsweredCurrent && this.session.current;
    const mode = this.qMode;
    this.session.next();
    if (skipped) this.onAnswer({ ...this.session.answers.at(-1), mode }); // a skip counts as a miss
    if (this.session.isFinished) this.finish();
    else this.showQuestion();
  }

  /** Call regularly (e.g. every 250 ms) to update the timer and end on time-out. */
  tick() {
    if (this.finished) return;
    this.quizView.setTimer(this.session.remainingMs());
    if (this.session.isTimedOut) this.finish();
  }

  /** Ends the round with no results: the player went somewhere else. */
  stop() {
    this.finished = true;
  }

  finish() {
    if (this.finished) return;
    this.finished = true;
    this.onFinish(this.session.summary());
  }
}
