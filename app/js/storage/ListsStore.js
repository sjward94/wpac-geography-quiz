import { StoredJson } from './StoredJson.js';

const KEY = 'wpac-quiz:lists';
const LEGACY_KEY = 'wpac-quiz:my-list'; // v1.3 single list
const SEQ_KEY = 'wpac-quiz:lists-seq'; // last list number handed out

/** Menu category value for a list, e.g. "list:l1". */
export const listCategory = (listId) => `list:${listId}`;
export const isListCategory = (cat) => cat.startsWith('list:');
export const listIdOf = (cat) => cat.slice('list:'.length);

/**
 * The player's named lists of places, kept on this device.
 * Shape: [{ id, name, ids: [placeId, ...] }]. Place ids survive data updates.
 */
export class ListsStore {
  /** @param {Storage} storage */
  constructor(storage) {
    this.storage = storage;
    this.file = new StoredJson(storage, KEY);
    this.lists = this.load();
  }

  /** Picks up what another open tab has saved (StoredJson). */
  refresh() {
    if (this.file.changed()) this.lists = this.load();
  }

  load() {
    const lists = this.file.read();
    if (Array.isArray(lists)) return lists.filter(valid).map((l) => ({ ...l, ids: [...new Set(l.ids)] }));
    // Carry over the single v1.3 "My list".
    const legacy = this.read(LEGACY_KEY);
    const migrated = Array.isArray(legacy) && legacy.length ? [{ id: 'l1', name: 'My list', ids: legacy.filter((i) => typeof i === 'string') }] : [];
    this.write(migrated);
    return migrated;
  }

  read(key) {
    try { return JSON.parse(this.storage.getItem(key)); } catch { return null; }
  }

  write(lists) {
    this.file.write(lists);
  }

  save() {
    this.write(this.lists);
  }

  all() { return this.lists; }

  get(listId) { return this.lists.find((l) => l.id === listId); }

  /** Creates a list; a blank name becomes "List N". Returns the new list. */
  create(name) {
    this.refresh();
    // A stored counter means ids are never reused after a delete, so a new list can't inherit an old list's best score.
    const highest = this.lists.reduce((max, l) => Math.max(max, Number(l.id.slice(1)) || 0), 0);
    const n = Math.max(highest, Number(this.read(SEQ_KEY)) || 0) + 1;
    try { this.storage.setItem(SEQ_KEY, String(n)); } catch { /* storage blocked */ }
    const list = { id: `l${n}`, name: cleanName(name) || `List ${n}`, ids: [] };
    this.lists.push(list);
    this.save();
    return list;
  }

  rename(listId, name) {
    this.refresh();
    const list = this.get(listId);
    if (list && cleanName(name)) { list.name = cleanName(name); this.save(); }
  }

  remove(listId) {
    this.refresh();
    this.lists = this.lists.filter((l) => l.id !== listId);
    this.save();
  }

  has(listId, placeId) { return !!this.get(listId)?.ids.includes(placeId); }

  /** Lists that contain the place. */
  listsWith(placeId) { return this.lists.filter((l) => l.ids.includes(placeId)); }

  /** @returns {boolean} true if the place is now in the list */
  toggle(listId, placeId) {
    this.refresh();
    const list = this.get(listId);
    if (!list) return false;
    const i = list.ids.indexOf(placeId);
    if (i >= 0) list.ids.splice(i, 1); else list.ids.push(placeId);
    this.save();
    return i < 0;
  }

  addAll(listId, placeIds) {
    this.refresh();
    const list = this.get(listId);
    if (!list) return;
    list.ids = [...new Set([...list.ids, ...placeIds])];
    this.save();
  }

  /** Place ids of a list that still exist in the data. */
  idsIn(listId, repo) {
    return (this.get(listId)?.ids ?? []).filter((id) => repo.get(id));
  }
}

function valid(l) {
  return l && typeof l.id === 'string' && typeof l.name === 'string' && Array.isArray(l.ids);
}

function cleanName(name) {
  return String(name ?? '').trim().slice(0, 40);
}
