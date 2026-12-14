import { el, replace } from './dom.js';
import { progressByCategory, mostMissed } from '../quiz/progressReport.js';
import { RANKS } from '../quiz/achievements.js';
import { GROUPS } from '../quiz/medals.js';
import { insigniaSvg } from './insignia.js';
import { medalSvg } from './medalArt.js';
import { formatPoints } from '../quiz/lifetimePoints.js';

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
      this.achievements ? this.medalGrid() : null,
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
      insigniaSvg(r, 56),
      el('span', { class: 'rank-text' },
        el('span', { class: 'fine', text: `Rank · ${r.grade}` }),
        el('strong', { text: `${r.abbr} · ${rank.name}` }),
        el('span', { class: 'fine', text: rank.next ? `Master ${rank.next.need} more place${rank.next.need === 1 ? '' : 's'} for ${rank.next.name}` : 'Top rank. Every place mastered.' }),
        this.onRanks ? el('span', { class: 'rank-more', text: 'All ranks and what mastered means ›' }) : null));
  }

  /** Medals by group: each family shows its best tier so far and the next goal. */
  medalGrid() {
    const { medals, medalCount } = this.achievements();
    return el('div', {},
      el('h3', { text: `Medals (${medalCount.earned} of ${medalCount.total})` }),
      GROUPS.map((g) => {
        const rows = medals.filter((m) => m.group === g.id);
        return rows.length ? el('div', { class: 'medal-group' },
          el('h4', { text: g.label }),
          el('div', { class: 'medals' }, rows.map((m) => medalCard(m)))) : null;
      }));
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

/** One medal family: art for the best tier earned, three tier pips and the next goal. */
function medalCard(m) {
  const goal = m.next
    ? `${m.next.label}: ${m.next.how} (${formatPoints(Math.min(m.value, m.next.target))} so far)`
    : 'All tiers earned';
  return el('div', { class: `medal-card${m.best ? ' earned' : ''}`, 'aria-label': `${m.name}: ${m.best ? `${m.best.label} earned` : 'none earned yet'}. ${goal}` },
    medalSvg(m, m.best?.id ?? null, 40),
    el('span', { class: 'medal-info' },
      el('strong', { text: m.name }),
      el('span', { class: 'tier-pips', 'aria-hidden': 'true' }, m.tiers.map((t) => el('i', { class: `pip ${t.id}${t.earnedAt ? ' on' : ''}`, title: `${t.label}: ${t.how}` }))),
      el('span', { class: 'medal-goal', text: goal })));
}
