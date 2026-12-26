import { RANKS } from '../quiz/achievements.js';
import { TIERS } from '../quiz/medals.js';
import { insigniaSvg } from './insignia.js';
import { medalSvg } from './medalArt.js';
import { el } from './dom.js';

/** Promotion, a lost rank and new medals, if any. A big first batch is summed up after the first few. */
export function celebration({ rankUp, rankDown = null, rank = null, medals = [] }) {
  if (!rankUp && !rankDown && !medals.length) return null;
  const SHOW = 4;
  const rankOf = (m) => TIERS.findIndex((t) => t.id === m.tier.id);
  const shown = [...medals].sort((a, b) => rankOf(b) - rankOf(a)).slice(0, SHOW); // best tiers first
  return el('div', { class: 'celebrate', role: 'status' },
    rankUp ? el('p', { class: 'rank-up' }, rank ? insigniaSvg(RANKS[rank.index], 32) : null, ` Promoted to ${rankUp}!`) : null,
    rankDown ? el('p', { class: 'rank-down' }, rank ? insigniaSvg(RANKS[rank.index], 32) : null,
      ` Now ${rankDown}. Misses sent some places back a step: review them to earn your rank back.`) : null,
    shown.map((m) => el('p', { class: 'new-medal' }, medalSvg(m.family, m.tier.id, 22), ` New medal: ${m.family.name} (${m.tier.label})`)),
    medals.length > SHOW ? el('p', { class: 'fine', text: `…and ${medals.length - SHOW} more. See them all on Progress.` }) : null);
}
