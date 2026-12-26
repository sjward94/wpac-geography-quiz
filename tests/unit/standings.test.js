import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { StandingsClient } from '../../app/js/leaderboard/StandingsClient.js';
import { StandingsSync, signature } from '../../app/js/leaderboard/StandingsSync.js';
import { feedLine, masteryPercent, rankAt, timeAgo } from '../../app/js/leaderboard/standingsText.js';
import { Settings } from '../../app/js/storage/Settings.js';
import { RANKS, rankFor, GATE_CAPS } from '../../app/js/quiz/achievements.js';
import { JOURNEY_POINTS } from '../../app/js/quiz/learningPath.js';
import { medalTierCounts, MEDALS, MEDAL_TIER_MAX } from '../../app/js/quiz/medals.js';

const config = { url: 'https://abc.supabase.co', key: 'sb_publishable_x' };
const reply = (body, ok = true) => vi.fn(async () => ({ ok, json: async () => body }));
const memoryStorage = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};

describe('StandingsClient', () => {
  it('sends the mastery score, mastered/total and medal counts, never a rank', async () => {
    const fetchFn = reply({ ok: true, rank_index: 3 });
    const c = new StandingsClient(config, { fetchFn });
    expect(await c.share({ device: 'dev-12345678', nickname: 'N', mastered: 12, journey: 4000, journeyMax: 98438, levelGate: 1, total: 382, gold: 1, silver: 2, bronze: 3 })).toEqual({ ok: true, rank_index: 3 });
    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe('https://abc.supabase.co/rest/v1/rpc/share_standing');
    expect(JSON.parse(init.body)).toEqual({ p_device: 'dev-12345678', p_nickname: 'N', p_mastered: 12, p_journey: 4000, p_journey_max: 98438, p_level_gate: 1, p_total: 382, p_gold: 1, p_silver: 2, p_bronze: 3 });
  });

  it('passes on refusals and turns odd replies into network errors', async () => {
    expect(await new StandingsClient(config, { fetchFn: reply({ ok: false, error: 'too-fast' }) }).share({})).toEqual({ ok: false, error: 'too-fast' });
    expect(await new StandingsClient(config, { fetchFn: reply(null) }).remove('d')).toEqual({ ok: false, error: 'network' });
    expect(await new StandingsClient(config, { fetchFn: reply({}, false) }).board()).toEqual({ ok: false, error: 'network' });
  });

  it('reads the board and feed as rows', async () => {
    const rows = [{ nickname: 'A', rank_index: 2 }];
    expect(await new StandingsClient(config, { fetchFn: reply(rows) }).feed()).toEqual({ ok: true, rows });
  });
});

describe('StandingsSync', () => {
  const snap = { mastered: 10, total: 100, gold: 0, silver: 1, bronze: 2 };
  const make = (shareRes = { ok: true }) => {
    const settings = new Settings(memoryStorage(), null);
    const client = { share: vi.fn(async () => shareRes), remove: vi.fn(async () => ({ ok: true })) };
    const current = { ...snap };
    return { settings, client, current, sync: new StandingsSync({ client, settings, snapshot: () => ({ ...current }) }) };
  };

  it('posts nothing until the player opts in', async () => {
    const { sync, client } = make();
    expect(await sync.sync()).toBeNull();
    expect(client.share).not.toHaveBeenCalled();
  });

  it('opts in on join and then posts only when something changed', async () => {
    const { sync, client, settings, current } = make();
    expect(await sync.join('Sub Hunter')).toEqual({ ok: true });
    expect(settings.standingsShared).toBe(true);
    expect(client.share).toHaveBeenCalledWith({ ...snap, nickname: 'Sub Hunter', device: settings.deviceId });
    expect(await sync.sync()).toBeNull();
    current.gold = 1;
    await sync.sync();
    expect(client.share).toHaveBeenCalledTimes(2);
  });

  it('stays opted out when the server refuses the join', async () => {
    const { sync, settings } = make({ ok: false, error: 'bad-nickname' });
    expect(await sync.join('!')).toEqual({ ok: false, error: 'bad-nickname' });
    expect(settings.standingsShared).toBe(false);
  });

  it('retries after a refusal (e.g. too fast today) instead of marking it sent', async () => {
    const { sync, client, settings } = make({ ok: false, error: 'too-fast' });
    settings.setNickname('N');
    settings.setStandingsShared(true);
    await sync.sync();
    await sync.sync();
    expect(client.share).toHaveBeenCalledTimes(2);
  });

  it('leaving removes the entry and forgets what was sent', async () => {
    const { sync, client, settings } = make();
    await sync.join('N');
    await sync.leave();
    expect(client.remove).toHaveBeenCalledWith(settings.deviceId);
    expect(settings.standingsShared).toBe(false);
    expect(settings.standingSent).toBeNull();
    expect(signature(snap, 'N')).toBe('s3|N|0|10|100|0|1|2');
  });
});

