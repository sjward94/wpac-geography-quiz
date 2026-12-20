import { MAP_ATTR } from './MapScreen.js';
import { el, formatDuration, replace } from './dom.js';
import { feedbackLink, FEEDBACK_CONFIG } from '../feedback.js';
import { starButton } from './ListPicker.js';
import { placeDetails } from './placeDetails.js';

/** In-round panel: prompt, choices, feedback, progress and timer. */
export class QuizView {
  /**
   * @param {HTMLElement} root
   * @param {{onChoose, onNext, onQuit, onHint, onGiveUp, stepBlock?: (id: string) => HTMLElement|null}} handlers
   */
  constructor(root, handlers) {
    this.root = root;
    this.handlers = handlers;
  }

  renderQuestion({ prompt, choices, progress, score, right = 0, typing = false, compact = false, canSkip = compact }) {
    this.feedback = el('p', { class: 'feedback', 'aria-live': 'polite' });
    this.timer = el('span', { class: 'timer' });
    // Skip only where the clock is running (timed rounds, blitz); otherwise Give up shows the answer, which teaches more.
    this.nextBtn = el('button', { class: 'primary', text: 'Skip', hidden: !canSkip, onClick: () => this.handlers.onNext() });
    this.hintBtn = el('button', { text: 'Hint', onClick: () => this.handlers.onHint() });
    this.giveUpBtn = el('button', { text: 'Give up', onClick: () => this.handlers.onGiveUp() });
    this.choiceButtons = (choices ?? []).map((c) =>
      el('button', { class: 'choice', 'data-id': c.id, text: c.name, onClick: () => this.handlers.onChoose(c.id) }));
    this.typeForm = typing ? this.typingForm() : null;
    replace(this.root,
      el('div', { class: 'status', [MAP_ATTR]: true }, el('span', { text: `${progress} · ${score == null ? `${right} right` : `${score} pts`}` }), this.timer),
      el('h2', { class: 'prompt', text: prompt }),
      this.choiceButtons.length ? el('div', { class: 'choices' }, this.choiceButtons) : null,
      this.typeForm,
      this.feedback,
      // No Quit here: the Menu button above the panel ends the round.
      el('div', { class: 'actions' }, compact ? null : this.hintBtn, compact ? null : this.giveUpBtn, this.nextBtn));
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

  /** A passing message that doesn't answer the question, e.g. "zoom in". */
  showNotice(text) {
    this.feedback.textContent = text;
    this.feedback.className = 'feedback notice';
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
  showResult({ correct, message, chosenId, correctId, isLast, target, points = null, hinted = false, close = false }) {
    this.feedback.textContent = points ? `${message} · ${pointsText(points, hinted)}` : message;
    this.feedback.className = `feedback ${correct ? 'ok' : close ? 'close' : 'bad'}`;
    const report = target && feedbackLink('Report this question', {
      type: FEEDBACK_CONFIG.types.wrongAnswer, item: `${target.name} [${target.id}]`,
    });
    const star = target && this.handlers.lists ? starButton(this.handlers.lists, target) : null;
    // Always show the facts with the answer, right or wrong, so it sticks.
    const info = target ? el('div', { class: 'answer-info' }, ...placeDetails(target, { icao: false })) : null;
    const links = report || star ? el('p', { class: 'fine report' }, star, ' ', report) : null;
    // What this answer did to the place's learning path: "✓ Find it step 2 of 5 · next check in 3 days".
    const step = target ? this.handlers.stepBlock?.(target.id) : null;
    this.feedback.after(...[step, info, links].filter(Boolean));
    this.hintBtn.hidden = true;
    this.giveUpBtn.hidden = true;
    if (this.typeForm) for (const c of this.typeForm.elements) c.disabled = true;
    for (const b of this.choiceButtons) {
      b.disabled = true;
      if (b.dataset.id === correctId) b.classList.add('ok');
      else if (b.dataset.id === chosenId) b.classList.add('bad');
    }
    this.nextBtn.textContent = isLast ? 'See results' : 'Next';
    this.nextBtn.hidden = false;
    // Focus Next without jumping to it: the right/wrong line must stay in view, above the place notes.
    this.nextBtn.focus({ preventScroll: true });
    this.feedback.scrollIntoView?.({ block: 'nearest' });
  }

  setTimer(remainingMs) {
    if (this.timer) this.timer.textContent = remainingMs == null ? '' : `⏱ ${formatDuration(remainingMs)}`;
  }
}

/** "+30 pts", or "+15 pts (half: hint)" when a hint was used. Close taps say so in the message itself. */
export function pointsText(points, hinted) {
  return `+${points} pts${hinted ? ' (hint)' : ''}`;
}
