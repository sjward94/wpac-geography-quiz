import { el, replace } from './dom.js';

/** Manage lists: create, rename, delete, see what's in each. */
export class ListsView {
  /**
   * @param {HTMLElement} root
   * @param {{lists: import('../storage/ListsStore.js').ListsStore, repo: object, onBack: Function, confirm?: (msg: string) => boolean}} deps
   */
  constructor(root, { lists, repo, onBack, confirm = (m) => globalThis.confirm?.(m) }) {
    Object.assign(this, { root, lists, repo, onBack, confirm });
  }

  render() {
    const input = el('input', { type: 'text', placeholder: 'New list name', maxlength: 40, 'aria-label': 'New list name' });
    replace(this.root,
      el('h2', { text: 'My lists' }),
      el('p', { class: 'fine', text: 'Save places with ☆ in Study mode or after an answer. Lists stay on this device.' }),
      this.lists.all().length ? this.lists.all().map((l) => this.row(l)) : el('p', { text: 'No lists yet.' }),
      el('div', { class: 'new-list' }, input,
        el('button', { type: 'button', class: 'small', text: '+ New list', onClick: () => { this.lists.create(input.value); this.render(); } })),
      el('div', { class: 'actions' }, el('button', { class: 'ghost', text: 'Menu', onClick: this.onBack })));
  }

  row(list) {
    const names = this.lists.idsIn(list.id, this.repo).map((id) => this.repo.get(id).name);
    const nameInput = el('input', { type: 'text', value: list.name, maxlength: 40, 'aria-label': 'List name' });
    return el('section', { class: 'list-row' },
      el('div', { class: 'inline' }, nameInput,
        el('button', { type: 'button', class: 'small', text: 'Rename', onClick: () => { this.lists.rename(list.id, nameInput.value); this.render(); } }),
        el('button', { type: 'button', class: 'ghost small danger', text: 'Delete', onClick: () => {
          if (this.confirm(`Delete "${list.name}" (${list.ids.length} places)?`)) { this.lists.remove(list.id); this.render(); }
        } })),
      el('p', { class: 'fine', text: names.length ? `${names.length}: ${names.join(', ')}` : 'Empty' }));
  }
}
