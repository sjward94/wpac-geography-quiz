import { el, replace } from './dom.js';

/** Share the app and explain how to install it on a phone. */
export class ShareView {
  /**
   * @param {HTMLElement} root
   * @param {{url: string, onBack: () => void, nav?: Navigator}} opts
   */
  constructor(root, { url, onBack, nav = navigator }) {
    Object.assign(this, { root, url, onBack, nav });
  }

  render() {
    this.status = el('p', { class: 'fine', 'aria-live': 'polite' });
    replace(this.root,
      el('h2', { text: 'Share & install' }),
      el('p', { text: 'Scan the code or send the link. It works on any phone or computer, no account needed.' }),
      el('img', { class: 'qr', src: 'icons/qr.svg', alt: `QR code for ${this.url}`, width: 180, height: 180 }),
      el('p', { class: 'url', text: this.url }),
      el('div', { class: 'actions start' },
        el('button', { class: 'primary', text: this.nav.share ? 'Share link' : 'Copy link', onClick: () => this.share() })),
      this.status,
      el('h3', { text: 'Add to your home screen' }),
      el('p', {}, el('strong', { text: 'iPhone: ' }), 'open the link in Safari, tap Share, then "Add to Home Screen".'),
      el('p', {}, el('strong', { text: 'Android: ' }), 'open the link in Chrome, tap ⋮, then "Install app" or "Add to Home screen".'),
      el('p', { class: 'fine', text: 'Once installed it opens like an app and works offline. When there is an update, a banner asks you to tap Update.' }),
      el('div', { class: 'actions' }, el('button', { class: 'ghost', text: 'Menu', onClick: this.onBack })));
  }

  async share() {
    try {
      if (this.nav.share) {
        await this.nav.share({ title: 'Western Pacific Geography', text: 'Practice Western Pacific geography', url: this.url });
      } else {
        await this.nav.clipboard.writeText(this.url);
        this.status.textContent = 'Link copied.';
      }
    } catch (err) {
      if (err?.name !== 'AbortError') this.status.textContent = `Couldn't share. The link is ${this.url}`;
    }
  }
}
