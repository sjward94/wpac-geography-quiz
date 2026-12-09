const LARGE_TEXT = 'wpac-quiz:large-text';
const ONBOARDED = 'wpac-quiz:onboarded';
const MAP_SHARE = 'wpac-quiz:map-share';

/** Per-device display preferences and first-run state. */
export class Settings {
  /**
   * @param {Storage} storage
   * @param {HTMLElement} [root] element that gets the `large-text` class
   */
  constructor(storage, root = document.documentElement) {
    this.storage = storage;
    this.root = root;
    this.largeText = this.read(LARGE_TEXT) === '1';
    this.apply();
  }

  read(key) {
    try { return this.storage.getItem(key); } catch { return null; }
  }

  write(key, value) {
    try { this.storage.setItem(key, value); } catch { /* storage blocked */ }
  }

  setLargeText(on) {
    this.largeText = on;
    this.write(LARGE_TEXT, on ? '1' : '0');
    this.apply();
  }

  apply() {
    this.root?.classList.toggle('large-text', this.largeText);
  }

  /** Saved map height on phones, as a percent of the screen, or null if never set. */
  get mapShare() {
    const n = Number.parseInt(this.read(MAP_SHARE), 10);
    return Number.isFinite(n) ? n : null;
  }

  setMapShare(percent) { this.write(MAP_SHARE, String(percent)); }

  get onboarded() { return this.read(ONBOARDED) === '1'; }

  markOnboarded() { this.write(ONBOARDED, '1'); }
}
