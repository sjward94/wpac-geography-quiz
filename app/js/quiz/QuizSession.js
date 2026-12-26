import { awardFor, pointsFor, SPELLING_MIN } from './scoring.js';

/**
 * Tracks progress, answers, score and the optional time limit of one round.
 * The score is in points: each place is worth its difficulty's points times the mode's weight,
 * half after a hint (see scoring.js). `correct` counts right answers for modes that count, not weigh.
 */
export class QuizSession {
  /**
   * @param {{target: object, choices?: object[]}[]} questions
   * @param {{timeLimitMs?: number|null, now?: () => number, pointsMode?: string|null}} [opts]
   *   `pointsMode`: the mode whose points weight applies (see modeRules.js); null = level points only.
   */
  constructor(questions, { timeLimitMs = null, now = () => Date.now(), pointsMode = null } = {}) {
    if (!questions.length) throw new Error('A round needs at least one question');
    this.questions = questions;
    this.pointsMode = pointsMode;
    this.timeLimitMs = timeLimitMs;
    this.now = now;
    this.startedAt = now();
    this.index = 0;
    this.answers = [];
    this.hinted = new Set(); // question indexes where a hint was used
  }

  /**
   * Carries on a round that was left part way (the daily, a group session). Ignored unless every
   * saved answer belongs to this round's questions in order. With every question answered, or the
   * time up, the round is finished as soon as it's resumed.
   * @param {{answers: object[], hinted?: number[], elapsedMs?: number}} saved from `snapshot`
   * @returns {boolean} true when resumed
   */
  resume({ answers, hinted = [], elapsedMs = 0 }) {
    if (answers.length > this.questions.length) return false;
    if (!answers.every((a, i) => a.correctId === this.questions[i].target.id)) return false;
    this.answers = [...answers];
    this.index = answers.length;
    this.hinted = new Set(hinted);
    this.startedAt = this.now() - elapsedMs;
    return true;
  }

  /** What `resume` needs to carry on later. */
  snapshot() {
    return { answers: this.answers, hinted: [...this.hinted], elapsedMs: this.elapsedMs() };
  }

  get current() {
    return this.isFinished ? null : this.questions[this.index];
  }

  get hasAnsweredCurrent() {
    return this.answers.length > this.index;
  }

  /** Points earned so far. */
  get score() {
    return this.answers.reduce((sum, a) => sum + a.points, 0);
  }

  /** Points available in the whole round. */
  get maxScore() {
    return this.questions.reduce((sum, q) => sum + this.full(q.target), 0);
  }

  /** Full points for one place in this round. */
  full(target) {
    return pointsFor(target.difficulty, this.pointsMode);
  }

  /** Right answers so far, hinted or not. */
  get correctCount() {
    return this.answers.filter((a) => a.correct).length;
  }

  get isTimedOut() {
    return this.timeLimitMs != null && this.elapsedMs() >= this.timeLimitMs;
  }

  get isFinished() {
    return this.index >= this.questions.length || this.isTimedOut;
  }

  elapsedMs() {
    return this.now() - this.startedAt;
  }

  remainingMs() {
    return this.timeLimitMs == null ? null : Math.max(0, this.timeLimitMs - this.elapsedMs());
  }

  /** Marks the current question as hinted. Returns false if a hint was already used or it is answered. */
  useHint() {
    if (this.isFinished || this.hasAnsweredCurrent || this.hinted.has(this.index)) return false;
    this.hinted.add(this.index);
    return true;
  }

  /** Reveals the answer; the question counts as missed. */
  giveUp() {
    return this.answer(null, { gaveUp: true });
  }

  /**
   * Records an answer for the current question. Ignores repeat answers.
   * `missKm` (map taps) is how far a wrong tap was from the place; `close` marks it near
   * enough for partial points. Both are kept on the result for feedback.
   * `spelling` (Type it) is how alike the typed name was, 0 to 1: points slide with it, and a
   * wrong but still alike spelling (SPELLING_MIN or more) is marked close.
   */
  answer(chosenId, { gaveUp = false, close = false, missKm = null, spelling = null } = {}) {
    if (this.isFinished || this.hasAnsweredCurrent) return null;
    const { target } = this.current;
    const correct = !gaveUp && chosenId === target.id;
    const hinted = this.hinted.has(this.index);
    const typed = spelling != null && !gaveUp;
    const isClose = !correct && !gaveUp && (typed ? spelling >= SPELLING_MIN : close);
    const result = {
      questionIndex: this.index, chosenId, correctId: target.id, gaveUp, correct, hinted,
      ...(isClose ? { close: true } : {}), ...(missKm != null && !correct ? { missKm } : {}),
      ...(typed ? { spelling } : {}),
      points: awardFor({ correct, hinted, close: isClose, spelling: typed ? spelling : null }, target.difficulty, this.pointsMode),
      maxPoints: this.full(target),
    };
    this.answers.push(result);
    return result;
  }

  /** Moves on, counting an unanswered question as skipped. */
  next() {
    if (this.isFinished) return;
    if (!this.hasAnsweredCurrent) {
      const { target } = this.current;
      this.answers.push({
        questionIndex: this.index, chosenId: null, correctId: target.id, correct: false, gaveUp: false,
        hinted: this.hinted.has(this.index), points: 0, maxPoints: this.full(target),
      });
    }
    this.index += 1;
  }

  summary() {
    return {
      score: this.score,
      total: this.maxScore,
      pointsMode: this.pointsMode,
      correct: this.correctCount,
      close: this.answers.filter((a) => a.close).length,
      questions: this.questions.length,
      elapsedMs: Math.min(this.elapsedMs(), this.timeLimitMs ?? Infinity),
      timedOut: this.isTimedOut,
      hintsUsed: this.hinted.size,
      missed: this.answers.filter((a) => !a.correct).map((a) => a.correctId),
    };
  }
}
