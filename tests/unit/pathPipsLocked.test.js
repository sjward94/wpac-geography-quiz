import { describe, it, expect } from 'vitest';
import { stepBlock } from '../../app/js/ui/pathPips.js';
import { practiceOnlyText } from '../../app/js/ui/ResultsView.js';

// Regression: newcomers saw a "Practice only" box after nearly every daily question.
describe('practice-only answers', () => {
  it('show nothing on the answer screen', () => {
    expect(stepBlock({ id: 'x', mode: 'map-click', outcome: 'locked', p: null, now: 0 })).toBeNull();
  });

  it('still show the step for answers that count', () => {
    const block = stepBlock({ id: 'x', mode: 'map-click', outcome: 'miss', p: { k: {} }, now: 0 });
    expect(block.textContent).toContain('Missed');
  });

  it('are explained once, in plain words, on the results screen', () => {
    expect(practiceOnlyText([{ mode: 'map-click' }, { mode: 'type-name' }]))
      .toBe('This round was practice. Places count in each mode once the mode before it is done. Continue learning takes them there step by step.');
  });
});
