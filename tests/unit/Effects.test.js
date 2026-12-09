import { describe, it, expect, vi } from 'vitest';
import { Effects } from '../../app/js/ui/Effects.js';

function fakeAudio() {
  const oscillators = [];
  const ctx = {
    state: 'running', currentTime: 0, destination: {},
    createOscillator: () => { const o = { frequency: {}, connect: (g) => g, start: vi.fn(), stop: vi.fn() }; oscillators.push(o); return o; },
    createGain: () => ({ gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() }, connect: (d) => d }),
  };
  return { ctx, oscillators };
}

describe('Effects', () => {
  const setup = (effects = true) => {
    const { ctx, oscillators } = fakeAudio();
    const nav = { vibrate: vi.fn() };
    const fx = new Effects({ effects }, { nav, audio: () => ctx });
    return { fx, nav, oscillators };
  };

  it('plays a rising pair and a short buzz for a right answer', () => {
    const { fx, nav, oscillators } = setup();
    fx.answer({ correct: true, chosenId: 'a' });
    expect(nav.vibrate).toHaveBeenCalledWith(25);
    expect(oscillators.map((o) => o.frequency.value)).toEqual([660, 880]);
  });

  it('plays a low tone and a double buzz for a wrong answer', () => {
    const { fx, nav, oscillators } = setup();
    fx.answer({ correct: false, chosenId: 'b' });
    expect(nav.vibrate).toHaveBeenCalledWith([60, 50, 60]);
    expect(oscillators.map((o) => o.frequency.value)).toEqual([196]);
  });

  it('stays quiet when muted, on skips and on give-ups', () => {
    const muted = setup(false);
    muted.fx.answer({ correct: true, chosenId: 'a' });
    expect(muted.nav.vibrate).not.toHaveBeenCalled();
    const { fx, nav } = setup();
    fx.answer({ correct: false, chosenId: null });
    fx.answer({ correct: false, chosenId: null, gaveUp: true });
    expect(nav.vibrate).not.toHaveBeenCalled();
  });

  it('keeps working without audio or vibration support', () => {
    const fx = new Effects({ effects: true }, { nav: {}, audio: () => null });
    expect(() => fx.answer({ correct: true, chosenId: 'a' })).not.toThrow();
  });
});
