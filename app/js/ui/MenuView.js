import { el, replace } from './dom.js';
import { CATEGORIES } from '../data/categories.js';
import { MODES } from '../quiz/QuestionGenerator.js';
import { feedbackLink, FEEDBACK_CONFIG } from '../feedback.js';

export const STUDY = 'study';
import { listCategory } from '../storage/ListsStore.js';

const MODE_OPTIONS = [
  { id: MODES.MAP_CLICK, label: 'Find it on the map' },
  { id: MODES.MULTIPLE_CHOICE, label: 'Name the highlighted place' },
  { id: STUDY, label: 'Study (tap to learn)' },
];
const COUNT_OPTIONS = [10, 20, 0]; // 0 = all
const TIMER_OPTIONS = [0, 2, 5]; // minutes, 0 = off

/** Start screen: pick categories, mode, round length and timer. */
export class MenuView {
  /**
   * @param {HTMLElement} root
   * @param {{available: Set<string>, bestFor: Function, onStart: Function, onShare?: Function, onWhatsNew?: Function, versionText?: string}} deps
   */
  constructor(root, { available, bestFor, onStart, onShare, onWhatsNew, versionText = '', lists = null, onManageLists }) {
    Object.assign(this, { root, available, bestFor, onStart, onShare, onWhatsNew, versionText, lists, onManageLists });
  }

  render(prev = {}) {
    const cats = CATEGORIES.filter((c) => this.available.has(c.id));
    const chosen = new Set(prev.categories ?? cats.map((c) => c.id));
    const myLists = this.lists?.all() ?? [];
    this.bestLine = el('p', { class: 'best' });
    this.form = el('form', { onSubmit: (e) => this.submit(e), onChange: () => this.updateBest() },
      el('fieldset', {}, el('legend', { text: 'Categories' }),
        cats.map((c) => el('label', { class: 'chip' },
          el('input', { type: 'checkbox', name: 'category', value: c.id, checked: chosen.has(c.id) }),
          c.color ? el('i', { class: 'dot', style: { background: c.color } }) : null, c.label)),
        myLists.map((l) => el('label', { class: 'chip mine' },
          el('input', { type: 'checkbox', name: 'category', value: listCategory(l.id), checked: chosen.has(listCategory(l.id)) && l.ids.length > 0, disabled: !l.ids.length }),
          `★ ${l.name} (${l.ids.length})`)),
        el('div', { class: 'quick' },
          el('button', { type: 'button', class: 'ghost small', text: 'All', onClick: () => this.setCategories(() => true) }),
          el('button', { type: 'button', class: 'ghost small', text: 'Bases only', onClick: () => this.setCategories((id) => id.startsWith('base_')) }),
          el('button', { type: 'button', class: 'ghost small', text: 'None', onClick: () => this.setCategories(() => false) }),
          this.lists ? el('button', { type: 'button', class: 'ghost small', text: '★ My lists…', onClick: () => this.onManageLists?.() }) : null),
        this.lists && !myLists.length ? el('p', { class: 'fine', text: 'Tip: tap ☆ in Study mode or after an answer to save places to your own lists.' }) : null),
      el('fieldset', {}, el('legend', { text: 'Mode' }),
        MODE_OPTIONS.map((m) => el('label', { class: 'row' },
          el('input', { type: 'radio', name: 'mode', value: m.id, checked: (prev.mode ?? MODES.MAP_CLICK) === m.id }), m.label))),
      el('div', { class: 'inline' },
        el('label', {}, 'Questions ', select('count', COUNT_OPTIONS, prev.count ?? 10, (n) => (n ? String(n) : 'All'))),
        el('label', {}, 'Timer ', select('timer', TIMER_OPTIONS, prev.timerMin ?? 0, (n) => (n ? `${n} min` : 'Off')))),
      this.bestLine,
      el('p', { class: 'error', role: 'alert' }),
      el('button', { type: 'submit', class: 'primary', text: 'Start' }));
    replace(this.root, el('h1', { text: 'Western Pacific Geography' }), this.form,
      el('div', { class: 'actions start' },
        this.onShare ? el('button', { class: 'ghost', text: 'Share & install', onClick: this.onShare }) : null),
      el('p', { class: 'fine' }, 'Unclassified. Built from public sources only. ',
        feedbackLink('Send feedback', { type: FEEDBACK_CONFIG.types.other })),
      this.versionText
        ? el('p', { class: 'fine version' }, this.versionText, ' · ',
          el('a', { href: '#', class: 'feedback-link', text: "What's new", onClick: (e) => { e.preventDefault(); this.onWhatsNew?.(); } }))
        : null);
    this.updateBest();
  }

  showError(text) {
    this.form.querySelector('.error').textContent = text;
  }

  setCategories(predicate) {
    this.form.querySelectorAll('input[name=category]').forEach((i) => { i.checked = !i.disabled && predicate(i.value); });
    this.updateBest();
  }

  readConfig() {
    const data = new FormData(this.form);
    return {
      categories: data.getAll('category'),
      mode: data.get('mode'),
      count: Number(data.get('count')),
      timerMin: Number(data.get('timer')),
    };
  }

  updateBest() {
    const { mode, categories } = this.readConfig();
    const best = mode !== STUDY && categories.length ? this.bestFor(mode, categories) : null;
    this.bestLine.textContent = best ? `Best on this device: ${best.score}/${best.total}` : '';
  }

  submit(event) {
    event.preventDefault();
    const cfg = this.readConfig();
    if (!cfg.categories.length) {
      this.showError('Pick at least one category.');
      return;
    }
    this.onStart(cfg);
  }
}

function select(name, values, current, label) {
  return el('select', { name }, values.map((v) => el('option', { value: v, selected: v === current, text: label(v) })));
}
