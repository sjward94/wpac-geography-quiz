const TIMEOUT_MS = 10_000;

/**
 * Calls Supabase database functions over the REST API with the project's publishable key.
 * Never throws: a network failure, timeout or HTTP error becomes {ok: false, error: 'network'}.
 */
export class SupabaseRpc {
  /** @param {{url: string, key: string}} config @param {{fetchFn?: typeof fetch}} [opts] */
  constructor({ url, key }, { fetchFn = (...a) => globalThis.fetch(...a) } = {}) {
    this.url = url.replace(/\/$/, '');
    this.key = key;
    this.fetchFn = fetchFn;
  }

  /** @returns {Promise<any>} the function's JSON result */
  async call(name, body = {}) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    try {
      const res = await this.fetchFn(`${this.url}/rest/v1/rpc/${name}`, {
        method: 'POST',
        headers: { apikey: this.key, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: ctrl.signal,
      });
      if (!res.ok) return { ok: false, error: 'network' };
      return await res.json();
    } catch {
      return { ok: false, error: 'network' };
    } finally {
      clearTimeout(timer);
    }
  }
}
