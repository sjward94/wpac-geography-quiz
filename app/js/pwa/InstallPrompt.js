/**
 * Holds the browser's install offer (Chrome and Edge on Android and desktop fire
 * `beforeinstallprompt`) so the app can show its own Install button at a good moment,
 * and tells whether the app already runs installed.
 */
export class InstallPrompt {
  /** @param {{win?: Window}} [opts] */
  constructor({ win = globalThis } = {}) {
    this.win = win;
    this.deferred = null;
    win.addEventListener?.('beforeinstallprompt', (e) => {
      e.preventDefault(); // keep the browser's own mini-bar from popping up on first load
      this.deferred = e;
    });
    win.addEventListener?.('appinstalled', () => { this.deferred = null; });
  }

  /** True when the browser offered an install we can trigger. */
  get canPrompt() {
    return !!this.deferred;
  }

  /** True when opened from the home screen (or as an installed desktop app). */
  installed() {
    return !!(this.win.matchMedia?.('(display-mode: standalone)').matches || this.win.navigator?.standalone);
  }

  /** iPhone and iPad: Safari has no install offer, only Share, then Add to Home Screen. */
  isIos() {
    const nav = this.win.navigator ?? {};
    return /iPhone|iPad|iPod/.test(nav.userAgent ?? '') || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1);
  }

  /** Shows the browser's install dialog; resolves true if the user accepted. */
  async prompt() {
    const e = this.deferred;
    if (!e) return false;
    this.deferred = null; // each offer can be used once
    e.prompt();
    const choice = await e.userChoice.catch(() => null);
    return choice?.outcome === 'accepted';
  }
}
