import { el, replace } from './dom.js';

/** "Back up or move progress": copy this phone's progress as a code, or paste one to restore it. */
export class BackupView {
  /**
   * @param {HTMLElement} root
   * @param {{backup: import('../storage/ProgressBackup.js').ProgressBackup, onBack: () => void, onRestored: () => void,
   *   nav?: Navigator, confirm?: (msg: string) => boolean}} deps onRestored must reload the app
   */
  constructor(root, { backup, onBack, onRestored, nav = globalThis.navigator, confirm = (m) => globalThis.confirm?.(m) }) {
    Object.assign(this, { root, backup, onBack, onRestored, nav, confirm });
  }

  /** @param {string|null} [note] a success line on top, e.g. after a restore */
  async render(note = null) {
    this.code = '';
    this.status = el('p', { class: 'fine', 'aria-live': 'polite' });
    this.error = el('p', { class: 'error', role: 'alert' });
    this.input = el('textarea', { name: 'backup-code', rows: '3', placeholder: 'WPG1…', 'aria-label': 'Backup code',
      autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false' });
    const started = this.backup.started();
    const copy = el('button', { type: 'button', class: 'primary', text: 'Copy code', disabled: true, onClick: () => this.copy() });
    const share = this.nav?.share ? el('button', { type: 'button', class: 'ghost', text: 'Share code', disabled: true, onClick: () => this.share() }) : null;
    replace(this.root,
      el('h2', { text: 'Back up or move progress' }),
      note ? el('p', { class: 'ok', role: 'status', text: note }) : null,
      el('p', { class: 'fine', text: 'Your progress is saved only on this device. On iPhone, Safari and the home screen app keep separate progress.' }),
      el('h3', { class: 'section', text: 'Back up' }),
      started
        ? [el('p', { text: `Copy your code and keep it somewhere safe, like your notes. It holds your progress on ${places(started)}, medals, best scores and lists.` }),
          el('div', { class: 'actions start' }, copy, share), this.status]
        : el('p', { text: 'Nothing to back up yet. Answer or study a few places first.' }),
      el('h3', { class: 'section', text: 'Restore' }),
      el('form', { class: 'backup-restore', onSubmit: (e) => { e.preventDefault(); this.restore(); } },
        el('label', { class: 'field' }, el('span', { class: 'setting-label', text: 'Paste your code' }), this.input),
        this.error,
        el('div', { class: 'actions start' }, el('button', { type: 'submit', class: 'primary', text: 'Restore' }))),
      el('div', { class: 'actions' }, el('button', { type: 'button', class: 'ghost', text: 'Back', onClick: () => this.onBack() })));
    if (!started) return;
    // Made ahead of the tap: phones only allow copy and share straight from one.
    this.code = await this.backup.createCode();
    copy.disabled = false;
    if (share) share.disabled = false;
  }

  async copy() {
    try {
      await this.nav.clipboard.writeText(this.code);
      this.status.textContent = 'Code copied. Paste it into your notes, or into this screen on your other phone or app.';
    } catch {
      this.status.textContent = "Couldn't copy on this browser. Try Share code, or open the app in Safari or Chrome.";
    }
  }

  async share() {
    try { await this.nav.share({ title: 'Geography progress backup', text: this.code }); } catch { /* share sheet dismissed */ }
  }

  async restore() {
    this.error.textContent = '';
    const found = await this.backup.readCode(this.input.value);
    if (!found) {
      this.error.textContent = "That code isn't complete. Copy the whole code and paste it again.";
      return;
    }
    const here = this.backup.started();
    const from = new Date(found.at).toLocaleString();
    if (here && !this.confirm(`Replace the progress on this device (${places(here)}) with the backup from ${from} (${places(found.started)})? This can't be undone.`)) return;
    if (this.backup.restore(found)) this.onRestored();
    else this.error.textContent = "Couldn't save the backup on this device. Your progress here hasn't changed.";
  }
}

function places(n) { return `${n} place${n === 1 ? '' : 's'}`; }
