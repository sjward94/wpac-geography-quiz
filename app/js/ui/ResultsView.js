import { stepLabel, CHANGES } from '../quiz/stepReport.js';
import { pathStep } from '../quiz/learningPath.js';
import { weightLabel } from '../quiz/modeRules.js';
import { el, formatDuration, replace } from './dom.js';
import { celebration } from './celebration.js';
import { listPicker } from './ListPicker.js';

/** End-of-round summary with retry options. */
export class ResultsView {
  constructor(root, { onRetryMissed, onAgain, onMenu, onStudyMissed = null, lists = null, missedIds = () => [], nav = globalThis.navigator }) {
    this.root = root;
    this.handlers = { onRetryMissed, onAgain, onMenu, onStudyMissed };
    Object.assign(this, { lists, missedIds, nav });
  }

  /**
   * Points rounds open on a score card: the percentage as a ring beside the points. Modes with a
   * title of their own (blitz, transit, cards) keep a plain heading.
   */
  headline({ title, pct, points, line }) {
    if (title) return [el('h2', { text: title }), el('p', { text: line })];
    return [el('div', { class: 'scorecard' },
      el('div', { class: 'ring', role: 'img', 'aria-label': `${pct}% of the points`, style: { '--p': String(pct) } }, el('span', { text: `${pct}%`, 'aria-hidden': 'true' })),
      el('div', {}, el('h2', { text: points }), el('p', { text: line })))];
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

  /**
   * How places moved along the learning path this round: a line per mode, then a fold with a
   * line per topic and each place.
   * @param {ReturnType<import('../quiz/stepReport.js').StepTracker['report']>} steps
   */
  stepSummary(steps) {
    const { modes, topics, places } = steps;
    const ORDER = Object.fromEntries(CHANGES.map((k, i) => [k, i]));
    const NOTE = { early: ' (not due yet, so no step)', hinted: ' (hint used, no step)', close: ' (close answer: step held)', locked: ' (practice only: an earlier mode comes first)', done: ' (finished in this mode)', sentBack: ' (two misses in a row)' };
    const where = (p) => (p.before === p.after ? stepLabel(p.after, p.mode) : `${stepLabel(p.before, p.mode)} → ${stepLabel(p.after, p.mode)}`);
    // A round of places not open in this mode yet changes nothing: say so once, not once per topic.
    if (places.length && places.every((p) => p.change === 'locked')) {
      return el('section', { class: 'steps' }, el('h3', { text: 'Learning path' }), el('p', { class: 'steps-headline', text: practiceOnlyText(modes) }));
    }
    return el('section', { class: 'steps' },
      el('h3', { text: 'Learning path' }),
      modes.map((m) => el('p', { class: 'steps-headline' },
        el('span', { class: 'mode-chip', style: { '--mode': pathStep(m.mode)?.color ?? 'var(--muted)' }, text: m.label }),
        ` ${changeText(m) || 'no step changes'}`)),
      // Per topic and per place in one fold: the headline above is what most people need.
      el('details', { class: 'custom step-places' },
        el('summary', { text: 'By topic and place' }),
        el('ul', { class: 'step-topics' }, topics.map((t) => el('li', {},
          el('strong', { text: t.label }), `: ${changeText(t) || 'no change'}`,
          el('span', { class: 'fine', text: ` · now ${t.masteredNow} of ${t.total} mastered` })))),
        el('h4', { class: 'fine', text: `Each place (${places.length})` }),
        el('ul', {}, [...places].sort((a, b) => ORDER[a.change] - ORDER[b.change] || a.loc.name.localeCompare(b.loc.name)).map((p) => el('li', { class: `step ${p.change}` },
          p.loc.name, `, ${pathStep(p.mode)?.label ?? p.mode}: `, where(p), NOTE[p.change] ?? '')))));
  }

  /**
   * `score`/`total` are points; `correct`/`questions` (when given) add "8 of 10 right".
   * Modes that count rather than weigh (blitz, transit, cards) pass a title of their own.
   * `pointsMode` (practice rounds) adds e.g. "Type it ×2 points" so the mode's weight is visible.
   */
  render({ score, total, correct = null, close = 0, questions = null, elapsedMs, timedOut, hintsUsed = 0, pointsMode = null, isBest, missedNames, share = null, againText = 'New round', title = null, subtitle = null, extraAction = null, celebrate = null, extra = null, notice = null, steps = null }) {
    const pct = total ? Math.round((score / total) * 100) : 0;
    const right = correct != null && questions ? `${correct} of ${questions} right${close ? `, ${close} close` : ''} · ` : '';
    const hints = hintsUsed ? ` · ${hintsUsed} hint${hintsUsed === 1 ? '' : 's'} (half points)` : '';
    const weight = weightLabel(pointsMode);
    const weighting = weight ? ` · ${weight} points` : '';
    replace(this.root,
      ...this.headline({ title, pct, points: `${score} / ${total} pts`,
        line: subtitle ?? `${timedOut ? "Time's up. " : ''}${right}Time ${formatDuration(elapsedMs)}${hints}${weighting}` }),
      celebrate ? celebration(celebrate) : null,
      isBest && score > 0 ? el('p', { class: 'ok', text: 'New best on this device.' }) : null,
      notice,
      share ? this.shareBlock(share) : null,
      extra,
      missedNames.length
        ? el('div', {}, el('h3', { text: 'Review these' }),
          // Study is the learning move after misses: each place on the map with its facts.
          this.handlers.onStudyMissed ? el('div', { class: 'actions start' },
            el('button', { type: 'button', text: 'Study them on the map', onClick: this.handlers.onStudyMissed })) : null,
          el('ul', { class: 'missed' }, missedNames.map((n) => el('li', { text: n }))),
          this.lists ? this.saveMissedButton() : null)
        : el('p', { text: 'Perfect round.' }),
      steps ? this.stepSummary(steps) : null,
      el('div', { class: 'actions' },
        extraAction ? el('button', { text: extraAction.text, onClick: extraAction.onClick }) : null,
        missedNames.length ? el('button', { text: 'Retry missed', onClick: this.handlers.onRetryMissed }) : null,
        el('button', { class: share ? '' : 'primary', text: againText, onClick: this.handlers.onAgain })));
  }
}

const CHANGE_TEXT = {
  mastered: (n) => `${n} mastered`, up: (n) => `${n} up a step`, renewed: (n) => `${n} still known`, relearned: (n) => `${n} back on track`,
  back: (n) => `${n} back a step`, sentBack: (n) => `${n} sent back a mode`, miss: (n) => `${n} missed`, close: (n) => `${n} close, step held`,
  early: (n) => `${n} right but not due yet`, hinted: (n) => `${n} right with a hint`,
  locked: (n) => `${n} practice only`, done: (n) => `${n} already done here`,
};

/** One plain line for a round that was all practice: "This round was practice. These places count in Find it once ..." */
export function practiceOnlyText(modes) {
  const step = modes.length === 1 ? pathStep(modes[0].mode) : null;
  const prev = step?.prev ? pathStep(step.prev)?.label : null;
  const when = step && prev ? `These places count in ${step.label} once they're done in ${prev}.` : 'Places count in each mode once the mode before it is done.';
  return `This round was practice. ${when} Continue learning takes them there step by step.`;
}

/** "2 up a step · 1 back a step" from a row of change counts. */
export function changeText(row) {
  return CHANGES.filter((k) => row[k]).map((k) => CHANGE_TEXT[k](row[k])).join(' · ');
}
