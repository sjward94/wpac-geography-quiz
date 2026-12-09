import { el, formatDuration, replace } from './dom.js';
import { feedbackLink, FEEDBACK_CONFIG } from '../feedback.js';
import { starButton } from './ListPicker.js';
import { placeDetails } from './placeDetails.js';

/** In-round panel: prompt, choices, feedback, progress and timer. */
export class QuizView {
  /**
   * @param {HTMLElement} root
   * @param {{onChoose, onNext, onQuit, onHint, onGiveUp}} handlers
   */
  constructor(root, handlers) {
    this.root = root;
    this.handlers = handlers;
  }

  renderQuestion({ prompt, choices, progress, score, typing = false, compact = false }) {
    this.feedback = el('p', { class: 'feedback', 'aria-live': 'polite' });
    this.timer = el('span', { class: 'timer' });
    this.nextBtn = el('button', { class: 'primary', text: 'Skip', onClick: () => this.handlers.onNext() });
    this.hintBtn = el('button', { text: 'Hint', onClick: () => this.handlers.onHint() });
    this.giveUpBtn = el('button', { text: 'I give up', onClick: () => this.handlers.onGiveUp() });
    this.choiceButtons = (choices ?? []).map((c) =>
      el('button', { class: 'choice', 'data-id': c.id, text: c.name, onClick: () => this.handlers.onChoose(c.id) }));
    this.typeForm = typing ? this.typingForm() : null;
    replace(this.root,
      el('div', { class: 'status' }, el('span', { text: `${progress} · Score ${score}` }), this.timer),
      el('h2', { class: 'prompt', text: prompt }),
      this.choiceButtons.length ? el('div', { class: 'choices' }, this.choiceButtons) : null,
      this.typeForm,
      this.feedback,
      el('div', { class: 'actions' },
        el('button', { class: 'ghost', text: 'Quit', onClick: () => this.handlers.onQuit() }),
        compact ? null : this.hintBtn, compact ? null : this.giveUpBtn, this.nextBtn));
  }

  /** Text box for type-the-name; no autocorrect, so the phone doesn't "fix" place names. */
  typingForm() {
    this.typeInput = el('input', {
      type: 'text', name: 'answer', 'aria-label': 'Place name', placeholder: 'Name, other name or ICAO code',
      autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'go',
    });
    const form = el('form', { class: 'type-answer', onSubmit: (e) => { e.preventDefault(); this.handlers.onType?.(this.typeInput.value); } },
      this.typeInput, el('button', { type: 'submit', class: 'primary', text: 'Check' }));
    queueMicrotask(() => this.typeInput?.focus({ preventScroll: true }));
    return form;
  }

  showHint(text) {
    this.feedback.textContent = text;
    this.feedback.className = 'feedback hint';
    this.hintBtn.disabled = true;
  }

  /**
   * Rules out wrong options removed by a hint: disabled, faded, struck through and
   * marked with ✕, so they stand out without relying on colour.
   */
  eliminate(ids) {
    for (const b of this.choiceButtons) {
      if (!ids.includes(b.dataset.id)) continue;
      b.disabled = true;
      b.classList.add('eliminated');
      b.setAttribute('aria-label', `${b.textContent} (ruled out)`);
    }
  }

  /** Shows the outcome and locks the choices until Next. */
  showResult({ correct, message, chosenId, correctId, isLast, target }) {
    this.feedback.textContent = message;
    this.feedback.className = `feedback ${correct ? 'ok' : 'bad'}`;
    const report = target && feedbackLink('Report this question', {
      type: FEEDBACK_CONFIG.types.wrongAnswer, item: `${target.name} [${target.id}]`,
    });
    const star = target && this.handlers.lists ? starButton(this.handlers.lists, target) : null;
    // Always show the facts with the answer, right or wrong, so it sticks.
    const info = target ? el('div', { class: 'answer-info' }, ...placeDetails(target, { icao: false })) : null;
    const links = report || star ? el('p', { class: 'fine report' }, star, ' ', report) : null;
    this.feedback.after(...[info, links].filter(Boolean));
    this.hintBtn.hidden = true;
    this.giveUpBtn.hidden = true;
    if (this.typeForm) for (const c of this.typeForm.elements) c.disabled = true;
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
