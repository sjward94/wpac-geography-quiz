import { SupabaseRpc } from '../supabase/SupabaseRpc.js';

/** Turns server error codes into plain words. */
export const SESSION_ERROR_TEXT = Object.freeze({
  'no-session': 'No session with that code. Check the letters and try again.',
  closed: 'That session has closed.',
  'already-posted': 'Your results for this session were already sent from this phone.',
  'bad-name': 'Enter your Rank/Rate and last name, e.g. STS2 Smith (letters, numbers, spaces, . \' / -).',
  'bad-group': 'Enter a group name of 2 to 30 letters or numbers, e.g. Section 2.',
  'bad-title': 'Give the session a title of up to 60 characters.',
  'bad-questions': 'A session needs 5 to 50 questions, each about a different place.',
  'not-leader': 'Only the leader who started this session can see its results.',
  'not-admin': "That admin key isn't right.",
  full: 'Too many sessions right now. Try again in a few minutes.',
  network: "Couldn't reach the server. Check your signal and try again.",
});

export function sessionErrorText(code) {
  return SESSION_ERROR_TEXT[code] ?? 'Something went wrong. Try again.';
}

/** Group quiz sessions over the Supabase functions in supabase/sessions.sql. */
export class SessionClient {
  /** @param {{url: string, key: string}} config @param {{fetchFn?: typeof fetch}} [opts] */
  constructor(config, opts = {}) {
    this.rpc = new SupabaseRpc(config, opts);
  }

  /** @returns {Promise<{ok: boolean, code?: string, token?: string, error?: string}>} */
  /**
   * `points` (one per id) lets the server weigh each answer; see docs/scoring.md.
   * `modes` (one per id) only for a quiz that mixes question types.
   */
  create({ title, leader, group, mode, minutes, level, ids, modes, points, anonymous = false }) {
    return this.rpc.call('create_session', {
      p_title: title, p_leader: leader, p_group: group, p_mode: mode, p_minutes: minutes, p_level: level, p_ids: ids, p_anonymous: anonymous, p_points: points,
      ...(modes ? { p_modes: modes } : {}),
    });
  }

  /** @returns {Promise<{ok: boolean, code?: string, title?: string, leader?: string, group?: string, mode?: string, minutes?: number, ids?: string[], modes?: string[]|null, open?: boolean, error?: string}>} */
  get(code) {
    return this.rpc.call('get_session', { p_code: code });
  }

  /** Open sessions (last 3 hours) in the groups this phone has joined. */
  async openIn(groups) {
    if (!groups.length) return { ok: true, sessions: [] };
    const res = await this.rpc.call('open_sessions', { p_groups: groups });
    return Array.isArray(res) ? { ok: true, sessions: res } : { ok: false, error: res.error ?? 'network' };
  }

  /** @param {{code: string, name: string, device: string, answers: {id: string, ok: boolean, hint?: boolean}[], elapsedMs: number}} r */
  submit({ code, name, device, answers, elapsedMs }) {
    return this.rpc.call('submit_session_result', {
      p_code: code, p_name: name, p_device: device, p_answers: answers, p_elapsed_ms: Math.round(elapsedMs),
    });
  }

  /** @returns {Promise<{ok: boolean, open?: boolean, results?: object[], error?: string}>} token = leader token or admin key */
  results(code, token) {
    return this.rpc.call('session_results', { p_code: code, p_token: token });
  }

  close(code, token) {
    return this.rpc.call('close_session', { p_code: code, p_token: token });
  }

  /** @returns {Promise<{ok: boolean, sessions?: object[], error?: string}>} */
  adminSessions(key) {
    return this.rpc.call('admin_sessions', { p_key: key });
  }
}
