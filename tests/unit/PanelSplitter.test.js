import { describe, it, expect, beforeEach, vi } from 'vitest';
import { PanelSplitter, clampShare, nextPreset, SHARE_DEFAULT, SHARE_MIN, SHARE_MAX, SHARE_PRESETS } from '../../app/js/ui/PanelSplitter.js';
import { Settings } from '../../app/js/storage/Settings.js';

const pointer = (type, clientY) => Object.assign(new Event(type, { cancelable: true }), { clientY, pointerId: 1 });

describe('clampShare / nextPreset', () => {
  it('keeps the map between the limits and falls back on bad values', () => {
    expect(clampShare(5)).toBe(SHARE_MIN);
    expect(clampShare(99)).toBe(SHARE_MAX);
    expect(clampShare('abc')).toBe(SHARE_DEFAULT);
    expect(clampShare(41.6)).toBe(42);
  });

  it('steps through the presets and wraps, from any size', () => {
    expect(nextPreset(SHARE_PRESETS[0])).toBe(SHARE_PRESETS[1]);
    expect(nextPreset(SHARE_PRESETS.at(-1))).toBe(SHARE_PRESETS[0]);
    expect(nextPreset(50)).toBe(SHARE_DEFAULT);
  });
});

describe('PanelSplitter', () => {
  let layout, handle, settings, onResize;
  const make = () => new PanelSplitter({ layout, handle, settings, onResize, viewportHeight: () => 1000 });
  const share = () => layout.style.getPropertyValue('--map-share');

  beforeEach(() => {
    localStorage.clear();
    layout = document.createElement('main');
    handle = document.createElement('div');
    settings = new Settings(localStorage, null);
    onResize = vi.fn();
  });

  it('starts at the default size, then at the saved one', () => {
    make();
    expect(share()).toBe(`${SHARE_DEFAULT}dvh`);
    settings.setMapShare(40);
    make();
    expect(share()).toBe('40dvh');
  });

  it('dragging up gives the panel more room and saves on release', () => {
    make();
    handle.dispatchEvent(pointer('pointerdown', 600));
    handle.dispatchEvent(pointer('pointermove', 400)); // 200 px of 1000 = 20%
    expect(share()).toBe(`${SHARE_DEFAULT - 20}dvh`);
    expect(settings.mapShare).toBeNull(); // not saved mid-drag
    handle.dispatchEvent(pointer('pointerup', 400));
    expect(settings.mapShare).toBe(SHARE_DEFAULT - 20);
    expect(onResize).toHaveBeenCalled();
  });

  it('never drags past the limits', () => {
    make();
    handle.dispatchEvent(pointer('pointerdown', 600));
    handle.dispatchEvent(pointer('pointermove', -2000));
    handle.dispatchEvent(pointer('pointerup', -2000));
    expect(settings.mapShare).toBe(SHARE_MIN);
  });

  it('a tap (tiny movement) steps to the next preset size', () => {
    make();
    handle.dispatchEvent(pointer('pointerdown', 600));
    handle.dispatchEvent(pointer('pointermove', 603));
    handle.dispatchEvent(pointer('pointerup', 603));
    expect(settings.mapShare).toBe(nextPreset(SHARE_DEFAULT));
  });

  it('a cancelled drag puts the size back', () => {
    make();
    handle.dispatchEvent(pointer('pointerdown', 600));
    handle.dispatchEvent(pointer('pointermove', 300));
    handle.dispatchEvent(new Event('pointercancel'));
    expect(share()).toBe(`${SHARE_DEFAULT}dvh`);
  });

  it('works from the keyboard', () => {
    make();
    handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' }));
    expect(settings.mapShare).toBe(SHARE_DEFAULT - 5);
    expect(handle.getAttribute('aria-valuenow')).toBe(String(SHARE_DEFAULT - 5));
  });
});
