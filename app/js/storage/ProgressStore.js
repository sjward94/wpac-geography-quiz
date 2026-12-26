import { dayKey, previousDay } from '../time/day.js';
import { applyAnswer, applyGotIt, isMastered, migrateBox, readiness, resetTo } from '../quiz/learningPath.js';

const KEY = 'wpac-quiz:progress';
const DAYS_KEY = 'wpac-quiz:active-days';
const KEEP_DAYS = 400;

/**
 * Per-device learning history, one record per place: { seen, right, m, k }.
 * `m` (v1.34.0) counts answers per mode, `{ [mode]: [seen, right] }`, where right means right
 * without a hint. `k` (v1.35.0) holds the place's ladder in each mode of the learning path,
 * `{ [mode]: [cleared, due, missesInARow, relearn?] }` (rules in quiz/learningPath.js). Records saved
 * before v1.35.0 had one shared `box` and `due`; they are converted on load.
 */
export class ProgressStore {
  /** @param {Storage} storage @param {() => number} [now] */
  constructor(storage, now = () => Date.now()) {
    this.storage = storage;
    this.now = now;
    this.items = this.load();
    this.days = new Set(this.loadDays());
  }

  loadDays() {
    try {
      const data = JSON.parse(this.storage.getItem(DAYS_KEY));
      return Array.isArray(data) ? data.filter((d) => typeof d === 'string') : [];
    } catch {
      return [];
    }
  }

  /** Marks today as a day with practice (for the streak). */
  markActive() {
    const today = dayKey(this.now());
    if (this.days.has(today)) return;
    this.days.add(today);
    const kept = [...this.days].sort().slice(-KEEP_DAYS);
    this.days = new Set(kept);
    try { this.storage.setItem(DAYS_KEY, JSON.stringify(kept)); } catch { /* storage blocked */ }
  }

  /**
   * Days in a row with at least one answer, ending today. A streak that ended
   * yesterday still counts until today is over.
   */
  streak() {
    let day = dayKey(this.now());
    if (!this.days.has(day)) day = previousDay(day);
    let n = 0;
    while (this.days.has(day)) { n += 1; day = previousDay(day); }
    return n;
  }

  /** Days with any practice (the last 400 are kept). */
  activeDayCount() { return this.days.size; }

  load() {
    try {
      const data = JSON.parse(this.storage.getItem(KEY));
      return data && typeof data === 'object' && !Array.isArray(data) ? this.migrate(data) : {};
    } catch {
      return {};
    }
  }

  /** Gives records from before v1.35.0 a ladder per mode (learningPath.migrateBox) and saves once. */
  migrate(data) {
    let changed = false;
    for (const [id, p] of Object.entries(data)) {
      if (!p || typeof p !== 'object' || p.k) continue;
      const { box, due, ...rest } = p;
      data[id] = { ...rest, k: migrateBox({ box, due }) };
      changed = true;
    }
    if (changed) { try { this.storage.setItem(KEY, JSON.stringify(data)); } catch { /* storage blocked */ } }
    return data;
  }

  save() {
    try { this.storage.setItem(KEY, JSON.stringify(this.items)); } catch { /* storage blocked */ }
  }

  get(id) { return this.items[id] ?? null; }

  /**
   * Records one answer in `mode` and moves the place along that mode's ladder
   * (quiz/learningPath.js `applyAnswer`): a right, unhinted answer when the step is due and
   * open clears it; a miss drops one step, and a second miss in a row also drops one step in
   * the mode before. A `close` miss (a map tap in partial-credit range, or a 60%+ alike spelling) holds the step
   * instead. Modes off the path (blitz) only count the answer.
   *
   * @returns {string} what happened (`up`, `mastered`, `early`, `locked`, `back`, ... see applyAnswer)
   */
  record(id, { correct, hinted = false, close = false, mode = null }) {
    const now = this.now();
    const prev = this.items[id] ?? null;
    const { k, outcome } = applyAnswer(prev, mode, { correct, hinted, close, now });
    const next = { seen: (prev?.seen ?? 0) + 1, right: (prev?.right ?? 0) + (correct ? 1 : 0), k };
    const m = mode ? countMode(prev?.m, mode, correct && !hinted) : prev?.m;
    if (m) next.m = m;
    this.items[id] = next;
    this.save();
    this.markActive();
    return outcome;
  }

  /**
   * "Got it!" in Study or Cards: clears that mode's one step if it's open.
   * Doesn't count as an answer (seen/right), but marks today active.
   * @returns {'up'|'locked'|'done'}
   */
  gotIt(id, mode) {
    const prev = this.items[id] ?? null;
    const { k, outcome } = applyGotIt(prev, mode, this.now());
    if (outcome !== 'up') return outcome;
    this.items[id] = { seen: prev?.seen ?? 0, right: prev?.right ?? 0, ...(prev ?? {}), k };
    this.save();
    this.markActive();
    return outcome;
  }

  /** Counts for the given places: seen at least once, due now in any mode, mastered, and never seen. */
  summary(ids) {
    let due = 0;
    let mastered = 0;
    let fresh = 0;
    let seen = 0;
    for (const id of ids) {
      const p = this.items[id];
      if (!p) fresh += 1;
      else {
        seen += 1;
        if (readiness(p, this.now()) === 'due') due += 1;
        if (isMastered(p)) mastered += 1;
      }
    }
    return { seen, due, mastered, fresh };
  }

  /**
   * Sends places back to a reset level (learningPath.RESET_LEVELS), never up. Answer counts are kept.
   * @param {string[]} ids
   * @param {string} levelId
   * @returns {number} how many places moved
   */
  resetPlaces(ids, levelId) {
    const now = this.now();
    let moved = 0;
    for (const id of ids) {
      const p = this.items[id];
      if (!p) continue;
      const { k, moved: dropped } = resetTo(p, levelId, now);
      if (!dropped) continue;
      this.items[id] = { ...p, k };
      moved += 1;
    }
    if (moved) this.save();
    return moved;
  }

  /** Clears learning history (every ladder). The streak's days are kept. */
  reset() {
    this.items = {};
    this.save();
  }
}

/** A copy of a place's per-mode counts with one more answer in `mode`. */
function countMode(m, mode, right) {
  const [seen, wins] = Array.isArray(m?.[mode]) ? m[mode] : [0, 0];
  return { ...(m && typeof m === 'object' ? m : {}), [mode]: [seen + 1, wins + (right ? 1 : 0)] };
}
