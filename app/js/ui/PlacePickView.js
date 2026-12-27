import { el, replace } from './dom.js';
import { CATEGORIES } from '../data/categories.js';
import { LEVELS } from '../quiz/scoring.js';
import { searchPlaces } from '../quiz/placeSearch.js';
import { listCategory, isListCategory, listIdOf } from '../storage/ListsStore.js';
import { MAX_QUESTIONS, QUESTION_TYPES, placeInfo } from '../sessions/quizPlan.js';
import { segmented } from './segmented.js';

/**
 * Choose places by topic, list, level or name: tick several to add them to a quiz, or tap one to
 * replace a question. Places already in the quiz are shown but can't be picked twice.
 */
export class PlacePickView {
  /**
   * @param {HTMLElement} root
   * @param {{repo: object, lists?: import('../storage/ListsStore.js').ListsStore|null,
   *   onAdd: (ids: string[], mode: string) => void, onReplace: (id: string) => void, onBack: () => void}} deps
   */
  constructor(root, deps) {
    Object.assign(this, deps, { root });
    this.mode = QUESTION_TYPES[0].id;
  }

  /** @param {{used: Set<string>, replacing?: object|null}} opts `replacing`: the place being replaced; null adds */
  render({ used, replacing = null }) {
    this.used = used;
    this.replacing = replacing;
    this.picked = new Set();
    const lists = (this.lists?.all() ?? []).filter((l) => l.ids.length);
    this.from = el('select', { name: 'pick-from', 'aria-label': 'Topic or list', onChange: () => this.paint() },
      el('option', { value: '', text: 'All topics' }),
      lists.length ? el('optgroup', { label: 'My lists' }, lists.map((l) => el('option', { value: listCategory(l.id), text: l.name }))) : null,
      el('optgroup', { label: 'Topics' }, CATEGORIES.filter((c) => this.repo.availableCategories().has(c.id)).map((c) => el('option', { value: c.id, text: c.label, selected: c.id === replacing?.category }))));
    this.level = el('select', { name: 'pick-level', 'aria-label': 'Level', onChange: () => this.paint() },
      el('option', { value: '', text: 'All levels' }), LEVELS.map((l) => el('option', { value: String(l.level), text: `${l.level} ${l.label}` })));
    this.search = el('input', { type: 'search', name: 'pick-search', placeholder: 'Search by name or ICAO code', 'aria-label': 'Search places', autocomplete: 'off', onInput: () => this.paint() });
    this.list = el('ul', { class: 'reset-list' });
    this.count = el('p', { class: 'fine', 'aria-live': 'polite' });
    this.addButton = el('button', { type: 'button', class: 'primary', onClick: () => this.onAdd([...this.picked], this.mode) });
    replace(this.root,
      el('h2', { text: replacing ? `Replace ${replacing.name}` : 'Add questions' }),
      replacing ? el('p', { class: 'fine', text: 'Tap the place to ask about instead.' })
        : segmented({ name: 'pick-type', label: 'Question type', options: QUESTION_TYPES.map((t) => ({ id: t.id, label: t.label })), current: this.mode, onChange: (id) => { this.mode = id; } }),
      el('div', { class: 'pick-filters' }, this.from, this.level),
      el('div', { class: 'place-search' }, this.search),
      this.count,
      this.list,
      el('div', { class: 'actions round-bar' },
        el('button', { type: 'button', class: 'ghost', text: 'Back', onClick: () => this.onBack() }),
        replacing ? null : this.addButton));
    this.paint();
    this.updateButton();
  }

  /** Places matching the topic or list, level and search text. */
  matches() {
    const from = this.from.value;
    const level = Number(this.level.value);
    const listed = isListCategory(from) ? new Set(this.lists.idsIn(listIdOf(from), this.repo)) : null;
    const places = this.repo.locations.filter((l) => (!level || l.difficulty === level) && (listed ? listed.has(l.id) : !from || l.category === from));
    const text = this.search.value.trim();
    return text.length > 1 ? searchPlaces(places, text, places.length).map((h) => h.loc) : [...places].sort((a, b) => a.name.localeCompare(b.name));
  }

  paint() {
    const found = this.matches();
    this.count.textContent = found.length ? `${found.length} place${found.length === 1 ? '' : 's'}` : 'No places match. Try another topic, level or spelling.';
    replace(this.list, found.map((l) => el('li', {}, this.replacing ? this.replaceRow(l) : this.tickRow(l))));
  }

  label(l) {
    return el('span', { class: 'quiz-q-place' }, el('strong', { text: l.displayName }),
      el('span', { class: 'fine', text: `${placeInfo(l)}${this.used.has(l.id) ? ' · in the quiz' : ''}` }));
  }

  replaceRow(l) {
    return el('button', { type: 'button', class: 'ghost pick-row', disabled: this.used.has(l.id), 'data-id': l.id, onClick: () => this.onReplace(l.id) }, this.label(l));
  }

  tickRow(l) {
    const used = this.used.has(l.id);
    return el('label', { class: 'row' },
      el('input', { type: 'checkbox', value: l.id, disabled: used, checked: used || this.picked.has(l.id), onChange: (e) => this.tick(e.target) }), this.label(l));
  }

  tick(box) {
    if (box.checked && this.used.size + this.picked.size >= MAX_QUESTIONS) {
      box.checked = false;
      this.count.textContent = `A quiz holds at most ${MAX_QUESTIONS} questions.`;
      return;
    }
    if (box.checked) this.picked.add(box.value); else this.picked.delete(box.value);
    this.updateButton();
  }

  updateButton() {
    const n = this.picked.size;
    this.addButton.textContent = n ? `Add ${n} question${n === 1 ? '' : 's'}` : 'Add questions';
    this.addButton.disabled = !n;
  }
}
