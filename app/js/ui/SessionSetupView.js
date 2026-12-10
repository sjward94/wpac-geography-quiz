import { el, replace } from './dom.js';
import { CATEGORIES } from '../data/categories.js';
import { MODES } from '../quiz/QuestionGenerator.js';
import { sessionErrorText } from '../sessions/SessionClient.js';
import { LEVELS as SCALE, MAX_LEVEL } from '../quiz/scoring.js';

export const SESSION_MODES = Object.freeze([
  [MODES.MAP_CLICK, 'Find it on the map'],
  [MODES.MULTIPLE_CHOICE, 'Name the highlighted place'],
  [MODES.TYPE_NAME, 'Type the name'],
]);
const LEVELS = SCALE.map((l) => [l.level, `${l.level} ${l.label}${l.level === MAX_LEVEL ? ' (everything)' : ''}`]);
const COUNTS = [10, 15, 20, 25, 30];
const MINUTES = [5, 10, 15, 20, 30];

/** Leader's form: what to quiz on, then "Start session" gets a join code. */
export class SessionSetupView {
  /**
   * @param {HTMLElement} root
   * @param {{available: Set<string>, defaults: () => {name: string, group: string, level: number},
   *   led: () => {code: string, title: string, createdAt: string}[],
   *   onCreate: (form: object) => Promise<{ok: boolean, error?: string}>, onOpenLed: (code: string) => void, onBack: () => void}} deps
   */
  constructor(root, deps) {
    Object.assign(this, deps, { root });
  }

  render() {
    const d = this.defaults();
    const cats = CATEGORIES.filter((c) => this.available.has(c.id));
    this.error = el('p', { class: 'error', role: 'alert' });
    this.button = el('button', { type: 'submit', class: 'primary', text: 'Start session' });
    this.form = el('form', { class: 'session-setup', onSubmit: (e) => this.submit(e) },
      field('Session title', el('input', { type: 'text', name: 'title', maxlength: '60', value: 'Geography drill', required: true })),
      field('Your Rank/Rate and last name', el('input', { type: 'text', name: 'leader', maxlength: '30', value: d.name, placeholder: 'e.g. LCDR Ward', autocomplete: 'off', required: true })),
      field('Group', el('input', { type: 'text', name: 'group', maxlength: '30', value: d.group, placeholder: 'e.g. SUBGRU 7', autocomplete: 'off', required: true }),
        'People who join get a "Session open" alert for this group next time.'),
      el('fieldset', {}, el('legend', { text: 'Topics' }),
        cats.map((c) => el('label', { class: 'chip' }, el('input', { type: 'checkbox', name: 'category', value: c.id, checked: true }), c.label)),
        el('div', { class: 'quick' },
          el('button', { type: 'button', class: 'ghost small', text: 'All', onClick: () => this.setAll(true) }),
          el('button', { type: 'button', class: 'ghost small', text: 'None', onClick: () => this.setAll(false) }))),
      el('div', { class: 'inline' },
        el('label', {}, 'Level ', select('level', LEVELS, d.level)),
        el('label', {}, 'Mode ', select('mode', SESSION_MODES, MODES.MAP_CLICK))),
      el('div', { class: 'inline' },
        el('label', {}, 'Questions ', select('count', COUNTS.map((n) => [n, String(n)]), 15)),
        el('label', {}, 'Time limit ', select('minutes', MINUTES.map((n) => [n, `${n} min`]), 10))),
      el('label', { class: 'row' }, el('input', { type: 'checkbox', name: 'anonymous' }),
        el('span', {}, el('strong', { text: 'Anonymous' }), ": don't ask for names. You see group totals and weak areas only.")),
      this.error,
      el('div', { class: 'actions' }, el('button', { type: 'button', class: 'ghost', text: 'Menu', onClick: this.onBack }), this.button));
    const led = this.led();
    replace(this.root,
      el('h2', { text: '📋 Run a group session' }),
      el('p', { class: 'fine', text: 'Everyone gets the same questions and time limit. You see results live, with the places the group missed most.' }),
      this.form,
      led.length ? el('h3', { class: 'section', text: 'Your recent sessions' }) : null,
      led.length ? el('div', { class: 'link-list' }, led.map((s) => el('button', { type: 'button', class: 'link-row', onClick: () => this.onOpenLed(s.code) },
        el('strong', { text: s.title }), el('span', { text: `${s.code} · ${new Date(s.createdAt).toLocaleString()}` }), el('i', { text: '›', 'aria-hidden': 'true' })))) : null);
  }

  setAll(on) {
    this.form.querySelectorAll('input[name=category]').forEach((i) => { i.checked = on; });
  }

  readForm() {
    const f = new FormData(this.form);
    return {
      title: String(f.get('title') ?? '').trim(), leader: String(f.get('leader') ?? '').trim(), group: String(f.get('group') ?? '').trim(),
      categories: f.getAll('category'), level: Number(f.get('level')), mode: f.get('mode'),
      count: Number(f.get('count')), minutes: Number(f.get('minutes')), anonymous: f.get('anonymous') === 'on',
    };
  }

  async submit(event) {
    event.preventDefault();
    const form = this.readForm();
    if (!form.categories.length) { this.error.textContent = 'Pick at least one topic.'; return; }
    this.button.disabled = true;
    this.error.textContent = '';
    const res = await this.onCreate(form);
    if (!res.ok) {
      this.error.textContent = sessionErrorText(res.error);
      this.button.disabled = false;
    }
  }
}

function field(label, input, hint = null) {
  return el('label', { class: 'field' }, el('span', { class: 'setting-label', text: label }), input, hint ? el('span', { class: 'fine', text: hint }) : null);
}

function select(name, options, current) {
  return el('select', { name }, options.map(([v, label]) => el('option', { value: v, selected: v === current, text: label })));
}
