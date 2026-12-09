import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { compareVersions, whatsNew, versionLabel, SeenVersionStore } from '../../app/js/pwa/version.js';

const log = [
  { version: '1.2.0', date: '2026-12-20', notes: ['c'] },
  { version: '1.10.0', date: '2026-12-15', notes: ['b'] },
  { version: '1.0.0', date: '2026-12-09', notes: ['a'] },
];

describe('version helpers', () => {
  it('compares versions numerically, not as text', () => {
    expect(compareVersions('1.10.0', '1.9.0')).toBeGreaterThan(0);
    expect(compareVersions('1.0', '1.0.0')).toBe(0);
  });

  it('shows only versions newer than the one this device last saw', () => {
    expect(whatsNew(log, '1.0.0').map((e) => e.version)).toEqual(['1.2.0', '1.10.0']);
    expect(whatsNew(log, '1.10.0')).toEqual([]);
  });

  it('shows nothing on a first visit', () => {
    expect(whatsNew(log, null)).toEqual([]);
  });

  it('labels with the deploy date when known, else the release date', () => {
    expect(versionLabel(log)).toBe('v1.2.0 · Updated 20 Dec 2026');
    expect(versionLabel(log, { builtAt: '2026-12-21T03:00:00Z' })).toBe('v1.2.0 · Updated 21 Dec 2026');
  });

  it('survives blocked storage', () => {
    const s = new SeenVersionStore({ getItem: () => { throw new Error(); }, setItem: () => { throw new Error(); } });
    expect(s.get()).toBeNull();
    expect(() => s.set('1.0.0')).not.toThrow();
  });
});

describe('release bookkeeping', () => {
  const read = (p) => JSON.parse(readFileSync(resolve(process.cwd(), p), 'utf8'));

  it('keeps package.json in step with the newest changelog entry', () => {
    expect(read('app/changelog.json')[0].version).toBe(read('package.json').version);
  });

  it('lists the changelog newest first', () => {
    const versions = read('app/changelog.json').map((e) => e.version);
    expect([...versions].sort((a, b) => compareVersions(b, a))).toEqual(versions);
  });

  it('precaches every app module in the service worker', () => {
    const sw = readFileSync(resolve(process.cwd(), 'app/sw.js'), 'utf8');
    const files = readdirSync(resolve(process.cwd(), 'app/js'), { recursive: true }).filter((f) => f.endsWith('.js'));
    for (const file of files) expect(sw).toContain(`'js/${file.split(sep).join('/')}'`);
  });
});
