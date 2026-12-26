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

  renderQuestion({ prompt, choices, progress, score, right = 0, typing = false, compact = false, canSkip = compact, label = null }) {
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
      el('div', { class: 'status', [MAP_ATTR]: true }, el('span', { text: `${label ? `${label} · ` : ''}${progress} · ${score == null ? `${right} right` : `${score} pts`}` }), this.timer),
      el('h2', { class: 'prompt', text: prompt }),
      this.choiceButtons.length ? el('div', { class: 'choices' }, this.choiceButtons) : null,
      // Shown only with a mouse or trackpad (CSS .keys-hint): phones never see it.
      this.choiceButtons.length && !compact ? el('p', { class: 'fine keys-hint', text: `Keys: 1 to ${this.choiceButtons.length} to answer, H for a hint, Enter for next` }) : null,
      this.typeForm,
      this.feedback,
      // No Quit here: the Menu button above the panel ends the round.
      // Pinned to the bottom of the panel (CSS .round-bar), so Hint, Give up and Next stay in the same
      // place under your thumb even when the place notes below the answer are long.
      el('div', { class: 'actions round-bar' }, compact ? null : this.hintBtn, compact ? null : this.giveUpBtn, this.nextBtn));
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

  /**
   * Keyboard shortcuts on a computer: 1-4 pick that answer, H asks for a hint, Enter goes to
   * the next question once answered. Only buttons that are showing and enabled respond.
   * @param {string} key KeyboardEvent.key
   * @param {EventTarget|null} target where the key was pressed: Enter on a focused button is the button's own
   * @returns {boolean} true when the key did something
   */
  handleKey(key, target = null) {
    const usable = (b) => b?.isConnected && !b.hidden && !b.disabled;
    const choice = /^[1-9]$/.test(key) ? this.choiceButtons?.[Number(key) - 1] : null;
    if (usable(choice)) { choice.click(); return true; }
    if ((key === 'h' || key === 'H') && usable(this.hintBtn)) { this.hintBtn.click(); return true; }
    const onButton = target?.closest?.('button');
    if (key === 'Enter' && !onButton && usable(this.nextBtn) && this.nextBtn.textContent !== 'Skip') { this.nextBtn.click(); return true; }
    return false;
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
