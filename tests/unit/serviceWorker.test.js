import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const source = readFileSync(resolve(process.cwd(), 'app/sw.js'), 'utf8');

/** Runs sw.js with a fake network and cache, and returns what its install did. */
async function install(respond) {
  const handlers = {};
  const saved = new Set();
  const caches = { open: async () => ({ put: async (a) => { saved.add(a); } }), delete: vi.fn(async () => { saved.clear(); }) };
  const fetch = vi.fn(async (req) => respond(req.url));
  class Request { constructor(url) { this.url = url; } }
  new Function('self', 'caches', 'fetch', 'Request', 'setTimeout', source)(
    { addEventListener: (type, fn) => { handlers[type] = fn; } }, caches, fetch, Request, (fn) => fn());
  let done;
  handlers.install({ waitUntil: (p) => { done = p; } });
  const failed = await done.then(() => false, () => true);
  return { failed, saved, caches, fetch };
}

describe('service worker install', () => {
  it('fails, keeping no partial copy, when one file never downloads', async () => {
    const r = await install((url) => ({ ok: !url.endsWith('RanksView.js'), status: 503 }));
    expect(r.failed).toBe(true);
    expect(r.saved.size).toBe(0);
    expect(r.fetch.mock.calls.filter(([q]) => q.url.endsWith('RanksView.js'))).toHaveLength(3);
  });

  it('gets past a download that fails once', async () => {
    let dropped = false;
    const r = await install((url) => {
      if (url.endsWith('RanksView.js') && !dropped) { dropped = true; throw new TypeError('Failed to fetch'); }
      return { ok: true };
    });
    expect(r.failed).toBe(false);
    expect([...r.saved].some((a) => a.endsWith('RanksView.js'))).toBe(true);
  });
});
