import { el, replace } from './dom.js';

/** Lists release notes, newest first. */
export class WhatsNewView {
  constructor(root, { onBack }) {
    this.root = root;
    this.onBack = onBack;
  }

  /** @param {{version: string, date: string, notes: string[]}[]} entries */
  render(entries, title = "What's new") {
    replace(this.root,
      el('h2', { text: title }),
      entries.map((e) => el('section', {},
        el('h3', { text: `v${e.version} · ${e.date}` }),
        el('ul', {}, e.notes.map((n) => el('li', { text: n }))))),
      el('div', { class: 'actions' }, el('button', { class: 'primary', text: 'OK', onClick: this.onBack })));
  }
}
