const KEY = 'wpac-quiz:daily';
const KEEP_DAYS = 60;

/** The first result of each day's challenge on this device: { [day]: { score, total, marks } }. */
export class DailyStore {
  /** @param {Storage} storage */
  constructor(storage) {
    this.storage = storage;
    this.results = this.load();
  }

  load() {
    try {
      const data = JSON.parse(this.storage.getItem(KEY));
      return data && typeof data === 'object' && !Array.isArray(data) ? data : {};
    } catch {
      return {};
    }
  }

  get(day) { return this.results[day] ?? null; }

  /** Marks a day's result as posted to the unit leaderboard. */
  markPosted(day) {
    if (!this.results[day]) return;
    this.results[day].posted = true;
    try { this.storage.setItem(KEY, JSON.stringify(this.results)); } catch { /* storage blocked */ }
  }

  /** Any first try with every answer right. */
  hasPerfect() { return this.perfectCount() > 0; }

  /** First tries with full points (of the days still kept). */
  perfectCount() { return Object.values(this.results).filter((r) => r.total > 0 && r.score >= r.total).length; }

  /** Daily challenges played (of the days still kept, up to 60). */
  playedCount() { return Object.keys(this.results).length; }

  /** Keeps only the first try of a day, so replays can't change the result. Returns true if saved. */
  record(day, result) {
    if (this.results[day]) return false;
    this.results[day] = result;
    const days = Object.keys(this.results).sort();
    for (const old of days.slice(0, Math.max(0, days.length - KEEP_DAYS))) delete this.results[old];
    try { this.storage.setItem(KEY, JSON.stringify(this.results)); } catch { /* storage blocked */ }
    return true;
  }
}
