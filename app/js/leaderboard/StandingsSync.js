/**
 * Keeps this phone's entry on the rank & medal standings up to date, only when the
 * player has opted in, and only when the rank, mastery or medal counts changed
 * since the last accepted post (so ordinary rounds don't call the server). The mastery
 * score alone doesn't trigger a post; it rides along when the rank changes.
 */
export class StandingsSync {
  /**
   * @param {{client: object, settings: object, snapshot: () => {mastered: number, journey: number, journeyMax: number, levelGate: number, total: number, rank: number, gold: number, silver: number, bronze: number}}} deps
   */
  constructor({ client, settings, snapshot }) {
    Object.assign(this, { client, settings, snapshot });
  }

  get shared() { return this.settings.standingsShared; }

  /** Opts in under a nickname and posts right away. Stays opted out if the server refuses. */
  async join(nickname) {
    this.settings.setNickname(nickname);
    const res = await this.post(this.snapshot(), nickname);
    if (res.ok) {
      this.settings.setStandingLeaving(false);
      this.settings.setStandingsShared(true);
    }
    return res;
  }

  /** Posts if opted in and something changed. Resolves null when there was nothing to send. */
  async sync() {
    if (this.settings.standingLeaving) return this.leave();
    if (!this.shared || !this.settings.nickname) return null;
    const snap = this.snapshot();
    if (signature(snap, this.settings.nickname) === this.settings.standingSent) return null;
    return this.post(snap, this.settings.nickname);
  }

  /** Takes this phone off the board. With no signal it opts out here at once and `sync` tries the server again later. */
  async leave() {
    const res = await this.client.remove(this.settings.deviceId);
    this.settings.setStandingsShared(false);
    this.settings.setStandingLeaving(!res.ok && res.error === 'network');
    return res;
  }

  async post(snap, nickname) {
    const res = await this.client.share({ ...snap, nickname, device: this.settings.deviceId });
    if (res.ok) this.settings.setStandingSent(signature(snap, nickname));
    return res;
  }
}

/**
 * Everything the board shows for this phone, as one string. The leading version changes when
 * what the server needs changes (v1.44.0: the mastery score; v1.46.0: Level gates), so every phone posts once after an update.
 */
export function signature({ mastered, total, rank = 0, gold, silver, bronze }, nickname) {
  return ['s3', nickname, rank, mastered, total, gold, silver, bronze].join('|');
}
