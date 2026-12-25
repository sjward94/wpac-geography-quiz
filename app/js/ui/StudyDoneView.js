import { el, replace } from './dom.js';

/**
 * The end of a Smart review in Study (Start here, or Continue in Study): says the places are
 * studied and offers the next step on the learning path, Cards, in one tap.
 */
export class StudyDoneView {
  /** @param {HTMLElement} root @param {{onCards: () => void}} handlers */
  constructor(root, { onCards }) {
    Object.assign(this, { root, onCards });
  }

  /** @param {{count: number}} opts how many places were just studied */
  render({ count }) {
    replace(this.root,
      el('h2', { text: `${count} ${count === 1 ? 'place' : 'places'} studied` }),
      el('p', { text: `Nice work. Next, test yourself on Cards: you see a place on the map, say its name, then flip the card to check.` }),
      el('p', { class: 'fine', text: 'Each place then moves on to Name it, Find it and Type it over the coming days.' }),
      el('div', { class: 'actions' }, el('button', { class: 'primary', text: 'Try them on Cards', onClick: () => this.onCards() })));
  }
}
