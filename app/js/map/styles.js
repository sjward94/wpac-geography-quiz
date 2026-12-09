/**
 * Leaflet path styles per display state. Colour is never the only cue (colourblind users):
 * the target has a white dashed outline, a wrong pick a dotted outline, a right answer a solid
 * thick one, and the feedback text always says whether the answer was right.
 * Colours are from the Okabe-Ito colourblind-safe palette, lightened for the dark sea.
 */
export const STATE_STYLES = Object.freeze({
  idle: { color: '#ffd166', weight: 1.5, opacity: 0.9, fillColor: '#ffd166', fillOpacity: 0.12, dashArray: null },
  target: { color: '#ffffff', weight: 3.5, opacity: 1, fillColor: '#f0a830', fillOpacity: 0.45, dashArray: '8 5' },
  correct: { color: '#2fd6a6', weight: 4, opacity: 1, fillColor: '#2fd6a6', fillOpacity: 0.5, dashArray: null },
  wrong: { color: '#ff7eb6', weight: 3.5, opacity: 1, fillColor: '#d55e00', fillOpacity: 0.55, dashArray: '2 6' },
  selected: { color: '#ffffff', weight: 3, opacity: 1, fillColor: '#ffd166', fillOpacity: 0.35, dashArray: null },
  hidden: { opacity: 0, fillOpacity: 0, dashArray: null },
});

/**
 * Idle look for seabed features (trenches, basins, rises): sky blue with a dashed edge, so they
 * read as "under the water" next to the solid yellow seas and straits.
 */
export const SEABED_IDLE = Object.freeze({ ...STATE_STYLES.idle, color: '#56b4e9', fillColor: '#56b4e9', fillOpacity: 0.14, dashArray: '6 4' });

export const BASEMAP_STYLE = Object.freeze({
  color: '#6b7d5e', weight: 0.8, fillColor: '#3f4f38', fillOpacity: 1, interactive: false,
});

/** Sea colour for water shallower than the first band (continental shelf). */
export const SHELF_COLOR = '#4a8bb3';

/** Depth bands in metres and their fills, shallow to deep. */
export const DEPTH_BANDS = Object.freeze([
  [200, '#3b7aa3'], [1000, '#316b92'], [2000, '#285c80'], [3000, '#214f71'],
  [4000, '#1b4362'], [6000, '#12304a'], [8000, '#0a1d30'], [10000, '#040e1a'],
]);

/** Fill for the band that starts at `depth` metres; deeper than any band gets the darkest. */
export function depthColor(depth) {
  let color = SHELF_COLOR;
  for (const [d, c] of DEPTH_BANDS) if (depth >= d) color = c;
  return color;
}

export const POINT_RADIUS = 9;

/** Lines (e.g. island-chain concepts) are drawn thick so they are easy to tap. */
export const LINE_WEIGHT = 6;
