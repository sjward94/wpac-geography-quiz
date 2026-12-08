/** Tracks progress, answers, score and the optional time limit of one round. */
export class QuizSession {
  /**
   * @param {{target: object, choices?: object[]}[]} questions
   * @param {{timeLimitMs?: number|null, now?: () => number}} [opts]
   */
  constructor(questions, { timeLimitMs = null, now = () => Date.now() } = {}) {
    if (!questions.length) throw new Error('A round needs at least one question');
    this.questions = questions;
    this.timeLimitMs = timeLimitMs;
    this.now = now;
    this.startedAt = now();
    this.index = 0;
    this.answers = [];
    this.hinted = new Set(); // question indexes where a hint was used
  }

  get current() {
    return this.isFinished ? null : this.questions[this.index];
  }

  get hasAnsweredCurrent() {
    return this.answers.length > this.index;
  }

  get score() {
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

  /** Records an answer for the current question. Ignores repeat answers. */
  answer(chosenId, { gaveUp = false } = {}) {
    if (this.isFinished || this.hasAnsweredCurrent) return null;
    const correctId = this.current.target.id;
    const result = {
      questionIndex: this.index, chosenId, correctId, gaveUp,
      correct: !gaveUp && chosenId === correctId, hinted: this.hinted.has(this.index),
    };
    this.answers.push(result);
    return result;
  }

  /** Moves on, counting an unanswered question as skipped. */
  next() {
    if (this.isFinished) return;
    if (!this.hasAnsweredCurrent) {
      const correctId = this.current.target.id;
      this.answers.push({ questionIndex: this.index, chosenId: null, correctId, correct: false, gaveUp: false, hinted: this.hinted.has(this.index) });
    }
    this.index += 1;
  }

  summary() {
    return {
      score: this.score,
      total: this.questions.length,
      elapsedMs: Math.min(this.elapsedMs(), this.timeLimitMs ?? Infinity),
      timedOut: this.isTimedOut,
      hintsUsed: this.hinted.size,
      missed: this.answers.filter((a) => !a.correct).map((a) => a.correctId),
    };
  }
}
