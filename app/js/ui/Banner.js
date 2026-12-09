import { el } from './dom.js';

/** A bar pinned to the top of the screen, e.g. "New version available". */
export class Banner {
  constructor(parent = document.body) {
    this.parent = parent;
    this.node = null;
  }

  show(text, { actionText, onAction } = {}) {
    this.hide();
    this.node = el('div', { class: 'banner', role: 'status' }, el('span', { text }),
      actionText ? el('button', { class: 'primary', text: actionText, onClick: onAction }) : null,
      el('button', { class: 'ghost', 'aria-label': 'Dismiss', text: '✕', onClick: () => this.hide() }));
    this.parent.prepend(this.node);
  }

  hide() {
    this.node?.remove();
    this.node = null;
  }
}
