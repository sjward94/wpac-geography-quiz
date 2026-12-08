/** Flattens a GeoJSON Point, line or polygon geometry into its [lon, lat] positions. */
export function positions(geometry) {
  switch (geometry.type) {
    case 'Point':
      return [geometry.coordinates];
    case 'LineString':
      return geometry.coordinates;
    case 'Polygon':
    case 'MultiLineString':
      return geometry.coordinates.flat();
    case 'MultiPolygon':
      return geometry.coordinates.flat(2);
    default:
      return [];
  }
}

/** @returns {[number, number, number, number]} [west, south, east, north] */
export function bbox(geometry) {
  let [w, s, e, n] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [lon, lat] of positions(geometry)) {
    w = Math.min(w, lon);
    s = Math.min(s, lat);
    e = Math.max(e, lon);
    n = Math.max(n, lat);
  }
  return [w, s, e, n];
}

/** Rough size used only to stack shapes: points count as zero. */
export function bboxArea(geometry) {
  const [w, s, e, n] = bbox(geometry);
  return (e - w) * (n - s);
}

/**
 * Orders locations so larger shapes draw first and smaller ones sit on top.
 * That keeps small islands and straits tappable inside a large sea.
 */
export function drawOrder(locations) {
  return [...locations].sort((a, b) => bboxArea(b.geometry) - bboxArea(a.geometry));
}
