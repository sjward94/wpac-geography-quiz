import { el, replace } from './dom.js';
import { GATE_CAPS, MASTERY_RULES, RANK_RULES, RANKS, formatPct, nextRankLine } from '../quiz/achievements.js';
import { insigniaSvg } from './insignia.js';

/** "Ranks & mastery": what mastered means and the whole rank ladder, with yours marked. */
export class RanksView {
  /**
   * @param {HTMLElement} root
   * @param {object} deps
   * @param {() => {rank: {index: number, next: object|null}, total: number, mastered: number, journey: number, journeyMax: number}} deps.achievements
   * @param {() => (() => void)|null} [deps.onStandings] opens the unit rank standings, when they are available
   */
  constructor(root, { achievements, onStandings = () => null }) {
    Object.assign(this, { root, achievements, onStandings });
  }

  /** @param {() => void} onBack the screen to go back to (Progress or Settings & help) */
  render(onBack) {
    const { rank, total, mastered, journey, journeyMax } = this.achievements();
    replace(this.root,
      el('h2', { text: 'Ranks & mastery' }),
      this.standingsLink(),
      el('h3', { text: 'What "mastered" means' }),
      el('ul', { class: 'rules' }, MASTERY_RULES.map((t) => el('li', { text: t }))),
      el('h3', { text: 'How ranks are earned' }),
      el('ul', { class: 'rules' }, RANK_RULES.map((t) => el('li', { text: t }))),
      el('p', { text: `${nextRankLine(rank.next, { journey, journeyMax })}. You have mastered ${mastered} of ${total} places.` }),
      el('ol', { class: 'rank-ladder' }, RANKS.map((r, i) => rankRow(r, i, rank.index))),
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

/** " + Level 1" on the first rank of each band that needs a Level mastered. */
function gateNote(i) {
  const gate = GATE_CAPS.findIndex((cap) => cap >= i);
  if (!gate || GATE_CAPS[gate - 1] !== i - 1) return '';
  return gate === 1 ? ' + Level 1' : ` + Levels 1-${gate}`;
}

function rankRow(r, i, current) {
  const state = i < current ? 'reached' : i === current ? 'current' : 'ahead';
  const need = !r.pct ? 'Start' : r.pct === 100 ? 'All mastered' : `${formatPct(r.pct)}${gateNote(i)}`;
  return el('li', { class: `rank-row ${state}`, 'aria-current': i === current ? 'step' : null },
    insigniaSvg(r, 32),
    el('span', { class: 'rank-grade', text: r.grade }),
    el('span', { class: 'rank-name' }, el('strong', { text: r.abbr }), ` ${r.name}`, i === current ? el('em', { text: ' · you' }) : null),
    el('span', { class: 'rank-need', text: need }));
}
