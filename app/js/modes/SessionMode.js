import { hashString, seededRandom } from '../quiz/random.js';
import { QuestionGenerator } from '../quiz/QuestionGenerator.js';
import { el } from '../ui/dom.js';
import { sessionAnswers, weakAreas } from '../sessions/sessionReport.js';
import { sessionQuestions } from '../sessions/quizPlan.js';
import { sessionErrorText } from '../sessions/SessionClient.js';
import { SessionOutbox } from '../sessions/SessionOutbox.js';
import { SessionSetupView } from '../ui/SessionSetupView.js';
import { SessionHostView } from '../ui/SessionHostView.js';
import { SessionJoinView } from '../ui/SessionJoinView.js';
import { AdminView } from '../ui/AdminView.js';
import { GroupProgressView } from '../ui/GroupProgressView.js';
import { QuizBuilder } from './QuizBuilder.js';
import { groupProgress, groupsToCompare } from '../sessions/groupProgress.js';

/**
 * Group quiz sessions: a leader puts together the questions (QuizBuilder) and a time limit and gets a join code;
 * everyone answers the same questions; results go to the leader's live screen.
 */
export class SessionMode {
  /**
   * @param {import('../ui/App.js').App} app
   * @param {{client: import('../sessions/SessionClient.js').SessionClient, store: import('../sessions/SessionStore.js').SessionStore, shareUrl: string, quizzes: import('../storage/QuizStore.js').QuizStore, notify?: (text: string) => void}} deps
   *   notify: tells the player about results sent after they left the results screen
   */
  constructor(app, { client, store, shareUrl, quizzes, notify = () => {} }) {
    Object.assign(this, { app, client, store, shareUrl });
    this.notify = notify;
    this.outbox = new SessionOutbox({ client, store, onSettled: (entry, res) => this.reportSent(entry, res) });
    const back = () => app.showMenu();
    this.builder = new QuizBuilder({
      panel: app.panel, repo: app.repo, lists: app.lists, store: quizzes, shareUrl, rng: () => app.generator.rng(), onSetup: () => this.showSetup(),
    });
    this.setupView = new SessionSetupView(app.panel, {
      available: app.repo.availableCategories(),
      defaults: () => ({ name: store.name, group: store.groups[0] ?? '', level: app.settings?.level ?? 3, mode: app.menu?.quickMode }),
      lists: () => app.lists?.all() ?? [],
      quiz: () => this.builder.session,
      fits: (source) => this.builder.fits(source),
      onQuestions: (source, counts) => (this.builder.session ? this.builder.editSession() : this.builder.dealAndEdit(source, counts)),
      onSavedQuizzes: () => this.builder.showList(),
      onDropQuiz: () => this.builder.dropSession(),
      led: () => store.led.slice(0, 5),
      onCreate: (form) => this.create(form),
      onOpenLed: (code) => this.openHost(code, store.tokenFor(code)),
      groups: () => groupsToCompare(store.led),
      onGroup: (group) => this.groupView.render(group),
    });
    this.groupView = new GroupProgressView(app.panel, {
      load: (group) => this.loadGroup(group),
      onBack: () => this.showSetup(),
    });
    this.hostView = new SessionHostView(app.panel, {
      load: (code) => client.results(code, this.hostToken),
      analyze: (ids, results) => weakAreas(ids, results, (id) => app.repo.get(id)),
      onClose: (code) => client.close(code, this.hostToken),
      onReview: (locs) => app.studyPlaces(locs),
      onSaveQuiz: (session) => this.builder.openPast(session),
      onBack: back,
      joinUrl: (code) => this.joinUrl(code),
    });
    this.joinView = new SessionJoinView(app.panel, {
      name: () => store.name,
      find: (code) => client.get(code),
      done: (code) => store.doneFor(code),
      pending: (code) => store.pendingFor(code)?.result,
      answered: (code) => store.attemptFor(code)?.answers.length ?? null,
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

  /** A shared quiz link, opened to look over, save or run. */
  openQuizLink(hash) {
    if (!this.builder.openLink(hash)) this.builder.showList("That quiz link isn't complete. Ask for it again, or paste all of it below.");
  }

  showJoin(code = '') { this.joinView.render(code); }

  showAdmin() { this.adminView.render(); }

  /** Open sessions in groups this phone has joined, for the menu banner. */
  async openSession() {
    this.sendPending();
    const res = await this.client.openIn(this.store.groups);
    if (!res.ok) return null;
    return res.sessions.find((s) => !this.store.doneFor(s.code) && !this.store.pendingFor(s.code) && !this.store.tokenFor(s.code)) ?? null;
  }

  async create(form) {
    const quiz = this.builder.session;
    const asked = sessionQuestions(quiz?.questions ?? this.builder.deal(form.source, form.counts), this.app.repo);
    // A quiz is as hard as its hardest place; random questions keep the level that was picked.
    const level = quiz ? asked.level : Math.max(...form.source.levels);
    const { title, leader, group, minutes, anonymous } = form;
    // Each question's points go with it, so the server scores every phone the same way.
    const res = await this.client.create({ title, leader, group, minutes, anonymous, ...asked, level });
    if (!res.ok) return res;
    this.store.setName(form.leader);
    this.store.addLed({ code: res.code, token: res.token, title: form.title, group: form.group });
    this.setupView.reset();
    this.builder.dropSession();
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

  /** Results of this phone's sessions for a group, compared over time. `missing`: sessions that didn't load. */
  async loadGroup(group) {
    const key = group.toLowerCase();
    const led = this.store.led.filter((s) => s.group?.toLowerCase() === key);
    const loaded = await Promise.all(led.map(async (s) => {
      const [info, res] = await Promise.all([this.client.get(s.code), this.client.results(s.code, s.token)]);
      return info.ok && res.ok ? { ...info, mode: info.modes ? 'Mixed types' : info.mode, createdAt: s.createdAt, results: res.results } : { error: info.error ?? res.error };
    }));
    const missing = loaded.filter((s) => s.error === 'network').length; // others are past 30 days and deleted
    return { ...groupProgress(loaded.filter((s) => !s.error), (id) => this.app.repo.get(id)), missing };
  }

  /**
   * Runs the session's questions in order, with its time limit. A round left part way carries on
   * at the next question, and its clock has kept running, so seeing the answers and starting over
   * doesn't work. The wrong options come from the code, so they're the same after leaving too.
   */
  start(session, name) {
    const { app } = this;
    if (name) this.store.setName(name);
    this.store.addGroup(session.group);
    const asked = session.ids.map((id, i) => ({ target: app.repo.get(id), mode: session.modes?.[i] })).filter((q) => q.target);
    const targets = asked.map((q) => q.target);
    const modes = session.modes ? asked.map((q) => q.mode) : null; // each question's own type in a mixed quiz
    app.config = { ...app.wholeMap(), mode: session.mode, count: targets.length, timerMin: session.minutes, session: session.code };
    app.again = () => app.practice(targets);
    this.current = { session, name };
    const pool = app.contextFor(targets);
    const saved = this.store.attemptFor(session.code);
    const startedAt = saved?.startedAt ?? Date.now();
    const save = ({ answers = [], hinted = [] }) => this.store.saveAttempt(session.code, { startedAt, answers, hinted });
    if (!saved) save({});
    const generator = new QuestionGenerator(seededRandom(hashString(`wpac-session:${session.code}`)));
    app.runRound({
      questions: generator.buildRound({ targets, pool, mode: session.mode, count: targets.length, picked: targets, modes }),
      mode: session.mode, pool, timeLimitMs: session.minutes * 60_000, weighted: false,
      resume: saved ? { ...saved, elapsedMs: Date.now() - startedAt } : null,
      onChange: (round) => save(round.snapshot()),
      onFinish: (summary) => this.finish(summary),
    });
  }

  /** Sends any results that couldn't get out earlier. */
  sendPending() {
    return this.outbox.flush();
  }

  /** A result was delivered or refused: on the results screen if it's still open, else as a notice. */
  reportSent({ payload, title }, res) {
    if (this.sentLine?.code === payload.code && this.sentLine.status.isConnected) return this.sentLine.show(res);
    const ok = res.ok || res.error === 'already-posted';
    return this.notify(ok ? `Your results for ${title} were sent to your leader.` : `Your results for ${title} couldn't be sent. ${sessionErrorText(res.error)}`);
  }

  /** Shows the score at once and sends the answers; with no signal they stay saved and go later. */
  finish(summary) {
    const { session, name } = this.current;
    const entry = {
      title: session.title, result: { score: summary.score, total: summary.total },
      payload: { code: session.code, name, device: this.app.settings?.deviceId ?? 'device-unknown', answers: sessionAnswers(this.app.round.session.answers), elapsedMs: summary.elapsedMs },
    };
    const status = el('p', { class: 'fine', 'aria-live': 'polite' });
    const retry = el('button', { type: 'button', class: 'small', text: 'Try again', hidden: true, onClick: () => send(() => this.outbox.send(entry)) });
    const show = (res) => {
      const ok = res.ok || res.error === 'already-posted';
      status.className = ok ? 'fine ok' : 'fine error';
      status.textContent = res.ok ? `✓ Sent to your leader. Group so far: ${res.group.count} done, average ${res.group.avgPct}%.`
        : res.error === 'network' ? "No signal. Your results are saved on this phone and will send by themselves when you're back online."
          : sessionErrorText(res.error);
      retry.hidden = res.error !== 'network';
    };
    const send = async (attempt) => {
      retry.hidden = true;
      status.className = 'fine';
      status.textContent = 'Sending to your leader…';
      show(await attempt());
    };
    this.sentLine = { code: session.code, status, show };
    this.app.showResults({
      ...summary, isBest: false, againText: 'Practice these again',
      title: `${session.title}: ${summary.score} / ${summary.total} pts`,
      extra: el('div', { class: 'session-sent' }, status, retry),
    });
    const sent = send(() => this.outbox.add(entry));
    this.store.clearAttempt(session.code); // saved in the outbox by now
    return sent;
  }
}
