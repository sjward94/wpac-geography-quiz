import { describe, it, expect, vi } from 'vitest';
import { offlineStatus, OfflineWatcher, ESSENTIALS } from '../../app/js/pwa/OfflineStatus.js';

const base = 'https://x.test/app/';
const cacheWith = (files) => ({ match: vi.fn(async (url) => (files.some((f) => url === base + f) ? {} : undefined)) });

describe('offlineStatus', () => {
  it('is ready only when a worker controls the page and every essential file is cached', async () => {
    expect(await offlineStatus({ sw: { controller: {} }, cacheStorage: cacheWith(ESSENTIALS), base })).toBe('ready');
    expect(await offlineStatus({ sw: { controller: {} }, cacheStorage: cacheWith(ESSENTIALS.slice(1)), base })).toBe('saving');
    expect(await offlineStatus({ sw: { controller: null }, cacheStorage: cacheWith(ESSENTIALS), base })).toBe('saving');
  });

  it('reports unsupported browsers', async () => {
    expect(await offlineStatus({ sw: undefined, cacheStorage: undefined, base })).toBe('unsupported');
  });
});

describe('OfflineWatcher', () => {
  it('re-checks until ready and reports each change once', async () => {
    const results = ['saving', 'saving', 'ready'];
    const onChange = vi.fn();
    const pending = [];
    const timers = { setTimeout: (fn) => pending.push(fn) };
    const w = new OfflineWatcher(onChange, { check: async () => results.shift(), timers });
    await w.poll();
    await pending.shift()();
    await pending.shift()();
    expect(onChange.mock.calls.map(([s]) => s)).toEqual(['saving', 'ready']);
    expect(pending).toHaveLength(0);
  });

  it('says so when it gives up, and can start over', async () => {
    const pending = [];
    const onChange = vi.fn();
    const w = new OfflineWatcher(onChange, { check: async () => 'saving', maxTries: 2, timers: { setTimeout: (fn) => pending.push(fn) } });
    await w.poll();
    await pending.shift()();
    expect(pending).toHaveLength(0);
    expect(onChange).toHaveBeenLastCalledWith('failed');
    w.retry();
    await Promise.resolve();
    expect(onChange).toHaveBeenLastCalledWith('saving');
  });
});
