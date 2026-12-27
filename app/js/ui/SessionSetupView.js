import { el, replace } from './dom.js';
import { CATEGORIES } from '../data/categories.js';
import { sessionErrorText } from '../sessions/SessionClient.js';
import { LEVELS } from '../quiz/scoring.js';
import { MAX_QUESTIONS, QUESTION_TYPES, countProblem, totalCount, typeSummary } from '../sessions/quizPlan.js';
import { segmented } from './segmented.js';
import { stepper, readCount } from './stepper.js';

const DEFAULT_TITLE = 'Geography drill';
const DEFAULT_COUNT = 15;
const MINUTES = [5, 10, 15, 20, 30];

/**
 * Leader's form: where the questions come from and how many of each type, or a quiz already put
 * together; then "Start session" gets a join code. What was typed is kept while the leader looks
 * at the questions, until `reset`.
 */
export class SessionSetupView {
  /**
   * @param {HTMLElement} root
   * @param {{available: Set<string>, defaults: () => {name: string, group: string, level: number, mode?: string},
   *   lists?: () => {id: string, name: string, ids: string[]}[],
   *   quiz?: () => {name: string, questions: object[]}|null (the quiz to run, instead of dealing one),
   *   fits?: (source: {categories: string[], lists: string[], levels: number[]}) => number (places the source has),
   *   onQuestions?: (source: object, counts: object) => void (see and edit the questions), onSavedQuizzes?: () => void,
   *   onDropQuiz?: () => void, led: () => {code: string, title: string, createdAt: string}[],
   *   onCreate: (form: object) => Promise<{ok: boolean, error?: string}>, onOpenLed: (code: string) => void,
   *   groups?: () => string[] (groups with sessions to compare), onGroup?: (group: string) => void}} deps
   */
  constructor(root, { lists = () => [], quiz = () => null, fits = () => Infinity, ...deps }) {
    Object.assign(this, deps, { root, lists, quiz, fits });
    this.values = null;
  }

  /** Forgets what was typed, for the next session. */
  reset() { this.values = null; }

  startValues() {
    const d = this.defaults();
    const mode = QUESTION_TYPES.some((t) => t.id === d.mode) ? d.mode : QUESTION_TYPES[1].id; // Study and Cards aren't quizzes
    return {
      title: DEFAULT_TITLE, leader: d.name, group: d.group, minutes: 10, anonymous: true,
      source: { categories: [...this.available], lists: [], levels: LEVELS.map((l) => l.level).filter((l) => l <= d.level) },
      counts: { [mode]: DEFAULT_COUNT },
    };
  }

