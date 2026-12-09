import { el, formatDuration, replace } from './dom.js';
import { listPicker } from './ListPicker.js';

/** End-of-round summary with retry options. */
export class ResultsView {
  constructor(root, { onRetryMissed, onAgain, onMenu, lists = null, missedIds = () => [] }) {
    this.root = root;
    this.handlers = { onRetryMissed, onAgain, onMenu };
    Object.assign(this, { lists, missedIds });
  }

  /** "☆ Save these to a list" opens the list picker; ticking a list adds every missed place. */
  saveMissedButton() {
    const wrap = el('div', {});
    const btn = el('button', { class: 'ghost small', text: '☆ Save these to a list', onClick: () => {
      btn.remove();
      wrap.append(listPicker(this.lists, {
        isChecked: (id) => this.missedIds().every((p) => this.lists.has(id, p)),
        onToggle: (id, checked) => { if (checked) this.lists.addAll(id, this.missedIds()); },
      }));
    } });
    wrap.append(btn);
    return wrap;
  }

  render({ score, total, elapsedMs, timedOut, hintsUsed = 0, isBest, missedNames }) {
    const pct = total ? Math.round((score / total) * 100) : 0;
    replace(this.root,
      el('h2', { text: `${score} / ${total} (${pct}%)` }),
      el('p', { text: `${timedOut ? "Time's up. " : ''}Time ${formatDuration(elapsedMs)}${hintsUsed ? ` · ${hintsUsed} hint${hintsUsed === 1 ? '' : 's'}` : ''}` }),
      isBest ? el('p', { class: 'ok', text: 'New best on this device.' }) : null,
      missedNames.length
        ? el('div', {}, el('h3', { text: 'Review these' }), el('ul', { class: 'missed' }, missedNames.map((n) => el('li', { text: n }))),
          this.lists ? this.saveMissedButton() : null)
        : el('p', { text: 'Perfect round.' }),
      el('div', { class: 'actions' },
        el('button', { class: 'ghost', text: 'Menu', onClick: this.handlers.onMenu }),
        missedNames.length ? el('button', { text: 'Retry missed', onClick: this.handlers.onRetryMissed }) : null,
        el('button', { class: 'primary', text: 'New round', onClick: this.handlers.onAgain })));
  }
}
