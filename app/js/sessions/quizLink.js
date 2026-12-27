import { MODES } from '../quiz/QuestionGenerator.js';
import { MAX_QUESTIONS } from './quizPlan.js';
import { cleanQuizName } from '../storage/QuizStore.js';

/**
 * A quiz as a link, so it can be shared with no account and nothing stored online:
 *   #quiz=1.<number of questions>.<name>.<question>.<question>...
 * Each question is one letter for its type and the place's id, e.g. "ftsushima-strait" for Find it.
 * The number of questions shows when a chat app has cut the link short.
 */
const LETTERS = Object.freeze({ n: MODES.MULTIPLE_CHOICE, f: MODES.MAP_CLICK, t: MODES.TYPE_NAME });
const LETTER_OF = new Map(Object.entries(LETTERS).map(([letter, mode]) => [mode, letter]));
const LINK = /#quiz=1\.(\d{1,2})\.([^.\s#]*)\.([a-z0-9.-]+)/;
const QUESTION = /^[nft][a-z0-9-]{1,60}$/;

/** Also escapes what encodeURIComponent leaves alone but this format or chat apps treat specially. */
function escapeName(name) {
  return encodeURIComponent(name).replace(/[.!'()*~_]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}

/** @param {{name: string, questions: {id: string, mode: string}[]}} quiz @param {string} appUrl */
export function quizLink({ name, questions }, appUrl) {
  return `${appUrl}#quiz=1.${questions.length}.${escapeName(name)}.${questions.map((q) => LETTER_OF.get(q.mode) + q.id).join('.')}`;
}

/** Whether text holds a quiz link at all, whole or not. */
export const hasQuizLink = (text) => /#quiz=/.test(String(text ?? ''));

/**
 * Reads a quiz from a link, or from a pasted message with one in it.
 * @returns {{name: string, questions: {id: string, mode: string}[]}|null} null when it isn't a whole quiz link
 */
export function readQuizLink(text) {
  const match = LINK.exec(String(text ?? ''));
  if (!match) return null;
  const parts = match[3].split('.').filter(Boolean); // a full stop after the link in a message leaves an empty part
  const count = Number(match[1]);
  if (parts.length !== count || count < 1 || count > MAX_QUESTIONS || !parts.every((p) => QUESTION.test(p))) return null;
  const questions = parts.map((p) => ({ mode: LETTERS[p[0]], id: p.slice(1) }));
  if (new Set(questions.map((q) => q.id)).size !== count) return null;
  try {
    return { name: cleanQuizName(decodeURIComponent(match[2])) || 'Shared quiz', questions };
  } catch {
    return null; // broken escapes
  }
}
