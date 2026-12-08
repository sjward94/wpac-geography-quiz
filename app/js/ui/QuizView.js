import { el, formatDuration, replace } from './dom.js';

/** In-round panel: prompt, choices, feedback, progress and timer. */
export class QuizView {
  /**
   * @param {HTMLElement} root
   * @param {{onChoose: (id: string) => void, onNext: () => void, onQuit: () => void}} handlers
   */
  constructor(root, handlers) {
    this.root = root;
    this.handlers = handlers;
  }

  renderQuestion({ prompt, choices, progress, score }) {
    this.feedback = el('p', { class: 'feedback', 'aria-live': 'polite' });
    this.timer = el('span', { class: 'timer' });
    this.nextBtn = el('button', { class: 'primary', text: 'Skip', onClick: () => this.handlers.onNext() });
    this.choiceButtons = (choices ?? []).map((c) =>
      el('button', { class: 'choice', 'data-id': c.id, text: c.name, onClick: () => this.handlers.onChoose(c.id) }));
    replace(this.root,
      el('div', { class: 'status' }, el('span', { text: `${progress} · Score ${score}` }), this.timer),
      el('h2', { class: 'prompt', text: prompt }),
      this.choiceButtons.length ? el('div', { class: 'choices' }, this.choiceButtons) : null,
      this.feedback,
      el('div', { class: 'actions' },
        el('button', { class: 'ghost', text: 'Quit', onClick: () => this.handlers.onQuit() }), this.nextBtn));
  }

  /** Shows the outcome and locks the choices until Next. */
  showResult({ correct, message, chosenId, correctId, isLast }) {
    this.feedback.textContent = message;
    this.feedback.className = `feedback ${correct ? 'ok' : 'bad'}`;
    for (const b of this.choiceButtons) {
      b.disabled = true;
      if (b.dataset.id === correctId) b.classList.add('ok');
      else if (b.dataset.id === chosenId) b.classList.add('bad');
    }
    this.nextBtn.textContent = isLast ? 'See results' : 'Next';
    this.nextBtn.focus();
  }

  setTimer(remainingMs) {
    if (this.timer) this.timer.textContent = remainingMs == null ? '' : `⏱ ${formatDuration(remainingMs)}`;
  }
}
