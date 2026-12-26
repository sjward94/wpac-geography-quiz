import { MAP_ATTR } from './MapScreen.js';
import { el, replace } from './dom.js';
import { placeDetails } from './placeDetails.js';
import { feedbackLink, FEEDBACK_CONFIG } from '../feedback.js';
import { starButton } from './ListPicker.js';
import { CATEGORIES } from '../data/categories.js';
import { pathPips } from './pathPips.js';

const CATEGORY_LABEL = new Map(CATEGORIES.map((c) => [c.id, c.label]));

/** Study panel: shows details for whatever shape was tapped. */
export class StudyView {
  /**
   * @param {HTMLElement} root
   * @param {{onBack: Function, onPrev?: Function, onNext?: Function, lists?: object,
   *   onSearch?: (text: string) => {loc: object, via: string|null}[], onFind?: (id: string) => void}} handlers
   */
  constructor(root, { onBack, onPrev, onNext, lists = null, onSearch = null, onFind = null, onGotIt = null, pathOf = null }) {
    Object.assign(this, { root, onBack, onPrev, onNext, lists, onSearch, onFind, onGotIt, pathOf });
  }

  /** @param {{search?: boolean}} [opts] search: false hides the Find a place box (Start here) */
  render({ search = true } = {}) {
    this.info = el('div', { class: 'info', 'aria-live': 'polite' }, el('p', { text: 'Search for a place, tap any outline or dot on the map, or use the arrows.' }));
    this.position = el('span', { class: 'position' });
    replace(this.root,
      this.onSearch && search ? this.searchBox() : null,
      el('div', { class: 'study-nav', [MAP_ATTR]: true },
        el('button', { text: '◀ Prev', onClick: () => this.onPrev?.() }),
        this.position,
        el('button', { class: 'primary', text: 'Next ▶', onClick: () => this.onNext?.() })),
      this.info);
  }

  /** Search by name, other name or ICAO code; offers a pre-filled request when nothing matches. */
  searchBox() {
    this.results = el('div', { class: 'search-results', 'aria-live': 'polite' });
    this.searchInput = el('input', {
      type: 'search', name: 'place-search', placeholder: 'Find a place', 'aria-label': 'Find a place',
      autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'search',
      onInput: () => this.showResults(this.searchInput.value),
    });
    const form = el('form', { class: 'place-search', role: 'search', onSubmit: (e) => {
      e.preventDefault();
      this.results.querySelector('button')?.click(); // Enter opens the best match
    } }, this.searchInput);
    return el('div', {}, form, this.results);
  }

  showResults(text) {
    const query = text.trim();
    if (query.length < 2) { replace(this.results); return; }
    const hits = this.onSearch(query);
    if (!hits.length) {
      replace(this.results, el('p', { class: 'not-found' }, `No place called "${query}" in the app yet. `,
        feedbackLink('Request it be added ›', {
          type: FEEDBACK_CONFIG.types.feature, item: query, details: `Please add "${query}" to the quiz.`,
        })));
      return;
    }
    replace(this.results, el('ul', { class: 'hits' }, hits.map(({ loc, via }) => el('li', {},
      el('button', { type: 'button', class: 'hit', onClick: () => this.pick(loc.id) },
        el('strong', { text: loc.name }),
        el('span', { text: [via ? `aka ${via}` : null, CATEGORY_LABEL.get(loc.category)].filter(Boolean).join(' · ') }))))));
  }

  pick(id) {
    this.searchInput.value = '';
    replace(this.results);
    this.searchInput.blur();
    this.onFind?.(id);
  }

  /** "3 of 52" */
  setPosition(index, total) {
    this.position.textContent = index >= 0 ? `${index + 1} of ${total}` : `${total} items`;
  }

  /** "Got it!" (clears Study and opens Cards) or "✓ Studied", with the place's path. */
  learnBlock(loc, studied) {
    if (studied == null || !this.onGotIt) return null;
    const path = this.pathOf?.(loc.id);
    return el('div', { class: 'learn' },
      studied
        ? el('p', { class: 'ok studied', text: '✓ Studied' })
        : el('button', { type: 'button', class: 'primary got-it', text: '✓ Got it!', onClick: () => this.onGotIt(loc.id) }),
      path ? pathPips(path.p, { current: 'study', now: path.now }) : null);
  }

  /**
   * @param {import('../data/Location.js').Location} loc
   * @param {{alsoHere?: object[], onPick?: (id: string) => void, studied?: boolean|null}} [opts] other shapes
   *   under the same tap; `studied`: whether "Got it!" was already tapped (null: no progress kept)
   */
  show(loc, { alsoHere = [], onPick, studied = null } = {}) {
    replace(this.info,
      el('h2', { class: 'place-name', text: loc.name }),
      this.lists ? starButton(this.lists, loc) : null,
      ...placeDetails(loc, { open: true }),
      this.learnBlock(loc, studied),
      el('p', { class: 'fine' }, feedbackLink('Report a problem with this item', {
        type: FEEDBACK_CONFIG.types.wrongAnswer, item: `${loc.name} [${loc.id}]`,
      })),
      alsoHere.length ? el('div', { class: 'also' }, el('p', { class: 'tag', text: 'Also here:' }),
        alsoHere.map((o) => el('button', { class: 'ghost small', text: o.name, onClick: () => onPick?.(o.id) }))) : null);
  }
}
