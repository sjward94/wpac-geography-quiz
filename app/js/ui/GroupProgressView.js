import { el, replace } from './dom.js';
import { retryError } from './LeaderboardView.js';
import { pathStep } from '../quiz/learningPath.js';
import { sessionErrorText } from '../sessions/SessionClient.js';

/** Leader's view of one group over time: each session's average, then topics from first to latest. */
export class GroupProgressView {
  /**
   * @param {HTMLElement} root
   * @param {{load: (group: string) => Promise<{sessions: object[], topics: object[], missing: number}>, onBack: () => void}} deps
   */
  constructor(root, { load, onBack }) {
    Object.assign(this, { root, load, onBack });
  }

  async render(group) {
    const body = el('div', { 'aria-live': 'polite' }, el('p', { class: 'fine', text: 'Loading…' }));
    replace(this.root,
      el('h2', { text: `${group}: progress` }),
      el('p', { class: 'fine', text: 'Sessions you led from this phone in the last 30 days. Averages compare best between sessions at the same level and mode.' }),
      body,
      el('div', { class: 'actions' }, el('button', { type: 'button', text: 'Back', onClick: () => this.onBack() })));
    const { sessions, topics, missing } = await this.load(group);
    if (!body.isConnected) return;
    replace(body,
      missing ? retryError(sessions.length ? `${missing} of your sessions didn't load, so this may be incomplete.` : sessionErrorText('network'), () => this.render(group)) : null,
      sessions.length ? this.sessionTable(sessions) : null,
      !sessions.length && !missing ? el('p', { text: 'No results in the last 30 days yet.' }) : null,
      topics.length ? [
        el('h3', { class: 'section', text: 'Topics, first to latest' }),
        el('div', { class: 'board' }, el('table', {},
          el('thead', {}, el('tr', {}, ['Topic', 'First', 'Latest'].map((h) => el('th', { text: h })))),
          el('tbody', {}, topics.map((t) => el('tr', {}, el('td', { text: t.label }), el('td', { text: `${t.first}%` }), el('td', { text: `${t.latest}%` })))))),
      ] : null);
  }

  sessionTable(sessions) {
    return el('div', { class: 'board' }, el('table', {},
      el('thead', {}, el('tr', {}, ['Session', 'Finished', 'Average'].map((h) => el('th', { text: h })))),
      el('tbody', {}, sessions.map((s) => el('tr', {},
        el('td', {}, s.title, el('br'), el('span', { class: 'fine', text: `${new Date(s.createdAt).toLocaleDateString()} · Level ${s.level} · ${pathStep(s.mode)?.label ?? s.mode}` })),
        el('td', { text: String(s.count) }),
        el('td', { text: `${s.avgPct}%${changeLabel(s.change)}` }))))));
  }
}

/** " (up 12)" since the session before, or nothing for the first one. */
function changeLabel(change) {
  if (change == null) return '';
  return change ? ` (${change > 0 ? 'up' : 'down'} ${Math.abs(change)})` : ' (same)';
}
