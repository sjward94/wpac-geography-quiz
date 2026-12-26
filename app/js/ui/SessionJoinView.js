import { el, replace } from './dom.js';
import { sessionErrorText } from '../sessions/SessionClient.js';
import { SESSION_MODES } from './SessionSetupView.js';

const MODE_LABEL = new Map(SESSION_MODES);

/** Enter a code (or arrive by link), check the session, then Start. */
export class SessionJoinView {
  /**
   * @param {HTMLElement} root
   * @param {{name: () => string, find: (code: string) => Promise<object>, done: (code: string) => object|undefined, pending?: (code: string) => object|undefined,
   *   answered?: (code: string) => number|null (questions answered in a round left part way),
   *   onStart: (session: object, name: string) => void, onBack: () => void}} deps
   */
  constructor(root, deps) {
    Object.assign(this, deps, { root });
  }

  render(code = '') {
    this.codeInput = el('input', { type: 'text', name: 'code', maxlength: '5', value: code, placeholder: 'ABCDE', 'aria-label': 'Join code',
      autocomplete: 'off', autocorrect: 'off', autocapitalize: 'characters', spellcheck: 'false', class: 'code-input' });
    this.nameInput = el('input', { type: 'text', name: 'name', maxlength: '30', value: this.name(), placeholder: 'e.g. STS2 Smith', autocomplete: 'off' });
    this.found = el('div', { 'aria-live': 'polite' });
    this.nameField = el('label', { class: 'field' }, el('span', { class: 'setting-label', text: 'Your Rank/Rate and last name' }), this.nameInput,
      el('span', { class: 'fine', text: 'Your leader sees this with your score.' }));
    replace(this.root,
      el('h2', { text: 'Join a session' }),
      el('form', { class: 'session-join', onSubmit: (e) => { e.preventDefault(); this.lookUp(); } },
        el('label', { class: 'field' }, el('span', { class: 'setting-label', text: 'Join code' }), this.codeInput),
        this.nameField,
        el('div', { class: 'actions start' }, el('button', { type: 'submit', class: 'primary', text: 'Find session' }))),
      this.found);
    if (code) this.lookUp();
  }

  async lookUp() {
    const code = this.codeInput.value.trim().toUpperCase();
    if (code.length !== 5) { replace(this.found, el('p', { class: 'error', text: 'Codes are 5 letters and numbers.' })); return; }
    replace(this.found, el('p', { class: 'fine', text: 'Looking…' }));
    const s = await this.find(code);
    if (!s.ok) { replace(this.found, el('p', { class: 'error', text: sessionErrorText(s.error) })); return; }
    const done = this.done(s.code);
    const waiting = this.pending?.(s.code);
    const answered = this.answered?.(s.code) ?? null;
    this.nameField.hidden = !!s.anonymous;
    replace(this.found,
      el('div', { class: 'join-card' },
        el('strong', { text: s.title }),
        el('span', { text: s.group }),
        el('span', { class: 'fine', text: `${s.ids.length} questions · ${s.minutes} min · ${MODE_LABEL.get(s.mode) ?? s.mode}` }),
        s.anonymous ? el('span', { class: 'ok', text: 'Anonymous: no names are collected. Your leader sees only group totals.' }) : null,
        done ? el('p', { class: 'ok', text: `You already sent your results: ${done.score}/${done.total} pts.` })
          : waiting ? el('p', { class: 'ok', text: `Your results (${waiting.score}/${waiting.total} pts) are saved and will send when you have signal.` })
          : !s.open ? el('p', { class: 'error', text: sessionErrorText('closed') })
            : [answered != null ? el('p', { class: 'fine', text: `You've done ${answered} of ${s.ids.length}. The clock has kept running.` }) : null,
              el('button', { type: 'button', class: 'primary', text: answered != null ? '▶ Carry on' : '▶ Start', onClick: () => this.start(s) })]),
      this.error = el('p', { class: 'error', role: 'alert' }));
  }

  start(session) {
    if (session.anonymous) { this.onStart(session, ''); return; }
    const name = this.nameInput.value.trim().replace(/\s+/g, ' ');
    if (!/^[A-Za-z0-9][A-Za-z0-9 .'/-]{1,29}$/.test(name)) { this.error.textContent = sessionErrorText('bad-name'); this.nameInput.focus(); return; }
    this.onStart(session, name);
  }
}
