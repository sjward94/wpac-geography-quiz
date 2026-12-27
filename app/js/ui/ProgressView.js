import { el, replace } from './dom.js';
import { progressByCategory, mostMissed, pathStages, MIN_ANSWERS } from '../quiz/progressReport.js';
import { pathStep } from '../quiz/learningPath.js';
import { pathPips } from './pathPips.js';
import { RANKS, nextRankLine } from '../quiz/achievements.js';
import { GROUPS } from '../quiz/medals.js';
import { insigniaSvg } from './insignia.js';
import { medalSvg } from './medalArt.js';
import { celebration } from './celebration.js';
import { formatPoints } from '../quiz/lifetimePoints.js';

const pct = (n, d) => (d ? Math.round((n / d) * 100) : 0);

/** "Your progress": streak, mastery per category and the places missed most. */
export class ProgressView {
  /**
   * @param {HTMLElement} root
   * @param {object} deps
   * @param {object} deps.repo LocationRepository
   * @param {import('../storage/ProgressStore.js').ProgressStore} deps.progress
   * @param {(locs: object[]) => void} deps.onPractice start a round on these places
   * @param {() => object|null} [deps.news] promotions and medals not announced yet, e.g. from a round left early or Study
   * @param {() => void} [deps.onRanks] open the Ranks & mastery screen
   * @param {() => void} [deps.onResetPlaces] open the Reset places screen
   * @param {(msg: string) => boolean} [deps.confirm]
   */
  constructor(root, { repo, progress, onPractice, achievements = null, news = () => null, onRanks = null, onPathHelp = null, onResetPlaces = null }) {
    Object.assign(this, { root, repo, progress, onPractice, achievements, news, onRanks, onPathHelp, onResetPlaces });
  }

  render() {
    const locs = this.repo.locations;
    const rows = progressByCategory(locs, this.progress);
    const total = rows.reduce((s, r) => s + r.total, 0);
    const mastered = rows.reduce((s, r) => s + r.mastered, 0);
    const seen = rows.reduce((s, r) => s + r.seen, 0);
    const streak = this.progress.streak();
    const news = this.news();
    replace(this.root,
      el('h2', { text: 'Your progress' }),
      news ? celebration(news) : null,
      this.achievements ? this.rankCard() : null,
      el('div', { class: 'stats' },
        stat(String(streak), 'day streak'),
        stat(`${pct(mastered, total)}%`, 'mastered'),
        stat(`${seen}/${total}`, 'places seen')),
      seen ? null : el('p', { class: 'fine', text: 'Start with Study and your progress shows up here. A place is mastered once you can find it on the map and type its name after a 21-day gap.' }),
      this.pathBar(locs),
      // What to do next comes before the long reference lists (categories, medals).
      this.missedSection(mostMissed(locs, this.progress)),
      ...this.categorySection(rows),
      this.achievements ? this.medalGrid() : null,
      // Starting over lives inside Reset places, away from everyday buttons.
      seen && this.onResetPlaces ? el('div', { class: 'actions' },
        el('button', { class: 'ghost small', text: 'Reset places', onClick: () => this.onResetPlaces() })) : null);
  }

  /**
   * "Missed most": places by share of answers missed, then a "Too soon to tell" fold for places
   * missed but answered only a few times. The fold starts open when it's all there is.
   */
  missedSection({ ranked, early }) {
    if (!ranked.length && !early.length) return null;
    const list = (rows, text) => el('ul', { class: 'missed' }, rows.map((m) => el('li', {},
      el('span', { text: `${m.loc.name}: ${text(m)}` }), pathPips(m.p, { now: this.progress.now() }))));
    const practice = (rows, cls) => el('button', { type: 'button', class: cls, text: 'Practice these', onClick: () => this.onPractice(rows.map((m) => m.loc)) });
    return el('div', { class: 'missed-most' },
      el('h3', { text: 'Missed most' }),
      ranked.length ? [
        el('p', { class: 'fine', text: `By share of answers missed, for places you've answered ${MIN_ANSWERS} or more times.` }),
        list(ranked, (m) => `missed ${pct(m.missed, m.seen)}% (${m.missed} of ${m.seen})`),
        practice(ranked, 'primary'),
      ] : null,
      early.length ? el('details', { class: 'custom too-soon', open: !ranked.length },
        el('summary', { text: 'Too soon to tell' }),
        el('p', { class: 'fine', text: `Missed, but answered fewer than ${MIN_ANSWERS} times. A few more tries will show if they're weak spots.` }),
        list(early, (m) => `missed ${m.missed} of ${m.seen}`),
        practice(early, ranked.length ? '' : 'primary')) : null);
  }

  /**
   * Where your places are on the learning path: one bar split by stage (new, Study, Cards,
   * Name it, Find & Type, mastered) in the modes' colors, with counts underneath.
   */
  pathBar(locs) {
    const stages = pathStages(locs, this.progress);
    const total = stages.reduce((n, st) => n + st.count, 0);
    const color = (id) => (id === 'new' ? 'var(--border)' : id === 'mastered' ? 'var(--ok)' : pathStep(id).color);
    return el('div', { class: 'path-summary' },
      el('h3', { text: 'Learning path' }),
      el('div', { class: 'path-bar', role: 'img', 'aria-label': stages.map((st) => `${st.label} ${st.count}`).join(', ') },
        stages.filter((st) => st.count).map((st) => el('i', { style: { width: `${(st.count / total) * 100}%`, background: color(st.id) } }))),
      el('ul', { class: 'path-legend' }, stages.map((st) => el('li', {},
        el('i', { class: 'key', style: { background: color(st.id) } }), ` ${st.label} `, el('strong', { text: String(st.count) })))),
      this.onPathHelp ? el('button', { type: 'button', class: 'link-button', text: 'How the learning path works ›', onClick: () => this.onPathHelp() }) : null);
  }

