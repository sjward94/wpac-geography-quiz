/**
 * Gets finished session results to the leader even when the signal drops: each result is saved on
 * the phone first and stays there until the server answers. SessionStore holds them; they carry a
 * name, so they never go into a progress backup.
 */
export class SessionOutbox {
  /**
   * @param {{client: object, store: import('./SessionStore.js').SessionStore, onSettled?: (entry: object, res: object) => void}} deps
   *   onSettled: a result was delivered or refused for good (not called for network trouble)
   */
  constructor({ client, store, onSettled = () => {} }) {
    Object.assign(this, { client, store, onSettled });
    this.sending = new Map(); // code -> promise, so two triggers never send the same result twice
  }

  /** Saves a result, then tries to send it. @param {{payload: object, title: string, result: {score: number, total: number}}} entry */
  add(entry) {
    this.store.addPending(entry);
    return this.send(entry);
  }

  send(entry) {
    const { code } = entry.payload;
    if (!this.sending.has(code)) {
      this.sending.set(code, this.deliver(entry).finally(() => this.sending.delete(code)));
    }
    return this.sending.get(code);
  }

  async deliver(entry) {
    const { code } = entry.payload;
    const res = await this.client.submit(entry.payload);
    if (!res.ok && res.error === 'network') return res; // stays saved for the next try
    if (res.ok || res.error === 'already-posted') this.store.markDone(code, entry.result);
    this.store.removePending(code);
    this.onSettled(entry, res);
    return res;
  }

  /** Tries everything still waiting: when the menu opens, the signal returns or the app comes back. */
  flush() {
    return Promise.all(this.store.pending.map((entry) => this.send(entry)));
  }
}
