import { el, replace } from './dom.js';
import { MASTERY_RULES, RANKS, placesFor } from '../quiz/achievements.js';
import { insigniaSvg } from './insignia.js';

/** "Ranks & mastery": what mastered means and the whole rank ladder, with yours marked. */
export class RanksView {
  /**
   * @param {HTMLElement} root
   * @param {object} deps
   * @param {() => {rank: {index: number}, total: number, mastered: number}} deps.achievements
   */
  constructor(root, { achievements }) {
    Object.assign(this, { root, achievements });
  }

  /** @param {() => void} onBack the screen to go back to (Progress or Settings & help) */
  render(onBack) {
    const { rank, total, mastered } = this.achievements();
    replace(this.root,
      el('h2', { text: '🎖️ Ranks & mastery' }),
      el('h3', { text: 'What "mastered" means' }),
      el('ul', { class: 'rules' }, MASTERY_RULES.map((t) => el('li', { text: t }))),
      el('h3', { text: 'How ranks are earned' }),
      el('p', { text: `Your rank is the share of all ${total} places you have mastered (you have ${mastered}). Master every one for Fleet Admiral. When new places are added the share can dip, so keep reviewing.` }),
      el('ol', { class: 'rank-ladder' }, RANKS.map((r, i) => rankRow(r, i, rank.index, total))),
      el('div', { class: 'actions' }, el('button', { class: 'primary', text: 'Back', onClick: onBack })));
  }
}

function rankRow(r, i, current, total) {
  const state = i < current ? 'reached' : i === current ? 'current' : 'ahead';
  const need = r.pct ? `${r.pct}% · ${placesFor(r, total)} places` : 'Start';
  return el('li', { class: `rank-row ${state}`, 'aria-current': i === current ? 'step' : null },
    insigniaSvg(r, 32),
    el('span', { class: 'rank-grade', text: r.grade }),
    el('span', { class: 'rank-name' }, el('strong', { text: r.abbr }), ` ${r.name}`, i === current ? el('em', { text: ' · you' }) : null),
    el('span', { class: 'rank-need', text: need }));
}
