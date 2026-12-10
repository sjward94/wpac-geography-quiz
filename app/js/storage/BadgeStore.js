import { migrateOldRankIndex, rankFor } from '../quiz/achievements.js';
import { earnedMedalIds, migrateBadges } from '../quiz/medals.js';

const KEY = 'wpac-quiz:badges';
/** 2 = the full Navy ladder (v1.26.0). Saves without it hold an index on the old 12-rank ladder. */
const LADDER = 2;
/** 1 = medal ids ("strait:gold"). Saves without it hold the 12 badge ids from before v1.27.0. */
const MEDALS = 1;

/**
 * Remembers medals once earned (a broken streak doesn't take its medal away)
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
      if (d && typeof d === 'object' && d.earned && typeof d.earned === 'object') {
        const rank = Number(d.rank) || 0;
        const earned = d.medals === MEDALS ? d.earned : migrateBadges(d.earned);
        return { earned, rank: d.ladder === LADDER ? rank : migrateOldRankIndex(rank), ladder: LADDER, medals: MEDALS };
      }
    } catch { /* corrupt */ }
    return { earned: {}, rank: 0, ladder: LADDER, medals: MEDALS };
  }

  save() {
    try { this.storage.setItem(KEY, JSON.stringify(this.data)); } catch { /* storage blocked */ }
  }

  /** When a medal was earned (ms), or null. */
  earnedAt(id) { return this.data.earned[id] ?? null; }

  /**
   * Records anything newly earned.
   * @returns {{badges: string[], rankUp: string|null}} new medal ids, and the new rank name if it went up
   */
  update(stats) {
    const badges = earnedMedalIds(stats).filter((id) => !this.data.earned[id]);
    for (const id of badges) this.data.earned[id] = this.now();
    const rank = rankFor(stats);
    const rankUp = rank.index > this.data.rank ? rank.name : null;
    if (rankUp) this.data.rank = rank.index;
    if (badges.length || rankUp) this.save();
    return { badges, rankUp };
  }
}