  /**
   * Topics you've started, with the rest folded under "Not started yet", so a newcomer isn't
   * met by a dozen empty bars.
   */
  categorySection(rows) {
    const started = rows.filter((r) => r.seen > 0);
    const notStarted = rows.filter((r) => r.seen === 0);
    const list = (rs) => el('div', { class: 'cat-progress' }, rs.map(catRow));
    return [
      el('h3', { text: 'By category' }),
      started.length ? list(started) : null,
      started.length ? el('p', { class: 'fine legend-line' }, el('i', { class: 'key mastered' }), ' mastered  ', el('i', { class: 'key seen' }), ' seen') : null,
      notStarted.length ? el('details', { class: 'custom not-started' },
        el('summary', { text: `Not started yet (${notStarted.length})` }),
        el('p', { class: 'fine', text: notStarted.map((r) => r.label).join(', ') })) : null,
    ];
  }

  /** Current rank and the next one; tapping it opens the full ladder and the mastery rules. */
  rankCard() {
    const { rank, journey, journeyMax } = this.achievements();
    const r = RANKS[rank.index];
    return el(this.onRanks ? 'button' : 'div', { type: this.onRanks ? 'button' : null, class: 'rank-card', onClick: this.onRanks },
      insigniaSvg(r, 56),
      el('span', { class: 'rank-text' },
        el('span', { class: 'fine', text: `Rank · ${r.grade}` }),
        el('strong', { text: `${r.abbr} · ${rank.name}` }),
        rank.next ? el('span', { class: 'rank-progress', role: 'progressbar', 'aria-label': `Progress to ${rank.next.name}`,
          'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(Math.round(rank.next.progress * 100)) },
        el('i', { style: { width: `${rank.next.progress * 100}%` } })) : null,
        el('span', { class: 'fine', text: nextRankLine(rank.next, { journey, journeyMax }) }),
        this.onRanks ? el('span', { class: 'rank-more', text: 'All ranks and what mastered means ›' }) : null));
  }

  /**
   * Medals you have, plus the few closest to earning (medalHighlights), with every family by
   * group in one fold: the full list is long and mostly goals far off.
   */
  medalGrid() {
    const { medals, medalCount } = this.achievements();
    const { earned, closest } = medalHighlights(medals);
    return el('div', {},
      el('h3', { text: `Medals (${medalCount.earned} of ${medalCount.total})` }),
      earned.length ? el('div', { class: 'medals medals-earned' }, earned.map((m) => medalCard(m)))
        : el('p', { class: 'fine', text: `None yet. There are ${medalCount.total} to earn; the ${closest.length === 1 ? 'nearest one is' : 'nearest are'} below.` }),
      closest.length ? [earned.length ? el('h4', { text: 'Closest to earning' }) : null, el('div', { class: 'medals medals-next' }, closest.map((m) => medalCard(m)))] : null,
      el('details', { class: 'custom all-medals' },
        el('summary', { text: 'All medals' }),
        GROUPS.map((g) => {
          const rows = medals.filter((m) => m.group === g.id);
          return rows.length ? el('div', { class: 'medal-group' },
            el('h4', { text: g.label }),
            el('div', { class: 'medals' }, rows.map((m) => medalCard(m)))) : null;
        })));
  }
}

/** How many unearned medal families "Closest to earning" shows. */
export const CLOSEST_MEDALS = 3;

/**
 * Splits medal rows (medals.medalRows) into families with a tier earned, and the
 * CLOSEST_MEDALS families with none yet that are furthest towards their first tier.
 */
export function medalHighlights(rows, count = CLOSEST_MEDALS) {
  const earned = rows.filter((m) => m.best);
  const share = (m) => (m.next?.target ? Math.min(1, m.value / m.next.target) : 0);
  const closest = rows.filter((m) => !m.best && m.next)
    .map((m, i) => ({ m, i, s: share(m) }))
    .sort((a, b) => b.s - a.s || a.i - b.i) // ties keep the medal list's order
    .slice(0, count)
    .map(({ m }) => m);
  return { earned, closest };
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

/** One topic: name, seen and mastered bar, % mastered. */
function catRow(r) {
  return el('div', { class: 'cat-row' },
    el('span', { class: 'cat-name', text: r.label }),
    el('span', { class: 'bar', role: 'img', 'aria-label': `${r.mastered} of ${r.total} mastered, ${r.seen} seen` },
      el('i', { class: 'seen', style: { width: `${pct(r.seen, r.total)}%` } }),
      el('i', { class: 'mastered', style: { width: `${pct(r.mastered, r.total)}%` } })),
    el('span', { class: 'cat-pct', text: `${pct(r.mastered, r.total)}%` }));
}