describe('leaving the standings with no signal', () => {
  it('tries again until the server has removed the entry', async () => {
    // Regression: it opted out on the phone only, so the entry stayed on the board.
    const settings = new Settings(memoryStorage(), null);
    const client = { share: vi.fn(async () => ({ ok: true })), remove: vi.fn(async () => ({ ok: false, error: 'network' })) };
    const sync = new StandingsSync({ client, settings, snapshot: () => ({ mastered: 1, total: 100, gold: 0, silver: 0, bronze: 0 }) });
    await sync.join('N');
    await sync.leave();
    expect(settings.standingsShared).toBe(false);
    expect(settings.standingLeaving).toBe(true);
    client.remove.mockResolvedValue({ ok: true });
    await sync.sync();
    expect(client.remove).toHaveBeenCalledTimes(2);
    expect(settings.standingLeaving).toBe(false);
    await sync.sync();
    expect(client.remove).toHaveBeenCalledTimes(2);
    expect(client.share).toHaveBeenCalledTimes(1);
  });
});

describe('standings text', () => {
  it('describes promotions, gold medals and joiners', () => {
    expect(feedLine({ nickname: 'Sub Hunter', kind: 'promotion', rank_index: 12, n: 1 })).toEqual({ text: 'Sub Hunter made LCDR (Lieutenant Commander)' });
    expect(feedLine({ nickname: 'A', kind: 'gold', n: 2 }).text).toBe('A earned 2 gold medals');
    expect(feedLine({ nickname: 'A', kind: 'gold', n: 1 }).text).toBe('A earned a gold medal');
    expect(feedLine({ nickname: 'A', kind: 'joined', rank_index: 0 }).text).toBe('A joined the standings as SR');
  });

  it('clamps odd rank indexes to the ladder', () => {
    expect(rankAt(99).abbr).toBe('FADM');
    expect(rankAt(-1).abbr).toBe('SR');
  });

  it('never shows 100% before every place is mastered', () => {
    expect(masteryPercent({ mastered: 353, total: 354 })).toBe('99%');
    expect(masteryPercent({ mastered: 354, total: 354 })).toBe('100%');
  });

  it('says how long ago in plain words', () => {
    const now = Date.parse('2026-12-11T12:00:00Z');
    expect(timeAgo('2026-12-11T11:59:30Z', now)).toBe('just now');
    expect(timeAgo('2026-12-11T11:30:00Z', now)).toBe('30 min ago');
    expect(timeAgo('2026-12-11T07:00:00Z', now)).toBe('5 h ago');
    expect(timeAgo('2026-12-10T10:00:00Z', now)).toBe('yesterday');
    expect(timeAgo('2026-12-07T12:00:00Z', now)).toBe('4 days ago');
  });
});

describe('rank rules shared with the server', () => {
  it('the SQL rank ladder and points per place match RANKS and JOURNEY_POINTS', () => {
    const sql = readFileSync(resolve(process.cwd(), 'supabase/rank_score.sql'), 'utf8');
    const latest = readFileSync(resolve(process.cwd(), 'supabase/rank_ladder_gates.sql'), 'utf8');
    const ladder = latest.match(/unnest\(array\[([\d.,\s]+)\]::numeric\[\]\)/)[1].split(',').map(Number);
    expect(ladder).toEqual(RANKS.map((r) => r.pct));
    expect(latest.match(/array\[([\d,\s]+)\]::smallint\[\]/)[1].split(',').map(Number)).toEqual([...GATE_CAPS]);
    expect(Number(sql.match(/standings_journey_points\(\) returns int[\s\S]*?select (\d+)/)[1])).toBe(JOURNEY_POINTS);
  });

  it('the score alone does not trigger a post; a rank change does', () => {
    const snap = { mastered: 10, total: 100, gold: 0, silver: 1, bronze: 2 };
    expect(signature({ ...snap, journey: 50 }, 'N')).toBe(signature({ ...snap, journey: 51 }, 'N'));
    expect(signature({ ...snap, rank: 2 }, 'N')).not.toBe(signature({ ...snap, rank: 3 }, 'N'));
  });

  it('the SQL medal cap matches MEDAL_TIER_MAX and fits every medal family', () => {
    const sql = readFileSync(resolve(process.cwd(), 'supabase/standings_medal_cap.sql'), 'utf8');
    expect(Number(sql.match(/standings_medal_cap\(\) returns int[\s\S]*?select (\d+)/)[1])).toBe(MEDAL_TIER_MAX);
    for (const col of ['gold', 'silver', 'bronze']) expect(sql).toContain(`check (${col} between 0 and ${MEDAL_TIER_MAX})`);
    expect(MEDALS.length).toBeLessThanOrEqual(MEDAL_TIER_MAX);
  });

  it('regression: a score of exactly 58% is RDML, not CAPT (float rounding)', () => {
    expect(rankFor({ journey: 58, journeyMax: 100, levels: {} }).name).toBe('Rear Admiral (lower half)');
  });

  it('counts held medals by tier', () => {
    expect(medalTierCounts(['strait:gold', 'strait:silver', 'sea:silver', 'x:bronze', 'bad'])).toEqual({ gold: 1, silver: 2, bronze: 1 });
  });
});
