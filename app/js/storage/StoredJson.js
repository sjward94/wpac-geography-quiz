/**
 * One JSON value in localStorage that several open tabs (or a tab and the installed app) may share.
 * Each store keeps its data in memory, so before changing it, it asks `changed()` and reloads if
 * another tab has saved since; otherwise saving would wipe what that tab did.
 */
export class StoredJson {
  /** @param {Storage} storage @param {string} key */
  constructor(storage, key) {
    Object.assign(this, { storage, key });
    this.raw = null; // the text this tab last read or saved
  }

  /** @returns {any} the parsed value, or null when missing, corrupt or blocked */
  read() {
    try {
      this.raw = this.storage.getItem(this.key);
      return JSON.parse(this.raw);
    } catch {
      return null;
    }
  }

  /** Whether another tab has saved something else. Blocked or cleared storage never counts, so memory isn't lost. */
  changed() {
    try {
      const now = this.storage.getItem(this.key);
      return now != null && now !== this.raw;
    } catch {
      return false;
    }
  }

  /** @returns {boolean} true once saved */
  write(value) {
    try {
      const raw = JSON.stringify(value);
      this.storage.setItem(this.key, raw);
      this.raw = raw;
      return true;
    } catch {
      return false; // storage blocked or full: carries on in memory
    }
  }
}
