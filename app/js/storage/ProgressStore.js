import { dayKey, previousDay } from '../time/day.js';

const KEY = 'wpac-quiz:progress';
const DAYS_KEY = 'wpac-quiz:active-days';
const KEEP_DAYS = 400;
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

/**
 * Leitner boxes: a right answer moves a place up a box, a wrong one sends it back to 0.
 * Each box sets how long until the place is due again.
 */
export const BOX_INTERVALS = Object.freeze([10 * MINUTE, DAY, 3 * DAY, 7 * DAY, 21 * DAY]);
export const MASTERED_BOX = BOX_INTERVALS.length - 1;

/**
 * Per-device learning history, one record per place: { box, due, seen, right, m }.
 * `m` (added in v1.34.0) counts answers per mode, `{ [mode]: [seen, right] }`, where right
 * means right without a hint. Older records have no `m`; it fills in as people play.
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
      return data && typeof data === 'object' && !Array.isArray(data) ? data : {};
    } catch {
      return {};
    }
  }

  save() {
    try { this.storage.setItem(KEY, JSON.stringify(this.items)); } catch { /* storage blocked */ }
  }

  get(id) { return this.items[id] ?? null; }

  /**
   * Records one answer. A place moves up a box only when it was due: a right
   * answer before then keeps its box and its due time, so mastery needs the
   * spaced gaps (1, 3 and 7 days) and can't be rushed by replaying a round.
   * A correct answer after a hint keeps the place in its box, so hints help you
   * learn without marking the place as known. A miss always sends it to box 0.
   *
   * `maxBox` is the highest box this answer may move the place up to (it depends on
   * how the question was answered, see quiz/modeRules.js). A right answer that would
   * go past it keeps the box and the due time, so the place stays due for a harder
   * kind of question. That includes renewing a mastered place: only a mode that can
   * reach the top box resets its 21-day wait. A right answer never moves a place down.
   *
   * `mode` (optional) also counts the answer in that mode's history, which Smart review
   * uses to bring up places you miss in that mode (quiz/learningPath.js).
   *
   * @returns {'up'|'early'|'hinted'|'capped'|'miss'} what happened, for the results screen
   */
  record(id, { correct, hinted = false, maxBox = MASTERED_BOX, mode = null }) {
    const now = this.now();
    const prev = this.items[id] ?? { box: 0, seen: 0, right: 0, due: now };
    const outcome = !correct ? 'miss' : hinted ? 'hinted' : prev.due > now ? 'early'
      : prev.box >= maxBox ? 'capped' : 'up';
    const keep = outcome === 'early' || outcome === 'capped';
    const box = outcome === 'miss' ? 0 : outcome === 'up' ? Math.min(prev.box + 1, MASTERED_BOX) : prev.box;
    const due = keep ? prev.due : now + BOX_INTERVALS[box];
    const next = { box, seen: prev.seen + 1, right: prev.right + (correct ? 1 : 0), due };
    const m = mode ? countMode(prev.m, mode, correct && !hinted) : prev.m;
    if (m) next.m = m;
    this.items[id] = next;
    this.save();
    this.markActive();
    return outcome;
  }

  isDue(id) {
    const p = this.items[id];
    return !!p && p.due <= this.now();
  }

  /** Counts for the given places: seen at least once, due now, mastered, and never seen. */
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
        if (p.due <= this.now()) due += 1;
        if (p.box >= MASTERED_BOX) mastered += 1;
      }
    }
    return { seen, due, mastered, fresh };
  }

  /** Clears learning history (boxes). The streak's days are kept. */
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
