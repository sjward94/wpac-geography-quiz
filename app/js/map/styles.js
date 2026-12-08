/** Leaflet path styles per display state. */
export const STATE_STYLES = Object.freeze({
  idle: { color: '#ffd166', weight: 1.5, opacity: 0.9, fillColor: '#ffd166', fillOpacity: 0.12 },
  target: { color: '#4cc9f0', weight: 3, opacity: 1, fillColor: '#4cc9f0', fillOpacity: 0.45 },
  correct: { color: '#06d6a0', weight: 3, opacity: 1, fillColor: '#06d6a0', fillOpacity: 0.5 },
  wrong: { color: '#ef476f', weight: 3, opacity: 1, fillColor: '#ef476f', fillOpacity: 0.5 },
  selected: { color: '#ffffff', weight: 3, opacity: 1, fillColor: '#ffd166', fillOpacity: 0.35 },
  hidden: { opacity: 0, fillOpacity: 0 },
});

export const BASEMAP_STYLE = Object.freeze({
  color: '#4a5d52', weight: 0.8, fillColor: '#2f3e34', fillOpacity: 1, interactive: false,
});

export const POINT_RADIUS = 9;

/** Lines (e.g. island-chain concepts) are drawn thick so they are easy to tap. */
export const LINE_WEIGHT = 6;
