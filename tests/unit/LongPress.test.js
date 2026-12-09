import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { LongPress, HOLD_MS } from '../../app/js/map/LongPress.js';
import { loupePosition, LOUPE_SIZE } from '../../app/js/map/Magnifier.js';

const ptr = (type, x, y, { id = 1, kind = 'touch' } = {}) =>
  Object.assign(new Event(type, { cancelable: true, bubbles: true }), { clientX: x, clientY: y, pointerId: id, pointerType: kind });

describe('LongPress', () => {
  let target, h;
  beforeEach(() => {
    vi.useFakeTimers();
    target = document.createElement('div');
    target.getBoundingClientRect = () => ({ left: 10, top: 20 });
    h = { onStart: vi.fn(), onMove: vi.fn(), onEnd: vi.fn(), onCancel: vi.fn() };
    new LongPress(target, h);
  });
  afterEach(() => vi.useRealTimers());

  it('starts after a still hold, follows the finger, and ends where it lifts', () => {
    target.dispatchEvent(ptr('pointerdown', 110, 120));
    vi.advanceTimersByTime(HOLD_MS);
    expect(h.onStart).toHaveBeenCalledWith({ x: 100, y: 100 });
    const move = ptr('pointermove', 140, 150);
    target.dispatchEvent(move);
    expect(h.onMove).toHaveBeenCalledWith({ x: 130, y: 130 });
    expect(move.defaultPrevented).toBe(true); // the map must not pan while aiming
    target.dispatchEvent(ptr('pointerup', 140, 150));
    expect(h.onEnd).toHaveBeenCalledWith({ x: 130, y: 130 });
  });

  it('treats an early move as a pan, not a hold', () => {
    target.dispatchEvent(ptr('pointerdown', 110, 120));
    target.dispatchEvent(ptr('pointermove', 140, 120));
    vi.advanceTimersByTime(HOLD_MS);
    expect(h.onStart).not.toHaveBeenCalled();
  });

  it('ignores a quick tap and the mouse', () => {
    target.dispatchEvent(ptr('pointerdown', 110, 120));
    target.dispatchEvent(ptr('pointerup', 110, 120));
    vi.advanceTimersByTime(HOLD_MS);
    target.dispatchEvent(ptr('pointerdown', 110, 120, { kind: 'mouse' }));
    vi.advanceTimersByTime(HOLD_MS);
    expect(h.onStart).not.toHaveBeenCalled();
  });

  it('cancels when a second finger comes down (pinch)', () => {
    target.dispatchEvent(ptr('pointerdown', 110, 120));
    vi.advanceTimersByTime(HOLD_MS);
    target.dispatchEvent(ptr('pointerdown', 200, 200, { id: 2 }));
    expect(h.onCancel).toHaveBeenCalled();
    target.dispatchEvent(ptr('pointerup', 110, 120));
    expect(h.onEnd).not.toHaveBeenCalled();
  });
});

describe('loupePosition', () => {
  it('sits above the finger, centred', () => {
    expect(loupePosition({ x: 200, y: 300 }, 400, 500)).toEqual({ left: 200 - LOUPE_SIZE / 2, top: 300 - LOUPE_SIZE - 24 });
  });

  it('flips below the finger near the top and stays inside the edges', () => {
    expect(loupePosition({ x: 5, y: 40 }, 400, 500)).toEqual({ left: 4, top: 64 });
    expect(loupePosition({ x: 398, y: 300 }, 400, 500).left).toBe(400 - LOUPE_SIZE - 4);
  });
});
