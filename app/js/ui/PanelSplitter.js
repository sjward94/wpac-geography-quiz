/** Map share of the screen height (percent) on phones. */
export const SHARE_MIN = 25;
export const SHARE_MAX = 80;
export const SHARE_DEFAULT = 58;
/** Tap the handle to step through these: bigger panel, even, bigger map. */
export const SHARE_PRESETS = Object.freeze([35, SHARE_DEFAULT, 72]);
const KEY_STEP = 5;
const TAP_SLOP_PX = 6;

export function clampShare(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return SHARE_DEFAULT;
  return Math.round(Math.min(SHARE_MAX, Math.max(SHARE_MIN, n)));
}

/** The next preset after `current`, wrapping to the first. */
export function nextPreset(current) {
  return SHARE_PRESETS.find((p) => p > current + 1) ?? SHARE_PRESETS[0];
}

/**
 * The bar between the map and the panel on phones. Drag it to resize,
 * tap it to step through preset sizes, or use the arrow keys.
 * The size is kept per device and applied as the `--map-share` CSS variable.
 */
export class PanelSplitter {
  /**
   * @param {object} deps
   * @param {HTMLElement} deps.layout element whose rows use --map-share
   * @param {HTMLElement} deps.handle the bar the user drags
   * @param {{ mapShare: number|null, setMapShare(n: number): void }} [deps.settings]
   * @param {() => void} [deps.onResize] called after the size changes (e.g. to redraw the map)
   * @param {() => number} [deps.viewportHeight]
   */
  constructor({ layout, handle, settings = null, onResize = () => {}, viewportHeight = () => window.innerHeight }) {
    Object.assign(this, { layout, handle, settings, onResize, viewportHeight });
    this.share = clampShare(settings?.mapShare ?? SHARE_DEFAULT);
    this.drag = null;
    this.apply();
    this.bind();
  }

  bind() {
    const h = this.handle;
    h.addEventListener('pointerdown', (e) => this.start(e));
    h.addEventListener('pointermove', (e) => this.move(e));
    h.addEventListener('pointerup', (e) => this.end(e));
    h.addEventListener('pointercancel', () => this.cancel());
    h.addEventListener('keydown', (e) => this.key(e));
  }

  start(e) {
    this.drag = { y0: e.clientY, share0: this.share, moved: false };
    this.handle.setPointerCapture?.(e.pointerId);
    e.preventDefault();
  }

  move(e) {
    if (!this.drag) return;
    const dy = e.clientY - this.drag.y0;
    if (Math.abs(dy) < TAP_SLOP_PX && !this.drag.moved) return;
    this.drag.moved = true;
    this.set(this.drag.share0 + (dy / this.viewportHeight()) * 100, { save: false });
  }

  end() {
    if (!this.drag) return;
    const { moved } = this.drag;
    this.drag = null;
    if (moved) this.set(this.share);
    else this.set(nextPreset(this.share));
  }

  cancel() {
    if (this.drag) this.set(this.drag.share0);
    this.drag = null;
  }

  key(e) {
    const delta = { ArrowUp: -KEY_STEP, ArrowDown: KEY_STEP }[e.key];
    if (delta) {
      e.preventDefault();
      this.set(this.share + delta);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      this.set(nextPreset(this.share));
    }
  }

  /** Sets the map's share of the screen; saves it unless mid-drag. */
  set(value, { save = true } = {}) {
    const next = clampShare(value);
    const changed = next !== this.share;
    this.share = next;
    this.apply();
    if (save) this.settings?.setMapShare(next);
    if (changed || save) this.onResize();
  }

  apply() {
    this.layout.style.setProperty('--map-share', `${this.share}dvh`);
    this.handle.setAttribute('aria-valuenow', String(this.share));
  }
}
