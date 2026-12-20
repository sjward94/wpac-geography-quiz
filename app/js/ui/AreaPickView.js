import { el, replace } from './dom.js';
import { MAP_ATTR } from './MapScreen.js';

/**
 * "This map view" rounds: the map comes back so the user can pinch and drag to an area,
 * then Start drills what's on screen. (The menu hides the map on phones, so the area is
 * picked here rather than before opening the menu.)
 */
export class AreaPickView {
  /**
   * @param {HTMLElement} root
   * @param {{onStart: () => void}} handlers (the Menu button above the panel is the way back)
   */
  constructor(root, { onStart }) {
    Object.assign(this, { root, onStart });
    this.error = null;
  }

  render() {
    this.error = el('p', { class: 'error', role: 'alert' });
    replace(this.root,
      el('h2', { [MAP_ATTR]: true, text: 'Pick an area' }),
      el('p', { text: 'Pinch and drag the map until it shows the area you want, then tap Start. Questions come from places on screen.' }),
      this.error,
      el('div', { class: 'actions' }, el('button', { class: 'primary', text: 'Start', onClick: () => this.onStart() })));
  }

  /** True while this screen is the one in the panel. */
  get showing() {
    return !!this.error?.isConnected;
  }

  showError(text) {
    if (this.error) this.error.textContent = text;
  }
}
