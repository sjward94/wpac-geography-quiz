import { describe, it, expect, beforeEach, vi } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { ProgressBackup, BACKED_UP, DEVICE_ONLY } from '../../app/js/storage/ProgressBackup.js';
import { ProgressStore } from '../../app/js/storage/ProgressStore.js';
import { ListsStore } from '../../app/js/storage/ListsStore.js';
import { SessionStore } from '../../app/js/sessions/SessionStore.js';

function playedPhone() {
  new ProgressStore(localStorage).record('guam', { correct: true, mode: 'map-click' });
  new ListsStore(localStorage).create('Straits – à étudier');
  localStorage.setItem('wpac-quiz:best2:map-click:strait', '{"score":50}');
}

describe('ProgressBackup', () => {
  let backup;
  beforeEach(() => { localStorage.clear(); backup = new ProgressBackup(localStorage, () => Date.UTC(2026, 11, 25)); });

  it('moves progress to another device through a pasted code', async () => {
    playedPhone();
    const before = { ...localStorage };
    const code = await backup.createCode();
    localStorage.clear();
    localStorage.setItem('wpac-quiz:best2:type-name:sea', '{"score":10}');
    // Mail and chat apps add text around the code and wrap long lines.
    const pasted = `My backup:\n${code.replace(/(.{60})/g, '$1\r\n')}\n`;
    const found = await backup.readCode(pasted);
    expect(found).toMatchObject({ at: '2026-12-25T00:00:00.000Z', started: 1 });
    expect(backup.restore(found)).toBe(true);
    expect({ ...localStorage }).toEqual(before);
  });

  it('refuses a code that was cut short', async () => {
    playedPhone();
    const code = await backup.createCode();
    expect(await backup.readCode(code.slice(0, -20))).toBeNull();
    expect(await backup.readCode('hello')).toBeNull();
  });

  it('never puts names, leader tokens, the admin key or the phone id in a code', async () => {
    playedPhone();
    const sessions = new SessionStore(localStorage);
    sessions.setName('LCDR Jones');
    sessions.setAdminKey('admin-secret');
    localStorage.setItem('wpac-quiz:device', 'phone-id-1234');
    const { data } = await backup.readCode(await backup.createCode());
    expect(JSON.stringify(data)).not.toMatch(/Jones|admin-secret|phone-id/);
  });

  it('works on browsers without compression', async () => {
    playedPhone();
    vi.stubGlobal('CompressionStream', undefined);
    const code = await backup.createCode();
    vi.unstubAllGlobals();
    expect(code).toMatch(/^WPG1\.j\./);
    expect((await backup.readCode(code)).started).toBe(1);
  });

  it('puts the old progress back when the backup does not fit', async () => {
    playedPhone();
    const found = await backup.readCode(await backup.createCode());
    const data = new Map([['wpac-quiz:progress', '{"palau":{"seen":1}}']]);
    const full = {
      get length() { return data.size; }, key: (i) => [...data.keys()][i], getItem: (k) => data.get(k) ?? null, removeItem: (k) => data.delete(k),
      setItem: (k, v) => { if (v.includes('guam')) throw new Error('QuotaExceededError'); data.set(k, v); },
    };
    expect(new ProgressBackup(full).restore(found)).toBe(false);
    expect(Object.fromEntries(data)).toEqual({ 'wpac-quiz:progress': '{"palau":{"seen":1}}' });
  });

  it('has a decision, backed up or not, for everything the app saves', () => {
    const dir = resolve(process.cwd(), 'app/js');
    const saved = readdirSync(dir, { recursive: true }).filter((f) => f.endsWith('.js'))
      .flatMap((f) => readFileSync(resolve(dir, f), 'utf8').match(/'wpac-quiz:[^']+'/g) ?? []).map((k) => k.slice(1, -1));
    expect(saved.length).toBeGreaterThan(20);
    expect(saved.filter((k) => !BACKED_UP.includes(k) && !DEVICE_ONLY.includes(k))).toEqual([]);
  });
});
