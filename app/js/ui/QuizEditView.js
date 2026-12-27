import { el, replace } from './dom.js';
import { MAX_QUESTIONS, QUESTION_TYPES, countProblem, placeInfo, typeSummary } from '../sessions/quizPlan.js';

/**
 * Every question of a quiz, in order: shuffle one for a random replacement, replace it with a chosen
 * place, change how it's asked or remove it. Then save it, share it or run it.
 */
export class QuizEditView {
  /**
   * @param {HTMLElement} root
   * @param {{lookup: (id: string) => object, onShuffle: (index: number) => string|null (why it couldn't),
   *   onPick: (index: number|null) => void (choose a place: to replace a question, or null to add), onType: (index: number, mode: string) => void,
   *   onRemove: (index: number) => void, onName: (name: string) => void, onSave: () => string, onShare: () => Promise<string>, onUse: () => void, onBack: () => void}} deps
   *   onSave and onShare return what to tell the leader
   */
  constructor(root, deps) {
    Object.assign(this, deps, { root });
  }

  /** @param {{name: string, questions: {id: string, mode: string}[]}} quiz @param {{note?: string|null, focus?: number|null}} [opts] */
  render(quiz, { note = null, focus = null } = {}) {
    this.quiz = quiz;
    this.status = el('p', { class: 'fine', role: 'status', text: note });
    this.summary = el('p', { class: 'fine' });
    this.list = el('ol', { class: 'quiz-questions' }, quiz.questions.map((q, i) => this.row(q, i)));
    const full = quiz.questions.length >= MAX_QUESTIONS;
    const problem = countProblem(quiz.questions.length);
    const has = quiz.questions.length > 0;
    replace(this.root,
      el('h2', { text: 'Quiz questions' }),
      el('label', { class: 'field' }, el('span', { class: 'setting-label', text: 'Quiz name' }),
        el('input', { type: 'text', name: 'quiz-name', maxlength: '60', value: quiz.name, placeholder: 'e.g. Straits warm-up', autocomplete: 'off', onInput: (e) => this.onName(e.target.value) })),
      this.summary,
      this.list,
      full ? null : el('div', { class: 'actions start' }, el('button', { type: 'button', text: '+ Add questions', onClick: () => this.onPick(null) })),
      problem ? el('p', { class: 'fine', text: `To run it: ${problem.charAt(0).toLowerCase()}${problem.slice(1)}` }) : null,
      el('div', { class: 'actions round-bar' }, this.status,
        el('button', { type: 'button', class: 'ghost', text: 'Back', onClick: () => this.onBack() }),
        has ? el('button', { type: 'button', text: 'Share', onClick: async () => this.say(await this.onShare()) }) : null,
        has ? el('button', { type: 'button', text: 'Save', onClick: () => this.say(this.onSave()) }) : null,
        problem ? null : el('button', { type: 'button', class: 'primary', text: 'Use quiz', 'aria-label': 'Use quiz in a session', onClick: () => this.onUse() })));
    this.updateSummary();
    if (focus != null) this.list.children[focus]?.scrollIntoView?.({ block: 'center' });
  }

  updateSummary() {
    const { questions } = this.quiz;
    this.summary.textContent = questions.length ? `${questions.length} question${questions.length === 1 ? '' : 's'}: ${typeSummary(questions.map((q) => q.mode))}` : 'No questions yet.';
  }

  say(text) { this.status.textContent = text; }

  row(q, i) {
    const loc = this.lookup(q.id);
    return el('li', { 'data-id': q.id },
      el('div', { class: 'quiz-q' },
        el('div', { class: 'quiz-q-place' }, el('strong', { text: loc.displayName }), el('span', { class: 'fine', text: placeInfo(loc) })),
        el('select', { 'aria-label': `Question type for ${loc.name}`, onChange: (e) => { this.onType(i, e.target.value); this.updateSummary(); } },
          QUESTION_TYPES.map((t) => el('option', { value: t.id, text: t.label, selected: t.id === q.mode })))),
      el('div', { class: 'quiz-q-tools' },
        el('button', { type: 'button', class: 'ghost small', text: 'Shuffle', 'aria-label': `Shuffle ${loc.name} for a random place`, onClick: () => this.shuffle(i) }),
        el('button', { type: 'button', class: 'ghost small', text: 'Replace', 'aria-label': `Replace ${loc.name} with a place you choose`, onClick: () => this.onPick(i) }),
        el('button', { type: 'button', class: 'ghost small danger', text: 'Remove', 'aria-label': `Remove ${loc.name}`, onClick: () => this.onRemove(i) })));
  }

  /** Swaps one row in place, so the list doesn't jump and the button can be pressed again. */
  shuffle(i) {
    const problem = this.onShuffle(i);
    if (problem) { this.say(problem); return; }
    const q = this.quiz.questions[i];
    this.list.children[i].replaceWith(this.row(q, i));
    this.list.children[i].querySelector('.quiz-q-tools button').focus({ preventScroll: true });
    this.say(`Question ${i + 1} is now ${this.lookup(q.id).name}.`);
  }
}
