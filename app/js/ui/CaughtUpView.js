import { el, replace } from './dom.js';
import { readyText } from '../quiz/reviewQueue.js';
import { levelInfo } from '../quiz/scoring.js';

/**
 * Shown when Smart review has nothing due and nothing new at the chosen level:
 * says so, offers the next level that has places to learn, and says when
 * the next places come due.
 */
export class CaughtUpView {
  /** @param {HTMLElement} root @param {{onLevel: (level: number) => void, onBack: () => void}} deps */
  constructor(root, deps) {
    Object.assign(this, deps, { root });
  }

  /** @param {ReturnType<import('../quiz/reviewQueue.js').caughtUpPlan>} plan */
  render({ level, seen, seenEverything, bumpTo, batches }) {
    const name = levelInfo(level).label;
    replace(this.root,
      el('h2', { text: `✅ All caught up at Level ${level}` }),
      el('p', { text: `Nothing is due, and you've seen all ${seen} places at Level ${level} (${name}).` }),
      seenEverything ? el('p', { class: 'caught-up-all', text: "🎉 You've seen every place in the app." }) : null,
      bumpTo ? el('p', { text: bumpText(bumpTo) }) : null,
      batches ? el('p', { class: 'fine', text: waitText(batches) }) : null,
      el('div', { class: 'actions start' },
        bumpTo ? el('button', { type: 'button', class: 'primary', text: `Move up to Level ${bumpTo.level}`, onClick: () => this.onLevel(bumpTo.level) }) : null,
        el('button', { type: 'button', class: bumpTo ? 'ghost' : 'primary', text: 'Menu', onClick: () => this.onBack() })));
  }
}

/** "Level 4 has 45 new places to learn." */
function bumpText({ level, fresh, due }) {
  const parts = [];
  if (fresh) parts.push(`${fresh} new ${fresh === 1 ? 'place' : 'places'} to learn`);
  if (due) parts.push(`${due} due for review`);
  return `Ready for more? Level ${level} has ${parts.join(' and ')}.`;
}

/** "Next: 1 place ready in 8 min. 10 places ready in 2 days." */
function waitText({ next, round }) {
  const first = `Next: ${readyText(next)}.`;
  return round.count > next.count ? `${first} ${readyText(round)}.` : first;
}
