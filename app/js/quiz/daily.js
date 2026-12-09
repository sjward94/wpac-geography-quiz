import { shuffle, hashString, seededRandom } from './random.js';
import { dayLabel } from '../time/day.js';

export const DAILY_COUNT = 10;
/** Share of each level in a daily round: mostly Basic and Intermediate, a couple of Advanced. */
const LEVEL_MIX = [[1, 0.4], [2, 0.4], [3, 0.2]];

/**
 * Today's challenge: the same places, in the same order, on every device.
 * Places are sorted by id first so the pick doesn't depend on file order,
 * and the shuffle is seeded from the date.
 * @param {object[]} locations
 * @param {string} day "YYYY-MM-DD"
 */
export function dailyPick(locations, day, count = DAILY_COUNT) {
  const rng = seededRandom(hashString(`wpac-daily:${day}`));
  const sorted = [...locations].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const shuffled = shuffle(sorted, rng);
  const picked = [];
  for (const [level, share] of LEVEL_MIX) {
    picked.push(...shuffled.filter((l) => l.difficulty === level).slice(0, Math.round(count * share)));
  }
  // Top up from whatever is left if a level is short.
  const chosen = new Set(picked);
  for (const l of shuffled) {
    if (picked.length >= count) break;
    if (!chosen.has(l)) picked.push(l);
  }
  return shuffle(picked.slice(0, count), rng);
}

/** One square per answer: green right, yellow right after a hint, red missed. */
export function answerMarks(answers) {
  return answers.map((a) => (!a.correct ? '🟥' : a.hinted ? '🟨' : '🟩')).join('');
}

/** Text for a group chat, e.g. "WPAC Geography daily, 9 Dec 2026: 8/10". */
export function dailyShareText({ day, score, total, marks }, url) {
  return `WPAC Geography daily, ${dayLabel(day)}: ${score}/${total}\n${marks}\n${url}`;
}
