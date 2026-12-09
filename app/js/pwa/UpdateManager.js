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
    let reloaded = false;
    this.sw.addEventListener('controllerchange', () => {
      if (!reloaded) { reloaded = true; this.reload(); }
    });
    // Phones keep PWAs open for days: check for updates whenever the app comes back to the front.
    this.doc.addEventListener('visibilitychange', () => {
      if (this.doc.visibilityState === 'visible') this.registration.update().catch(() => {});
    });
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
