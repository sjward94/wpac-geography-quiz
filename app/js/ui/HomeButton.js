/** Screens mark themselves with this attribute when the Menu button should be hidden (the menu itself, first-run tips). */
export const NO_HOME_ATTR = 'data-no-home';

/** True when the panel shows a screen that needs a way back to the menu. */
export function needsHome(panel) {
  return panel.childElementCount > 0 && !panel.querySelector(`:scope > [${NO_HOME_ATTR}]`);
}

/**
 * The always-visible "Menu" button at the top of the panel. It watches the panel and
 * hides itself on the menu, so every other screen has a one-tap way back without scrolling.
 */
export class HomeButton {
  /**
   * @param {object} deps
   * @param {HTMLButtonElement} deps.button
   * @param {HTMLElement} deps.bar the row that holds the button; gets `.has-home` while it shows
   * @param {HTMLElement} deps.panel the screen area the views render into
   * @param {() => void} deps.onHome shows the menu
   */
  constructor({ button, bar, panel, onHome }) {
    Object.assign(this, { button, bar, panel, onHome });
    button.addEventListener('click', () => this.goHome());
    this.observer = new MutationObserver(() => this.update());
    this.observer.observe(panel, { childList: true });
    this.update();
  }

  update() {
    const show = needsHome(this.panel);
    this.button.hidden = !show;
    this.bar.classList.toggle('has-home', show);
  }

  goHome() {
    this.onHome();
    this.update();
    // The button hides on the menu, so move focus to the panel rather than leave it on nothing.
    this.panel.focus({ preventScroll: true });
  }
}
