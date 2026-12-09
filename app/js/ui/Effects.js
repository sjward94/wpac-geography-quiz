/**
 * Short sound and vibration on right and wrong answers. Tones are generated with
 * Web Audio (no sound files). Muted with Settings.effects; vibration only where the
 * browser supports it (Android; iPhones ignore it).
 */
export class Effects {
  /**
   * @param {{ effects: boolean }} settings
   * @param {object} [deps]
   * @param {Navigator} [deps.nav]
   * @param {() => AudioContext|null} [deps.audio] creates the audio context on first use
   */
  constructor(settings, { nav = globalThis.navigator, audio = defaultAudio } = {}) {
    Object.assign(this, { settings, nav, makeAudio: audio });
    this.ctx = null;
  }

  /** Plays the cue for an answer. Skips and give-ups stay quiet. */
  answer({ correct, chosenId, gaveUp }) {
    if (!this.settings?.effects || gaveUp || chosenId == null) return;
    try { this.nav?.vibrate?.(correct ? 25 : [60, 50, 60]); } catch { /* not allowed */ }
    if (correct) this.tones([[660, 0, 0.09], [880, 0.09, 0.12]], 'sine');
    else this.tones([[196, 0, 0.22]], 'square', 0.05);
  }

  /** @param {[number, number, number][]} notes [frequency Hz, start s, length s] */
  tones(notes, type, volume = 0.12) {
    try {
      this.ctx ??= this.makeAudio();
      if (!this.ctx) return;
      if (this.ctx.state === 'suspended') this.ctx.resume?.();
      const t0 = this.ctx.currentTime;
      for (const [freq, start, length] of notes) {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = type;
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(volume, t0 + start);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + start + length);
        osc.connect(gain).connect(this.ctx.destination);
        osc.start(t0 + start);
        osc.stop(t0 + start + length + 0.02);
      }
    } catch { /* audio unavailable */ }
  }
}

function defaultAudio() {
  const Ctx = globalThis.AudioContext ?? globalThis.webkitAudioContext;
  return Ctx ? new Ctx() : null;
}
