import { el, replace } from './dom.js';
import { readyText } from '../quiz/reviewQueue.js';
import { levelInfo } from '../quiz/scoring.js';
import { pathStep } from '../quiz/learningPath.js';

/**
 * Shown when Smart review has nothing left in the chosen mode at the chosen level:
 * says so, offers another mode with places ready (usually the next one on the learning
 * path) and the next level with places to learn, and says when more come due.
 */
export class CaughtUpView {
  /** @param {HTMLElement} root @param {{onLevel: (level: number) => void, onMode: (mode: string) => void, onBack: () => void}} deps */
  constructor(root, deps) {
    Object.assign(this, deps, { root });
  }

  /** @param {ReturnType<import('../quiz/reviewQueue.js').caughtUpPlan>} plan */
  render({ level, mode = null, seen, total = seen, locked = 0, done = 0, seenEverything, bumpTo, nextMode = null, batches }) {
    const name = levelInfo(level).label;
    const label = pathStep(mode)?.label;
    const where = label ? ` in ${label}` : '';
    // The first button is the main next step: the next mode if one is ready, else the next level.
    const buttons = [
      nextMode ? el('button', { type: 'button', text: `Switch to ${nextMode.label}`, onClick: () => this.onMode(nextMode.mode) }) : null,
      bumpTo ? el('button', { type: 'button', text: `Move up to Level ${bumpTo.level}`, onClick: () => this.onLevel(bumpTo.level) }) : null,
      el('button', { type: 'button', text: 'Menu', onClick: () => this.onBack() }),
    ].filter(Boolean);
    buttons.forEach((b, i) => { b.className = i ? 'ghost' : 'primary'; });
    replace(this.root,
      el('h2', { text: `✅ All caught up${where} at Level ${level}` }),
      el('p', { text: seen >= total
        ? `Nothing is due${where}, and you've seen all ${total} places at Level ${level} (${name}).`
        : `Nothing is due${where} at Level ${level} (${name}). You've seen ${seen} of its ${total} places.` }),
      label && (locked || done) ? el('p', { class: 'fine', text: otherText(pathStep(mode), { locked, done }) }) : null,
      seenEverything ? el('p', { class: 'caught-up-all', text: "🎉 You've seen every place in the app." }) : null,
      nextMode ? el('p', { text: `${nextMode.label} has ${places(nextMode.ready)} ready at this level.` }) : null,
      bumpTo ? el('p', { text: bumpText(bumpTo) }) : null,
      batches ? el('p', { class: 'fine', text: waitText(batches) }) : null,
      el('div', { class: 'actions start' }, buttons));
  }
}

/** "1 place", "12 places" */
function places(n) {
  return `${n} ${n === 1 ? 'place' : 'places'}`;
}

/** "8 places are still locked: clear them in Name it first. 3 are finished in Name it." */
export function otherText({ label, prev }, { locked = 0, done = 0 }) {
  const parts = [];
  if (locked && prev) parts.push(`${places(locked)} ${locked === 1 ? 'is' : 'are'} still locked 🔒: clear ${locked === 1 ? 'it' : 'them'} in ${pathStep(prev).label} first.`);
  if (done) parts.push(`${places(done)} ${done === 1 ? 'is' : 'are'} finished in ${label} and moved on.`);
  return parts.join(' ');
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
