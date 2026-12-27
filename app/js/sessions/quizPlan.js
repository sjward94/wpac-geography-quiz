import { CATEGORIES } from '../data/categories.js';
import { MODES } from '../quiz/QuestionGenerator.js';
import { MODE_RULES } from '../quiz/modeRules.js';
import { pointsFor, LEVELS } from '../quiz/scoring.js';
import { shuffle } from '../quiz/random.js';

/**
 * The rules for a session's questions, with no screens or storage.
 * A question is `{ id, mode }`: a place and how it's asked. A place is asked once per quiz, because
 * the server matches answers to questions by place.
 * A source is `{ categories, lists, levels }`: where random questions come from.
 */

/** The server takes 5 to 50 questions (supabase/sessions.sql). */
export const MIN_QUESTIONS = 5;
export const MAX_QUESTIONS = 50;

/** Question types, easiest first: the order dealt questions are asked in, like the daily. */
export const QUESTION_TYPES = Object.freeze([MODES.MULTIPLE_CHOICE, MODES.MAP_CLICK, MODES.TYPE_NAME]
  .map((id) => Object.freeze({ id, label: MODE_RULES[id].label })));

const CATEGORY_LABEL = new Map(CATEGORIES.map((c) => [c.id, c.label]));

/** "Straits · Level 2" */
export function placeInfo(loc) {
  return `${CATEGORY_LABEL.get(loc.category) ?? loc.category} · Level ${loc.difficulty}`;
}

/** Places in any of the source's topics or lists, at one of its levels. */
export function sourcePlaces({ categories = [], lists = [], levels = [] }, repo, listsStore = null) {
  const listed = new Set(lists.flatMap((id) => listsStore?.idsIn(id, repo) ?? []));
  return repo.locations.filter((l) => levels.includes(l.difficulty) && (categories.includes(l.category) || listed.has(l.id)));
}

/** A source matching what a quiz already asks: its topics and levels. For shared and hand-built quizzes. */
export function sourceOf(questions, repo) {
  const places = questions.map((q) => repo.get(q.id)).filter(Boolean);
  return places.length
    ? { categories: [...new Set(places.map((l) => l.category))], lists: [], levels: [...new Set(places.map((l) => l.difficulty))].sort() }
    : { categories: CATEGORIES.map((c) => c.id), lists: [], levels: LEVELS.map((l) => l.level) };
}

/** Questions wanted in total. @param {Record<string, number>} counts per question type */
export function totalCount(counts) {
  return QUESTION_TYPES.reduce((n, t) => n + (counts[t.id] || 0), 0);
}

/** Why these numbers can't make a quiz, in plain words, or null when they can. */
export function countProblem(total, available = Infinity) {
  if (total < MIN_QUESTIONS) return `Ask at least ${MIN_QUESTIONS} questions.`;
  if (total > MAX_QUESTIONS) return `Ask at most ${MAX_QUESTIONS} questions. You have ${total}.`;
  if (total > available) return `Only ${available} place${available === 1 ? ' fits' : 's fit'}, and you want ${total} questions. Add topics or levels, or ask fewer.`;
  return null;
}

/** Random places from the pool, as many of each type as asked for (fewer if the pool is small). */
export function dealQuestions(pool, counts, rng = Math.random) {
  const modes = QUESTION_TYPES.flatMap((t) => Array(counts[t.id] || 0).fill(t.id));
  return shuffle(pool, rng).slice(0, modes.length).map((l, i) => ({ id: l.id, mode: modes[i] }));
}

/** A different place in one question, asked the same way. Null when every place in the pool is already used. */
export function reshuffleOne(questions, index, pool, rng = Math.random) {
  const used = new Set(questions.map((q) => q.id));
  const free = pool.filter((l) => !used.has(l.id));
  if (!free.length) return null;
  const pick = free[Math.floor(rng() * free.length)];
  return questions.map((q, i) => (i === index ? { ...q, id: pick.id } : q));
}

/** Splits questions into those this app can ask and how many it can't (a place renamed or removed since). */
export function knownQuestions(questions, repo) {
  const known = questions.filter((q) => repo.get(q.id));
  return { questions: known, missing: questions.length - known.length };
}

/** "5 Name it, 10 Find it" */
export function typeSummary(modes) {
  return QUESTION_TYPES.map((t) => [modes.filter((m) => m === t.id).length, t.label])
    .filter(([n]) => n).map(([n, label]) => `${n} ${label}`).join(', ');
}

/**
 * The question part of a new session. `modes` is there only for a mixed quiz. `mode` is then the most
 * common type, which app versions from before mixed quizzes use for every question.
 */
export function sessionQuestions(questions, repo) {
  const modes = questions.map((q) => q.mode);
  const count = (id) => modes.filter((m) => m === id).length;
  const mode = QUESTION_TYPES.map((t) => t.id).reduce((best, id) => (count(id) > count(best) ? id : best));
  const places = questions.map((q) => repo.get(q.id));
  return {
    ids: questions.map((q) => q.id),
    points: places.map((l) => pointsFor(l.difficulty)),
    level: Math.max(...places.map((l) => l.difficulty)),
    mode,
    ...(modes.some((m) => m !== mode) ? { modes } : {}),
  };
}
