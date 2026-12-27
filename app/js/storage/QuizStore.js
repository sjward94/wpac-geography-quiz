import { StoredJson } from './StoredJson.js';

const KEY = 'wpac-quiz:quizzes';
const MAX_NAME = 60; // a session title's limit, since a quiz's name becomes the title

export function cleanQuizName(name) {
  return String(name ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().replace(/\s+/g, ' ').slice(0, MAX_NAME).trim();
}

/**
 * The quizzes a leader has saved for group sessions, kept on this device, newest first.
 * Shape: [{ id, name, questions: [{ id: placeId, mode }], source: { categories, lists, levels }|null }].
 * `source` is where Shuffle finds replacements (sessions/quizPlan.js).
 */
export class QuizStore {
  /** @param {Storage} storage */
  constructor(storage) {
    this.file = new StoredJson(storage, KEY);
    this.quizzes = this.load();
  }

  /** Picks up what another open tab has saved (StoredJson). */
  refresh() {
    if (this.file.changed()) this.quizzes = this.load();
  }

  load() {
    const saved = this.file.read();
    return Array.isArray(saved) ? saved.filter(valid) : [];
  }

  all() { return this.quizzes; }

  get(id) { return this.quizzes.find((q) => q.id === id); }

  /**
   * Saves a new quiz, or changes one that has an id. A blank name becomes "Quiz N".
   * @returns {{quiz: object, stored: boolean}} `stored` is false when the phone refused to keep it
   */
  save({ id = null, name, questions, source = null }) {
    this.refresh();
    const old = id && this.get(id);
    const quiz = {
      id: old ? id : newId(), name: cleanQuizName(name) || old?.name || `Quiz ${this.quizzes.length + 1}`,
      questions: questions.map(({ id: placeId, mode }) => ({ id: placeId, mode })), source,
    };
    this.quizzes = old ? this.quizzes.map((q) => (q.id === id ? quiz : q)) : [quiz, ...this.quizzes];
    return { quiz, stored: this.file.write(this.quizzes) };
  }

  remove(id) {
    this.refresh();
    this.quizzes = this.quizzes.filter((q) => q.id !== id);
    this.file.write(this.quizzes);
  }
}

function newId() {
  return `q${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

function valid(q) {
  return q && typeof q.id === 'string' && typeof q.name === 'string' && Array.isArray(q.questions)
    && q.questions.every((x) => x && typeof x.id === 'string' && typeof x.mode === 'string');
}
