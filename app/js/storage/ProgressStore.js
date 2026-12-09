const KEY = 'wpac-quiz:progress';
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

/**
 * Leitner boxes: a right answer moves a place up a box, a wrong one sends it back to 0.
 * Each box sets how long until the place is due again.
 */
export const BOX_INTERVALS = Object.freeze([10 * MINUTE, DAY, 3 * DAY, 7 * DAY, 21 * DAY]);
export const MASTERED_BOX = BOX_INTERVALS.length - 1;

/** Per-device learning history, one record per place: { box, due, seen, right }. */
export class ProgressStore {
  /** @param {Storage} storage @param {() => number} [now] */
  constructor(storage, now = () => Date.now()) {
    this.storage = storage;
    this.now = now;
    this.items = this.load();
  }

  load() {
    try {
      const data = JSON.parse(this.storage.getItem(KEY));
      return data && typeof data === 'object' && !Array.isArray(data) ? data : {};
    } catch {
      return {};
    }
  }

  save() {
    try { this.storage.setItem(KEY, JSON.stringify(this.items)); } catch { /* storage blocked */ }
  }

  get(id) { return this.items[id] ?? null; }

  /**
   * Records one answer. A correct answer after a hint keeps the place in its box,
   * so hints help you learn without marking the place as known.
   */
  record(id, { correct, hinted = false }) {
    const prev = this.items[id] ?? { box: 0, seen: 0, right: 0 };
    const box = !correct ? 0 : hinted ? prev.box : Math.min(prev.box + 1, MASTERED_BOX);
    this.items[id] = { box, seen: prev.seen + 1, right: prev.right + (correct ? 1 : 0), due: this.now() + BOX_INTERVALS[box] };
    this.save();
  }

  isDue(id) {
    const p = this.items[id];
    return !!p && p.due <= this.now();
  }

  /** Counts for the given places: seen at least once, due now, mastered, and never seen. */
  summary(ids) {
    let due = 0;
    let mastered = 0;
    let fresh = 0;
    let seen = 0;
    for (const id of ids) {
      const p = this.items[id];
      if (!p) fresh += 1;
      else {
        seen += 1;
        if (p.due <= this.now()) due += 1;
        if (p.box >= MASTERED_BOX) mastered += 1;
      }
    }
    return { seen, due, mastered, fresh };
  }

  reset() {
    this.items = {};
    this.save();
  }
}
