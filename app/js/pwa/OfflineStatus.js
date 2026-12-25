/** Files the app can't run without; if all are cached, it works with no signal. */
export const ESSENTIALS = Object.freeze([
  'index.html', 'css/styles.css', 'js/main.js', 'vendor/leaflet/leaflet-src.esm.js',
  'data/basemap.geojson', 'data/locations.geojson', 'data/bathymetry.geojson',
]);

/**
 * Works out whether the app is ready to use offline: a service worker controls the
 * page and every essential file is in its cache.
 * @returns {Promise<'ready'|'saving'|'unsupported'>}
 */
export async function offlineStatus({ sw = globalThis.navigator?.serviceWorker, cacheStorage = globalThis.caches, base = globalThis.location?.href } = {}) {
  if (!sw || !cacheStorage) return 'unsupported';
  if (!sw.controller) return 'saving';
  try {
    const found = await Promise.all(ESSENTIALS.map((f) => cacheStorage.match(new URL(f, base).href, { ignoreSearch: true })));
    return found.every(Boolean) ? 'ready' : 'saving';
  } catch {
    return 'saving';
  }
}

/**
 * Checks now and then every few seconds until ready (the first visit downloads ~3 MB),
 * reporting each change. Reports `failed` when it gives up; retry() starts over.
 */
export class OfflineWatcher {
  /**
   * @param {(status: string) => void} onChange
   * @param {{check?: () => Promise<string>, intervalMs?: number, maxTries?: number, timers?: object}} [opts]
   */
  constructor(onChange, { check = () => offlineStatus(), intervalMs = 4000, maxTries = 30, timers = globalThis } = {}) {
    Object.assign(this, { onChange, check, intervalMs, maxTries, timers });
    this.status = null;
    this.tries = 0;
  }

  /** Starts checking again after giving up, e.g. when the app comes back to the front. */
  retry() {
    if (this.status !== 'failed') return;
    this.tries = 0;
    this.poll();
  }

  async poll() {
    this.tries += 1;
    const status = await this.check();
    if (status !== this.status) { this.status = status; this.onChange(status); }
    if (status !== 'saving') return status;
    if (this.tries < this.maxTries) this.timers.setTimeout(() => this.poll(), this.intervalMs);
    else { this.status = 'failed'; this.onChange('failed'); }
    return this.status;
  }
}
