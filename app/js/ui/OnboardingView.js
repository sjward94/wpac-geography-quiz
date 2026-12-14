import { NO_HOME_ATTR } from './HomeButton.js';
import { el, replace } from './dom.js';

/** Three short cards on first launch (and from Settings & help → How to use). The last one starts the learning path with 5 easy places in Study. */
export const TIPS = Object.freeze([
  { icon: '🌏', title: 'Welcome aboard', text: 'Learn the straits, seas, islands, ports and bases of the Western Pacific. Everything here is unclassified and from public sources.' },
  { icon: '👆', title: 'How to answer', text: 'Tap near a shape on the map and it snaps to the closest one. Hold your finger down for a magnifier, and pinch to zoom. Stuck? Tap Hint, or I give up to see the answer.' },
  { icon: '🚀', title: 'Your first round', text: 'Every place follows a path: Study it, check it on Cards, pick its name, then find it on the map and type it. Start by studying 5 easy places and tapping Got it! on each.' },
]);

export class OnboardingView {
  /** @param {HTMLElement} root @param {{onDone: () => void, onStartHere?: () => void}} handlers */
  constructor(root, { onDone, onStartHere = null }) {
    Object.assign(this, { root, onDone, onStartHere });
  }

  render(index = 0) {
    const tip = TIPS[index];
    const last = index === TIPS.length - 1;
    replace(this.root,
      el('div', { class: 'tip', role: 'group', [NO_HOME_ATTR]: true, 'aria-label': `Step ${index + 1} of ${TIPS.length}` },
        el('div', { class: 'tip-dots', 'aria-hidden': 'true' }, TIPS.map((_, i) => el('i', { class: i === index ? 'on' : null }))),
        el('div', { class: 'tip-icon', text: tip.icon, 'aria-hidden': 'true' }),
        el('h2', { text: tip.title }),
        el('p', { text: tip.text })),
      last && this.onStartHere ? el('button', { class: 'primary wide', text: '▶ Start here', onClick: () => this.onStartHere() }) : null,
      el('div', { class: 'actions' },
        index > 0 ? el('button', { class: 'ghost', text: 'Back', onClick: () => this.render(index - 1) })
          : el('button', { class: 'ghost', text: 'Skip', onClick: this.onDone }),
        last
          ? el('button', { class: this.onStartHere ? 'ghost' : 'primary', text: this.onStartHere ? 'Go to menu' : 'Done', onClick: this.onDone })
          : el('button', { class: 'primary', text: 'Next', onClick: () => this.render(index + 1) })));
  }
}
