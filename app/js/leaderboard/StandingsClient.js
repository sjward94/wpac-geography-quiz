import { SupabaseRpc } from '../supabase/SupabaseRpc.js';

/** Plain words for the standings' refusal codes (the rest fall back to leaderboard wording). */
export const STANDINGS_ERROR_TEXT = Object.freeze({
  'too-fast': 'Your progress rose faster than the board allows in one day. It will catch up tomorrow.',
  full: 'The standings are full right now. Try again later.',
});

/**
 * Talks to the rank & medal standings functions in supabase/standings.sql.
 * The server works out the rank from the mastery score (journey points of the most possible) and the
 * Levels fully mastered (the gate); the app never sends a rank.
 */
export class StandingsClient {
  /** @param {{url: string, key: string}} config @param {{fetchFn?: typeof fetch}} [opts] */
  constructor(config, opts = {}) {
    this.rpc = new SupabaseRpc(config, opts);
  }

  /** @returns {Promise<{ok: boolean, rank_index?: number, error?: string}>} */
  async share({ device, nickname, mastered, journey = 0, journeyMax = 0, levelGate = 0, total, gold, silver, bronze }) {
    const res = await this.rpc.call('share_standing', {
      p_device: device, p_nickname: nickname, p_mastered: mastered, p_journey: journey, p_journey_max: journeyMax, p_level_gate: levelGate, p_total: total, p_gold: gold, p_silver: silver, p_bronze: bronze,
    });
    return okOrError(res);
  }

  /** @returns {Promise<{ok: boolean, error?: string}>} */
  async remove(device) {
    return okOrError(await this.rpc.call('remove_standing', { p_device: device }));
  }

  /** @returns {Promise<{ok: boolean, rows?: {nickname: string, rank_index: number, mastered: number, total: number, gold: number, silver: number, bronze: number, updated_at: string}[], error?: string}>} */
  async board() {
    return rows(await this.rpc.call('standings_board'));
  }

  /** @returns {Promise<{ok: boolean, rows?: {nickname: string, kind: 'joined'|'promotion'|'gold', rank_index: number|null, n: number, created_at: string}[], error?: string}>} */
  async feed() {
    return rows(await this.rpc.call('standings_feed'));
  }
}

function okOrError(res) {
  return res && typeof res.ok === 'boolean' && (res.ok || res.error) ? res : { ok: false, error: 'network' };
}

function rows(res) {
  return Array.isArray(res) ? { ok: true, rows: res } : { ok: false, error: res?.error ?? 'network' };
}
