import { describe, it, expect, beforeEach } from 'vitest';
import { Settings } from '../../app/js/storage/Settings.js';

describe('Settings', () => {
  beforeEach(() => localStorage.clear());

  it('applies and remembers larger text', () => {
    const root = document.createElement('html');
    new Settings(localStorage, root).setLargeText(true);
    expect(root.classList.contains('large-text')).toBe(true);
    const again = document.createElement('html');
    expect(new Settings(localStorage, again).largeText).toBe(true);
    expect(again.classList.contains('large-text')).toBe(true);
  });

  it('remembers that the tips were seen', () => {
    const s = new Settings(localStorage, null);
    expect(s.onboarded).toBe(false);
    s.markOnboarded();
    expect(new Settings(localStorage, null).onboarded).toBe(true);
  });

  it('cycles the theme Auto, Light, Dark and remembers it', () => {
    const root = document.createElement('html');
    const s = new Settings(localStorage, root);
    expect(s.theme).toBe('auto');
    expect(root.dataset.theme).toBeUndefined();
    s.cycleTheme();
    expect(root.dataset.theme).toBe('light');
    s.cycleTheme();
    expect(new Settings(localStorage, root).theme).toBe('dark');
    s.cycleTheme();
    expect(root.dataset.theme).toBeUndefined();
    localStorage.setItem('wpac-quiz:theme', 'purple');
    expect(new Settings(localStorage, null).theme).toBe('auto');
  });

  it('sets a theme directly, falling back to auto for unknown names', () => {
    const root = document.createElement('html');
    const s = new Settings(localStorage, root);
    s.setTheme('dark');
    expect(root.dataset.theme).toBe('dark');
    expect(new Settings(localStorage, null).theme).toBe('dark');
    expect(s.setTheme('neon')).toBe('auto');
    expect(root.dataset.theme).toBeUndefined();
  });

  it('remembers the quick-start level, 3 Proficient by default', () => {
    const s = new Settings(localStorage, null);
    expect(s.level).toBe(3);
    s.setLevel(5);
    expect(new Settings(localStorage, null).level).toBe(5);
    localStorage.setItem('wpac-quiz:level5', '9');
    expect(new Settings(localStorage, null).level).toBe(3);
  });

  it.each([['1', 1], ['2', 3], ['3', 5]])('carries a saved 1-3 level %s over to level %i', (old, now) => {
    localStorage.setItem('wpac-quiz:level', old);
    expect(new Settings(localStorage, null).level).toBe(now);
  });
});
