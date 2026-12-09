import { describe, it, expect, vi } from 'vitest';
import { LeaderboardClient, errorText } from '../../app/js/leaderboard/LeaderboardClient.js';
import { LEADERBOARD_URL } from '../../app/js/leaderboard/config.js';

describe('LeaderboardClient', () => {
  it('posts as text/plain JSON (no CORS preflight) and follows the Apps Script redirect', async () => {
    const fetchFn = vi.fn(async () => ({ ok: true, json: async () => ({ ok: true }) }));
    const c = new LeaderboardClient('https://script.google.com/macros/s/X/exec', { fetchFn });
    expect(await c.post({ day: '2026-12-09', nickname: 'N', score: 8, total: 10, marks: '', device: 'd' })).toEqual({ ok: true });
    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe('https://script.google.com/macros/s/X/exec');
    expect(init).toMatchObject({ method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' } });
    expect(JSON.parse(init.body)).toEqual({ day: '2026-12-09', nickname: 'N', score: 8, total: 10, marks: '', device: 'd' });
  });

  it('reports network trouble as an error code with plain words', async () => {
    const c = new LeaderboardClient('u', { fetchFn: async () => { throw new Error('offline'); } });
    const res = await c.week('2026-W50');
    expect(res).toEqual({ ok: false, error: 'network' });
    expect(errorText(res.error)).toContain('signal');
  });

  it('is either off or pointed at an Apps Script web app', () => {
    expect(LEADERBOARD_URL === '' || /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(LEADERBOARD_URL)).toBe(true);
  });
});
