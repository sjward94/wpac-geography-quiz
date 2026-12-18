/**
 * Keeps this phone's entry on the rank & medal standings up to date, only when the
 * player has opted in, and only when the rank, mastery or medal counts changed
 * since the last accepted post (so ordinary rounds don't call the server). Path steps
 * alone don't trigger a post; they ride along when the rank changes.
 */
export class StandingsSync {
  /**
   * @param {{client: object, settings: object, snapshot: () => {mastered: number, steps: number, total: number, rank: number, gold: number, silver: number, bronze: number}}} deps
   */
  constructor({ client, settings, snapshot }) {
    Object.assign(this, { client, settings, snapshot });
  }

  get shared() { return this.settings.standingsShared; }

  /** Opts in under a nickname and posts right away. Stays opted out if the server refuses. */
  async join(nickname) {
    this.settings.setNickname(nickname);
    const res = await this.post(this.snapshot(), nickname);
    if (res.ok) this.settings.setStandingsShared(true);
    return res;
  }

  /** Posts if opted in and something changed. Resolves null when there was nothing to send. */
  async sync() {
    if (!this.shared || !this.settings.nickname) return null;
    const snap = this.snapshot();
    if (signature(snap, this.settings.nickname) === this.settings.standingSent) return null;
    return this.post(snap, this.settings.nickname);
  }

  /** Takes this phone off the board. Opts out locally even if the server can't be reached. */
  async leave() {
    const res = await this.client.remove(this.settings.deviceId);
    this.settings.setStandingsShared(false);
    return res;
  }

  async post(snap, nickname) {
    const res = await this.client.share({ ...snap, nickname, device: this.settings.deviceId });
    if (res.ok) this.settings.setStandingSent(signature(snap, nickname));
    return res;
  }
}

/** Everything the board shows for this phone, as one string. */
export function signature({ mastered, total, rank = 0, gold, silver, bronze }, nickname) {
  return [nickname, rank, mastered, total, gold, silver, bronze].join('|');
}
