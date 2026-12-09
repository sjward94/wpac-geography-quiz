import { CATEGORIES } from '../data/categories.js';
import { MASTERED_BOX } from '../storage/ProgressStore.js';

/**
 * Per-category learning totals for the Progress screen, in menu order.
 * @param {object[]} locations
 * @param {import('../storage/ProgressStore.js').ProgressStore} progress
 * @returns {{id: string, label: string, total: number, seen: number, mastered: number}[]}
 */
export function progressByCategory(locations, progress) {
  const rows = new Map(CATEGORIES.map((c) => [c.id, { id: c.id, label: c.label, total: 0, seen: 0, mastered: 0 }]));
  for (const loc of locations) {
    const row = rows.get(loc.category);
    if (!row) continue;
    row.total += 1;
    const p = progress.get(loc.id);
    if (p) {
      row.seen += 1;
      if (p.box >= MASTERED_BOX) row.mastered += 1;
    }
  }
  return [...rows.values()].filter((r) => r.total > 0);
}

/**
 * Places missed most often (at least once), worst first; ties go to the lower box.
 * @returns {{loc: object, missed: number, seen: number}[]}
 */
export function mostMissed(locations, progress, limit = 8) {
  return locations
    .map((loc) => ({ loc, p: progress.get(loc.id) }))
    .filter(({ p }) => p && p.seen > p.right)
    .map(({ loc, p }) => ({ loc, missed: p.seen - p.right, seen: p.seen, box: p.box }))
    .sort((a, b) => b.missed - a.missed || a.box - b.box || a.loc.name.localeCompare(b.loc.name))
    .slice(0, limit);
}
