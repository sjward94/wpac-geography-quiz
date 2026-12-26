import { describe, it, expect } from 'vitest';
import { icon, appMark } from '../../app/js/ui/icons.js';

describe('menu icons', () => {
  it('draw in the text color and stay out of the screen reader', () => {
    for (const name of ['progress', 'lists', 'settings']) {
      const svg = icon(name);
      expect(svg.getAttribute('aria-hidden')).toBe('true');
      expect(svg.querySelector('[stroke="currentColor"]')).not.toBeNull();
    }
    expect(appMark().getAttribute('aria-hidden')).toBe('true');
  });
});
