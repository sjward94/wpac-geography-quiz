import { el, replace } from './dom.js';
import { LEARNING_PATH, MASTERY_MODES, pathStep } from '../quiz/learningPath.js';
import { MASTERY_RULES } from '../quiz/achievements.js';
import { pathPips } from './pathPips.js';

const DAY = 24 * 60 * 60_000;

/** "Got it!" for one-step modes, else "now, 1 d, 3 d" from a mode's gaps. */
export function waitsText(m) {
  if (m.steps === 1) return 'Got it!';
  return m.gaps.map((g) => (g ? `${g / DAY} d` : 'now')).join(' · ');
}

/** A sample place partway along: Study, Cards and Name it done, 2 steps in Find it, 1 in Type it. */
const EXAMPLE = { k: { study: [1, 0, 0], cards: [1, 0, 0], 'multiple-choice': [3, 0, 0], 'map-click': [2, 0, 0], 'type-name': [1, 0, 0] } };

/**
 * "How the learning path works": one screen with the path as a diagram (splitting into
 * Find it and Type it), a sample place's dots, and the rules. Opened from Settings & help,
 * the Mode switch and Progress.
 */
export class PathHelpView {
  constructor(root) { this.root = root; }

  /** @param {() => void} onBack */
  render(onBack) {
    const node = (m) => el('div', { class: 'path-node', style: { '--mode': m.color } },
      el('strong', { text: `${m.icon} ${m.label}` }),
      el('span', { text: m.steps === 1 ? waitsText(m) : `${m.steps} steps: ${waitsText(m)}` }));
    const [study, cards, nameIt] = LEARNING_PATH;
    const split = MASTERY_MODES.map(pathStep);
    replace(this.root,
      el('h2', { text: '🧭 How the learning path works' }),
      el('p', { text: 'Every place climbs the same path, one mode at a time. Clearing a step opens the same step in the next mode.' }),
      el('div', { class: 'path-diagram', role: 'img', 'aria-label': 'Study, then Cards, then Name it, then Find it and Type it side by side, then mastered' },
        node(study), arrow(), node(cards), arrow(), node(nameIt), arrow(),
        el('div', { class: 'path-fork' }, split.map(node)), arrow(),
        el('div', { class: 'path-node mastered' }, el('strong', { text: '✓ Mastered' }), el('span', { text: 'both 21-day steps cleared' }))),
      el('h3', { text: 'Reading the dots' }),
      el('p', { class: 'fine', text: 'Each place shows its dots after an answer, in Study, on cards and on Progress. A filled dot is a cleared step.' }),
      pathPips(EXAMPLE, { now: 0 }),
      el('p', { class: 'fine', text: 'This place is done in Study, Cards and Name it, 2 steps into Find it and 1 into Type it. The mode buttons show how many places are due in each, and 🔒 when nothing is open yet.' }),
      el('h3', { text: 'The rules' }),
      el('ul', { class: 'rules' }, MASTERY_RULES.map((t) => el('li', { text: t }))),
      el('div', { class: 'actions' }, el('button', { class: 'primary', text: 'Back', onClick: onBack })));
  }
}

function arrow() {
  return el('span', { class: 'path-arrow', 'aria-hidden': 'true', text: '↓' });
}
