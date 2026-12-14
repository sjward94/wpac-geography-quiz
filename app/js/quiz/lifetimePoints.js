import { pointsFor } from './scoring.js';

/**
 * Lifetime points before they were counted (v1.32.0): each place's right answers
 * times its level points at the Name it rate (×1). It ignores hints (which would halve)
 * and map or typed answers (which earn more), so it is a fair middle estimate.
 * @param {{id: string, difficulty: number}[]} locations
 * @param {{get: (id: string) => {right?: number}|null}} progress
 */
export function estimateLifetimePoints(locations, progress) {
  let sum = 0;
  for (const loc of locations) sum += (progress.get(loc.id)?.right ?? 0) * pointsFor(loc.difficulty);
  return sum;
}

/** "12,345" with thousands separators, the same on every phone. */
export function formatPoints(n) {
  return Math.floor(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}
