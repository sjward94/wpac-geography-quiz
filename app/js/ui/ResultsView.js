import { el, formatDuration, replace } from './dom.js';
import { listPicker } from './ListPicker.js';

/** End-of-round summary with retry options. */
export class ResultsView {
  constructor(root, { onRetryMissed, onAgain, onMenu, lists = null, missedIds = () => [], nav = globalThis.navigator }) {
    this.root = root;
    this.handlers = { onRetryMissed, onAgain, onMenu };
    Object.assign(this, { lists, missedIds, nav });
  }

  /** Daily challenge: share the score as text (share sheet on phones, clipboard elsewhere). */
  shareBlock({ text, note }) {
    const status = el('p', { class: 'fine', 'aria-live': 'polite' });
    const share = async () => {
      try {
        if (this.nav?.share) await this.nav.share({ text });
        else {
          await this.nav.clipboard.writeText(text);
          status.textContent = 'Copied. Paste it in your group chat.';
        }
      } catch (err) {
        if (err?.name !== 'AbortError') status.textContent = "Couldn't share from this browser.";
      }
    };
    return el('div', { class: 'daily-share' },
      el('pre', { class: 'share-text', text }),
      note ? el('p', { class: 'fine', text: note }) : null,
      el('button', { class: 'primary', text: this.nav?.share ? 'Share score' : 'Copy score', onClick: share }),
      status);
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

  /** Promotion and new badges, if any. */
  celebration({ rankUp, badges = [] }) {
    if (!rankUp && !badges.length) return null;
    return el('div', { class: 'celebrate', role: 'status' },
      rankUp ? el('p', { class: 'rank-up', text: `🎖️ Promoted to ${rankUp}!` }) : null,
      badges.map((b) => el('p', { class: 'new-badge', text: `${b.icon} New badge: ${b.name}` })));
  }

  /**
   * `score`/`total` are points; `correct`/`questions` (when given) add "8 of 10 right".
   * Modes that count rather than weigh (blitz, transit, cards) pass a title of their own.
   */
  render({ score, total, correct = null, close = 0, questions = null, elapsedMs, timedOut, hintsUsed = 0, isBest, missedNames, share = null, againText = 'New round', title = null, subtitle = null, extraAction = null, celebrate = null, extra = null }) {
    const pct = total ? Math.round((score / total) * 100) : 0;
    const right = correct != null && questions ? `${correct} of ${questions} right${close ? `, ${close} close` : ''} · ` : '';
    const hints = hintsUsed ? ` · ${hintsUsed} hint${hintsUsed === 1 ? '' : 's'} (half points)` : '';
    replace(this.root,
      el('h2', { text: title ?? `${score} / ${total} pts (${pct}%)` }),
      el('p', { text: subtitle ?? `${timedOut ? "Time's up. " : ''}${right}Time ${formatDuration(elapsedMs)}${hints}` }),
      celebrate ? this.celebration(celebrate) : null,
      isBest ? el('p', { class: 'ok', text: 'New best on this device.' }) : null,
      share ? this.shareBlock(share) : null,
      extra,
      missedNames.length
        ? el('div', {}, el('h3', { text: 'Review these' }), el('ul', { class: 'missed' }, missedNames.map((n) => el('li', { text: n }))),
          this.lists ? this.saveMissedButton() : null)
        : el('p', { text: 'Perfect round.' }),
      el('div', { class: 'actions' },
        el('button', { class: 'ghost', text: 'Menu', onClick: this.handlers.onMenu }),
        extraAction ? el('button', { text: extraAction.text, onClick: extraAction.onClick }) : null,
        missedNames.length ? el('button', { text: 'Retry missed', onClick: this.handlers.onRetryMissed }) : null,
        el('button', { class: share ? '' : 'primary', text: againText, onClick: this.handlers.onAgain })));
  }
}
