import { bbox } from './bounds.js';

/** Share of an area's bounding box that must be on screen for it to count as "in view". */
export const MIN_VISIBLE_SHARE = 0.25;

/**
 * Places that are on the map right now, for "drill this map view".
 * Points must be inside the view. Areas count when at least a quarter of their
 * bounding box is visible, so a big sea at the edge of a zoomed-in view is left out.
 * @param {object[]} locations with geometry in the map's (Pacific-shifted) longitudes
 * @param {[number, number, number, number]} view [west, south, east, north]
 */
export function locationsInView(locations, view) {
  return locations.filter((l) => l.geometry && isInView(l.geometry, view));
}

export function isInView(geometry, [vw, vs, ve, vn]) {
  const [w, s, e, n] = bbox(geometry);
  const area = (e - w) * (n - s);
  if (area === 0) { // points (and degenerate lines): the centre must be on screen
    const [cx, cy] = [(w + e) / 2, (s + n) / 2];
    return cx >= vw && cx <= ve && cy >= vs && cy <= vn;
  }
  const iw = Math.max(0, Math.min(e, ve) - Math.max(w, vw));
  const ih = Math.max(0, Math.min(n, vn) - Math.max(s, vs));
  return (iw * ih) / area >= MIN_VISIBLE_SHARE;
}
