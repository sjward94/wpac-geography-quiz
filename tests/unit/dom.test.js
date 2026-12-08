import { describe, it, expect } from 'vitest';
import { QuizView } from '../../app/js/ui/QuizView.js';
import { el, formatDuration } from '../../app/js/ui/dom.js';

describe('dom helpers', () => {
  it('sets text safely so names cannot inject markup', () => {
    expect(el('p', { text: '<img src=x onerror=alert(1)>' }).innerHTML).toBe('&lt;img src=x onerror=alert(1)&gt;');
  });

  it('formats durations as m:ss', () => {
    expect(formatDuration(125_400)).toBe('2:05');
  });
});

describe('QuizView', () => {
  // Regression: a map-click question has no choices, and the panel used to show the word "null".
  it('does not render "null" when a question has no choices', () => {
    const root = document.createElement('div');
    new QuizView(root, { onChoose() {}, onNext() {}, onQuit() {} }).renderQuestion({ prompt: 'Tap: Guam', choices: null, progress: '1/1', score: 0 });
    expect(root.textContent).not.toContain('null');
  });
});
