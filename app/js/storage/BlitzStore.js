import { StoredJson } from './StoredJson.js';

const KEY = 'wpac-quiz:blitz-best';

/** Personal best for the 60-second blitz (most right answers). */
export class BlitzStore {
  /** @param {Storage} storage */
  constructor(storage) {
    this.file = new StoredJson(storage, KEY);
    this.best = this.load();
  }

  load() {
    const n = Math.floor(Number(this.file.read()));
    return n > 0 ? n : 0;
  }

  /** Picks up what another open tab has saved (StoredJson). */
  refresh() {
    if (this.file.changed()) this.best = this.load();
  }

  /** @returns {boolean} true for a new best */
  record(score) {
    this.refresh();
    if (score <= this.best) return false;
    this.best = score;
    this.file.write(score);
    return true;
  }
}
