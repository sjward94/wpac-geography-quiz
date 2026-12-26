import { StoredJson } from './StoredJson.js';

const KEY = 'wpac-quiz:lifetime-points';

/**
 * Lifetime points on this device: every point earned in a scored round (practice,
 * daily challenge, group session), never taken away. Read by the lifetime points
 * medals (quiz/medals.js). Before v1.32.0 points weren't kept, so the first load
 * starts from an estimate of past play (see quiz/lifetimePoints.js).
 */
export class PointsStore {
  /** @param {Storage} storage */
  constructor(storage) {
    this.storage = storage;
    this.file = new StoredJson(storage, KEY);
    this.data = this.load();
  }

  /** Picks up what another open tab has saved (StoredJson). */
  refresh() {
    if (this.file.changed()) this.data = this.load();
  }

  load() {
    const d = this.file.read();
    if (d && Number.isFinite(d.total) && d.total >= 0) return { total: Math.floor(d.total), seeded: d.seeded ?? null };
    return null;
  }

  save() {
    this.file.write(this.data);
  }

  /** Points earned so far (0 until started). */
  get total() { return this.data?.total ?? 0; }

  /** True once the counter exists (seeded or counting). */
  get started() { return this.data !== null; }

  /**
   * Starts the counter from an estimate of past play, once. Later calls do nothing,
   * so the estimate never adds to points that were really counted.
   * @param {() => number} estimate
   */
  seed(estimate) {
    if (this.started) return;
    const n = Math.max(0, Math.floor(Number(estimate()) || 0));
    this.data = { total: n, seeded: n };
    this.save();
  }

  /** Adds points from one answer. Ignores zero, negative or bad values. */
  add(points) {
    const n = Math.floor(Number(points));
    if (!(n > 0)) return;
    this.refresh();
    this.data = { total: this.total + n, seeded: this.data?.seeded ?? 0 };
    this.save();
  }
}
