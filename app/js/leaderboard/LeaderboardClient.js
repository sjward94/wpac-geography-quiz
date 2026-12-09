const TIMEOUT_MS = 10_000;

/** Turns server error codes into plain words. */
export const ERROR_TEXT = Object.freeze({
  'already-posted': "Today's score from this phone is already on the board.",
  'bad-nickname': 'Nicknames are 2 to 20 letters, numbers, spaces, dots or underscores, starting with a letter or number.',
  'bad-day': "Only today's challenge can be posted.",
  network: "Couldn't reach the leaderboard. Check your signal and try again.",
});

export function errorText(code) {
  return ERROR_TEXT[code] ?? "The leaderboard didn't accept that. Try again later.";
}

/**
 * Talks to the Apps Script web app. POSTs use text/plain so the browser sends a
 * "simple" request with no CORS preflight (Apps Script can't answer preflights).
 */
export class LeaderboardClient {
  /** @param {string} url @param {{fetchFn?: typeof fetch}} [opts] */
  constructor(url, { fetchFn = (...a) => globalThis.fetch(...a) } = {}) {
    this.url = url;
    this.fetchFn = fetchFn;
  }

  /** @returns {Promise<{ok: boolean, error?: string}>} */
  post({ day, nickname, score, total, marks, device }) {
    return this.request(this.url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ day, nickname, score, total, marks, device }),
    });
  }

  /** @returns {Promise<{ok: boolean, week?: string, rows?: {nickname: string, points: number, days: number, perfect: number}[], error?: string}>} */
  week(week = null) {
    return this.request(week ? `${this.url}?week=${encodeURIComponent(week)}` : this.url, { method: 'GET' });
  }

  async request(url, init) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    try {
      const res = await this.fetchFn(url, { ...init, redirect: 'follow', signal: ctrl.signal });
      if (!res.ok) return { ok: false, error: 'network' };
      return await res.json();
    } catch {
      return { ok: false, error: 'network' };
    } finally {
      clearTimeout(timer);
    }
  }
}
