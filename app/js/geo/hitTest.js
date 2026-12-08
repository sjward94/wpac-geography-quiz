/**
 * Picks which shape a tap meant, in screen pixels, so small targets are easy to hit on phones.
 *
 * Candidates are already projected to container pixels:
 *   { id, kind: 'point', at: [x, y] }
 *   { id, kind: 'line',  paths: [[[x, y], ...], ...] }
 *   { id, kind: 'area',  polygons: [[outerRing, ...holes], ...] }
 *
 * Returns every shape within `tolerance`, best match first: closest wins, with a tap
 * inside an area counting as distance 0. Ties go to points first, then the smallest
 * area, so a strait or reef inside a sea ranks above the sea.
 * @returns {string[]} ids
 */
export function rankHits(tap, candidates, { tolerance = 24, pointRadius = 10 } = {}) {
  const hits = [];
  for (const c of candidates) {
    const { distance, size } = measure(tap, c, pointRadius);
    if (distance <= tolerance) hits.push({ id: c.id, distance, size });
  }
  hits.sort((a, b) => a.distance - b.distance || a.size - b.size);
  return hits.map((h) => h.id);
}

function measure(tap, c, pointRadius) {
  if (c.kind === 'point') return { distance: Math.max(0, dist(tap, c.at) - pointRadius), size: -1 };
  if (c.kind === 'line') return { distance: Math.min(...c.paths.map((p) => distToPath(tap, p))), size: 0 };
  let distance = Infinity;
  for (const rings of c.polygons) {
    if (insidePolygon(tap, rings)) distance = 0;
    else distance = Math.min(distance, ...rings.map((r) => distToPath(tap, r)));
  }
  return { distance, size: areaSize(c.polygons) };
}

export function dist([x1, y1], [x2, y2]) {
  return Math.hypot(x2 - x1, y2 - y1);
}

export function distToSegment(p, a, b) {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const len2 = dx * dx + dy * dy;
  const t = len2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2)) : 0;
  return dist(p, [a[0] + t * dx, a[1] + t * dy]);
}

function distToPath(p, path) {
  let d = Infinity;
  for (let i = 1; i < path.length; i++) d = Math.min(d, distToSegment(p, path[i - 1], path[i]));
  return path.length === 1 ? dist(p, path[0]) : d;
}

/** Ray casting; holes (rings after the first) are excluded. */
export function insidePolygon(p, rings) {
  return insideRing(p, rings[0]) && !rings.slice(1).some((h) => insideRing(p, h));
}

function insideRing([x, y], ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function areaSize(polygons) {
  let [w, s, e, n] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of polygons.flat(2)) {
    w = Math.min(w, x); e = Math.max(e, x); s = Math.min(s, y); n = Math.max(n, y);
  }
  return (e - w) * (n - s);
}
