import { el, replace } from './dom.js';
import { typeSummary } from '../sessions/quizPlan.js';

/** "My quizzes": saved quizzes to use, edit, share or delete, plus adding one from a shared link. */
export class QuizListView {
  /**
   * @param {HTMLElement} root
   * @param {{quizzes: () => object[], unsaved?: () => object|null (changes not saved yet), onContinue?: () => void, onDiscard?: () => void,
   *   onUse: (quiz: object) => void, onEdit: (quiz: object) => void, onShare: (quiz: object) => Promise<string>,
   *   onDelete: (quiz: object) => void, onNew: () => void, onAddLink: (text: string) => string|null (why it can't be read), onBack: () => void,
   *   confirm?: (msg: string) => boolean}} deps
   */
  constructor(root, { confirm = (m) => globalThis.confirm?.(m), unsaved = () => null, ...deps }) {
    Object.assign(this, deps, { root, confirm, unsaved });
  }

  /** @param {string} [message] why a link couldn't be opened */
  render(message = '') {
    const quizzes = this.quizzes();
    const unsaved = this.unsaved();
    const link = el('input', { type: 'text', name: 'quiz-link', placeholder: 'Paste a quiz link', 'aria-label': 'Quiz link', autocomplete: 'off' });
    const error = el('p', { class: 'error', role: 'alert', text: message });
    replace(this.root,
      el('h2', { text: 'My quizzes' }),
      unsaved ? el('section', { class: 'join-card quiz-card' },
        el('strong', { text: `Not saved yet: ${unsaved.name || 'new quiz'}` }),
        el('div', {},
          el('button', { type: 'button', class: 'small primary', text: 'Keep editing', onClick: () => this.onContinue() }),
          el('button', { type: 'button', class: 'ghost small danger', text: 'Discard', onClick: () => { this.onDiscard(); this.render(); } }))) : null,
      quizzes.length ? quizzes.map((q) => this.card(q)) : el('p', { text: 'No saved quizzes yet. Build one here, or save the questions you set up for a session.' }),
      el('div', { class: 'actions start' }, el('button', { type: 'button', text: '+ Build a quiz', onClick: () => this.onNew() })),
      el('h3', { class: 'section', text: 'Add a shared quiz' }),
      el('p', { class: 'fine', text: 'Open the link someone sent you, or paste it here if it opened in a different browser.' }),
      el('form', { class: 'type-answer', onSubmit: (e) => { e.preventDefault(); error.textContent = this.onAddLink(link.value) ?? ''; } },
        link, el('button', { type: 'submit', text: 'Open' })),
      error,
      el('div', { class: 'actions' }, el('button', { type: 'button', class: 'ghost', text: 'Back', onClick: () => this.onBack() })));
  }

  card(q) {
    const status = el('p', { class: 'fine', role: 'status' });
    return el('section', { class: 'join-card quiz-card' },
      el('strong', { text: q.name }),
      el('span', { class: 'fine', text: `${q.questions.length} question${q.questions.length === 1 ? '' : 's'}: ${typeSummary(q.questions.map((x) => x.mode))}` }),
      el('div', {},
        el('button', { type: 'button', class: 'small primary', text: 'Use', 'aria-label': `Use ${q.name} in a session`, onClick: () => this.onUse(q) }),
        el('button', { type: 'button', class: 'small', text: 'Edit', 'aria-label': `Edit ${q.name}`, onClick: () => this.onEdit(q) }),
        el('button', { type: 'button', class: 'small', text: 'Share', 'aria-label': `Share ${q.name}`, onClick: async () => { status.textContent = await this.onShare(q); } }),
        el('button', { type: 'button', class: 'ghost small danger', text: 'Delete', 'aria-label': `Delete ${q.name}`, onClick: () => {
          if (this.confirm(`Delete "${q.name}"?`)) { this.onDelete(q); this.render(); }
        } })),
      status);
  }
}
