import { el, replace } from './dom.js';
import { insigniaSvg } from './insignia.js';
import { retryError, boardList } from './LeaderboardView.js';
import { errorText } from '../leaderboard/LeaderboardClient.js';
import { STANDINGS_ERROR_TEXT } from '../leaderboard/StandingsClient.js';
import { feedLine, masteryPercent, rankAt, timeAgo } from '../leaderboard/standingsText.js';

const words = (code) => STANDINGS_ERROR_TEXT[code] ?? errorText(code);

/**
 * Unit rank & medal standings: who holds which rank and how many medals, plus
 * recent promotions. Opt-in: the join card shows until the player shares.
 */
export class StandingsView {
  /**
   * @param {HTMLElement} root container inside the leaderboard screen
   * @param {{client: object, sync: object, settings: object, now?: () => number}} deps
   */
  constructor(root, { client, sync, settings, now = () => Date.now() }) {
    Object.assign(this, { root, client, sync, settings, now });
  }

  async render() {
    this.feedBox = el('div', { class: 'standings-feed', 'aria-live': 'polite' });
    this.table = el('div', { class: 'board', 'aria-live': 'polite' }, el('p', { class: 'fine', text: 'Loading standings…' }));
    replace(this.root,
      el('p', { class: 'fine', text: 'Everyone who shares, by rank, then mastery, then medals. Players who haven\'t played for 60 days drop off.' }),
      this.sync.shared ? this.memberBar() : this.joinForm(),
      this.table,
      this.feedBox);
    await this.load();
  }

  joinForm() {
    const input = el('input', { type: 'text', name: 'nickname', maxlength: '20', placeholder: 'Nickname (no real names needed)',
      value: this.settings.nickname ?? '', autocomplete: 'nickname', 'aria-label': 'Nickname' });
    const status = el('p', { class: 'fine', 'aria-live': 'polite' });
    const button = el('button', { type: 'submit', class: 'primary', text: 'Share my rank & medals' });
    return el('form', { class: 'post-score', onSubmit: async (e) => {
      e.preventDefault();
      button.disabled = true;
      status.textContent = 'Sharing…';
      const res = await this.sync.join(input.value.trim());
      if (res.ok) return this.render();
      status.textContent = words(res.error);
      status.className = 'fine error';
      button.disabled = false;
      return null;
    } },
    this.settings.standingLeaving ? el('p', { class: 'fine', text: "No signal, so you're still on the board. You'll be taken off by itself when you're back online." }) : null,
    el('p', { text: 'Shares your nickname, rank, mastery % and medal counts with the unit. It updates after each round. Take it off any time.' }),
    el('div', { class: 'type-answer' }, input, button), status);
  }

  memberBar() {
    const status = el('span', { class: 'fine', 'aria-live': 'polite' });
    return el('div', { class: 'standings-me' },
      el('span', { text: `You're on the board as ${this.settings.nickname}.` }), status,
      el('button', { type: 'button', class: 'ghost', text: 'Take me off', onClick: async () => {
        status.textContent = ' Removing…';
        const res = await this.sync.leave();
        if (!res.ok && res.error !== 'network') status.textContent = ` ${words(res.error)}`;
        else await this.render();
      } }));
  }

  async load() {
    await this.sync.sync(); // posts what changed, or finishes leaving
    const [board, feed] = await Promise.all([this.client.board(), this.client.feed()]);
    this.paintFeed(feed);
    if (!board.ok) {
      replace(this.table, retryError(words(board.error), () => {
        replace(this.table, el('p', { class: 'fine', text: 'Loading…' }));
        return this.load();
      }));
      return;
    }
    const mine = this.sync.shared ? (this.settings.nickname ?? '').toLowerCase() : '';
    replace(this.table, board.rows.length
      ? boardList(board.rows.map((r) => row(r, r.nickname.toLowerCase() === mine)), 'Ranks & medals')
      : el('p', { text: 'Nobody has shared yet. Be the first.' }));
  }

  paintFeed(feed) {
    if (!feed.ok || !feed.rows.length) { replace(this.feedBox); return; }
    replace(this.feedBox,
      el('h3', { text: 'Recent' }),
      el('ul', { class: 'feed' }, feed.rows.slice(0, 8).map((f) => {
        const { text } = feedLine(f);
        return el('li', {}, `${text} `, el('span', { class: 'fine', text: `· ${timeAgo(f.created_at, this.now())}` }));
      })));
  }
}

/** One player: insignia, nickname over "CAPT · 78% mastered", and medal counts as gold / silver / bronze discs. */
function row(r, me) {
  const rank = rankAt(r.rank_index);
  const medal = (tier, n) => el('span', { class: `medal-count ${tier}` }, el('i', { 'aria-hidden': 'true' }), String(n));
  return {
    me,
    lead: insigniaSvg(rank, 34),
    name: r.nickname,
    sub: `${rank.abbr} · ${masteryPercent(r)} mastered`,
    value: el('span', { class: 'board-medals', role: 'img', 'aria-label': `${r.gold} gold, ${r.silver} silver, ${r.bronze} bronze medals` },
      medal('gold', r.gold), medal('silver', r.silver), medal('bronze', r.bronze)),
  };
}
