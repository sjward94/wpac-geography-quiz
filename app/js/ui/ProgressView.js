import { el, replace } from './dom.js';
import { progressByCategory, mostMissed } from '../quiz/progressReport.js';
import { RANKS } from '../quiz/achievements.js';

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
   * @param {() => void} [deps.onRanks] open the Ranks & mastery screen
   * @param {(msg: string) => boolean} [deps.confirm]
   */
  constructor(root, { repo, progress, onBack, onPractice, achievements = null, onRanks = null, confirm = (m) => globalThis.confirm?.(m) }) {
    Object.assign(this, { root, repo, progress, onBack, onPractice, achievements, onRanks, confirm });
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
      this.achievements ? this.rankCard() : null,
      el('div', { class: 'stats' },
        stat(streak ? `🔥 ${streak}` : '0', 'day streak'),
        stat(`${pct(mastered, total)}%`, 'mastered'),
        stat(`${seen}/${total}`, 'places seen')),
      seen ? null : el('p', { class: 'fine', text: 'Play any round and your progress shows up here. A place is mastered after 4 right answers in a row with no hints, spaced over at least 11 days.' }),
      el('h3', { text: 'By category' }),
      el('div', { class: 'cat-progress' }, rows.map((r) => el('div', { class: 'cat-row' },
        el('span', { class: 'cat-name', text: r.label }),
        el('span', { class: 'bar', role: 'img', 'aria-label': `${r.mastered} of ${r.total} mastered, ${r.seen} seen` },
          el('i', { class: 'seen', style: { width: `${pct(r.seen, r.total)}%` } }),
          el('i', { class: 'mastered', style: { width: `${pct(r.mastered, r.total)}%` } })),
        el('span', { class: 'cat-pct', text: `${pct(r.mastered, r.total)}%` })))),
      el('p', { class: 'fine legend-line' }, el('i', { class: 'key mastered' }), ' mastered  ', el('i', { class: 'key seen' }), ' seen'),
      this.achievements ? this.badgeGrid() : null,
      missed.length ? el('div', {},
        el('h3', { text: 'Missed most' }),
        el('ul', { class: 'missed' }, missed.map((m) => el('li', { text: `${m.loc.name}: missed ${m.missed} of ${m.seen}` }))),
        el('button', { class: 'primary', text: 'Practice these', onClick: () => this.onPractice(missed.map((m) => m.loc)) })) : null,
      el('div', { class: 'actions' },
        seen ? el('button', { class: 'ghost small danger', text: 'Reset progress', onClick: () => this.reset() }) : null,
        el('button', { class: 'ghost', text: 'Menu', onClick: this.onBack })));
  }

  /** Current rank and the next one; tapping it opens the full ladder and the mastery rules. */
  rankCard() {
    const { rank } = this.achievements();
    const r = RANKS[rank.index];
    return el(this.onRanks ? 'button' : 'div', { type: this.onRanks ? 'button' : null, class: 'rank-card', onClick: this.onRanks },
      el('span', { class: 'fine', text: `Rank · ${r.grade}` }),
      el('strong', { text: `${r.abbr} · ${rank.name}` }),
      el('span', { class: 'fine', text: rank.next ? `Master ${rank.next.need} more place${rank.next.need === 1 ? '' : 's'} for ${rank.next.name}` : 'Top rank. Every place mastered.' }),
      this.onRanks ? el('span', { class: 'rank-more', text: 'All ranks and what mastered means ›' }) : null);
  }

  badgeGrid() {
    const { badges } = this.achievements();
    const got = badges.filter((b) => b.earnedAt).length;
    return el('div', {},
      el('h3', { text: `Badges (${got} of ${badges.length})` }),
      el('div', { class: 'badges' }, badges.map((b) => el('div', {
        class: `badge${b.earnedAt ? ' earned' : ''}`, title: b.how,
        'aria-label': `${b.name}: ${b.earnedAt ? 'earned' : `not yet. ${b.how}`}`,
      }, el('span', { class: 'badge-icon', text: b.earnedAt ? b.icon : '🔒' }), el('strong', { text: b.name }), el('span', { text: b.how })))));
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
