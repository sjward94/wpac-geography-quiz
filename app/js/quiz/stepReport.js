import { CATEGORIES } from '../data/categories.js';
import { isMastered, pathStep } from './learningPath.js';

/**
 * Tracks how each place moved along its ladder in the round's mode, so the results screen
 * can say what moved, by mode and by topic (quiz/learningPath.js has the rules).
 */
export class StepTracker {
  constructor() { this.places = new Map(); }

  /**
   * Records one answer: steps cleared in `mode` before and after, and what
   * `ProgressStore.record` (or `gotIt`) said happened.
   */
  note(id, mode, outcome, before, after) {
    const key = `${id}|${mode}`;
    const row = this.places.get(key);
    if (row) Object.assign(row, { after, outcomes: [...row.outcomes, outcome] });
    else this.places.set(key, { id, mode, before, after, outcomes: [outcome] });
  }

  get size() { return this.places.size; }

  /**
   * @param {(id: string) => {name: string, category: string}|undefined} lookup
   * @param {{get: (id: string) => object|null}} progress
   * @param {object[]} locations every place, for "now X of Y mastered" per topic
   */
  report(lookup, progress, locations) {
    const places = [...this.places.values()].map((p) => ({ ...p, loc: lookup(p.id), change: change(p) })).filter((p) => p.loc);
    const touched = new Set(places.map((p) => p.loc.category));
    const topics = CATEGORIES.filter((c) => touched.has(c.id)).map((c) => {
      const mine = places.filter((p) => p.loc.category === c.id);
      const all = locations.filter((l) => l.category === c.id);
      return {
        id: c.id, label: c.label, ...counts(mine),
        masteredNow: all.filter((l) => isMastered(progress.get(l.id))).length, total: all.length,
      };
    });
    const modes = [...new Set(places.map((p) => p.mode))].map((mode) => ({
      mode, label: pathStep(mode)?.label ?? 'Practice', ...counts(places.filter((p) => p.mode === mode)),
    }));
    return { places, topics, modes, totals: counts(places) };
  }
}

/** What to call each change on the results screen, in the order they're listed. */
export const CHANGES = Object.freeze(['mastered', 'up', 'renewed', 'relearned', 'back', 'sentBack', 'miss', 'close', 'early', 'hinted', 'locked', 'done']);

function counts(rows) {
  return Object.fromEntries(CHANGES.map((k) => [k, rows.filter((r) => r.change === k).length]));
}

/** One label for a place's answers this round: the biggest thing that happened. */
function change({ before, after, outcomes }) {
  for (const k of ['mastered', 'sentBack']) if (outcomes.includes(k)) return k;
  if (after > before) return 'up';
  if (after < before) return 'back';
  const last = outcomes.at(-1);
  return CHANGES.includes(last) ? last : 'done';
}

/** "Step 2 of 5" in a mode, "Not started" or "Done". */
export function stepLabel(cleared, mode) {
  const n = pathStep(mode)?.steps ?? 0;
  if (!cleared) return 'not started';
  return cleared >= n ? 'all steps done' : `step ${cleared} of ${n}`;
}
