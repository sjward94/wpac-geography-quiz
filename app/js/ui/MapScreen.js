/** Screens that use the map (rounds, study, cards, first-run tips, picking an area) mark one top-level element with this. */
export const MAP_ATTR = 'data-map';

/** True when the panel shows a screen that uses the map. An empty panel (still loading) keeps the map. */
export function needsMap(panel) {
  return panel.childElementCount === 0 || !!panel.querySelector(`:scope > [${MAP_ATTR}]`);
}

/** Same breakpoints as the side-by-side layout in styles.css: wide screens, and phones held sideways. */
export const WIDE_QUERY = '(min-width: 900px), (orientation: landscape) and (max-height: 500px)';
const phoneWidth = () => !globalThis.matchMedia?.(WIDE_QUERY).matches;

/**
 * Hides the map on phones while the panel shows a screen that doesn't use it (menu, progress,
 * results, settings...), so those screens get the whole height. It watches the panel, like
 * HomeButton, so views only mark themselves. The map keeps its size while hidden (CSS
 * `.layout.no-map`), so Leaflet never has to re-measure and zooms set while hidden stay right.
 * Wide screens keep the map beside the panel.
 */
export class MapScreen {
  /**
   * @param {object} deps
   * @param {HTMLElement} deps.layout gets `.no-map` while the map is hidden
   * @param {HTMLElement} deps.panel the screen area the views render into
   * @param {HTMLElement} deps.map the map element; made inert while hidden so it can't take focus
   * @param {() => void} [deps.onShow] called when the map comes back (e.g. to redraw it)
   * @param {() => boolean} [deps.isPhone] false on wide screens, where the map stays beside the panel
   */
  constructor({ layout, panel, map, onShow = () => {}, isPhone = phoneWidth }) {
    Object.assign(this, { layout, panel, map, onShow, isPhone });
    this.observer = new MutationObserver(() => this.update());
    this.observer.observe(panel, { childList: true });
    globalThis.addEventListener?.('resize', () => this.update()); // e.g. a tablet turned sideways
    this.update();
  }

  update() {
    const hide = this.isPhone() && !needsMap(this.panel);
    const wasHidden = this.layout.classList.contains('no-map');
    if (hide === wasHidden) return;
    this.layout.classList.toggle('no-map', hide);
    this.map.inert = hide;
    if (hide) this.map.setAttribute('aria-hidden', 'true');
    else {
      this.map.removeAttribute('aria-hidden');
      this.onShow();
    }
  }
}
