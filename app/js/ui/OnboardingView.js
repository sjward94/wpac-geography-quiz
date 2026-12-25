import { MAP_ATTR } from './MapScreen.js';
import { NO_HOME_ATTR } from './HomeButton.js';
import { el, replace } from './dom.js';

/** Three short cards on first launch (and from Settings & help → How to use). The last one starts the learning path with 5 easy places in Study. */
export const TIPS = Object.freeze([
  { title: 'Welcome aboard', text: 'Learn the straits, seas, islands, ports and bases of the Western Pacific. Everything here is unclassified and from public sources.' },
  { title: 'How to answer', text: 'Tap near a shape on the map and it snaps to the closest one. Hold your finger down for a magnifier, and pinch to zoom. Stuck? Tap Hint, or Give up to see the answer.' },
  { title: 'Your first round', text: 'Every place follows a path: Study it, check it on Cards, pick its name, then find it on the map and type it. Start by studying 5 easy places and tapping Got it! on each.' },
]);

/** Shown first in an iPhone browser: the home screen app keeps its own progress, so install before starting. */
export const IOS_INSTALL_TIP = Object.freeze({
  title: 'First, add it to your home screen',
  text: 'On iPhone, tap the Share button, then "Add to Home Screen", and start from the new icon. Progress you make in the browser doesn\'t carry over on its own, and Safari can clear it if you stay away.',
});

export class OnboardingView {
  /**
   * @param {HTMLElement} root
   * @param {{onDone: () => void, onStartHere?: () => void, installer?: import('../pwa/InstallPrompt.js').InstallPrompt|null}} deps
   */
  constructor(root, { onDone, onStartHere = null, installer = null }) {
    Object.assign(this, { root, onDone, onStartHere, installer });
  }

  get tips() {
    return this.installer?.isIos() && !this.installer.installed() ? [IOS_INSTALL_TIP, ...TIPS] : TIPS;
  }

  render(index = 0) {
    const { tips } = this;
    const tip = tips[index];
    const last = index === tips.length - 1;
    replace(this.root,
      el('div', { class: 'tip', role: 'group', [NO_HOME_ATTR]: true, [MAP_ATTR]: true, 'aria-label': `Step ${index + 1} of ${tips.length}` },
        el('div', { class: 'tip-dots', 'aria-hidden': 'true' }, tips.map((_, i) => el('i', { class: i === index ? 'on' : null }))),
        el('h2', { text: tip.title }),
        el('p', { text: tip.text })),
      last && this.onStartHere ? el('button', { class: 'primary wide', text: '▶ Start here', onClick: () => this.onStartHere() }) : null,
      el('div', { class: 'actions' },
        index > 0 ? el('button', { class: 'ghost', text: 'Back', onClick: () => this.render(index - 1) })
          : el('button', { class: 'ghost', text: 'Skip', onClick: this.onDone }),
        last
          ? el('button', { class: this.onStartHere ? 'ghost' : 'primary', text: this.onStartHere ? 'Go to menu' : 'Done', onClick: this.onDone })
          : el('button', { class: 'primary', text: tip === IOS_INSTALL_TIP ? 'Continue here' : 'Next', onClick: () => this.render(index + 1) })));
  }
}