  render() {
    this.values ??= this.startValues();
    const v = this.values;
    const quiz = this.quiz();
    if (quiz?.name && v.title === DEFAULT_TITLE) v.title = quiz.name;
    this.error = el('p', { class: 'error', role: 'alert' });
    this.button = el('button', { type: 'submit', class: 'primary', text: 'Start session' });
    this.form = el('form', { class: 'session-setup', onSubmit: (e) => this.submit(e), onChange: () => this.remember() },
      field('Session title', el('input', { type: 'text', name: 'title', maxlength: '60', value: v.title, required: true })),
      field('Your Rank/Rate and last name', el('input', { type: 'text', name: 'leader', maxlength: '30', value: v.leader, placeholder: 'e.g. LCDR Smith', autocomplete: 'off', required: true }),
        'Only the app owner sees this.'),
      field('Group', el('input', { type: 'text', name: 'group', maxlength: '30', value: v.group, placeholder: 'e.g. Section 2', autocomplete: 'off', required: true }),
        'People who join get a "Session open" alert for this group next time.'),
      el('h3', { class: 'section', text: 'Questions' }),
      quiz ? this.chosenQuiz(quiz) : this.dealOptions(v),
      el('h3', { class: 'section', text: 'Rules' }),
      choice('Time limit (minutes)', segmented({ name: 'minutes', label: 'Time limit in minutes', options: MINUTES.map((n) => ({ id: String(n), label: String(n), ariaLabel: `${n} minutes` })), current: String(v.minutes), onChange: () => {} })),
      el('label', { class: 'row' }, el('input', { type: 'checkbox', name: 'anonymous', checked: v.anonymous }),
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
    this.updateFit();
  }

  /** A quiz that's ready to run, with ways to change it or go back to random questions. */
  chosenQuiz(quiz) {
    this.fit = null;
    return el('div', { class: 'join-card' },
      el('strong', { text: quiz.name || 'Your quiz' }),
      el('span', { class: 'fine', text: `${quiz.questions.length} questions: ${typeSummary(quiz.questions.map((q) => q.mode))}` }),
      el('div', {},
        el('button', { type: 'button', class: 'small', text: 'See and edit', onClick: () => { this.remember(); this.onQuestions(); } }),
        el('button', { type: 'button', class: 'small', text: 'My quizzes', onClick: () => { this.remember(); this.onSavedQuizzes(); } }),
        el('button', { type: 'button', class: 'ghost small', text: 'Start over', onClick: () => { this.remember(); this.onDropQuiz(); this.render(); } })));
  }

  /** Topics, lists, levels and how many of each type. */
  dealOptions({ source, counts }) {
    const lists = this.lists().filter((l) => l.ids.length);
    this.fit = el('p', { class: 'fine', 'aria-live': 'polite' });
    return [
      el('button', { type: 'button', class: 'link-row wide-row', onClick: () => { this.remember(); this.onSavedQuizzes(); } },
        el('strong', { text: 'My quizzes' }), el('span', { text: 'Use a saved or shared quiz, or build one by hand' }), el('i', { text: '›', 'aria-hidden': 'true' })),
      el('fieldset', {}, el('legend', { text: 'Topics' }),
        CATEGORIES.filter((c) => this.available.has(c.id)).map((c) => chip('category', c.id, c.label, source.categories.includes(c.id))),
        el('div', { class: 'quick' },
          el('button', { type: 'button', class: 'ghost small', text: 'All', onClick: () => this.setAll(true) }),
          el('button', { type: 'button', class: 'ghost small', text: 'None', onClick: () => this.setAll(false) }))),
      lists.length ? el('fieldset', {}, el('legend', { text: 'My lists' }),
        lists.map((l) => chip('list', l.id, `${l.name} (${l.ids.length})`, source.lists.includes(l.id), () => this.listTicked()))) : null,
      el('fieldset', {}, el('legend', { text: 'Levels' }),
        LEVELS.map((l) => chip('level', String(l.level), `${l.level} ${l.label}`, source.levels.includes(l.level)))),
      el('fieldset', {}, el('legend', { text: 'How many of each type' }),
        QUESTION_TYPES.map((t) => stepper({ name: `count-${t.id}`, label: t.label, value: counts[t.id] ?? 0, max: MAX_QUESTIONS, onChange: () => this.remember() }))),
      this.fit,
      el('div', { class: 'actions start' }, el('button', { type: 'button', text: 'See and edit questions', onClick: () => this.editQuestions() })),
    ];
  }

  setAll(on) {
    this.form.querySelectorAll('input[name=category]').forEach((i) => { i.checked = on; });
    this.remember();
  }

  /** A list adds nothing while every topic is on, so the first one ticked turns the topics off. */
  listTicked() {
    const { categories, lists } = this.values.source;
    if (!lists.length && categories.length === this.available.size) this.setAll(false);
  }

  /** Keeps what the form says now and refreshes the "places fit" line. */
  remember() {
    this.values = this.readForm();
    this.updateFit();
  }

  updateFit() {
    if (!this.fit) return;
    const { source, counts } = this.values;
    const n = this.fits(source);
    const total = totalCount(counts);
    const problem = countProblem(total, n);
    this.fit.textContent = problem ?? `${total} questions from ${n} places that fit.`;
    this.fit.className = problem ? 'error' : 'fine';
  }

  readForm() {
    const f = new FormData(this.form);
    const text = (name) => String(f.get(name) ?? '').trim();
    const details = { title: text('title'), leader: text('leader'), group: text('group'), minutes: Number(f.get('minutes')), anonymous: f.get('anonymous') === 'on' };
    if (!this.fit) return { ...this.values, ...details }; // a chosen quiz is showing, not the question options
    return {
      ...details,
      source: { categories: f.getAll('category'), lists: f.getAll('list'), levels: f.getAll('level').map(Number) },
      counts: Object.fromEntries(QUESTION_TYPES.map((t) => [t.id, readCount(this.form.querySelector(`input[name="count-${t.id}"]`), MAX_QUESTIONS)])),
    };
  }

  /** What stops these questions being used, or null. */
  problem() {
    const { source, counts } = this.values;
    const quiz = this.quiz();
    return quiz ? countProblem(quiz.questions.length) : countProblem(totalCount(counts), this.fits(source));
  }

  editQuestions() {
    this.remember();
    const problem = this.problem();
    if (problem) { this.error.textContent = problem; return; }
    this.onQuestions(this.values.source, this.values.counts);
  }

  async submit(event) {
    event.preventDefault();
    this.remember();
    this.error.textContent = this.problem() ?? '';
    if (this.error.textContent) return;
    const { button, error } = this;
    button.disabled = true;
    const res = await this.onCreate(this.values);
    if (!res.ok) {
      error.textContent = sessionErrorText(res.error);
      button.disabled = false;
    }
  }
}

/** A tick box drawn as a pill. */
function chip(name, value, label, checked, onChange = null) {
  return el('label', { class: 'chip' }, el('input', { type: 'checkbox', name, value, checked, onChange }), label);
}

function field(label, input, hint = null) {
  return el('label', { class: 'field' }, el('span', { class: 'setting-label', text: label }), input, hint ? el('span', { class: 'fine', text: hint }) : null);
}

/** A labelled switch row, like the menu's Mode and Level. */
function choice(label, control) {
  return el('div', { class: 'level' }, el('div', { class: 'level-head' }, el('span', { class: 'setting-label', text: label })), control);
}
