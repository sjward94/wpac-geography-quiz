import { StoredJson } from './StoredJson.js';

const KEY = 'wpac-quiz:routes';

/** Best result per transit route on this device: { [routeId]: { score, total } }. */
export class RouteStore {
  /** @param {Storage} storage */
  constructor(storage) {
    this.file = new StoredJson(storage, KEY);
    this.best = this.load();
  }

  load() {
    const d = this.file.read();
    return d && typeof d === 'object' && !Array.isArray(d) ? d : {};
  }

  /** Picks up what another open tab has saved (StoredJson). */
  refresh() {
    if (this.file.changed()) this.best = this.load();
  }

  get(id) { return this.best[id] ?? null; }

  /** @returns {boolean} true when it's a new best */
  record(id, { score, total }) {
    this.refresh();
    const prev = this.best[id];
    if (prev && prev.score >= score) return false;
    this.best[id] = { score, total };
    this.file.write(this.best);
    return true;
  }

  /** Routes finished with no misses. */
  clearedCount(routes) {
    return routes.filter((r) => { const b = this.best[r.id]; return b && b.score >= b.total; }).length;
  }
}
