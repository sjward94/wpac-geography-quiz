import { MODES } from '../quiz/QuestionGenerator.js';

export const BLITZ_SECONDS = 60;
/** More questions than anyone answers in a minute. */
const QUESTION_SUPPLY = 150;
/** Pause after an answer before the next one: short when right, longer when wrong so the answer sinks in. */
export const BLITZ_PAUSE = Object.freeze({ right: 600, wrong: 1500 });

/** 60-second blitz: Name it questions from everything, back to back; score is how many right (not points). */
export class BlitzMode {
  /** @param {import('../ui/App.js').App} app @param {import('../storage/BlitzStore.js').BlitzStore} store */
  constructor(app, store) {
    this.app = app;
    this.store = store;
  }

  start() {
    const { app } = this;
    const all = app.repo.locations;
    app.config = { ...app.wholeMap(), mode: MODES.MULTIPLE_CHOICE, blitz: true };
    app.again = () => this.start();
    const questions = app.generator.buildRound({ targets: all, pool: all, mode: MODES.MULTIPLE_CHOICE, count: QUESTION_SUPPLY });
    app.runRound({
      questions, mode: MODES.MULTIPLE_CHOICE, pool: all, timeLimitMs: BLITZ_SECONDS * 1000,
      autoAdvanceMs: BLITZ_PAUSE, countOnly: true, title: 'Blitz', showMode: false, onFinish: (s) => this.finish(s),
    });
  }

  finish(summary) {
    const answered = this.app.round.session.answers.length;
    const isBest = this.store.record(summary.correct);
    this.app.showResults({
      ...summary, score: summary.correct, total: answered, isBest,
      title: `${summary.correct} right in ${BLITZ_SECONDS} seconds`,
      subtitle: `${answered} answered · Best ${this.store.best}`,
    });
  }
}
