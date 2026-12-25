import { describe, it, expect, vi, beforeEach } from 'vitest';
import { LeaderboardView } from '../../app/js/ui/LeaderboardView.js';

const flush = () => new Promise((r) => setTimeout(r, 0));

describe('LeaderboardView', () => {
  let root;
  beforeEach(() => {
    document.body.innerHTML = '<section id="panel"></section>';
    root = document.getElementById('panel');
  });

  it('offers Try again when the board cannot be reached, and loads on tap', async () => {
    const week = vi.fn()
      .mockResolvedValueOnce({ ok: false, error: 'network' })
      .mockResolvedValueOnce({ ok: true, rows: [{ nickname: 'Bubblehead', points: 18, days: 2, perfect: 0 }] });
    const view = new LeaderboardView(root, { client: { week }, settings: { nickname: '' }, pending: () => null, onPost: vi.fn() });
    await view.render();
    expect(root.querySelector('.load-error .error').textContent).toMatch(/Couldn't reach the leaderboard/);
    [...root.querySelectorAll('button')].find((b) => b.textContent === 'Try again').click();
    await flush();
    expect(week).toHaveBeenCalledTimes(2);
    expect(root.querySelector('.load-error')).toBeNull();
    expect(root.querySelector('table').textContent).toContain('Bubblehead');
  });
});
