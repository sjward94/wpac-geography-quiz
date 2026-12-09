import { earnedBadgeIds, rankFor } from '../quiz/achievements.js';

const KEY = 'wpac-quiz:badges';

/**
 * Remembers badges once earned (a broken streak doesn't take its badge away)
 * and the highest rank reached, so the app can announce new ones.
 */
export class BadgeStore {
  /** @param {Storage} storage @param {() => number} [now] */
  constructor(storage, now = () => Date.now()) {
    this.storage = storage;
    this.now = now;
    this.data = this.load();
  }

  load() {
    try {
      const d = JSON.parse(this.storage.getItem(KEY));
      if (d && typeof d === 'object' && d.earned && typeof d.earned === 'object') return { earned: d.earned, rank: Number(d.rank) || 0 };
    } catch { /* corrupt */ }
    return { earned: {}, rank: 0 };
  }

  save() {
    try { this.storage.setItem(KEY, JSON.stringify(this.data)); } catch { /* storage blocked */ }
  }

  /** When a badge was earned (ms), or null. */
  earnedAt(id) { return this.data.earned[id] ?? null; }

  /**
   * Records anything newly earned.
   * @returns {{badges: string[], rankUp: string|null}} new badge ids, and the new rank name if it went up
   */
  update(stats) {
    const badges = earnedBadgeIds(stats).filter((id) => !this.data.earned[id]);
    for (const id of badges) this.data.earned[id] = this.now();
    const rank = rankFor(stats);
    const rankUp = rank.index > this.data.rank ? rank.name : null;
    if (rankUp) this.data.rank = rank.index;
    if (badges.length || rankUp) this.save();
    return { badges, rankUp };
  }
}
