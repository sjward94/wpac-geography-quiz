import { el } from './dom.js';

/**
 * Inline picker: one checkbox per list plus "New list". Used by the ☆ button and by
 * "Add missed to a list". No browser dialogs, so it works the same on every phone.
 *
 * @param {import('../storage/ListsStore.js').ListsStore} lists
 * @param {{isChecked: (listId: string) => boolean, onToggle: (listId: string, checked: boolean) => void, onChange?: () => void}} opts
 */
export function listPicker(lists, { isChecked, onToggle, onChange = () => {} }) {
  const box = el('div', { class: 'list-picker', role: 'group', 'aria-label': 'Lists' });
  const paint = () => {
    const input = el('input', { type: 'text', placeholder: 'New list name', maxlength: 40, 'aria-label': 'New list name' });
    const create = () => {
      const list = lists.create(input.value);
      onToggle(list.id, true);
      onChange();
      paint();
    };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); create(); } });
    box.replaceChildren(
      ...lists.all().map((l) => el('label', { class: 'row' },
        el('input', { type: 'checkbox', checked: isChecked(l.id), onChange: (e) => { onToggle(l.id, e.target.checked); onChange(); } }),
        `${l.name} (${l.ids.length})`)),
      el('div', { class: 'new-list' }, input, el('button', { type: 'button', class: 'small', text: '+ New list', onClick: create })));
  };
  paint();
  return box;
}

/** "☆ Save" button for one place; opens the picker underneath. */
export function starButton(lists, loc) {
  const wrap = el('span', { class: 'star-wrap' });
  const btn = el('button', { type: 'button', class: 'ghost small star' });
  const paintBtn = () => {
    const n = lists.listsWith(loc.id).length;
    btn.textContent = n ? `★ In ${n} list${n === 1 ? '' : 's'}` : '☆ Save to a list';
    btn.classList.toggle('on', n > 0);
  };
  let picker = null;
  btn.addEventListener('click', () => {
    if (picker) { picker.remove(); picker = null; return; }
    picker = listPicker(lists, {
      isChecked: (id) => lists.has(id, loc.id),
      onToggle: (id, checked) => { if (lists.has(id, loc.id) !== checked) lists.toggle(id, loc.id); },
      onChange: paintBtn,
    });
    wrap.after(picker);
  });
  paintBtn();
  wrap.append(btn);
  return wrap;
}
