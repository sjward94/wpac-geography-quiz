import { RANKS } from '../quiz/achievements.js';
import { insigniaSvg } from './insignia.js';
import { medalSvg } from './medalArt.js';
import { TIERS } from '../quiz/medals.js';
import { stepLabel } from '../quiz/stepReport.js';
import { weightLabel } from '../quiz/modeRules.js';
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

  /** Promotion and new medals, if any. A big first batch is summed up after the first few. */
  celebration({ rankUp, rank = null, medals = [] }) {
    if (!rankUp && !medals.length) return null;
    const SHOW = 4;
    const rankOf = (m) => TIERS.findIndex((t) => t.id === m.tier.id);
    const shown = [...medals].sort((a, b) => rankOf(b) - rankOf(a)).slice(0, SHOW); // best tiers first
    return el('div', { class: 'celebrate', role: 'status' },
      rankUp ? el('p', { class: 'rank-up' }, rank ? insigniaSvg(RANKS[rank.index], 32) : null, ` Promoted to ${rankUp}!`) : null,
      shown.map((m) => el('p', { class: 'new-medal' }, medalSvg(m.family, m.tier.id, 22), ` New medal: ${m.family.name} (${m.tier.label})`)),
      medals.length > SHOW ? el('p', { class: 'fine', text: `…and ${medals.length - SHOW} more. See them all on Progress.` }) : null);
  }

  /**
   * How mastery steps moved this round, by topic, with each place in a fold-out list.
   * @param {ReturnType<import('../quiz/stepReport.js').StepTracker['report']>} steps
   */
  stepSummary(steps) {
    const { totals, topics, places } = steps;
    const parts = (t) => [
      t.mastered ? `${t.mastered} mastered` : null,
      t.up - t.mastered ? `${t.up - t.mastered} up a step` : null,
      t.back ? `${t.back} back to start` : null,
      t.waiting ? `${t.waiting} right but not due yet` : null,
      t.stuck ? `${t.stuck} missed, still at start` : null,
      t.capped ? `${t.capped} need a map tap or typed answer for the last step` : null,
      t.practice ? `${t.practice} known (cards don't move steps)` : null,
    ].filter(Boolean);
    const headline = parts(totals).join(' · ') || 'No step changes';
    const ORDER = { mastered: 0, up: 1, back: 2, stuck: 3, capped: 4, waiting: 5, practice: 6, same: 7 };
    const NOTE = { waiting: ' (not due yet, so no step)', stuck: ' (missed)', capped: ' (find it On map or Type it to go further)', practice: ' (cards don\'t move steps)', same: '' };
    return el('section', { class: 'steps' },
      el('h3', { text: '📶 Mastery steps' }),
      el('p', { class: 'steps-headline', text: headline }),
      el('ul', { class: 'step-topics' }, topics.map((t) => el('li', {},
        el('strong', { text: t.label }), `: ${parts(t).join(', ') || 'no change'}`,
        el('span', { class: 'fine', text: ` · now ${t.masteredNow} of ${t.total} mastered` })))),
      el('details', { class: 'custom step-places' },
        el('summary', { text: `Each place (${places.length})` }),
        el('ul', {}, [...places].sort((a, b) => ORDER[a.change] - ORDER[b.change] || a.loc.name.localeCompare(b.loc.name)).map((p) => el('li', { class: `step ${p.change}` },
          p.loc.name, ': ', (p.before ?? 0) === p.after ? stepLabel(p.after) : `${stepLabel(p.before)} → ${stepLabel(p.after)}`, NOTE[p.change] ?? '')))));
  }

  /**
   * `score`/`total` are points; `correct`/`questions` (when given) add "8 of 10 right".
   * Modes that count rather than weigh (blitz, transit, cards) pass a title of their own.
   * `pointsMode` (practice rounds) adds e.g. "Type it ×2 points" so the mode's weight is visible.
   */
  render({ score, total, correct = null, close = 0, questions = null, elapsedMs, timedOut, hintsUsed = 0, pointsMode = null, isBest, missedNames, share = null, againText = 'New round', title = null, subtitle = null, extraAction = null, celebrate = null, extra = null, steps = null }) {
    const pct = total ? Math.round((score / total) * 100) : 0;
    const right = correct != null && questions ? `${correct} of ${questions} right${close ? `, ${close} close` : ''} · ` : '';
    const hints = hintsUsed ? ` · ${hintsUsed} hint${hintsUsed === 1 ? '' : 's'} (half points)` : '';
    const weight = weightLabel(pointsMode);
    const weighting = weight ? ` · ${weight} points` : '';
    replace(this.root,
      el('h2', { text: title ?? `${score} / ${total} pts (${pct}%)` }),
      el('p', { text: subtitle ?? `${timedOut ? "Time's up. " : ''}${right}Time ${formatDuration(elapsedMs)}${hints}${weighting}` }),
      celebrate ? this.celebration(celebrate) : null,
      isBest ? el('p', { class: 'ok', text: 'New best on this device.' }) : null,
      share ? this.shareBlock(share) : null,
      extra,
      missedNames.length
        ? el('div', {}, el('h3', { text: 'Review these' }), el('ul', { class: 'missed' }, missedNames.map((n) => el('li', { text: n }))),
          this.lists ? this.saveMissedButton() : null)
        : el('p', { text: 'Perfect round.' }),
      steps ? this.stepSummary(steps) : null,
      el('div', { class: 'actions' },
        el('button', { class: 'ghost', text: 'Menu', onClick: this.handlers.onMenu }),
        extraAction ? el('button', { text: extraAction.text, onClick: extraAction.onClick }) : null,
        missedNames.length ? el('button', { text: 'Retry missed', onClick: this.handlers.onRetryMissed }) : null,
        el('button', { class: share ? '' : 'primary', text: againText, onClick: this.handlers.onAgain })));
  }
}
