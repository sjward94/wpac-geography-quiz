import { el, replace } from './dom.js';
import { CATEGORIES } from '../data/categories.js';
import { feedbackLink, FEEDBACK_CONFIG } from '../feedback.js';

const LABELS = new Map(CATEGORIES.map((c) => [c.id, c.label]));

/** Study panel: shows details for whatever shape was tapped. */
export class StudyView {
  constructor(root, { onBack }) {
    this.root = root;
    this.onBack = onBack;
  }

  render() {
    this.info = el('div', { class: 'info', 'aria-live': 'polite' }, el('p', { text: 'Tap any outline or dot on the map.' }));
    replace(this.root, el('h2', { text: 'Study' }), this.info,
      el('div', { class: 'actions' }, el('button', { class: 'ghost', text: 'Menu', onClick: this.onBack })));
  }

  /**
   * @param {import('../data/Location.js').Location} loc
   * @param {{alsoHere?: object[], onPick?: (id: string) => void}} [opts] other shapes under the same tap
   */
  show(loc, { alsoHere = [], onPick } = {}) {
    replace(this.info,
      el('h3', { text: loc.name }),
      el('p', { class: 'tag', text: LABELS.get(loc.category) ?? loc.category }),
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
