import { RANKS } from '../quiz/achievements.js';

/** Rank from the ladder by index, clamped so an odd server value can't break the screen. */
export const rankAt = (index) => RANKS[Math.min(Math.max(Number(index) || 0, 0), RANKS.length - 1)];

/** "just now", "5 min ago", "3 h ago", "yesterday", "4 days ago". */
export function timeAgo(iso, now = Date.now()) {
  const mins = Math.max(0, Math.floor((now - Date.parse(iso)) / 60_000));
  if (mins < 2) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  return days === 1 ? 'yesterday' : `${days} days ago`;
}

/** One line of the "Recent" strip, e.g. {icon: '🎖️', text: 'Sub Hunter made LCDR'}. */
export function feedLine({ nickname, kind, rank_index: rankIndex, n }) {
  if (kind === 'promotion') {
    const r = rankAt(rankIndex);
    return { icon: '🎖️', text: `${nickname} made ${r.abbr} (${r.name})` };
  }
  if (kind === 'gold') return { icon: '🥇', text: `${nickname} earned ${n === 1 ? 'a gold medal' : `${n} gold medals`}` };
  return { icon: '👋', text: `${nickname} joined the standings as ${rankAt(rankIndex).abbr}` };
}

/** Mastery as a whole percent, never rounded up to 100 before every place is mastered. */
export function masteryPercent({ mastered, total }) {
  if (!total) return '0%';
  const pct = Math.floor((mastered * 100) / total);
  return `${pct}%`;
}
