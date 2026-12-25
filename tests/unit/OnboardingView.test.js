import { describe, it, expect } from 'vitest';
import { OnboardingView } from '../../app/js/ui/OnboardingView.js';

const firstCard = (installer) => {
  const root = document.createElement('section');
  new OnboardingView(root, { onDone: () => {}, installer }).render();
  return root.querySelector('h2').textContent;
};

describe('OnboardingView', () => {
  it('asks iPhone browser users to install before anything else, and nobody else', () => {
    expect(firstCard({ isIos: () => true, installed: () => false })).toMatch(/home screen/);
    expect(firstCard({ isIos: () => true, installed: () => true })).toBe('Welcome aboard');
    expect(firstCard({ isIos: () => false, installed: () => false })).toBe('Welcome aboard');
  });
});
