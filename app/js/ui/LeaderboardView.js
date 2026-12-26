import { el, replace } from './dom.js';
import { errorText } from '../leaderboard/LeaderboardClient.js';
import { segmented } from './segmented.js';

const TABS = Object.freeze([{ id: 'week', label: 'This week' }, { id: 'ranks', label: 'Ranks & medals' }]);

/**
 * Unit leaderboard. "This week" is the daily challenge board (Monday to Sunday):
 * points are the sum of each day's first-try score. "Ranks & medals" is the opt-in
 * standings (StandingsView), shown when `standings` is given. Nicknames only.
 */
export class LeaderboardView {
  /**
   * @param {HTMLElement} root
   * @param {{client: object, settings: object, pending: () => object|null, onPost: (nickname: string, entry: object) => Promise<object>, onBack: () => void, standings?: (root: HTMLElement) => {render: () => Promise<void>}}} deps
   *   pending: an unposted daily result, if any (App.unpostedDaily); standings: makes the Ranks & medals tab
   */
  constructor(root, { client, settings, pending, onPost, onBack, standings = null }) {
    Object.assign(this, { root, client, settings, pending, onPost, onBack, standings });
  }

  /** @param {'week'|'ranks'} [tab] */
  async render(tab = 'week') {
    const body = el('div', { class: 'board-body' });
    replace(this.root,
      el('h2', { text: 'Unit leaderboard' }),
      this.standings ? segmented({ name: 'board-tab', label: 'Leaderboard', options: TABS, current: tab, onChange: (t) => this.render(t) }) : null,
      body);
    if (tab === 'ranks' && this.standings) return this.standings(body).render();
    this.table = el('div', { class: 'board', 'aria-live': 'polite' }, el('p', { class: 'fine', text: 'Loading this week…' }));
    const entry = this.pending();
    body.append(
      el('p', { class: 'fine', text: 'This week, Monday to Sunday: the total of each day\'s first-try daily challenge score.' }),
      ...(entry ? [postForm(this.settings, entry, (nick) => this.post(nick, entry))] : []),
      this.table);
    return this.load();
  }

  async post(nickname, entry) {
    const res = await this.onPost(nickname, entry);
    // Last week's score isn't in the table below, so the form stays to say where it went.
    if (res.ok && !entry.lastWeek) await this.render();
    return res;
  }

  async load() {
    const res = await this.client.week();
    if (!res.ok) {
      replace(this.table, retryError(errorText(res.error), () => {
        replace(this.table, el('p', { class: 'fine', text: 'Loading this week…' }));
        return this.load();
      }));
      return;
    }
    const mine = (this.settings.nickname ?? '').toLowerCase();
    replace(this.table, res.rows.length
      ? el('table', {},
        el('thead', {}, el('tr', {}, ['#', 'Nickname', 'Points', 'Days'].map((h) => el('th', { text: h })))),
        el('tbody', {}, res.rows.map((r, i) => el('tr', { class: r.nickname.toLowerCase() === mine ? 'me' : null },
          el('td', { text: String(i + 1) }), el('td', { text: r.nickname }),
          el('td', { text: String(r.points) }), el('td', { text: `${r.days}${r.perfect ? ` · ${r.perfect} perfect` : ''}` })))))
      : el('p', { text: 'No scores yet this week. Play the daily challenge and be first.' }));
  }
}

/**
 * Nickname box and Post button, shared by the leaderboard and the daily results.
 * @param {{late?: boolean, lastWeek?: boolean}} entry the score to post (App.unpostedDaily)
 * @param {(nickname: string) => Promise<{ok: boolean, error?: string}>} onPost
 * @param {() => void} [onView] shows the standings; offered once the post succeeds
 */
export function postForm(settings, { late = false, lastWeek = false }, onPost, onView = null) {
  const input = el('input', { type: 'text', name: 'nickname', maxlength: '20', placeholder: 'Nickname (no real names needed)',
    value: settings.nickname ?? '', autocomplete: 'nickname', 'aria-label': 'Nickname' });
  const status = el('p', { class: 'fine', 'aria-live': 'polite' });
  const button = el('button', { type: 'submit', class: 'primary', text: late ? 'Post yesterday\'s score' : 'Post today\'s score' });
  const form = el('form', { class: 'post-score', onSubmit: async (e) => {
    e.preventDefault();
    button.disabled = true;
    status.textContent = 'Posting…';
    const res = await onPost(input.value.trim());
    status.textContent = res.ok ? `Posted ✓${lastWeek ? ' to last week\'s board' : ''}` : errorText(res.error);
    status.className = res.ok ? 'fine ok' : 'fine error';
    button.disabled = res.ok;
    if (res.ok && onView) form.append(boardButton(onView));
  } }, el('div', { class: 'type-answer' }, input, button), status);
  return form;
}

/**
 * A board that didn't load: the reason and a Try again button, so poor signal isn't a dead end.
 * @param {string} text what went wrong
 * @param {() => unknown} onRetry loads again
 */
export function retryError(text, onRetry) {
  return el('div', { class: 'load-error' },
    el('p', { class: 'error', text }),
    el('button', { type: 'button', text: 'Try again', onClick: () => onRetry() }));
}

/** "See this week's standings" link-style button. */
export function boardButton(onView) {
  return el('button', { type: 'button', class: 'board-strip', onClick: onView },
    el('strong', { text: "See this week's standings" }), el('i', { text: '›', 'aria-hidden': 'true' }));
}
