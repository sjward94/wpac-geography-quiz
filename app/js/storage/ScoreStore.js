/** "best2": bests are in points since the 5-level scale; older count-based bests are left behind. */
const PREFIX = 'wpac-quiz:best2:';

/** Keeps each device's best score per mode and category set in localStorage. */
export class ScoreStore {
  /** @param {Storage} storage */
  constructor(storage) {
    this.storage = storage;
  }

  static keyFor(mode, categories) {
    return `${PREFIX}${mode}:${[...categories].sort().join('+')}`;
  }

  best(mode, categories) {
    try {
      return JSON.parse(this.storage.getItem(ScoreStore.keyFor(mode, categories)));
    } catch {
      return null; // corrupt entry or storage blocked (e.g. private browsing)
    }
  }

  /**
   * Saves the result if it beats the stored best: higher percentage, then faster time.
   * @returns {boolean} true when it is a new best
   */
  record(mode, categories, { score, total, elapsedMs }) {
    const entry = { score, total, pct: total ? score / total : 0, elapsedMs, at: new Date().toISOString() };
    const prev = this.best(mode, categories);
    const isBest = !prev || entry.pct > prev.pct || (entry.pct === prev.pct && entry.elapsedMs < prev.elapsedMs);
    if (isBest) {
      try {
        this.storage.setItem(ScoreStore.keyFor(mode, categories), JSON.stringify(entry));
      } catch {
        return false;
      }
    }
    return isBest;
  }
}
