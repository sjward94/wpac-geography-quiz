import { el, formatDuration, replace } from './dom.js';

/** End-of-round summary with retry options. */
export class ResultsView {
  constructor(root, { onRetryMissed, onAgain, onMenu, onStarMissed }) {
    this.root = root;
    this.handlers = { onRetryMissed, onAgain, onMenu, onStarMissed };
  }

  render({ score, total, elapsedMs, timedOut, hintsUsed = 0, isBest, missedNames }) {
    const pct = total ? Math.round((score / total) * 100) : 0;
    replace(this.root,
      el('h2', { text: `${score} / ${total} (${pct}%)` }),
      el('p', { text: `${timedOut ? "Time's up. " : ''}Time ${formatDuration(elapsedMs)}${hintsUsed ? ` · ${hintsUsed} hint${hintsUsed === 1 ? '' : 's'}` : ''}` }),
      isBest ? el('p', { class: 'ok', text: 'New best on this device.' }) : null,
      missedNames.length
        ? el('div', {}, el('h3', { text: 'Review these' }), el('ul', { class: 'missed' }, missedNames.map((n) => el('li', { text: n }))),
          this.handlers.onStarMissed ? el('button', { class: 'ghost small', text: '☆ Add these to My list', onClick: (e) => {
            this.handlers.onStarMissed();
            e.target.textContent = '★ Added to My list';
            e.target.disabled = true;
          } }) : null)
        : el('p', { text: 'Perfect round.' }),
      el('div', { class: 'actions' },
        el('button', { class: 'ghost', text: 'Menu', onClick: this.handlers.onMenu }),
        missedNames.length ? el('button', { text: 'Retry missed', onClick: this.handlers.onRetryMissed }) : null,
        el('button', { class: 'primary', text: 'New round', onClick: this.handlers.onAgain })));
  }
}
