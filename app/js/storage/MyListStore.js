const KEY = 'wpac-quiz:my-list';

/**
 * The player's own list of starred places, kept on this device.
 * Ids are stored, so the list survives data updates as long as ids stay stable.
 */
export class MyListStore {
  /** @param {Storage} storage */
  constructor(storage) {
    this.storage = storage;
    this.ids = new Set(this.load());
    this.listeners = new Set();
  }

  load() {
    try {
      const ids = JSON.parse(this.storage.getItem(KEY));
      return Array.isArray(ids) ? ids.filter((i) => typeof i === 'string') : [];
    } catch {
      return [];
    }
  }

  save() {
    try { this.storage.setItem(KEY, JSON.stringify([...this.ids])); } catch { /* storage blocked */ }
    this.listeners.forEach((fn) => fn(this));
  }

  has(id) { return this.ids.has(id); }

  get size() { return this.ids.size; }

  /** @returns {boolean} true if the id is now in the list */
  toggle(id) {
    if (this.ids.has(id)) this.ids.delete(id); else this.ids.add(id);
    this.save();
    return this.ids.has(id);
  }

  addAll(ids) {
    ids.forEach((id) => this.ids.add(id));
    this.save();
  }

  clear() {
    this.ids.clear();
    this.save();
  }

  /** Only ids that still exist in the data, e.g. after an item was removed. */
  idsIn(repo) {
    return [...this.ids].filter((id) => repo.get(id));
  }

  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
}
