import { el, replace } from './dom.js';
import { progressByCategory, mostMissed } from '../quiz/progressReport.js';

const pct = (n, d) => (d ? Math.round((n / d) * 100) : 0);

/** "Your progress": streak, mastery per category and the places missed most. */
export class ProgressView {
  /**
   * @param {HTMLElement} root
   * @param {object} deps
   * @param {object} deps.repo LocationRepository
   * @param {import('../storage/ProgressStore.js').ProgressStore} deps.progress
   * @param {() => void} deps.onBack
   * @param {(locs: object[]) => void} deps.onPractice start a round on these places
   * @param {(msg: string) => boolean} [deps.confirm]
   */
  constructor(root, { repo, progress, onBack, onPractice, confirm = (m) => globalThis.confirm?.(m) }) {
    Object.assign(this, { root, repo, progress, onBack, onPractice, confirm });
  }

  render() {
    const locs = this.repo.locations;
    const rows = progressByCategory(locs, this.progress);
    const total = rows.reduce((s, r) => s + r.total, 0);
    const mastered = rows.reduce((s, r) => s + r.mastered, 0);
    const seen = rows.reduce((s, r) => s + r.seen, 0);
    const streak = this.progress.streak();
    const missed = mostMissed(locs, this.progress);
    replace(this.root,
      el('h2', { text: 'Your progress' }),
      el('div', { class: 'stats' },
        stat(streak ? `🔥 ${streak}` : '0', 'day streak'),
        stat(`${pct(mastered, total)}%`, 'mastered'),
        stat(`${seen}/${total}`, 'places seen')),
      seen ? null : el('p', { class: 'fine', text: 'Play any round and your progress shows up here. A place counts as mastered after 4 right answers in a row, spaced out over days.' }),
      el('h3', { text: 'By category' }),
      el('div', { class: 'cat-progress' }, rows.map((r) => el('div', { class: 'cat-row' },
        el('span', { class: 'cat-name', text: r.label }),
        el('span', { class: 'bar', role: 'img', 'aria-label': `${r.mastered} of ${r.total} mastered, ${r.seen} seen` },
          el('i', { class: 'seen', style: { width: `${pct(r.seen, r.total)}%` } }),
          el('i', { class: 'mastered', style: { width: `${pct(r.mastered, r.total)}%` } })),
        el('span', { class: 'cat-pct', text: `${pct(r.mastered, r.total)}%` })))),
      el('p', { class: 'fine legend-line' }, el('i', { class: 'key mastered' }), ' mastered  ', el('i', { class: 'key seen' }), ' seen'),
      missed.length ? el('div', {},
        el('h3', { text: 'Missed most' }),
        el('ul', { class: 'missed' }, missed.map((m) => el('li', { text: `${m.loc.name}: missed ${m.missed} of ${m.seen}` }))),
        el('button', { class: 'primary', text: 'Practice these', onClick: () => this.onPractice(missed.map((m) => m.loc)) })) : null,
      el('div', { class: 'actions' },
        seen ? el('button', { class: 'ghost small danger', text: 'Reset progress', onClick: () => this.reset() }) : null,
        el('button', { class: 'ghost', text: 'Menu', onClick: this.onBack })));
  }

  reset() {
    if (!this.confirm('Reset your progress? Smart review starts over. Best scores and lists are kept.')) return;
    this.progress.reset();
    this.render();
  }
}

function stat(value, label) {
  return el('div', { class: 'stat' }, el('strong', { text: value }), el('span', { text: label }));
}
