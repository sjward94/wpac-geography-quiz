import { el, replace } from './dom.js';
import { CATEGORIES } from '../data/categories.js';
import { MODES } from '../quiz/QuestionGenerator.js';
import { sessionErrorText } from '../sessions/SessionClient.js';
import { LEVELS as SCALE, MAX_LEVEL } from '../quiz/scoring.js';
import { segmented } from './segmented.js';

export const SESSION_MODES = Object.freeze([
  [MODES.MAP_CLICK, 'Find it on the map'],
  [MODES.MULTIPLE_CHOICE, 'Name the highlighted place'],
  [MODES.TYPE_NAME, 'Type the name'],
]);
/** Same switches as the menu: short labels, full names for screen readers. */
const MODE_OPTIONS = Object.freeze([
  { id: MODES.MULTIPLE_CHOICE, label: 'Name it', ariaLabel: 'Name it: name the highlighted place' },
  { id: MODES.MAP_CLICK, label: 'Find it', ariaLabel: 'Find it on the map' },
  { id: MODES.TYPE_NAME, label: 'Type it', ariaLabel: 'Type it: type the name' },
]);
const LEVEL_OPTIONS = SCALE.map((l) => ({ id: String(l.level), label: String(l.level),
  ariaLabel: `Level ${l.level}, ${l.label}${l.level === MAX_LEVEL ? ' (everything)' : ''}` }));
const COUNTS = [10, 15, 20, 25, 30];
const MINUTES = [5, 10, 15, 20, 30];

/** Leader's form: what to quiz on, then "Start session" gets a join code. */
export class SessionSetupView {
  /**
   * @param {HTMLElement} root
   * @param {{available: Set<string>, defaults: () => {name: string, group: string, level: number, mode?: string},
   *   led: () => {code: string, title: string, createdAt: string}[],
   *   onCreate: (form: object) => Promise<{ok: boolean, error?: string}>, onOpenLed: (code: string) => void,
   *   groups?: () => string[] (groups with sessions to compare), onGroup?: (group: string) => void, onBack: () => void}} deps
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
      field('Your Rank/Rate and last name', el('input', { type: 'text', name: 'leader', maxlength: '30', value: d.name, placeholder: 'e.g. LCDR Smith', autocomplete: 'off', required: true }),
        'Only the app owner sees this.'),
      field('Group', el('input', { type: 'text', name: 'group', maxlength: '30', value: d.group, placeholder: 'e.g. Section 2', autocomplete: 'off', required: true }),
        'People who join get a "Session open" alert for this group next time.'),
      el('fieldset', {}, el('legend', { text: 'Topics' }),
        cats.map((c) => el('label', { class: 'chip' }, el('input', { type: 'checkbox', name: 'category', value: c.id, checked: true }), c.label)),
        el('div', { class: 'quick' },
          el('button', { type: 'button', class: 'ghost small', text: 'All', onClick: () => this.setAll(true) }),
          el('button', { type: 'button', class: 'ghost small', text: 'None', onClick: () => this.setAll(false) }))),
      // Switches like the menu's, starting from the leader's own menu picks (SessionMode defaults).
      choice('Mode', segmented({ name: 'mode', label: 'Mode', options: MODE_OPTIONS,
        current: MODE_OPTIONS.some((m) => m.id === d.mode) ? d.mode : MODES.MAP_CLICK, onChange: () => {} })),
      choice('Level', segmented({ name: 'level', label: 'Level', options: LEVEL_OPTIONS, current: String(d.level), onChange: () => {} })),
      choice('Questions', segmented({ name: 'count', label: 'Questions', options: COUNTS.map((n) => ({ id: String(n), label: String(n) })), current: '15', onChange: () => {} })),
      choice('Time limit (minutes)', segmented({ name: 'minutes', label: 'Time limit in minutes', options: MINUTES.map((n) => ({ id: String(n), label: String(n), ariaLabel: `${n} minutes` })), current: '10', onChange: () => {} })),
      el('label', { class: 'row' }, el('input', { type: 'checkbox', name: 'anonymous', checked: true }),
        el('span', {}, el('strong', { text: 'Anonymous' }), ": don't ask for names. You see group totals and weak areas only. Turn off to see each person's score.")),
      this.error,
      el('div', { class: 'actions' }, this.button));
    const led = this.led();
    const groups = this.groups?.() ?? [];
    replace(this.root,
      el('h2', { text: 'Run a group session' }),
      el('p', { class: 'fine', text: 'Everyone gets the same questions and time limit. You see results live, with the places the group missed most.' }),
      this.form,
      led.length ? el('h3', { class: 'section', text: 'Your recent sessions' }) : null,
      led.length ? el('div', { class: 'link-list' }, led.map((s) => el('button', { type: 'button', class: 'link-row', onClick: () => this.onOpenLed(s.code) },
        el('strong', { text: s.title }), el('span', { text: `${s.code} · ${new Date(s.createdAt).toLocaleString()}` }), el('i', { text: '›', 'aria-hidden': 'true' })))) : null,
      groups.length ? el('h3', { class: 'section', text: 'Group progress' }) : null,
      groups.length ? el('div', { class: 'link-list' }, groups.map((g) => el('button', { type: 'button', class: 'link-row', onClick: () => this.onGroup(g) },
        el('strong', { text: g }), el('span', { text: 'Average and topics from one session to the next' }), el('i', { text: '›', 'aria-hidden': 'true' })))) : null);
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

/** A labelled switch row, like the menu's Mode and Level. */
function choice(label, control) {
  return el('div', { class: 'level' }, el('div', { class: 'level-head' }, el('span', { class: 'setting-label', text: label })), control);
}
