import { SupabaseRpc } from '../supabase/SupabaseRpc.js';

/** Turns server error codes into plain words. */
export const ERROR_TEXT = Object.freeze({
  'already-posted': "Today's score from this phone is already on the board.",
  'bad-nickname': 'Nicknames are 2 to 20 letters, numbers, spaces, dots or underscores, starting with a letter or number.',
  'bad-day': "Only today's challenge can be posted.",
  network: "Couldn't reach the leaderboard. Check your signal and try again.",
  full: 'The leaderboard is full for today. Try again tomorrow.',
});

export function errorText(code) {
  return ERROR_TEXT[code] ?? "The leaderboard didn't accept that. Try again later.";
}

/**
 * Talks to the leaderboard's two Supabase database functions over the REST API,
 * with the project's publishable key.
 */
export class LeaderboardClient {
  /** @param {{url: string, key: string}} config @param {{fetchFn?: typeof fetch}} [opts] */
  constructor(config, opts = {}) {
    this.rpc = new SupabaseRpc(config, opts);
  }

  /** @returns {Promise<{ok: boolean, week?: string, error?: string}>} */
  async post({ day, nickname, score, total, marks, device }) {
    const res = await this.rpc.call('post_daily_score', {
      p_day: day, p_nickname: nickname, p_score: score, p_total: total, p_marks: marks, p_device: device,
    });
    return res.ok === false && !res.error ? { ok: false, error: 'network' } : res;
  }

  /** @returns {Promise<{ok: boolean, rows?: {nickname: string, points: number, days: number, perfect: number}[], error?: string}>} */
  async week(week = null) {
    const rows = await this.rpc.call('weekly_leaderboard', week ? { p_week: week } : {});
    return Array.isArray(rows) ? { ok: true, rows } : { ok: false, error: rows.error ?? 'network' };
  }
}
