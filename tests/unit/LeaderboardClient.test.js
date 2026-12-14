import { describe, it, expect, vi } from 'vitest';
import { LeaderboardClient, errorText } from '../../app/js/leaderboard/LeaderboardClient.js';
import { LEADERBOARD } from '../../app/js/leaderboard/config.js';

const config = { url: 'https://abc.supabase.co/', key: 'sb_publishable_x' };
const reply = (body, ok = true) => vi.fn(async () => ({ ok, json: async () => body }));

describe('LeaderboardClient (Supabase)', () => {
  it('posts the score to the post_daily_score function with the publishable key', async () => {
    const fetchFn = reply({ ok: true, week: '2026-W50' });
    const c = new LeaderboardClient(config, { fetchFn });
    expect(await c.post({ day: '2026-12-09', nickname: 'N', score: 8, total: 10, marks: '🟩', device: 'd' })).toEqual({ ok: true, week: '2026-W50' });
    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe('https://abc.supabase.co/rest/v1/rpc/post_daily_score');
    expect(init.headers).toEqual({ apikey: 'sb_publishable_x', 'Content-Type': 'application/json' });
    expect(JSON.parse(init.body)).toEqual({ p_day: '2026-12-09', p_nickname: 'N', p_score: 8, p_total: 10, p_marks: '🟩', p_device: 'd' });
  });

  it("passes on the database's refusal reason", async () => {
    const c = new LeaderboardClient(config, { fetchFn: reply({ ok: false, error: 'already-posted' }) });
    expect(await c.post({})).toEqual({ ok: false, error: 'already-posted' });
  });

  it('reads the week as rows', async () => {
    const rows = [{ nickname: 'A', points: 9, days: 1, perfect: 0 }];
    const c = new LeaderboardClient(config, { fetchFn: reply(rows) });
    expect(await c.week()).toEqual({ ok: true, rows });
  });

  it("asks for the player's local week, not the server's UTC week", async () => {
    // Regression: Sunday 13 Dec 2026, 6 pm in Washington state is already Monday in UTC,
    // so the server's default week was the new, empty W51 and the board said "No scores yet".
    const tz = process.env.TZ;
    process.env.TZ = 'America/Los_Angeles';
    try {
      const fetchFn = reply([]);
      const c = new LeaderboardClient(config, { fetchFn, now: () => Date.parse('2026-12-14T02:00:00Z') });
      await c.week();
      expect(JSON.parse(fetchFn.mock.calls[0][1].body)).toEqual({ p_week: '2026-W50' });
    } finally {
      process.env.TZ = tz;
      if (tz === undefined) delete process.env.TZ;
    }
  });

  it('asks for a named week when given one', async () => {
    const fetchFn = reply([]);
    await new LeaderboardClient(config, { fetchFn }).week('2026-W49');
    expect(JSON.parse(fetchFn.mock.calls[0][1].body)).toEqual({ p_week: '2026-W49' });
  });

  it('reports network trouble and HTTP errors as plain words', async () => {
    const down = new LeaderboardClient(config, { fetchFn: async () => { throw new Error('offline'); } });
    const res = await down.week();
    expect(res).toEqual({ ok: false, error: 'network' });
    expect(errorText(res.error)).toContain('signal');
    expect(await new LeaderboardClient(config, { fetchFn: reply({}, false) }).post({})).toEqual({ ok: false, error: 'network' });
  });

  it('is either off or pointed at a Supabase project with a publishable key', () => {
    const off = LEADERBOARD.url === '' && LEADERBOARD.key === '';
    const on = /^https:\/\/[a-z0-9]+\.supabase\.co$/.test(LEADERBOARD.url) && LEADERBOARD.key.startsWith('sb_publishable_');
    expect(off || on).toBe(true);
  });
});
