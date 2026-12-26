import { isLevel, fromLegacyLevel } from '../quiz/scoring.js';

const LARGE_TEXT = 'wpac-quiz:large-text';
const ONBOARDED = 'wpac-quiz:onboarded';
const INSTALL_TIP = 'wpac-quiz:install-tip';
const MAP_SHARE = 'wpac-quiz:map-share';
const QUICK_MODE = 'wpac-quiz:quick-mode';
const EFFECTS = 'wpac-quiz:effects';
const THEME = 'wpac-quiz:theme';
const NICKNAME = 'wpac-quiz:nickname';
/** Default quick-start level: 3 Proficient, the closest to the old default (Intermediate on the 1-3 scale). */
const DEFAULT_LEVEL = 3;
/** 1-3 level saved before the 5-level scale; read once to carry the choice over. */
const LEGACY_LEVEL = 'wpac-quiz:level';
const LEVEL = 'wpac-quiz:level5';
const DEVICE = 'wpac-quiz:device';
const STANDINGS = 'wpac-quiz:standings';
const STANDING_SENT = 'wpac-quiz:standing-sent';
const STANDING_LEAVING = 'wpac-quiz:standing-leaving';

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

  /**
   * Highest difficulty (1 Basic .. 5 Expert, see quiz/scoring.js) for quick-start rounds.
   * A choice saved on the old 1-3 scale carries over (Basic stays Basic, the old top level stays "everything").
   */
  get level() {
    const n = Number(this.read(LEVEL));
    if (isLevel(n)) return n;
    return fromLegacyLevel(Number(this.read(LEGACY_LEVEL))) ?? DEFAULT_LEVEL;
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

  /** True once the player chose to share their rank and medals on the unit standings. */
  get standingsShared() { return this.read(STANDINGS) === '1'; }

  setStandingsShared(on) {
    this.write(STANDINGS, on ? '1' : '0');
    if (!on) this.setStandingSent(null);
  }

  /** Fingerprint of the last rank & medals the standings accepted, or null. */
  get standingSent() { return this.read(STANDING_SENT); }

  setStandingSent(sig) {
    if (sig == null) { try { this.storage.removeItem(STANDING_SENT); } catch { /* storage blocked */ } } else this.write(STANDING_SENT, sig);
  }

  /** The player asked to come off the standings with no signal; StandingsSync tries again until it works. */
  get standingLeaving() { return this.read(STANDING_LEAVING) === '1'; }

  setStandingLeaving(on) { this.write(STANDING_LEAVING, on ? '1' : '0'); }

  get onboarded() { return this.read(ONBOARDED) === '1'; }

  markOnboarded() { this.write(ONBOARDED, '1'); }

  /** The one-time "add to your home screen" tip has been shown (ui/InstallTip.js). */
  get installTipSeen() { return this.read(INSTALL_TIP) === '1'; }

  markInstallTipSeen() { this.write(INSTALL_TIP, '1'); }
}
