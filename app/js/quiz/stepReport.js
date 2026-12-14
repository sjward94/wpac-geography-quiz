import { MASTERED_BOX } from '../storage/ProgressStore.js';
import { CATEGORIES } from '../data/categories.js';
import { masteryCap } from './modeRules.js';

/**
 * Tracks how each place's mastery step (Leitner box) changed during one round,
 * so the results screen can say what moved, by topic.
 */
export class StepTracker {
  constructor() { this.places = new Map(); }

  /**
   * Records one answer's box before and after. `before` is null for a place never seen.
   * `capped`: right and due, but this mode can't move the place further (see modeRules.js).
   * Modes that never move places (flashcards) report every right answer as practice.
   */
  note(id, before, after, { correct, capped = false, mode = null }) {
    const row = this.places.get(id);
    const held = masteryCap(mode) === 0 ? 'practice' : capped ? 'capped' : null;
    if (row) Object.assign(row, { after, correct, held });
    else this.places.set(id, { id, before, after, correct, held });
  }

  get size() { return this.places.size; }

  /**
   * @param {(id: string) => {name: string, category: string}|undefined} lookup
   * @param {{get: (id: string) => {box: number}|null}} progress
   * @param {object[]} locations every place, for "now X of Y mastered" per topic
   */
  report(lookup, progress, locations) {
    const places = [...this.places.values()].map((p) => ({ ...p, loc: lookup(p.id), change: change(p) })).filter((p) => p.loc);
    const touched = new Set(places.map((p) => p.loc.category));
    const topics = CATEGORIES.filter((c) => touched.has(c.id)).map((c) => {
      const mine = places.filter((p) => p.loc.category === c.id);
      const all = locations.filter((l) => l.category === c.id);
      return {
        id: c.id, label: c.label,
        up: count(mine, 'up') + count(mine, 'mastered'), mastered: count(mine, 'mastered'),
        back: count(mine, 'back'), waiting: count(mine, 'waiting'), stuck: count(mine, 'stuck'),
        capped: count(mine, 'capped'), practice: count(mine, 'practice'),
        masteredNow: all.filter((l) => (progress.get(l.id)?.box ?? -1) >= MASTERED_BOX).length, total: all.length,
      };
    });
    const sum = (k) => topics.reduce((s, t) => s + t[k], 0);
    return { places, topics, totals: { up: sum('up'), mastered: sum('mastered'), back: sum('back'), waiting: sum('waiting'), stuck: sum('stuck'), capped: sum('capped'), practice: sum('practice') } };
  }
}

const count = (rows, kind) => rows.filter((r) => r.change === kind).length;

/**
 * mastered | up | back | waiting (right, but not due so no step) | stuck (missed at the start)
 * | capped (right and due, but Name it can't take the last step) | practice (flashcards: no steps) | same
 */
function change({ before, after, correct, held = null }) {
  const b = before ?? 0;
  if (held && correct && after === b) return held;
  if (after >= MASTERED_BOX && b < MASTERED_BOX) return 'mastered';
  if (after > b || (before == null && after > 0)) return 'up';
  if (after < b) return 'back';
  if (correct && after === b && before != null) return 'waiting';
  if (!correct && after === 0) return 'stuck';
  return 'same';
}

/** "start", "step 2 of 4" or "mastered" for a box number. */
export function stepLabel(box) {
  if (box == null || box <= 0) return 'start';
  return box >= MASTERED_BOX ? 'mastered' : `step ${box} of ${MASTERED_BOX}`;
}
