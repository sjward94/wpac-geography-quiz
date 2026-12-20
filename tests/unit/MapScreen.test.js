import { describe, it, expect, beforeEach, vi } from 'vitest';
import { MapScreen, needsMap, MAP_ATTR } from '../../app/js/ui/MapScreen.js';

const flush = () => new Promise((r) => setTimeout(r, 0)); // lets the MutationObserver run

describe('MapScreen', () => {
  let layout, panel, map, onShow;

  beforeEach(() => {
    document.body.innerHTML = '<main id="layout"><div id="map"></div><section id="panel"></section></main>';
    layout = document.getElementById('layout');
    panel = document.getElementById('panel');
    map = document.getElementById('map');
    onShow = vi.fn();
  });

  it('keeps the map while the panel is still loading', () => {
    expect(needsMap(panel)).toBe(true);
    new MapScreen({ layout, panel, map, onShow, isPhone: () => true });
    expect(layout.classList.contains('no-map')).toBe(false);
  });

  it('hides the map on phone screens that do not use it, and brings it back for ones that do', async () => {
    new MapScreen({ layout, panel, map, onShow, isPhone: () => true });
    panel.innerHTML = '<h2>Your progress</h2>';
    await flush();
    expect(layout.classList.contains('no-map')).toBe(true);
    expect(map.inert).toBe(true); // can't be tabbed into while out of sight
    expect(map.getAttribute('aria-hidden')).toBe('true');
    expect(onShow).not.toHaveBeenCalled();

    panel.innerHTML = `<div class="status" ${MAP_ATTR}>1/10</div><h2>Tap: Ningbo</h2>`;
    await flush();
    expect(layout.classList.contains('no-map')).toBe(false);
    expect(map.inert).toBe(false);
    expect(map.hasAttribute('aria-hidden')).toBe(false);
    expect(onShow).toHaveBeenCalledOnce();
  });

  it('only looks at top-level elements, so a nested marker does not count', async () => {
    new MapScreen({ layout, panel, map, isPhone: () => true });
    panel.innerHTML = `<div><span ${MAP_ATTR}></span></div>`;
    await flush();
    expect(layout.classList.contains('no-map')).toBe(true);
  });

  it('never hides the map on wide screens, where it sits beside the panel', async () => {
    new MapScreen({ layout, panel, map, onShow, isPhone: () => false });
    panel.innerHTML = '<h2>Settings</h2>';
    await flush();
    expect(layout.classList.contains('no-map')).toBe(false);
    expect(map.inert).toBeFalsy();
  });
});
