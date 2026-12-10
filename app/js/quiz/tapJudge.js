/**
 * Decides what a map tap answers. Closes the "zoom out and tap the general area" gap:
 * the answer must be the nearest thing to the finger, not just somewhere under it.
 * See docs/scoring.md.
 */

/** Two places whose edges are closer to the tap than this (px) are too close to tell apart. */
export const AMBIGUITY_PX = 8;

/**
 * @param {{id: string, rank: number, contains: boolean, size: number}[]} hits from measureHits, best first
 * @param {object} opts
 * @param {string[]} opts.accept ids that count as right (the target and any stand-ins)
 * @param {boolean} [opts.canZoomIn] false at full zoom, where the nearest place always wins
 * @returns {{id: string} | {zoomIn: true} | null} what was picked, a request to zoom in, or null for a tap on nothing
 *
 * Rules, in order:
 * 1. Inside the target's own area counts (a sea, even where a strait or base sits in it).
 * 2. If the nearest two places that aren't areas around the tap are within AMBIGUITY_PX of
 *    each other, the tap is too vague to judge: ask to zoom in. This does not depend on the
 *    target, so it gives nothing away and costs nothing.
 * 3. The target counts if nothing is nearer than it except bigger areas the tap is inside
 *    (the sea around a strait), never a different place of its own size.
 * 4. Otherwise the best hit is the (wrong) answer.
 */
export function judgeTap(hits, { accept, canZoomIn = true }) {
  if (!hits.length) return null;
  const target = hits.find((h) => accept.includes(h.id));
  if (target?.contains) return { id: target.id };
  const pinpoint = hits.filter((h) => !h.contains);
  if (canZoomIn && pinpoint.length >= 2 && pinpoint[1].rank - pinpoint[0].rank < AMBIGUITY_PX) return { zoomIn: true };
  const background = (h) => h.contains && h.size > target.size;
  if (target && hits.every((h) => h === target || background(h) || h.rank >= target.rank)) return { id: target.id };
  return { id: hits[0].id };
}
