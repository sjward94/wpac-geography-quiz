import { el, replace } from './dom.js';
import { MASTERY_RULES, RANK_RULES, RANKS, STEPS, nextRankLine, placesFor, stepsFor } from '../quiz/achievements.js';
import { insigniaSvg } from './insignia.js';

/** "Ranks & mastery": what mastered means and the whole rank ladder, with yours marked. */
export class RanksView {
  /**
   * @param {HTMLElement} root
   * @param {object} deps
   * @param {() => {rank: {index: number, next: object|null}, total: number, mastered: number, steps: number, totalSteps: number}} deps.achievements
   * @param {() => (() => void)|null} [deps.onStandings] opens the unit rank standings, when they are available
   */
  constructor(root, { achievements, onStandings = () => null }) {
    Object.assign(this, { root, achievements, onStandings });
  }

  /** @param {() => void} onBack the screen to go back to (Progress or Settings & help) */
  render(onBack) {
    const { rank, total, mastered, steps, totalSteps } = this.achievements();
    replace(this.root,
      el('h2', { text: 'Ranks & mastery' }),
      this.standingsLink(),
      el('h3', { text: 'What "mastered" means' }),
      el('ul', { class: 'rules' }, MASTERY_RULES.map((t) => el('li', { text: t }))),
      el('h3', { text: 'How ranks are earned' }),
      el('ul', { class: 'rules' }, RANK_RULES.map((t) => el('li', { text: t }))),
      el('p', { text: `You have cleared ${steps.toLocaleString('en-US')} of ${totalSteps.toLocaleString('en-US')} path steps and mastered ${mastered} of ${total} places. ${nextRankLine(rank.next)}.` }),
      el('ol', { class: 'rank-ladder' }, RANKS.map((r, i) => rankRow(r, i, rank.index, total))),
      el('div', { class: 'actions' }, el('button', { class: 'primary', text: 'Back', onClick: onBack })));
  }

  /** "See where you stand in the unit" strip, if the standings are on. */
  standingsLink() {
    const open = this.onStandings();
    return open ? el('button', { type: 'button', class: 'board-strip', onClick: open },
      el('strong', { text: 'Unit standings' }), el('span', { class: 'board-detail', text: 'Who holds which rank and how many medals' }),
      el('i', { text: '›', 'aria-hidden': 'true' })) : null;
  }
}

function rankRow(r, i, current, total) {
  const state = i < current ? 'reached' : i === current ? 'current' : 'ahead';
  const need = !r.pct ? 'Start'
    : r.track === STEPS ? `${stepsFor(r, total).toLocaleString('en-US')} steps` : `${placesFor(r, total)} mastered`;
  return el('li', { class: `rank-row ${state}`, 'aria-current': i === current ? 'step' : null },
    insigniaSvg(r, 32),
    el('span', { class: 'rank-grade', text: r.grade }),
    el('span', { class: 'rank-name' }, el('strong', { text: r.abbr }), ` ${r.name}`, i === current ? el('em', { text: ' · you' }) : null),
    el('span', { class: 'rank-need', text: need }));
}
