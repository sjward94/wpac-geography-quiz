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
export function rankHits(tap, candidates, opts = {}) {
  return measureHits(tap, candidates, opts).map((h) => h.id);
}

/**
 * Like rankHits, but with how each shape was hit, for judging the tap (see quiz/tapJudge.js):
 * `contains` is true for an area the tap is inside; `rank` is the distance in pixels from the
 * shape's edge, except for points, where it is measured from the dot's edge and goes negative
 * inside the dot, so of two overlapping dots the one nearer its centre ranks first.
 * @returns {{id: string, kind: string, rank: number, contains: boolean, size: number}[]}
 */
export function measureHits(tap, candidates, { tolerance = 24, pointRadius = 10 } = {}) {
  const hits = [];
  for (const c of candidates) {
    const m = measure(tap, c, pointRadius);
    if (m.rank <= tolerance) hits.push({ id: c.id, kind: c.kind, ...m });
  }
  hits.sort((a, b) => a.rank - b.rank || a.size - b.size);
  return hits;
}

function measure(tap, c, pointRadius) {
  if (c.kind === 'point') return { rank: dist(tap, c.at) - pointRadius, contains: false, size: -1 };
  if (c.kind === 'line') return { rank: Math.min(...c.paths.map((p) => distToPath(tap, p))), contains: false, size: 0 };
  let rank = Infinity;
  let contains = false;
  for (const rings of c.polygons) {
    if (insidePolygon(tap, rings)) contains = true;
    else rank = Math.min(rank, ...rings.map((r) => distToPath(tap, r)));
  }
  return { rank: contains ? 0 : rank, contains, size: areaSize(c.polygons) };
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
