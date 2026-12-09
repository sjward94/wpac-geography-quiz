/**
 * The map runs from 60E to 240E (120W) so the Pacific is one piece. Source data uses
 * -180..180, so anything west of the date line (negative longitude, e.g. Hawaii at -157)
 * is moved east by 360. Shapes split at 180 then join up again on screen.
 */
export function toPacificLongitudes(geometry) {
  const fix = (c) => (typeof c[0] === 'number' ? (c[0] < 0 ? [c[0] + 360, ...c.slice(1)] : c) : c.map(fix));
  return { ...geometry, coordinates: fix(geometry.coordinates) };
}
