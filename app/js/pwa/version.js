/** Release info: app/changelog.json is the source of truth, newest entry first. */

/** Compares "1.2.3" style versions. Returns <0, 0 or >0. */
export function compareVersions(a, b) {
  const pa = String(a).split('.').map(Number);
  const pb = String(b).split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d;
  }
  return 0;
}

/** Entries newer than `lastSeen`; empty when lastSeen is unknown (first visit shows nothing). */
export function whatsNew(changelog, lastSeen) {
  if (!lastSeen) return [];
  return changelog.filter((e) => compareVersions(e.version, lastSeen) > 0);
}

/** "v1.0.0 · Updated 9 Dec 2026". Uses the deploy time when known, else the release date. */
export function versionLabel(changelog, build = null) {
  const latest = changelog[0];
  if (!latest) return '';
  const when = new Date(build?.builtAt ?? `${latest.date}T12:00:00Z`);
  const date = when.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  return `v${latest.version} · Updated ${date}`;
}

const SEEN_KEY = 'wpac-quiz:last-seen-version';

/** Remembers which version this device has seen, to show What's new once after an update. */
export class SeenVersionStore {
  constructor(storage) {
    this.storage = storage;
  }

  get() {
    try { return this.storage.getItem(SEEN_KEY); } catch { return null; }
  }

  set(version) {
    try { this.storage.setItem(SEEN_KEY, version); } catch { /* storage blocked */ }
  }
}
