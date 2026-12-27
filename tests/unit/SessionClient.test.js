import { describe, it, expect, vi } from 'vitest';
import { SessionClient, sessionErrorText } from '../../app/js/sessions/SessionClient.js';

const config = { url: 'https://abc.supabase.co/', key: 'sb_publishable_x' };
const reply = (body, ok = true) => vi.fn(async () => ({ ok, json: async () => body }));

describe('SessionClient', () => {
  it('creates a session through the create_session function', async () => {
    const fetchFn = reply({ ok: true, code: 'ABCDE', token: 't' });
    const c = new SessionClient(config, { fetchFn });
    expect(await c.create({ title: 'Drill', leader: 'LCDR Jones', group: 'Section 2', mode: 'map-click', minutes: 10, level: 2, ids: ['a'] }))
      .toEqual({ ok: true, code: 'ABCDE', token: 't' });
    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe('https://abc.supabase.co/rest/v1/rpc/create_session');
    expect(init.headers.apikey).toBe('sb_publishable_x');
    expect(JSON.parse(init.body)).toEqual({ p_title: 'Drill', p_leader: 'LCDR Jones', p_group: 'Section 2', p_mode: 'map-click', p_minutes: 10, p_level: 2, p_ids: ['a'], p_anonymous: false });
  });

  it('sends a type per question only for a mixed quiz', async () => {
    const fetchFn = reply({ ok: true });
    await new SessionClient(config, { fetchFn }).create({ ids: ['a', 'b'], mode: 'map-click', modes: ['map-click', 'type-name'] });
    expect(JSON.parse(fetchFn.mock.calls[0][1].body).p_modes).toEqual(['map-click', 'type-name']);
  });

  it('sends whole-millisecond times with results', async () => {
    const fetchFn = reply({ ok: true, score: 1, total: 5, group: { count: 1, avgPct: 20 } });
    await new SessionClient(config, { fetchFn }).submit({ code: 'ABCDE', name: 'STS2 Smith', device: 'dev-1234', answers: [{ id: 'a', ok: true }], elapsedMs: 1234.6 });
    expect(JSON.parse(fetchFn.mock.calls[0][1].body)).toMatchObject({ p_code: 'ABCDE', p_elapsed_ms: 1235, p_answers: [{ id: 'a', ok: true }] });
  });

  it('skips the server when the phone has joined no groups, and wraps the open list', async () => {
    const fetchFn = reply([{ code: 'ABCDE' }]);
    const c = new SessionClient(config, { fetchFn });
    expect(await c.openIn([])).toEqual({ ok: true, sessions: [] });
    expect(fetchFn).not.toHaveBeenCalled();
    expect(await c.openIn(['Section 2'])).toEqual({ ok: true, sessions: [{ code: 'ABCDE' }] });
  });

  it('reports network trouble instead of throwing', async () => {
    const c = new SessionClient(config, { fetchFn: vi.fn(async () => { throw new Error('offline'); }) });
    expect(await c.get('ABCDE')).toEqual({ ok: false, error: 'network' });
    expect(await c.openIn(['x'])).toEqual({ ok: false, error: 'network' });
    expect(sessionErrorText('network')).toContain('signal');
    expect(sessionErrorText('weird')).toBe('Something went wrong. Try again.');
  });
});
