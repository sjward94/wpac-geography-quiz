import { pointsFor } from '../quiz/scoring.js';
import { el } from '../ui/dom.js';
import { pickSessionPlaces, sessionAnswers, weakAreas } from '../sessions/sessionReport.js';
import { sessionErrorText } from '../sessions/SessionClient.js';
import { SessionSetupView } from '../ui/SessionSetupView.js';
import { SessionHostView } from '../ui/SessionHostView.js';
import { SessionJoinView } from '../ui/SessionJoinView.js';
import { AdminView } from '../ui/AdminView.js';

/**
 * Group quiz sessions: a leader picks topics and a time limit and gets a join code;
 * everyone answers the same questions; results go to the leader's live screen.
 */
export class SessionMode {
  /**
   * @param {import('../ui/App.js').App} app
   * @param {{client: import('../sessions/SessionClient.js').SessionClient, store: import('../sessions/SessionStore.js').SessionStore, shareUrl: string}} deps
   */
  constructor(app, { client, store, shareUrl }) {
    Object.assign(this, { app, client, store, shareUrl });
    const back = () => app.showMenu();
    this.setupView = new SessionSetupView(app.panel, {
      available: app.repo.availableCategories(),
      defaults: () => ({ name: store.name, group: store.groups[0] ?? '', level: app.settings?.level ?? 3, mode: app.menu?.quickMode }),
      led: () => store.led.slice(0, 5),
      onCreate: (form) => this.create(form),
      onOpenLed: (code) => this.openHost(code, store.tokenFor(code)),
      onBack: back,
    });
    this.hostView = new SessionHostView(app.panel, {
      load: (code) => client.results(code, this.hostToken),
      analyze: (ids, results) => weakAreas(ids, results, (id) => app.repo.get(id)),
      onClose: (code) => client.close(code, this.hostToken),
      onReview: (locs) => app.studyPlaces(locs),
      onBack: back,
      joinUrl: (code) => this.joinUrl(code),
    });
    this.joinView = new SessionJoinView(app.panel, {
      name: () => store.name,
      find: (code) => client.get(code),
      done: (code) => store.doneFor(code),
      onStart: (session, name) => this.start(session, name),
      onBack: back,
    });
    this.adminView = new AdminView(app.panel, {
      key: () => store.adminKey,
      setKey: (key) => store.setAdminKey(key),
      list: (key) => client.adminSessions(key),
      onOpen: (code) => this.openHost(code, store.adminKey),
      onBack: back,
    });
  }

  joinUrl(code) {
    return `${this.shareUrl}#join=${code}`;
  }

  showSetup() { this.setupView.render(); }

  showJoin(code = '') { this.joinView.render(code); }

  showAdmin() { this.adminView.render(); }

  /** Open sessions in groups this phone has joined, for the menu banner. */
  async openSession() {
    const res = await this.client.openIn(this.store.groups);
    if (!res.ok) return null;
    return res.sessions.find((s) => !this.store.doneFor(s.code) && !this.store.tokenFor(s.code)) ?? null;
  }

  async create(form) {
    const places = pickSessionPlaces(this.app.repo, form, this.app.generator.rng);
    if (places.length < 5) return { ok: false, error: 'bad-questions' };
    // Each question's points go with it, so the server scores every phone the same way.
    const res = await this.client.create({ ...form, ids: places.map((p) => p.id), points: places.map((p) => pointsFor(p.difficulty)) });
    if (!res.ok) return res;
    this.store.setName(form.leader);
    this.store.addLed({ code: res.code, token: res.token, title: form.title, group: form.group });
    await this.openHost(res.code, res.token);
    return res;
  }

  /** Leader (token) or app owner (admin key) view of one session. */
  async openHost(code, token) {
    const s = await this.client.get(code);
    if (!s.ok) {
      this.app.panel.replaceChildren(el('p', { class: 'error', text: sessionErrorText(s.error) }),
        el('div', { class: 'actions' }, el('button', { type: 'button', class: 'ghost', text: 'Menu', onClick: () => this.app.showMenu() })));
      return;
    }
    this.hostToken = token;
    this.hostView.render(s);
  }

  /** Runs the session's questions in order, with its time limit. */
  start(session, name) {
    const { app } = this;
    if (name) this.store.setName(name);
    this.store.addGroup(session.group);
    const targets = session.ids.map((id) => app.repo.get(id)).filter(Boolean);
    app.config = { ...app.wholeMap(), mode: session.mode, count: targets.length, timerMin: session.minutes, session: session.code };
    app.again = () => app.practice(targets);
    this.current = { session, name };
    const pool = app.contextFor(targets);
    app.runRound({
      questions: app.generator.buildRound({ targets, pool, mode: session.mode, count: targets.length, picked: targets }),
      mode: session.mode, pool, timeLimitMs: session.minutes * 60_000, weighted: false,
      onFinish: (summary) => this.finish(summary),
    });
  }

  /** Shows the score at once and sends the answers; offers a retry if the send fails. */
  finish(summary) {
    const { session, name } = this.current;
    const payload = { code: session.code, name, device: this.app.settings?.deviceId ?? 'device-unknown', answers: sessionAnswers(this.app.round.session.answers), elapsedMs: summary.elapsedMs };
    const status = el('p', { class: 'fine', 'aria-live': 'polite', text: `Sending to ${session.leader}…` });
    const retry = el('button', { type: 'button', class: 'small', text: 'Try again', hidden: true, onClick: () => send() });
    const send = async () => {
      retry.hidden = true;
      status.textContent = `Sending to ${session.leader}…`;
      const res = await this.client.submit(payload);
      if (res.ok || res.error === 'already-posted') {
        this.store.markDone(session.code, { score: summary.score, total: summary.total });
        status.className = 'fine ok';
        status.textContent = res.ok
          ? `✓ Sent to ${session.leader}. Group so far: ${res.group.count} done, average ${res.group.avgPct}%.`
          : sessionErrorText('already-posted');
      } else {
        status.className = 'fine error';
        status.textContent = sessionErrorText(res.error);
        retry.hidden = res.error !== 'network';
      }
    };
    this.app.showResults({
      ...summary, isBest: false, againText: 'Practice these again',
      title: `${session.title}: ${summary.score} / ${summary.total} pts`,
      extra: el('div', { class: 'session-sent' }, status, retry),
    });
    return send();
  }
}
