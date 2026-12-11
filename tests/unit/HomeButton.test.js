import { describe, it, expect, beforeEach, vi } from 'vitest';
import { HomeButton, needsHome, NO_HOME_ATTR } from '../../app/js/ui/HomeButton.js';

const flush = () => new Promise((r) => setTimeout(r, 0)); // lets the MutationObserver run

describe('HomeButton', () => {
  let bar, button, panel, onHome;

  beforeEach(() => {
    document.body.innerHTML = '<div id="bar"><button id="home" hidden>Menu</button></div><section id="panel" tabindex="-1"></section>';
    bar = document.getElementById('bar');
    button = document.getElementById('home');
    panel = document.getElementById('panel');
    onHome = vi.fn(() => { panel.innerHTML = `<h2 ${NO_HOME_ATTR}>Menu</h2>`; });
  });

  it('stays hidden while the panel is empty (still loading)', () => {
    expect(needsHome(panel)).toBe(false);
    new HomeButton({ button, bar, panel, onHome });
    expect(button.hidden).toBe(true);
  });

  it('shows on any other screen and hides again when the menu renders', async () => {
    new HomeButton({ button, bar, panel, onHome });
    panel.innerHTML = '<h2>Settings</h2><p>long page</p>';
    await flush();
    expect(button.hidden).toBe(false);
    expect(bar.classList.contains('has-home')).toBe(true);
    panel.innerHTML = `<h2 ${NO_HOME_ATTR}>Menu</h2>`;
    await flush();
    expect(button.hidden).toBe(true);
    expect(bar.classList.contains('has-home')).toBe(false);
  });

  it('goes to the menu on tap, hides at once and moves focus to the panel', () => {
    panel.innerHTML = '<h2>Progress</h2>';
    new HomeButton({ button, bar, panel, onHome });
    button.focus();
    button.click();
    expect(onHome).toHaveBeenCalledOnce();
    expect(button.hidden).toBe(true);
    expect(document.activeElement).toBe(panel);
  });

  it('ignores the marker when it is nested inside a screen, not on its top level', () => {
    panel.innerHTML = `<div><span ${NO_HOME_ATTR}></span></div>`;
    expect(needsHome(panel)).toBe(true);
  });
});
