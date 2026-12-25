/**
 * Registers the service worker and tells the page when a new version is waiting.
 * The new worker only takes over when the user taps "Update", so a round in progress
 * is never swapped out from under them.
 */
export class UpdateManager {
  /**
   * @param {ServiceWorkerContainer|undefined} sw navigator.serviceWorker
   * @param {{onUpdateAvailable: () => void, reload?: () => void, doc?: Document}} opts
   */
  constructor(sw, { onUpdateAvailable, reload = () => location.reload(), doc = document }) {
    Object.assign(this, { sw, onUpdateAvailable, reload, doc });
    this.registration = null;
  }

  async start(url = 'sw.js') {
    if (!this.sw) return;
    this.registration = await this.sw.register(url);
    if (this.registration.waiting && this.sw.controller) this.onUpdateAvailable();
    this.registration.addEventListener('updatefound', () => this.watch(this.registration.installing));
    // Reload once the new worker is in control (after the user tapped Update).
    // The first worker ever taking control isn't an update: reloading would interrupt a new user.
    let reloaded = false;
    let controlled = !!this.sw.controller;
    this.sw.addEventListener('controllerchange', () => {
      if (!controlled) { controlled = true; return; }
      if (!reloaded) { reloaded = true; this.reload(); }
    });
    // Phones keep PWAs open for days: check for updates whenever the app comes back to the front.
    this.doc.addEventListener('visibilitychange', () => {
      if (this.doc.visibilityState === 'visible') this.check(url);
    });
  }

  /** Looks for an update, or tries the offline copy again if it never finished downloading. */
  async check(url) {
    try {
      const { active, installing, waiting } = this.registration;
      if (active || installing || waiting) await this.registration.update();
      else {
        this.registration = await this.sw.register(url); // a failed first install drops the registration
        this.registration.addEventListener('updatefound', () => this.watch(this.registration.installing));
      }
    } catch { /* no signal: tried again next time */ }
  }

  watch(worker) {
    worker?.addEventListener('statechange', () => {
      // "installed" with an existing controller means an update, not the first install.
      if (worker.state === 'installed' && this.sw.controller) this.onUpdateAvailable();
    });
  }

  applyUpdate() {
    this.registration?.waiting?.postMessage({ type: 'SKIP_WAITING' });
  }
}
