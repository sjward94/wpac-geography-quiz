/**
 * A copy of this phone's progress as one code to paste: a backup, or a way to move to another
 * phone or from Safari to the home screen app (on iPhone the two don't share storage).
 *
 * Code format: `WPG1.z.<base64url of gzipped JSON>`, or `WPG1.j.<base64url of JSON>` on
 * browsers without CompressionStream. JSON: `{ at: ISO time, data: { [storage key]: string } }`.
 */
const PREFIX = 'wpac-quiz:';
const CODE = /WPG1\.([zj])\.([A-Za-z0-9_-]+)/;
const PROGRESS = `${PREFIX}progress`;

/** What a backup carries. Keys ending in ":" are families (one entry per round type). */
export const BACKED_UP = Object.freeze([
  'progress', 'active-days', 'badges', 'lifetime-points', 'daily', 'daily-attempt', 'blitz-best', 'routes', 'best2:',
  'lists', 'lists-seq', 'quizzes', 'nickname', 'standings', 'level5',
].map((k) => PREFIX + k));

/**
 * What stays on the phone. `sessions` holds a real name, leader tokens and the admin key, so it
 * must never go into a code people send around. `device` identifies one phone to the leaderboard,
 * and `standing-sent` goes with it. The rest are display choices, tips already seen, or old
 * formats the stores convert on load.
 */
export const DEVICE_ONLY = Object.freeze([
  'sessions', 'device', 'standing-sent', 'standing-leaving', 'large-text', 'onboarded', 'install-tip', 'map-share',
  'quick-mode', 'effects', 'theme', 'level', 'my-list', 'last-seen-version',
].map((k) => PREFIX + k));

const isBackedUp = (key) => BACKED_UP.some((k) => (k.endsWith(':') ? key.startsWith(k) : key === k));

export class ProgressBackup {
  /** @param {Storage} storage @param {() => number} [now] */
  constructor(storage, now = () => Date.now()) {
    this.storage = storage;
    this.now = now;
  }

  /** @returns {Promise<string>} the code for everything on this phone now */
  async createCode() {
    const json = JSON.stringify({ at: new Date(this.now()).toISOString(), data: this.snapshot() });
    const bytes = new TextEncoder().encode(json);
    return globalThis.CompressionStream
      ? `WPG1.z.${toBase64Url(await pipe(bytes, new CompressionStream('gzip')))}`
      : `WPG1.j.${toBase64Url(bytes)}`;
  }

  /**
   * Reads a pasted code. Text around it and line breaks added by mail or chat apps are fine; a
   * code that was cut short is refused.
   * @returns {Promise<{at: string, started: number, data: object}|null>} null if it isn't a whole code
   */
  async readCode(text) {
    const match = CODE.exec(String(text ?? '').replace(/\s+/g, ''));
    if (!match) return null;
    try {
      const bytes = fromBase64Url(match[2]);
      const json = new TextDecoder().decode(match[1] === 'z' ? await pipe(bytes, new DecompressionStream('gzip')) : bytes);
      const { at, data } = JSON.parse(json);
      if (Number.isNaN(Date.parse(at)) || !isRecord(data)) return null;
      const kept = Object.fromEntries(Object.entries(data).filter(([k, v]) => isBackedUp(k) && typeof v === 'string'));
      if (kept[PROGRESS] !== undefined && !isRecord(JSON.parse(kept[PROGRESS]))) return null;
      return { at, started: startedIn(kept), data: kept };
    } catch {
      return null; // cut short or altered
    }
  }

  /** Places started on this phone. */
  started() { return startedIn(this.snapshot()); }

  /**
   * Replaces this phone's progress with a backup from `readCode`. If it doesn't all fit, puts back
   * what was here. The running app still holds the old progress, so reload straight after.
   * @returns {boolean} true once saved
   */
  restore({ data }) {
    const before = this.snapshot();
    try {
      this.replaceWith(data);
      return true;
    } catch {
      try { this.replaceWith(before); } catch { /* storage blocked: nothing was changed */ }
      return false;
    }
  }

  replaceWith(data) {
    for (const key of this.keys()) this.storage.removeItem(key);
    for (const [key, value] of Object.entries(data)) this.storage.setItem(key, value);
  }

  keys() {
    return Array.from({ length: this.storage.length }, (_, i) => this.storage.key(i)).filter(isBackedUp);
  }

  snapshot() {
    try {
      return Object.fromEntries(this.keys().map((k) => [k, this.storage.getItem(k)]));
    } catch {
      return {}; // storage blocked
    }
  }
}

function isRecord(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }

function startedIn(data) {
  try { return Object.keys(JSON.parse(data[PROGRESS] ?? '{}')).length; } catch { return 0; }
}

async function pipe(bytes, transform) {
  const writer = transform.writable.getWriter();
  // A bad code fails on both ends; the read below is the one that reports it.
  writer.write(bytes).catch(() => {});
  writer.close().catch(() => {});
  const chunks = [];
  const reader = transform.readable.getReader();
  for (let r = await reader.read(); !r.done; r = await reader.read()) chunks.push(r.value);
  const out = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
  chunks.reduce((at, c) => { out.set(c, at); return at + c.length; }, 0);
  return out;
}

function toBase64Url(bytes) {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

function fromBase64Url(text) {
  return Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));
}
