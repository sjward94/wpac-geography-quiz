import { CATEGORIES } from '../data/categories.js';
import { isMastered, isCarriedOver, pathPosition, stageOf, LEARNING_PATH } from './learningPath.js';
import { MODES } from './QuestionGenerator.js';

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
      if (isMastered(p)) row.mastered += 1;
    }
  }
  return [...rows.values()].filter((r) => r.total > 0);
}

/**
 * Places missed most often (at least once), worst first; ties go to the one least far along the path.
 * @returns {{loc: object, missed: number, seen: number}[]}
 */
export function mostMissed(locations, progress, limit = 8) {
  return locations
    .map((loc) => ({ loc, p: progress.get(loc.id) }))
    .filter(({ p }) => p && p.seen > p.right)
    .map(({ loc, p }) => ({ loc, missed: p.seen - p.right, seen: p.seen, pos: pathPosition(p), p }))
    .sort((a, b) => b.missed - a.missed || a.pos - b.pos || a.loc.name.localeCompare(b.loc.name))
    .slice(0, limit);
}

/**
 * How many places sit at each stage of the learning path, for the Progress screen's path bar:
 * new (never seen), then the first mode each place hasn't finished (Find it and Type it share
 * one stage), then mastered.
 * @returns {{id: string, label: string, count: number}[]}
 */
export function pathStages(locations, progress) {
  const stages = [
    { id: 'new', label: 'New' },
    ...LEARNING_PATH.filter((m) => m.id !== MODES.TYPE_NAME).map((m) => ({ id: m.id, label: m.id === MODES.MAP_CLICK ? 'Find & Type' : m.label })),
    { id: 'mastered', label: 'Mastered' },
  ].map((s) => ({ ...s, count: 0 }));
  const byId = new Map(stages.map((s) => [s.id, s]));
  for (const loc of locations) byId.get(stageOf(progress.get(loc.id)) ?? 'new').count += 1;
  return stages;
}

/**
 * Places that can be reset (any started place), for the Reset places screen: mastered under the
 * old rules first, then other mastered places, then the rest furthest along first.
 * @returns {{loc: object, p: object, mastered: boolean, carriedOver: boolean}[]}
 */
export function resetCandidates(locations, progress) {
  const group = (r) => (r.carriedOver ? 0 : r.mastered ? 1 : 2);
  return locations
    .map((loc) => ({ loc, p: progress.get(loc.id) }))
    .filter(({ p }) => p && pathPosition(p) > 0)
    .map(({ loc, p }) => ({ loc, p, mastered: isMastered(p), carriedOver: isCarriedOver(p), pos: pathPosition(p) }))
    .sort((a, b) => group(a) - group(b) || b.pos - a.pos || a.loc.name.localeCompare(b.loc.name));
}
