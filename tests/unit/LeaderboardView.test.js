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
    expect(root.querySelector('.board-list').textContent).toContain('Bubblehead');
  });

  it('shows one card per player that fits a phone: place, name over days, points, own card marked', async () => {
    const rows = [
      { nickname: 'Bubblehead', points: 2400, days: 6, perfect: 1 },
      { nickname: 'SubHunter', points: 2150, days: 1, perfect: 0 },
    ];
    const view = new LeaderboardView(root, { client: { week: vi.fn(async () => ({ ok: true, rows })) }, settings: { nickname: 'subhunter' }, pending: () => null, onPost: vi.fn() });
    await view.render();
    const cards = [...root.querySelectorAll('.board-list > li.board-row')];
    expect(root.querySelector('table')).toBeNull();
    expect(cards.map((c) => c.querySelector('.board-pos').textContent)).toEqual(['1', '2']);
    expect(cards[0].querySelector('.board-who').textContent).toBe('Bubblehead6 days · 1 perfect');
    expect(cards[1].querySelector('.board-who span').textContent).toBe('1 day');
    expect(cards[1].querySelector('.board-points').textContent).toBe('2150pts');
    expect(cards.map((c) => c.classList.contains('me'))).toEqual([false, true]);
  });
});
