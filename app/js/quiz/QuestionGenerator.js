import { shuffle } from './random.js';
import { bbox } from '../geo/bounds.js';

/** Wrong options are drawn at random from this many of the nearest places of the same type. */
export const NEARBY_POOL = 6;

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
   * @param {string[]|null} [opts.modes] a mode per question, for mixed rounds (the daily); each
   *   question then carries its `mode`. Missing entries use `mode`.
   * @returns {{target: object, choices?: object[], mode?: string}[]}
   */
  buildRound({ targets, pool = targets, mode, count = 10, choiceCount = 4, picked: preset = null, modes = null }) {
    // `picked`: targets already chosen (e.g. by Smart review); otherwise pick at random.
    const picked = preset ?? shuffle(targets, this.rng).slice(0, Math.min(count, targets.length));
    return picked.map((target, i) => {
      const m = modes?.[i] ?? mode;
      const q = m === MODES.MAP_CLICK || m === MODES.TYPE_NAME ? { target } : { target, choices: this.choicesFor(target, pool, choiceCount) };
      return modes ? { ...q, mode: m } : q;
    });
  }

  /**
   * Target plus distractors. Prefers the same subcategory (a capital among capitals),
   * then the same category, then anything, so options stay plausible. Within a type,
   * options come from the places nearest the target (a Ryukyu strait among Ryukyu
   * straits), picked at random from the closest few so rounds still vary.
   */
  choicesFor(target, pool, choiceCount) {
    const others = pool.filter((l) => l.id !== target.id);
    const sameSub = (l) => l.category === target.category && target.subcategory != null && l.subcategory === target.subcategory;
    const sameCat = (l) => l.category === target.category && !sameSub(l);
    const tiers = [
      this.nearbyFirst(target, others.filter(sameSub)),
      this.nearbyFirst(target, others.filter(sameCat)),
      shuffle(others.filter((l) => l.category !== target.category), this.rng),
    ];
    const distractors = tiers.flat().slice(0, choiceCount - 1);
    return shuffle([target, ...distractors], this.rng);
  }

  /** The nearest NEARBY_POOL places in random order, then the rest in random order. */
  nearbyFirst(target, places) {
    const from = anchor(target);
    if (!from) return shuffle(places, this.rng);
    const byDistance = places
      .map((l) => ({ l, d: distance(from, anchor(l)) }))
      .sort((a, b) => a.d - b.d)
      .map((x) => x.l);
    return [...shuffle(byDistance.slice(0, NEARBY_POOL), this.rng), ...shuffle(byDistance.slice(NEARBY_POOL), this.rng)];
  }
}

/** A place's label point, else the middle of its shape. */
function anchor(loc) {
  if (loc.labelAt) return loc.labelAt;
  if (!loc.geometry) return null;
  const [w, s, e, n] = bbox(loc.geometry);
  return Number.isFinite(w) ? [(w + e) / 2, (s + n) / 2] : null;
}

/** Rough distance in degrees, with longitude shrunk by latitude. Places with no shape sort last. */
function distance(a, b) {
  if (!b) return Infinity;
  const dx = (a[0] - b[0]) * Math.cos(((a[1] + b[1]) / 2) * (Math.PI / 180));
  return Math.hypot(dx, a[1] - b[1]);
}
