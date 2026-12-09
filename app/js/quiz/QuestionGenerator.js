import { shuffle } from './random.js';

export const MODES = Object.freeze({ MAP_CLICK: 'map-click', MULTIPLE_CHOICE: 'multiple-choice', TYPE_NAME: 'type-name' });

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
  buildRound({ targets, pool = targets, mode, count = 10, choiceCount = 4, picked: preset = null }) {
    // `picked`: targets already chosen (e.g. by Smart review); otherwise pick at random.
    const picked = preset ?? shuffle(targets, this.rng).slice(0, Math.min(count, targets.length));
    if (mode === MODES.MAP_CLICK || mode === MODES.TYPE_NAME) return picked.map((target) => ({ target }));
    return picked.map((target) => ({ target, choices: this.choicesFor(target, pool, choiceCount) }));
  }

  /**
   * Target plus distractors. Prefers the same subcategory (a capital among capitals),
   * then the same category, then anything, so options stay plausible.
   */
  choicesFor(target, pool, choiceCount) {
    const others = pool.filter((l) => l.id !== target.id);
    const sameSub = (l) => l.category === target.category && target.subcategory != null && l.subcategory === target.subcategory;
    const sameCat = (l) => l.category === target.category && !sameSub(l);
    const tiers = [others.filter(sameSub), others.filter(sameCat), others.filter((l) => l.category !== target.category)];
    const distractors = tiers.flatMap((t) => shuffle(t, this.rng)).slice(0, choiceCount - 1);
    return shuffle([target, ...distractors], this.rng);
  }
}
