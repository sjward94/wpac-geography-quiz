import { el, replace, formatDuration } from './dom.js';
import { sessionErrorText } from '../sessions/SessionClient.js';
import { typeSummary } from '../sessions/quizPlan.js';
import { qrSvg } from './qrSvg.js';

export const POLL_MS = 5000;
const TOP_MISSED = 10;
/** Topic scores below this stand out as weak; below WEAK_PCT they are the weakest. */
export const STRONG_PCT = 70;
export const WEAK_PCT = 50;

/** Bar style for a topic score: weak (red), shaky (gold) or strong (green). */
export function topicLevel(pct) {
  if (pct >= STRONG_PCT) return 'strong';
  return pct < WEAK_PCT ? 'weak' : 'shaky';
}

/**
 * Leader's live screen: join code and link, who has finished, average, and the weak areas
 * (categories worst first, places missed most). Refreshes every 5 seconds while showing.
 */
export class SessionHostView {
  /**
   * @param {HTMLElement} root
   * @param {{load: (code: string) => Promise<object>, analyze: (ids: string[], results: object[]) => object,
   *   onClose: (code: string) => Promise<object>, onReview: (locs: object[]) => void, onSaveQuiz: (session: object) => void, onBack: () => void,
   *   joinUrl: (code: string) => string, nav?: Navigator, setTimer?: typeof setTimeout}} deps
   */
  constructor(root, { nav = globalThis.navigator, setTimer = (...a) => setTimeout(...a), ...deps }) {
    Object.assign(this, deps, { root, nav, setTimer });
  }

  /** @param {{code: string, title: string, leader: string, group: string, ids: string[], minutes: number}} session */
  render(session) {
    this.session = session;
    this.live = el('div', { class: 'session-live', 'aria-live': 'polite' }, el('p', { class: 'fine', text: 'Waiting for results…' }));
    this.status = el('p', { class: 'fine', 'aria-live': 'polite' });
    this.closeBtn = el('button', { type: 'button', class: 'ghost', text: 'Close session', onClick: () => this.close() });
    const url = this.joinUrl(session.code);
    replace(this.root,
      el('h2', { text: session.title }),
      el('p', { class: 'fine', text: `${session.group} · ${session.ids.length} questions (${typeSummary(session.modes ?? session.ids.map(() => session.mode))}) · ${session.minutes} min${session.anonymous ? ' · Anonymous' : ''}` }),
      el('div', { class: 'join-card' },
        el('span', { class: 'fine', text: 'Join code' }),
        el('strong', { class: 'join-code', text: session.code }),
        el('span', { class: 'fine', text: 'Scan to join, or Menu → Join a session, or open the link:' }),
        this.qr(url),
        el('a', { href: url, class: 'url', text: url }),
        el('button', { type: 'button', class: 'small', text: this.nav?.share ? 'Share link' : 'Copy link', onClick: () => this.share(url) })),
      this.status,
      this.live,
      el('div', { class: 'actions' },
        el('button', { type: 'button', class: 'ghost', text: 'Save questions as a quiz', onClick: () => this.onSaveQuiz(session) }), this.closeBtn));
    this.refresh();
  }

  async refresh() {
    const live = this.live;
    const res = await this.load(this.session.code);
    if (!live.isConnected) return; // left the screen: stop polling
    if (!res.ok) {
      replace(live, el('p', { class: 'error', text: sessionErrorText(res.error) }));
    } else {
      this.paint(res);
      if (!res.open) { this.closeBtn.hidden = true; this.status.textContent = 'Session closed. No new results are accepted.'; }
    }
    if (res.ok === false && res.error !== 'network') return;
    if (!res.ok || res.open) this.setTimer(() => this.refresh(), POLL_MS);
  }

  paint({ results }) {
    const report = this.analyze(this.session.ids, results);
    if (!report.count) { replace(this.live, el('p', { class: 'fine', text: 'No results yet. They appear here as people finish.' })); return; }
    replace(this.live,
      el('div', { class: 'stats' },
        stat(String(report.count), 'finished'), stat(`${report.avgPct}%`, 'average'),
        stat(String(report.mostMissed.length), 'places missed')),
      el('h3', { class: 'section', text: 'Weak areas' }),
      el('p', { class: 'fine', text: `Worst first. Topics under ${STRONG_PCT}% are marked "Needs work".` }),
      report.byCategory.map((c) => {
        const level = topicLevel(c.pct);
        return el('div', { class: `cat-row topic-${level}` },
          el('span', {}, c.label, level === 'strong' ? null : el('span', { class: 'needs-work', text: 'Needs work' })),
          el('span', { class: 'bar' }, el('i', { class: level, style: { width: `${c.pct}%` } })),
          el('span', { class: 'cat-pct', text: `${c.pct}%` }));
      }),
      report.mostMissed.length ? el('h3', { class: 'section', text: 'Missed most' }) : null,
      report.mostMissed.length ? el('ol', { class: 'missed' }, report.mostMissed.slice(0, TOP_MISSED).map((p) =>
        el('li', { text: `${p.loc.name} (missed by ${p.missed} of ${report.count})` }))) : null,
      report.mostMissed.length ? el('div', { class: 'actions start' },
        el('button', { type: 'button', class: 'primary', text: 'Review these on the map', onClick: () => this.onReview(report.mostMissed.map((p) => p.loc)) })) : null,
      this.session.anonymous ? null : el('h3', { class: 'section', text: 'Everyone' }),
      this.session.anonymous ? null : el('div', { class: 'board' }, el('table', {},
        el('thead', {}, el('tr', {}, ['Name', 'Score', 'Time'].map((h) => el('th', { text: h })))),
        el('tbody', {}, results.map((r) => el('tr', {},
          el('td', { text: r.name }), el('td', { text: `${r.score}/${r.total} pts` }), el('td', { text: formatDuration(r.elapsedMs) })))))));
  }

  /** The join link as a QR code; tap it to make it big enough to scan across a room. */
  qr(url) {
    const box = el('button', { type: 'button', class: 'join-qr', 'aria-pressed': 'false', title: 'Tap to enlarge',
      onClick: () => box.setAttribute('aria-pressed', String(box.classList.toggle('big'))) });
    box.append(qrSvg(url, `QR code to join session ${this.session.code}`));
    return box;
  }

  async close() {
    this.closeBtn.disabled = true;
    const res = await this.onClose(this.session.code);
    this.status.textContent = res.ok ? 'Session closed. No new results are accepted.' : sessionErrorText(res.error);
    this.closeBtn.hidden = res.ok;
    this.closeBtn.disabled = false;
  }

  async share(url) {
    try {
      if (this.nav?.share) await this.nav.share({ title: this.session.title, text: `Join "${this.session.title}" with code ${this.session.code}`, url });
      else { await this.nav.clipboard.writeText(url); this.status.textContent = 'Link copied.'; }
    } catch { /* share sheet dismissed */ }
  }
}

function stat(value, label) {
  return el('div', { class: 'stat' }, el('strong', { text: value }), el('span', { text: label }));
}
