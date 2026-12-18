import { CATEGORIES } from '../data/categories.js';
import { shuffle } from '../quiz/random.js';

const CATEGORY_LABEL = new Map(CATEGORIES.map((c) => [c.id, c.label]));

/**
 * Picks a session's questions: places in the chosen categories at or below the level, in random order.
 * @returns {object[]} locations (fewer than `count` if the topics are small)
 */
export function pickSessionPlaces(repo, { categories, level, count }, rng = Math.random) {
  const pool = repo.inCategories(categories).filter((l) => l.difficulty <= level);
  return shuffle(pool, rng).slice(0, count);
}

/**
 * One answer per question for the server: unanswered questions (time ran out) are left out and count as missed.
 * A typed answer that wasn't spelled exactly sends `spell` (0 to 1, two decimals) instead of `close`, so the
 * server can slide its points the same way (supabase/typed_spelling.sql). An older server ignores `spell`.
 */
export function sessionAnswers(answers) {
  return answers.map((a) => {
    const spell = a.spelling != null && a.spelling < 1 && a.spelling > 0 ? { spell: a.spelling } : null;
    return { id: a.correctId, ok: a.correct, ...(a.hinted ? { hint: true } : {}), ...(spell ?? (a.close ? { close: true } : {})) };
  });
}

/**
 * Where the group is weak: % right by category (worst first) and the places missed most.
 * @param {string[]} ids the session's question ids
 * @param {{name: string, score: number, total: number, elapsedMs: number, answers: {id: string, ok: boolean}[]}[]} results
 * @param {(id: string) => object|undefined} lookup
 */
export function weakAreas(ids, results, lookup) {
  const right = new Map(ids.map((id) => [id, 0]));
  for (const r of results) for (const a of r.answers) if (a.ok && right.has(a.id)) right.set(a.id, right.get(a.id) + 1);
  const n = results.length;
  const places = ids.map((id) => ({ loc: lookup(id), missed: n - right.get(id) })).filter((p) => p.loc);
  const cats = new Map();
  for (const p of places) {
    const c = cats.get(p.loc.category) ?? { id: p.loc.category, label: CATEGORY_LABEL.get(p.loc.category) ?? p.loc.category, asked: 0, right: 0 };
    c.asked += n;
    c.right += n - p.missed;
    cats.set(c.id, c);
  }
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
  return {
    count: n,
    avgPct: n ? Math.round(results.reduce((s, r) => s + pct(r.score, r.total), 0) / n) : 0,
    byCategory: [...cats.values()].map((c) => ({ ...c, pct: pct(c.right, c.asked) })).sort((a, b) => a.pct - b.pct || a.label.localeCompare(b.label)),
    mostMissed: places.filter((p) => p.missed > 0).sort((a, b) => b.missed - a.missed || a.loc.name.localeCompare(b.loc.name)),
  };
}
