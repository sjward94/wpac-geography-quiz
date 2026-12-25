import { el } from './dom.js';

/**
 * A one-time tip after the first finished round or study set: keep the app on the home screen,
 * since people come back to an icon. Android/Chrome gets an Install button (pwa/InstallPrompt.js);
 * iPhone gets the Share, then Add to Home Screen steps. Never shown once installed.
 */
export class InstallTip {
  /**
   * @param {{settings: {installTipSeen: boolean, markInstallTipSeen(): void}|null,
   *   installer: import('../pwa/InstallPrompt.js').InstallPrompt|null}} deps
   */
  constructor({ settings, installer }) {
    Object.assign(this, { settings, installer });
  }

  shouldShow() {
    return !!(this.settings && this.installer && !this.settings.installTipSeen && !this.installer.installed());
  }

  /** The tip, marked as seen so it never comes back. */
  element() {
    this.settings.markInstallTipSeen();
    const status = el('p', { class: 'fine', 'aria-live': 'polite' });
    const how = this.installer.canPrompt
      ? el('button', { type: 'button', text: 'Install app', onClick: async () => {
        status.textContent = (await this.installer.prompt()) ? 'Installed. Look for WestPac Geo on your home screen.' : '';
      } })
      : el('p', { text: this.installer.isIos()
        ? 'In Safari, tap the Share button, then "Add to Home Screen". The new app starts empty: to bring this progress along, copy your code in Settings & help, Back up or move progress, and paste it there.'
        : 'In your browser menu, tap "Install app" or "Add to Home screen".' });
    return el('section', { class: 'install-tip', role: 'note' },
      el('h3', { text: 'Keep it on your home screen' }),
      el('p', { class: 'fine', text: 'One tap to practice, and it works with no signal.' }),
      how, status);
  }

  /** Puts the tip above a screen's buttons if it should show. */
  offerIn(root) {
    if (!this.shouldShow()) return;
    const actions = root.querySelector(':scope > .actions');
    const tip = this.element();
    if (actions) actions.before(tip); else root.append(tip);
  }
}
