import { el, replace } from './dom.js';
import { sessionErrorText } from '../sessions/SessionClient.js';

/** App owner's view of every group session in the last 30 days. Needs the admin key. */
export class AdminView {
  /**
   * @param {HTMLElement} root
   * @param {{key: () => string, setKey: (key: string) => void, list: (key: string) => Promise<object>,
   *   onOpen: (code: string) => void, onBack: () => void}} deps
   */
  constructor(root, deps) {
    Object.assign(this, deps, { root });
  }

  async render() {
    const key = this.key();
    if (!key) { this.signIn(); return; }
    this.body = el('div', { 'aria-live': 'polite' }, el('p', { class: 'fine', text: 'Loading…' }));
    replace(this.root,
      el('h2', { text: 'Admin: all sessions' }),
      this.body,
      el('div', { class: 'actions' },
        el('button', { type: 'button', class: 'ghost', text: 'Sign out', onClick: () => { this.setKey(''); this.onBack(); } }),
        el('button', { type: 'button', class: 'ghost', text: 'Menu', onClick: this.onBack })));
    const res = await this.list(key);
    if (!res.ok) {
      if (res.error === 'not-admin') { this.setKey(''); this.signIn(sessionErrorText('not-admin')); return; }
      replace(this.body, el('p', { class: 'error', text: sessionErrorText(res.error) }));
      return;
    }
    replace(this.body, res.sessions.length
      ? el('div', { class: 'link-list' }, res.sessions.map((s) => el('button', { type: 'button', class: 'link-row', onClick: () => this.onOpen(s.code) },
        el('strong', { text: `${s.title}${s.open ? ' (open)' : ''}` }),
        el('span', { text: `${s.leader} · ${s.group} · ${new Date(s.createdAt).toLocaleDateString()} · ${s.summary.count} done, avg ${s.summary.avgPct}%` }),
        el('i', { text: '›', 'aria-hidden': 'true' }))))
      : el('p', { text: 'No sessions in the last 30 days.' }));
  }

  signIn(message = '') {
    const input = el('input', { type: 'password', name: 'admin-key', autocomplete: 'off', placeholder: 'WPAC-XXXX-XXXX-XXXX-XXXX', 'aria-label': 'Admin key' });
    replace(this.root,
      el('h2', { text: 'Admin' }),
      el('p', { class: 'fine', text: 'For the app owner: enter the admin key to see every group session and its results.' }),
      el('form', { onSubmit: (e) => { e.preventDefault(); this.setKey(input.value.trim()); this.render(); } },
        el('div', { class: 'type-answer' }, input, el('button', { type: 'submit', class: 'primary', text: 'Sign in' }))),
        el('p', { class: 'error', role: 'alert', text: message }),
      el('div', { class: 'actions' }, el('button', { type: 'button', class: 'ghost', text: 'Menu', onClick: this.onBack })));
  }
}
