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
});
