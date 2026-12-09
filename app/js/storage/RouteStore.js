const KEY = 'wpac-quiz:routes';

/** Best result per transit route on this device: { [routeId]: { score, total } }. */
export class RouteStore {
  /** @param {Storage} storage */
  constructor(storage) {
    this.storage = storage;
    try {
      const d = JSON.parse(storage.getItem(KEY));
      this.best = d && typeof d === 'object' && !Array.isArray(d) ? d : {};
    } catch {
      this.best = {};
    }
  }

  get(id) { return this.best[id] ?? null; }

  /** @returns {boolean} true when it's a new best */
  record(id, { score, total }) {
    const prev = this.best[id];
    if (prev && prev.score >= score) return false;
    this.best[id] = { score, total };
    try { this.storage.setItem(KEY, JSON.stringify(this.best)); } catch { /* storage blocked */ }
    return true;
  }

  /** Routes finished with no misses. */
  clearedCount(routes) {
    return routes.filter((r) => { const b = this.best[r.id]; return b && b.score >= b.total; }).length;
  }
}
