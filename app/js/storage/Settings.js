const LARGE_TEXT = 'wpac-quiz:large-text';
const ONBOARDED = 'wpac-quiz:onboarded';
const MAP_SHARE = 'wpac-quiz:map-share';
const QUICK_MODE = 'wpac-quiz:quick-mode';
const EFFECTS = 'wpac-quiz:effects';
const THEME = 'wpac-quiz:theme';
const NICKNAME = 'wpac-quiz:nickname';
const LEVEL = 'wpac-quiz:level';
const DEVICE = 'wpac-quiz:device';

/** Auto follows the phone or computer's light/dark setting. */
export const THEMES = Object.freeze(['auto', 'light', 'dark']);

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
    const theme = this.read(THEME);
    this.theme = THEMES.includes(theme) ? theme : 'auto';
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

  /** Steps Auto -> Light -> Dark -> Auto. */
  cycleTheme() {
    return this.setTheme(THEMES[(THEMES.indexOf(this.theme) + 1) % THEMES.length]);
  }

  /** @param {'auto'|'light'|'dark'} theme unknown values fall back to auto */
  setTheme(theme) {
    this.theme = THEMES.includes(theme) ? theme : 'auto';
    this.write(THEME, this.theme);
    this.apply();
    return this.theme;
  }

  apply() {
    this.root?.classList.toggle('large-text', this.largeText);
    if (!this.root) return;
    if (this.theme === 'auto') delete this.root.dataset.theme;
    else this.root.dataset.theme = this.theme;
  }

  /** Saved map height on phones, as a percent of the screen, or null if never set. */
  get mapShare() {
    const n = Number.parseInt(this.read(MAP_SHARE), 10);
    return Number.isFinite(n) ? n : null;
  }

  setMapShare(percent) { this.write(MAP_SHARE, String(percent)); }

  /** Highest difficulty (1 Basic, 2 Intermediate, 3 Advanced) for quick-start rounds; Intermediate until changed. */
  get level() {
    const n = Number(this.read(LEVEL));
    return [1, 2, 3].includes(n) ? n : 2;
  }

  setLevel(level) { this.write(LEVEL, String(level)); }

  /** Mode last picked for the quick-start buttons, or null. */
  get quickMode() { return this.read(QUICK_MODE); }

  setQuickMode(mode) { this.write(QUICK_MODE, mode); }

  /** Sound and vibration on answers; on unless turned off. */
  get effects() { return this.read(EFFECTS) !== '0'; }

  setEffects(on) { this.write(EFFECTS, on ? '1' : '0'); }

  /** Leaderboard nickname, or null. */
  get nickname() { return this.read(NICKNAME); }

  setNickname(name) { this.write(NICKNAME, name); }

  /**
   * Random id for this phone, so the leaderboard takes one score per phone per day.
   * Not linked to the person.
   */
  get deviceId() {
    let id = this.read(DEVICE);
    if (!id) {
      id = globalThis.crypto?.randomUUID?.() ?? `d-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      this.write(DEVICE, id);
    }
    return id;
  }

  get onboarded() { return this.read(ONBOARDED) === '1'; }

  markOnboarded() { this.write(ONBOARDED, '1'); }
}
