import { el } from './dom.js';
import { LEARNING_PATH, MASTERY_MODES, cleared, isMastered, pathStep, modeStatus } from '../quiz/learningPath.js';
import { formatWait } from '../quiz/reviewQueue.js';

const SHORT = { study: 'Study', cards: 'Cards', 'multiple-choice': 'Name', 'map-click': 'Find', 'type-name': 'Type' };

/**
 * One place's learning path as dots: Study, Cards and Name it in a row, then splitting into
 * Find it over Type it. Filled dots are cleared steps, in each mode's color; a ✓ appears
 * only when both last steps are cleared. `current` outlines the mode just answered in.
 *
 * @param {object|null} p the place's progress record
 * @param {{current?: string|null, now?: number}} [opts]
 */
export function pathPips(p, { current = null, now = Date.now() } = {}) {
  const seg = (m) => {
    const n = cleared(p, m.id);
    const status = p ? modeStatus(p, m.id, now) : m.prev ? 'locked' : 'due';
    return el('span', { class: `pp-seg${m.id === current ? ' current' : ''}${status === 'locked' && !n ? ' locked' : ''}`, style: { '--mode': m.color } },
      el('span', { class: 'pp-label', text: SHORT[m.id] }),
      el('span', { class: 'pp-dots' }, Array.from({ length: m.steps }, (_, i) => el('i', { class: i < n ? 'on' : '' }))));
  };
  const [study, cards, nameIt, ...rest] = LEARNING_PATH;
  const split = rest.filter((m) => MASTERY_MODES.includes(m.id));
  return el('div', { class: 'path-pips', role: 'img', 'aria-label': describePath(p) },
    seg(study), seg(cards), seg(nameIt),
    el('span', { class: 'pp-split' }, split.map(seg)),
    isMastered(p) ? el('span', { class: 'pp-mastered', text: '✓', title: 'Mastered' }) : null);
}

/** "Study done, Cards done, Name it 2 of 3, Find it 1 of 5, Type it 0 of 5" for screen readers. */
export function describePath(p) {
  const parts = LEARNING_PATH.map((m) => {
    const n = cleared(p, m.id);
    return m.steps === 1 ? `${m.label} ${n ? 'done' : 'not done'}` : `${m.label} ${n} of ${m.steps}`;
  });
  return `${parts.join(', ')}${isMastered(p) ? '. Mastered' : ''}`;
}

/**
 * One line after an answer saying what it did to the place's path, e.g.
 * "✓ Find it step 2 of 5 · next check in 3 days" or "↓ Back one step in Find it · again in 1 day".
 * @param {{mode: string, outcome: string, p: object, now: number}} step from App.recordAnswer
 * @returns {{text: string, tone: 'up'|'back'|'info'}|null}
 */
export function stepFeedback({ mode, outcome, p, now }) {
  const m = pathStep(mode);
  if (!m) return null;
  const n = cleared(p, mode);
  const [, due] = p?.k?.[mode] ?? [];
  const wait = due && due > now ? formatWait(due - now) : null;
  const next = wait ? ` · next check in ${wait}` : '';
  const prev = m.prev ? pathStep(m.prev).label : null;
  switch (outcome) {
    case 'mastered': return { tone: 'up', text: 'Mastered! Both Find it and Type it are done · checked again in 21 days' };
    case 'renewed': return { tone: 'up', text: `✓ Still known in ${m.label}${next}` };
    case 'relearned': return { tone: 'up', text: `✓ Back on track in ${m.label}${next}` };
    case 'up': {
      if (n >= m.steps && !m.recheck) {
        const opens = m.id === 'multiple-choice' ? 'Find it and Type it' : LEARNING_PATH[m.step]?.label;
        return { tone: 'up', text: `✓ ${m.label} done${opens ? ` · ${opens} open` : ''}` };
      }
      return { tone: 'up', text: `✓ ${m.label} step ${n} of ${m.steps}${next}` };
    }
    case 'early': return { tone: 'info', text: `Not due yet in ${m.label}, so no step${next}` };
    case 'close': return { tone: 'info', text: `Close, so it stays on step ${n} of ${m.steps} in ${m.label}` };
    case 'hinted': return { tone: 'info', text: `Hint used, so it stays on step ${n} of ${m.steps}` };
    case 'locked': return { tone: 'info', text: `Practice only: clear this step in ${prev} first` };
    case 'done': return { tone: 'info', text: `${m.label} is done for this place · keep going in the next mode` };
    case 'back': return { tone: 'back', text: `↓ Back one step in ${m.label}${wait ? ` · again in ${wait}` : ''}` };
    case 'sentBack': return { tone: 'back', text: `↓ Missed twice in a row: back one step in ${m.label} and in ${prev}` };
    case 'miss': return { tone: 'back', text: `Missed · it comes back in ${m.label}${wait ? ` in ${wait}` : ''}` };
    default: return null;
  }
}

/**
 * The feedback line and the place's pips, for the answer screen. Nothing for a practice-only
 * answer (place not open in this mode yet): that would show after nearly every question for a
 * newcomer and read like an error, so the results screen says it once instead.
 */
export function stepBlock(step) {
  if (step?.outcome === 'locked') return null;
  const fb = step && stepFeedback(step);
  if (!fb) return null;
  return el('div', { class: `step-note ${fb.tone}` },
    el('p', { text: fb.text }),
    pathPips(step.p, { current: step.mode, now: step.now }));
}
