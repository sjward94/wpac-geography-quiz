import { migrateOldRankIndex, rankFor } from '../quiz/achievements.js';
import { earnedMedalIds, migrateBadges } from '../quiz/medals.js';

const KEY = 'wpac-quiz:badges';
/**
 * 4 = ranks by weighted mastery score (v1.44.0). 3 = two-track ranks (v1.43.0).
 * Since 3, `rank` is the rank now, not the highest reached.
 * 2 = the full Navy ladder by mastery (v1.26.0). Saves without it hold an index on the old 12-rank ladder.
 */
const LADDER = 4;
/** 1 = medal ids ("strait:gold"). Saves without it hold the 12 badge ids from before v1.27.0. */
const MEDALS = 1;

/**
 * Remembers medals once earned (a broken streak doesn't take its medal away)
 * and the rank last seen, so the app can announce a promotion or a lost rank.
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
        // A save under an older rank rule is re-ranked quietly (no "down" notice) once.
        const quiet = d.ladder !== LADDER;
        return { earned, rank: d.ladder >= 2 ? rank : migrateOldRankIndex(rank), ladder: LADDER, medals: MEDALS, quiet };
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
   * Records anything newly earned and the rank now.
   * @returns {{badges: string[], rankUp: string|null, rankDown: string|null}} new medal ids, and the new rank name if it went up or down
   */
  update(stats) {
    const badges = earnedMedalIds(stats).filter((id) => !this.data.earned[id]);
    for (const id of badges) this.data.earned[id] = this.now();
    const rank = rankFor(stats);
    const moved = rank.index !== this.data.rank;
    const rankUp = rank.index > this.data.rank ? rank.name : null;
    const rankDown = rank.index < this.data.rank && !this.data.quiet ? rank.name : null;
    const wasQuiet = this.data.quiet;
    this.data.rank = rank.index;
    delete this.data.quiet;
    if (badges.length || moved || wasQuiet) this.save();
    return { badges, rankUp, rankDown };
  }
}
