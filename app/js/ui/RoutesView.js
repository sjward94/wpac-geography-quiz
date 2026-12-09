import { el, replace } from './dom.js';

/** Picks a transit route; shows each route's best on this device. */
export class RoutesView {
  /** @param {HTMLElement} root @param {{routes: object[], store: object, onPick: (route: object) => void, onBack: () => void}} deps */
  constructor(root, { routes, store, onPick, onBack }) {
    Object.assign(this, { root, routes, store, onPick, onBack });
  }

  render() {
    replace(this.root,
      el('h2', { text: 'Transit challenge' }),
      el('p', { class: 'fine', text: 'Name the waters and chokepoints in order, as a ship would pass them. Tap each one on the map.' }),
      el('div', { class: 'routes' }, this.routes.map((r) => {
        const best = this.store.get(r.id);
        const status = best ? `${best.score >= best.total ? '✓ ' : ''}Best ${best.score}/${best.total}` : `${r.steps.length} steps`;
        return el('button', { type: 'button', class: `preset route${best && best.score >= best.total ? ' cleared' : ''}`, onClick: () => this.onPick(r) },
          el('strong', { text: r.name }), el('span', { text: status }));
      })),
      el('div', { class: 'actions' }, el('button', { class: 'ghost', text: 'Menu', onClick: this.onBack })));
  }
}
