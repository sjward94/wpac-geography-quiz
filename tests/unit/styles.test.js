import { describe, it, expect } from 'vitest';
import { depthColor, DEPTH_BANDS, SHELF_COLOR, SEABED_IDLE, STATE_STYLES } from '../../app/js/map/styles.js';
import { MapView } from '../../app/js/map/MapView.js';

describe('depthColor', () => {
  it('uses the shelf colour above the first band', () => {
    expect(depthColor(0)).toBe(SHELF_COLOR);
  });

  it('maps each band start to its own colour and gets darker with depth', () => {
    expect(depthColor(200)).toBe(DEPTH_BANDS[0][1]);
    expect(depthColor(4500)).toBe(DEPTH_BANDS[4][1]);
    expect(depthColor(11000)).toBe(DEPTH_BANDS.at(-1)[1]);
  });
});

describe('MapView.styleFor seabed features', () => {
  const styleFor = (loc, state) => MapView.prototype.styleFor.call({}, loc, state);
  const trench = { id: 'mariana-trench', category: 'seabed', isLine: false };

  it('draws idle seabed shapes dashed sky blue so they stand apart from seas', () => {
    expect(styleFor(trench, 'idle')).toBe(SEABED_IDLE);
    expect(SEABED_IDLE.dashArray).toBeTruthy();
    expect(styleFor({ id: 'philippine-sea', category: 'sea' }, 'idle')).toBe(STATE_STYLES.idle);
  });

  it('keeps the answer-state cues (target, right, wrong) for seabed shapes', () => {
    for (const state of ['target', 'correct', 'wrong']) expect(styleFor(trench, state)).toBe(STATE_STYLES[state]);
  });

  it('keeps seabed ridges drawn as thick lines', () => {
    expect(styleFor({ id: 'bowers-ridge', category: 'seabed', isLine: true }, 'idle').weight).toBeGreaterThan(SEABED_IDLE.weight);
  });
});

describe('markerKind', () => {
  it('draws capitals as stars and ports as dark dots, distinct from bases', async () => {
    const { markerKind, markerClass } = await import('../../app/js/map/MapView.js');
    expect(markerKind({ category: 'other', subcategory: 'capital' })).toBe('place-marker capital');
    expect(markerKind({ category: 'port', subcategory: 'port' })).toBe('place-marker port');
    expect(markerKind({ category: 'base_kp', subcategory: 'dprk_base' })).toBe('base-marker op-kp');
    expect(markerClass({ category: 'other', subcategory: 'capital' }, 'target')).toBe('place-marker capital state-target');
  });

  it('leaves other points (e.g. Challenger Deep) as plain circles', async () => {
    const { markerKind } = await import('../../app/js/map/MapView.js');
    expect(markerKind({ category: 'seabed', subcategory: 'undersea' })).toBeNull();
  });
});
