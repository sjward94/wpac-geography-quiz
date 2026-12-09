import { el, replace } from './dom.js';
import { CATEGORIES } from '../data/categories.js';
import { feedbackLink, FEEDBACK_CONFIG } from '../feedback.js';
import { starButton } from './StarButton.js';

const LABELS = new Map(CATEGORIES.map((c) => [c.id, c.label]));

/** Study panel: shows details for whatever shape was tapped. */
export class StudyView {
  /** @param {HTMLElement} root @param {{onBack: Function, onPrev?: Function, onNext?: Function}} handlers */
  constructor(root, { onBack, onPrev, onNext, myList = null }) {
    Object.assign(this, { root, onBack, onPrev, onNext, myList });
  }

  render() {
    this.info = el('div', { class: 'info', 'aria-live': 'polite' }, el('p', { text: 'Tap any outline or dot on the map, or use the arrows.' }));
    this.position = el('span', { class: 'position' });
    replace(this.root,
      el('div', { class: 'study-nav' },
        el('button', { 'aria-label': 'Previous', text: '◀ Prev', onClick: () => this.onPrev?.() }),
        this.position,
        el('button', { class: 'primary', 'aria-label': 'Next', text: 'Next ▶', onClick: () => this.onNext?.() })),
      this.info,
      el('div', { class: 'actions' }, el('button', { class: 'ghost', text: 'Menu', onClick: this.onBack })));
  }

  /** "3 of 52" */
  setPosition(index, total) {
    this.position.textContent = index >= 0 ? `${index + 1} of ${total}` : `${total} items`;
  }

  /**
   * @param {import('../data/Location.js').Location} loc
   * @param {{alsoHere?: object[], onPick?: (id: string) => void}} [opts] other shapes under the same tap
   */
  show(loc, { alsoHere = [], onPick } = {}) {
    replace(this.info,
      el('h3', { text: loc.name }),
      el('p', { class: 'tag', text: LABELS.get(loc.category) ?? loc.category }),
      this.myList ? starButton(this.myList, loc) : null,
      loc.aliases.length ? el('p', { text: `Also: ${loc.aliases.join(', ')}` }) : null,
      loc.icao ? el('p', { text: `ICAO: ${loc.icao}` }) : null,
      loc.fact ? el('p', { text: loc.fact }) : null,
      el('p', { class: 'fine' }, feedbackLink('Report a problem with this item', {
        type: FEEDBACK_CONFIG.types.wrongAnswer, item: `${loc.name} [${loc.id}]`,
      })),
      alsoHere.length ? el('div', { class: 'also' }, el('p', { class: 'tag', text: 'Also here:' }),
        alsoHere.map((o) => el('button', { class: 'ghost small', text: o.name, onClick: () => onPick?.(o.id) }))) : null);
  }
}
