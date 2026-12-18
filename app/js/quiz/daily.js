import { shuffle, hashString, seededRandom } from './random.js';
import { dayLabel } from '../time/day.js';
import { legacyBand } from './scoring.js';
import { MODES } from './QuestionGenerator.js';

export const DAILY_COUNT = 10;

/**
 * How the daily is asked (Stephen, 12-14): a mix of Name it, Find it and Type it, easiest kind
 * first, the same for everyone. Each question's place still comes from dailyPick's mixed levels.
 */
const MODE_MIX = [[MODES.MULTIPLE_CHOICE, 0.4], [MODES.MAP_CLICK, 0.3], [MODES.TYPE_NAME, 0.3]];

/** A mode per question, in order: 4 Name it, 3 Find it, 3 Type it for a round of 10. */
export function dailyModes(count = DAILY_COUNT) {
  const modes = MODE_MIX.flatMap(([mode, share]) => Array(Math.round(count * share)).fill(mode));
  while (modes.length < count) modes.push(MODES.TYPE_NAME);
  return modes.slice(0, count);
}

/** Seed for everything random in a day's challenge (places, and wrong options in Name it). */
export const dailySeed = (day) => hashString(`wpac-daily:${day}`);
/**
 * Share of each band in a daily round: mostly easy, a couple of hard. Bands are the old 1-3 scale
 * (Basic / Intermediate+Proficient / Advanced+Expert, see legacyBand), so the 5-level change
 * didn't alter which places a day picks.
 */
const LEVEL_MIX = [[1, 0.4], [2, 0.4], [3, 0.2]];

/**
 * Today's challenge: the same places, in the same order, on every device.
 * Places are sorted by id first so the pick doesn't depend on file order,
 * and the shuffle is seeded from the date.
 * @param {object[]} locations
 * @param {string} day "YYYY-MM-DD"
 */
export function dailyPick(locations, day, count = DAILY_COUNT) {
  const rng = seededRandom(dailySeed(day));
  const sorted = [...locations].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const shuffled = shuffle(sorted, rng);
  const picked = [];
  for (const [level, share] of LEVEL_MIX) {
    picked.push(...shuffled.filter((l) => legacyBand(l.difficulty) === level).slice(0, Math.round(count * share)));
  }
  // Top up from whatever is left if a level is short.
  const chosen = new Set(picked);
  for (const l of shuffled) {
    if (picked.length >= count) break;
    if (!chosen.has(l)) picked.push(l);
  }
  return shuffle(picked.slice(0, count), rng);
}

/**
 * One mark per answer: green full points, yellow partial (right after a hint, a close map tap, or a typed
 * name that was only alike), red none.
 * Stored and sent to the leaderboard as colored squares (the server checks that format);
 * shown in the app and in share text as plain marks via `marksText`.
 */
export function answerMarks(answers) {
  return answers.map((a) => (a.correct && !a.hinted && !(a.spelling < 1) ? '🟩' : a.correct || a.close ? '🟨' : '🟥')).join('');
}

const MARK_TEXT = { '🟩': '✓', '🟨': '~', '🟥': '✗' };

/** Stored answer marks as plain text: ✓ full points, ~ partial, ✗ none. */
export function marksText(marks = '') {
  return [...marks].map((c) => MARK_TEXT[c] ?? c).join('');
}

/** Text for a group chat, e.g. "WPAC Geography daily, 9 Dec 2026: 230/300 pts". */
export function dailyShareText({ day, score, total, marks }, url) {
  return `WPAC Geography daily, ${dayLabel(day)}: ${formatScore(score, total)}\n${marksText(marks)}\n${url}`;
}

/**
 * "230/300 pts" for a points result. Results saved before points (a count out of the
 * number of questions, e.g. 8/10) keep their old form.
 */
export function formatScore(score, total) {
  return isLegacyResult({ total }) ? `${score}/${total}` : `${score}/${total} pts`;
}

/** A daily result from before points: its total is the number of questions, not points. */
export function isLegacyResult({ total }) {
  return total <= DAILY_COUNT;
}
