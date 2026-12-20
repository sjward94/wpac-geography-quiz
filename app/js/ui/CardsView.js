import { MAP_ATTR } from './MapScreen.js';
import { el, replace } from './dom.js';
import { placeDetails } from './placeDetails.js';
import { pathPips } from './pathPips.js';

/**
 * Flashcards: the front is the place highlighted on the map; flip for its name and
 * facts, then tap Got it! or Again. "Again" cards come back at the end of the deck.
 */
export class CardsView {
  /**
   * @param {HTMLElement} root
   * @param {{onFlip: () => void, onGrade: (knew: boolean) => void, onQuit: () => void}} handlers
   */
  constructor(root, handlers) {
    this.root = root;
    this.handlers = handlers;
  }

  /** @param {{position: string}} opts e.g. "3 of 10" */
  front({ position }) {
    replace(this.root,
      el('div', { class: 'status', [MAP_ATTR]: true }, el('span', { text: `Card ${position}` })),
      el('div', { class: 'card front', role: 'button', tabindex: '0', onClick: () => this.handlers.onFlip(),
        onKeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.handlers.onFlip(); } } },
      el('h2', { text: 'What is the highlighted place?' }),
      el('p', { class: 'fine', text: 'Say it to yourself, then tap to flip.' })),
      el('div', { class: 'actions' },
        el('button', { class: 'ghost', text: 'Quit', onClick: () => this.handlers.onQuit() }),
        el('button', { class: 'primary', text: 'Flip', onClick: () => this.handlers.onFlip() })));
  }

  /** @param {{position: string, loc: object, path?: {p: object|null, now: number}|null}} opts */
  back({ position, loc, path = null }) {
    replace(this.root,
      el('div', { class: 'status', [MAP_ATTR]: true }, el('span', { text: `Card ${position}` })),
      el('div', { class: 'card back' }, el('h2', { text: loc.displayName }), ...placeDetails(loc, { icao: false, open: true })),
      path ? pathPips(path.p, { current: 'cards', now: path.now }) : null,
      el('p', { class: 'fine', text: 'Did you know it? Got it! opens it in Name it.' }),
      el('div', { class: 'actions' },
        el('button', { class: 'ghost', text: 'Quit', onClick: () => this.handlers.onQuit() }),
        el('button', { class: 'bad-btn', text: '↺ Again', onClick: () => this.handlers.onGrade(false) }),
        el('button', { class: 'primary', text: '✓ Got it!', onClick: () => this.handlers.onGrade(true) })));
  }
}
