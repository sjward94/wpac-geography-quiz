/** Leaflet path styles per display state. */
export const STATE_STYLES = Object.freeze({
  idle: { color: '#ffd166', weight: 1.5, opacity: 0.9, fillColor: '#ffd166', fillOpacity: 0.12 },
  target: { color: '#ff9f1c', weight: 3, opacity: 1, fillColor: '#ff9f1c', fillOpacity: 0.45 },
  correct: { color: '#06d6a0', weight: 3, opacity: 1, fillColor: '#06d6a0', fillOpacity: 0.5 },
  wrong: { color: '#ef476f', weight: 3, opacity: 1, fillColor: '#ef476f', fillOpacity: 0.5 },
  selected: { color: '#ffffff', weight: 3, opacity: 1, fillColor: '#ffd166', fillOpacity: 0.35 },
  hidden: { opacity: 0, fillOpacity: 0 },
});

export const BASEMAP_STYLE = Object.freeze({
  color: '#6b7d5e', weight: 0.8, fillColor: '#3f4f38', fillOpacity: 1, interactive: false,
});

/** Sea colour for water shallower than the first band (continental shelf). */
export const SHELF_COLOR = '#4a8bb3';

/** Depth bands in metres and their fills, shallow to deep. */
export const DEPTH_BANDS = Object.freeze([
  [200, '#3b7aa3'], [1000, '#316b92'], [2000, '#285c80'], [3000, '#214f71'],
  [4000, '#1b4362'], [5000, '#163853'], [6000, '#112d45'], [7000, '#0d2439'],
  [8000, '#0a1c2e'], [9000, '#071524'], [10000, '#040e1a'],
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
