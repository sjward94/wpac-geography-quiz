import { el } from './dom.js';

/** "☆ Add to My list" / "★ In My list" toggle for one place. */
export function starButton(myList, loc) {
  const btn = el('button', { type: 'button', class: 'ghost small star', 'aria-pressed': String(myList.has(loc.id)) });
  const paint = () => {
    const on = myList.has(loc.id);
    btn.textContent = on ? '★ In My list' : '☆ Add to My list';
    btn.setAttribute('aria-pressed', String(on));
    btn.classList.toggle('on', on);
  };
  btn.addEventListener('click', () => { myList.toggle(loc.id); paint(); });
  paint();
  return btn;
}
