const KEY = 'wpac-quiz:blitz-best';

/** Personal best for the 60-second blitz (most right answers). */
export class BlitzStore {
  /** @param {Storage} storage */
  constructor(storage) {
    this.storage = storage;
    let n = 0;
    try { n = Number.parseInt(storage.getItem(KEY), 10); } catch { /* blocked */ }
    this.best = Number.isFinite(n) && n > 0 ? n : 0;
  }

  /** @returns {boolean} true for a new best */
  record(score) {
    if (score <= this.best) return false;
    this.best = score;
    try { this.storage.setItem(KEY, String(score)); } catch { /* blocked */ }
    return true;
  }
}
