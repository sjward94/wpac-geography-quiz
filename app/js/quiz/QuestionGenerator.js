import { shuffle } from './random.js';

export const MODES = Object.freeze({ MAP_CLICK: 'map-click', MULTIPLE_CHOICE: 'multiple-choice' });

/** Builds rounds of questions from a pool of locations. */
export class QuestionGenerator {
  constructor(rng = Math.random) {
    this.rng = rng;
  }

  /**
   * @param {object} opts
   * @param {import('../data/Location.js').Location[]} opts.targets locations to ask about
   * @param {import('../data/Location.js').Location[]} [opts.pool] locations to draw distractors from; defaults to targets
   * @param {string} opts.mode one of MODES
   * @param {number} [opts.count] questions wanted; capped at pool size
   * @param {number} [opts.choiceCount] options per multiple-choice question
   * @returns {{target: object, choices?: object[]}[]}
   */
  buildRound({ targets, pool = targets, mode, count = 10, choiceCount = 4 }) {
    const picked = shuffle(targets, this.rng).slice(0, Math.min(count, targets.length));
    if (mode === MODES.MAP_CLICK) return picked.map((target) => ({ target }));
    return picked.map((target) => ({ target, choices: this.choicesFor(target, pool, choiceCount) }));
  }

  /** Target plus distractors, preferring the target's own category so options are plausible. */
  choicesFor(target, pool, choiceCount) {
    const others = pool.filter((l) => l.id !== target.id);
    const same = shuffle(others.filter((l) => l.category === target.category), this.rng);
    const rest = shuffle(others.filter((l) => l.category !== target.category), this.rng);
    const distractors = [...same, ...rest].slice(0, choiceCount - 1);
    return shuffle([target, ...distractors], this.rng);
  }
}
