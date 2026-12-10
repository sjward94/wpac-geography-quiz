import { bbox } from './bounds.js';
import { distToSegment, insidePolygon } from './hitTest.js';

const KM_PER_DEG_LAT = 110.57;
const KM_PER_DEG_LON_EQUATOR = 111.32;

/**
 * Ground distance (km) from a [lon, lat] point to a GeoJSON geometry: 0 inside an area,
 * otherwise to the nearest point, line or edge. Uses a flat projection around the point,
 * which is close enough for the few hundred km that partial credit cares about.
 * Longitudes must be in the same frame as the geometry (the app uses Pacific longitudes).
 */
export function distanceKm([lon0, lat0], geometry) {
  const kx = KM_PER_DEG_LON_EQUATOR * Math.cos((lat0 * Math.PI) / 180);
  const xy = ([lon, lat]) => [(lon - lon0) * kx, (lat - lat0) * KM_PER_DEG_LAT];
  const here = [0, 0];
  const toPath = (path) => {
    const p = path.map(xy);
    if (p.length === 1) return Math.hypot(...p[0]);
    let d = Infinity;
    for (let i = 1; i < p.length; i++) d = Math.min(d, distToSegment(here, p[i - 1], p[i]));
    return d;
  };
  const toPolygons = (polys) => {
    let d = Infinity;
    for (const rings of polys) {
      const projected = rings.map((r) => r.map(xy));
      if (insidePolygon(here, projected)) return 0;
      for (const r of rings) d = Math.min(d, toPath(r));
    }
    return d;
  };
  switch (geometry.type) {
    case 'Point': return toPath([geometry.coordinates]);
    case 'LineString': return toPath(geometry.coordinates);
    case 'MultiLineString': return Math.min(...geometry.coordinates.map(toPath));
    case 'Polygon': return toPolygons([geometry.coordinates]);
    case 'MultiPolygon': return toPolygons(geometry.coordinates);
    default: return Infinity;
  }
}

/** Rough size of a shape: the diagonal of its bounding box in km (0 for a point). */
export function extentKm(geometry) {
  const [w, s, e, n] = bbox(geometry);
  if (!Number.isFinite(w)) return 0;
  const kx = KM_PER_DEG_LON_EQUATOR * Math.cos((((s + n) / 2) * Math.PI) / 180);
  return Math.hypot((e - w) * kx, (n - s) * KM_PER_DEG_LAT);
}
