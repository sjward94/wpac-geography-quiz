import { StoredJson } from '../storage/StoredJson.js';

const KEY = 'wpac-quiz:sessions';
const MAX_GROUPS = 10;
const MAX_LED = 20;
/** Sessions take results for 12 hours (supabase/sessions.sql). */
const ATTEMPT_KEEP_MS = 12 * 3600_000;

/**
 * What this phone remembers about group sessions: the name used, groups joined
 * (for the "Session open" banner), sessions it leads (with their private tokens),
 * sessions it already sent results for, rounds left part way, results still waiting to be sent, and the app owner's admin key if entered.
 */
export class SessionStore {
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
    return { name: '', groups: [], led: [], done: {}, pending: [], attempts: {}, adminKey: '', ...(d && typeof d === 'object' ? d : {}) };
  }

  save() {
    this.file.write(this.data);
  }

  get name() { return this.data.name; }

  setName(name) { this.refresh(); this.data.name = name; this.save(); }

  get groups() { return this.data.groups; }

  /** Most recent first, case-insensitive, at most 10. */
  addGroup(group) {
    this.refresh();
    const key = group.toLowerCase();
    this.data.groups = [group, ...this.data.groups.filter((g) => g.toLowerCase() !== key)].slice(0, MAX_GROUPS);
    this.save();
  }

  /** Sessions this phone started, newest first. */
  get led() { return this.data.led; }

  addLed({ code, token, title, group }) {
    this.refresh();
    this.data.led = [{ code, token, title, group, createdAt: new Date().toISOString() }, ...this.data.led.filter((s) => s.code !== code)].slice(0, MAX_LED);
    this.addGroup(group);
  }

  tokenFor(code) { return this.data.led.find((s) => s.code === code)?.token ?? null; }

  /** Results already sent for this session code, or undefined. */
  doneFor(code) { return this.data.done[code]; }

  markDone(code, result) { this.refresh(); this.data.done[code] = result; this.save(); }

  /**
   * A session round left part way: { startedAt, answers, hinted }. Its clock started once, so
   * leaving doesn't stop it. Rounds older than a session can be open are forgotten.
   */
  attemptFor(code) { return this.data.attempts[code] ?? null; }

  saveAttempt(code, attempt) {
    this.refresh();
    const live = Object.entries(this.data.attempts).filter(([, a]) => attempt.startedAt - a.startedAt < ATTEMPT_KEEP_MS);
    this.data.attempts = { ...Object.fromEntries(live), [code]: attempt };
    this.save();
  }

  clearAttempt(code) { this.refresh(); delete this.data.attempts[code]; this.save(); }

  /** Finished results not yet with the leader: { payload, title, result }, oldest first. */
  get pending() { return this.data.pending; }

  pendingFor(code) { return this.data.pending.find((e) => e.payload.code === code); }

  addPending(entry) {
    this.refresh();
    this.data.pending = [...this.data.pending.filter((e) => e.payload.code !== entry.payload.code), entry];
    this.save();
  }

  removePending(code) {
    this.refresh();
    this.data.pending = this.data.pending.filter((e) => e.payload.code !== code);
    this.save();
  }

  get adminKey() { return this.data.adminKey; }

  setAdminKey(key) { this.refresh(); this.data.adminKey = key; this.save(); }
}
