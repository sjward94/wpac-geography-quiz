const KEY = 'wpac-quiz:sessions';
const MAX_GROUPS = 10;
const MAX_LED = 20;

/**
 * What this phone remembers about group sessions: the name used, groups joined
 * (for the "Session open" banner), sessions it leads (with their private tokens),
 * sessions it already sent results for, results still waiting to be sent, and the app owner's admin key if entered.
 */
export class SessionStore {
  /** @param {Storage} storage */
  constructor(storage) {
    this.storage = storage;
    this.data = this.load();
  }

  load() {
    try {
      const d = JSON.parse(this.storage.getItem(KEY) ?? '{}');
      return { name: '', groups: [], led: [], done: {}, pending: [], adminKey: '', ...(d && typeof d === 'object' ? d : {}) };
    } catch {
      return { name: '', groups: [], led: [], done: {}, pending: [], adminKey: '' };
    }
  }

  save() {
    try { this.storage.setItem(KEY, JSON.stringify(this.data)); } catch { /* storage blocked */ }
  }

  get name() { return this.data.name; }

  setName(name) { this.data.name = name; this.save(); }

  get groups() { return this.data.groups; }

  /** Most recent first, case-insensitive, at most 10. */
  addGroup(group) {
    const key = group.toLowerCase();
    this.data.groups = [group, ...this.data.groups.filter((g) => g.toLowerCase() !== key)].slice(0, MAX_GROUPS);
    this.save();
  }

  /** Sessions this phone started, newest first. */
  get led() { return this.data.led; }

  addLed({ code, token, title, group }) {
    this.data.led = [{ code, token, title, group, createdAt: new Date().toISOString() }, ...this.data.led.filter((s) => s.code !== code)].slice(0, MAX_LED);
    this.addGroup(group);
  }

  tokenFor(code) { return this.data.led.find((s) => s.code === code)?.token ?? null; }

  /** Results already sent for this session code, or undefined. */
  doneFor(code) { return this.data.done[code]; }

  markDone(code, result) { this.data.done[code] = result; this.save(); }

  /** Finished results not yet with the leader: { payload, title, result }, oldest first. */
  get pending() { return this.data.pending; }

  pendingFor(code) { return this.data.pending.find((e) => e.payload.code === code); }

  addPending(entry) {
    this.data.pending = [...this.data.pending.filter((e) => e.payload.code !== entry.payload.code), entry];
    this.save();
  }

  removePending(code) {
    this.data.pending = this.data.pending.filter((e) => e.payload.code !== code);
    this.save();
  }

  get adminKey() { return this.data.adminKey; }

  setAdminKey(key) { this.data.adminKey = key; this.save(); }
}
