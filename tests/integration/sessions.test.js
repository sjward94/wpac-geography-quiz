import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { App } from '../../app/js/ui/App.js';
import { LocationRepository } from '../../app/js/data/LocationRepository.js';
import { ScoreStore } from '../../app/js/storage/ScoreStore.js';
import { Settings } from '../../app/js/storage/Settings.js';
import { SessionStore } from '../../app/js/sessions/SessionStore.js';
import { QuestionGenerator } from '../../app/js/quiz/QuestionGenerator.js';
import { fakeMapView, seededRng } from '../helpers.js';

const readFile = (...parts) => JSON.parse(readFileSync(resolve(process.cwd(), ...parts), 'utf8'));

/** In-memory stand-in for the Supabase functions, with the same answers the server gives. */
function fakeSessionServer() {
  const sessions = new Map();
  const results = new Map();
  return {
    sessions, results,
    create: vi.fn(async (s) => {
      const code = 'ABCDE';
      sessions.set(code, { ok: true, code, open: true, title: s.title, leader: s.leader, group: s.group, mode: s.mode, minutes: s.minutes, level: s.level, ids: s.ids, anonymous: !!s.anonymous });
      results.set(code, []);
      return { ok: true, code, token: 'leader-token' };
    }),
    get: vi.fn(async (code) => sessions.get(code) ?? { ok: false, error: 'no-session' }),
    openIn: vi.fn(async (groups) => ({ ok: true, sessions: [...sessions.values()].filter((s) => s.open && groups.includes(s.group)) })),
    submit: vi.fn(async (r) => {
      const list = results.get(r.code);
      const score = r.answers.filter((a) => a.ok).length;
      list.push({ name: sessions.get(r.code).anonymous ? 'Anonymous' : r.name, score, total: sessions.get(r.code).ids.length, elapsedMs: r.elapsedMs, answers: r.answers });
      return { ok: true, score, total: sessions.get(r.code).ids.length, group: { count: list.length, avgPct: 50 } };
    }),
    results: vi.fn(async (code, token) => (token === 'leader-token' || token === 'admin' ? { ok: true, open: sessions.get(code).open, results: results.get(code) } : { ok: false, error: 'not-leader' })),
    close: vi.fn(async (code) => { sessions.get(code).open = false; return { ok: true }; }),
    adminSessions: vi.fn(async (key) => (key === 'admin' ? { ok: true, sessions: [...sessions.values()].map((s) => ({ ...s, createdAt: '2026-12-09T16:00:00Z', summary: { count: 1, avgPct: 50 } })) } : { ok: false, error: 'not-admin' })),
  };
}

describe('Group sessions', () => {
  let panel, mapView, repo, server;

  const click = (selector, text) => {
    const btn = [...panel.querySelectorAll(selector)].find((b) => !text || b.textContent.includes(text));
    if (!btn) throw new Error(`No ${selector} "${text}"`);
    btn.click();
  };
  const makeApp = (storage) => {
    const app = new App({
      panel, repo, mapView, scores: new ScoreStore(storage), settings: new Settings(storage, null),
      sessions: server, sessionStore: new SessionStore(storage), generator: new QuestionGenerator(seededRng(5)),
      shareUrl: 'https://example.test/quiz/',
    });
    app.showMenu();
    return app;
  };

  beforeEach(() => {
    localStorage.clear();
    document.body.innerHTML = '<section id="panel"></section>';
    panel = document.getElementById('panel');
    repo = LocationRepository.fromGeoJSON(readFile('tests/fixtures', 'locations.sample.geojson'), readFile('app/data', 'basemap.geojson'));
    mapView = fakeMapView();
    server = fakeSessionServer();
  });
  afterEach(() => vi.useRealTimers());

  it('lets a leader start a session, a member take it by link, and the leader see the weak areas', async () => {
    // Leader
    const leader = makeApp(localStorage);
    expect([...panel.querySelectorAll('h3.section')].map((h) => h.textContent)).toContain('Group training');
    click('button.preset', 'Run a session');
    panel.querySelector('input[name=leader]').value = 'LCDR Jones';
    panel.querySelector('input[name=anonymous]').checked = false; // this leader wants names
    panel.querySelector('input[name=group]').value = 'Section 2';
    panel.querySelector('input[name=count][value="10"]').checked = true;
    panel.querySelector('input[name=level][value="3"]').checked = true;
    panel.querySelector('form.session-setup').dispatchEvent(new Event('submit', { cancelable: true }));
    await vi.waitFor(() => expect(panel.querySelector('.join-code')?.textContent).toBe('ABCDE'));
    const created = server.create.mock.calls[0][0];
    expect(created).toMatchObject({ leader: 'LCDR Jones', group: 'Section 2', mode: 'map-click', minutes: 10, level: 3 });
    expect(created.ids).toHaveLength(Math.min(10, repo.locations.length));
    expect(panel.querySelector('.join-card a').href).toBe('https://example.test/quiz/#join=ABCDE');

    // Member on another phone opens the link
    const memberStorage = new Map();
    const storage = { getItem: (k) => memberStorage.get(k) ?? null, setItem: (k, v) => memberStorage.set(k, v), removeItem: (k) => memberStorage.delete(k) };
    const member = makeApp(storage);
    expect(member.openLink('#join=abcde')).toBe(true);
    await vi.waitFor(() => expect(panel.textContent).toContain('Section 2'));
    expect(panel.textContent).not.toContain('LCDR Jones');
    panel.querySelector('input[name=name]').value = 'STS2 Smith';
    click('button', 'Start');
    expect(member.round.session.questions.map((q) => q.target.id)).toEqual(created.ids);
    // Everyone in a session plays the same mode, so it scores by level only, matching the server.
    expect(member.round.session.pointsMode).toBeNull();
    expect(created.points).toEqual(created.ids.map((id) => repo.get(id).difficulty * 10));
    const missedId = created.ids[0];
    while (member.round && !member.round.finished) {
      const target = member.round.session.current.target.id;
      mapView.onSelect(target === missedId ? created.ids[1] : target);
      click('button', member.round.isLast() ? 'See results' : 'Next');
    }
    await vi.waitFor(() => expect(panel.textContent).toContain('✓ Sent to your leader. Group so far: 1 done'));
    expect(server.submit.mock.calls[0][0]).toMatchObject({ code: 'ABCDE', name: 'STS2 Smith' });
    expect(server.submit.mock.calls[0][0].answers.find((a) => a.id === missedId).ok).toBe(false);

    // Joining again from the same phone says it's already done
    member.openLink('#join=ABCDE');
    await vi.waitFor(() => expect(panel.textContent).toContain('You already sent your results'));

    // Leader sees results and can review the missed place on the map
    leader.sessionMode.openHost('ABCDE', 'leader-token');
    await vi.waitFor(() => expect(panel.textContent).toContain('1finished'));
    expect(panel.querySelector('ol.missed').textContent).toContain('(missed by 1 of 1)');
    expect(panel.querySelector('tbody').textContent).toContain('STS2 Smith');
    click('button', 'Review these on the map');
    expect(leader.studyList.map((l) => l.id)).toEqual([missedId]);
  });

  it('keeps results with no signal, blocks a second try, and sends them later', async () => {
    // Regression: leaving the results screen after a failed send lost the answers.
    await server.create({ title: 'Drill', leader: 'LCDR Jones', group: 'G1', mode: 'map-click', minutes: 5, level: 2, anonymous: true, ids: repo.locations.slice(0, 5).map((l) => l.id) });
    const online = server.submit.getMockImplementation();
    server.submit.mockImplementation(async () => ({ ok: false, error: 'network' }));
    const app = makeApp(localStorage);
    app.openLink('#join=ABCDE');
    await vi.waitFor(() => expect(panel.textContent).toContain('no names are collected'));
    click('button', 'Start');
    while (!app.round.finished) {
      mapView.onSelect(app.round.session.current.target.id);
      click('button', app.round.isLast() ? 'See results' : 'Next');
    }
    await vi.waitFor(() => expect(panel.textContent).toContain('Your results are saved on this phone'));

    const notify = vi.fn();
    const later = new App({ panel, repo, mapView, scores: new ScoreStore(localStorage), settings: new Settings(localStorage, null), sessions: server, sessionStore: new SessionStore(localStorage), notify });
    later.openLink('#join=ABCDE');
    await vi.waitFor(() => expect(panel.textContent).toContain('are saved and will send when you have signal'));
    server.submit.mockImplementation(online);
    later.showMenu();
    await vi.waitFor(() => expect(notify).toHaveBeenCalledWith('Your results for Drill were sent to your leader.'));
    expect(server.submit.mock.calls.at(-1)[0].answers).toHaveLength(5);
    const store = new SessionStore(localStorage);
    expect(store.pending).toEqual([]);
    expect(store.doneFor('ABCDE')).toBeTruthy();
  });

  it('carries a session on where it was left, with the clock still running', async () => {
    // Regression: quitting and rejoining gave the same questions again with a new timer.
    const ids = repo.locations.slice(0, 5).map((l) => l.id);
    await server.create({ title: 'Drill', leader: 'LCDR Jones', group: 'G1', mode: 'multiple-choice', minutes: 5, level: 2, anonymous: true, ids });
    const now = vi.spyOn(Date, 'now').mockReturnValue(1_800_000_000_000);
    try {
      let app = makeApp(localStorage);
      const join = async (label) => { app.openLink('#join=ABCDE'); await vi.waitFor(() => click('button', label)); };
      await join('Start');
      const options = () => [...panel.querySelectorAll('.choices button')].map((b) => b.dataset.id);
      app.round.giveUp();
      click('button', 'Next');
      const second = options();
      now.mockReturnValue(1_800_000_060_000);

      app = makeApp(localStorage); // closed and opened again
      app.openLink('#join=ABCDE');
      await vi.waitFor(() => expect(panel.textContent).toContain("You've done 1 of 5. The clock has kept running."));
      click('button', 'Carry on');
      expect(app.round.session.current.target.id).toBe(ids[1]);
      expect(options()).toEqual(second); // new wrong options would point to the answer
      expect(app.round.session.remainingMs()).toBe(4 * 60_000);

      now.mockReturnValue(1_800_000_400_000); // back after the time ran out: what was answered goes in
      await join('Carry on');
      await vi.waitFor(() => expect(server.submit).toHaveBeenCalledTimes(1));
      expect(server.submit.mock.calls[0][0].answers.map((a) => a.id)).toEqual([ids[0]]);
      expect(new SessionStore(localStorage).attemptFor('ABCDE')).toBeNull();

      click('button', 'Retry missed');
      expect(panel.querySelector('.status').textContent).toContain('Retry missed');
      expect(app.round.session.timeLimitMs).toBeNull();
    } finally { now.mockRestore(); }
  });

  it('ends a round in progress when a join link opens', async () => {
    await server.create({ title: 'Drill', leader: 'LCDR Jones', group: 'G1', mode: 'map-click', minutes: 5, level: 2, anonymous: true, ids: repo.locations.slice(0, 5).map((l) => l.id) });
    const app = makeApp(localStorage);
    app.start({ ...app.wholeMap(), count: 5, timerMin: 1 });
    const old = app.round;
    app.openLink('#join=ABCDE');
    expect(old.finished).toBe(true);
    expect(app.round).toBeNull();
    await vi.waitFor(() => expect(panel.querySelector('.join-card')).toBeTruthy());
  });

  it("compares a group's sessions over time for its leader", async () => {
    const app = makeApp(localStorage);
    const ids = repo.locations.slice(0, 5).map((l) => l.id);
    const right = { AAAAA: 1, BBBBB: 4 };
    server.results = async (code) => ({ ok: true, open: false, results: [{ name: 'Anonymous', score: right[code] * 20, total: 100, elapsedMs: 1, answers: ids.map((id, i) => ({ id, ok: i < right[code] })) }] });
    for (const code of Object.keys(right)) {
      server.sessions.set(code, { ok: true, code, open: false, title: `Drill ${code}`, group: 'G1', mode: 'map-click', level: 2, ids });
      app.sessionMode.store.addLed({ code, token: 'leader-token', title: `Drill ${code}`, group: 'G1' });
    }
    app.sessionMode.showSetup();
    click('button.link-row', 'Average and topics');
    await vi.waitFor(() => expect(panel.querySelector('table')).toBeTruthy());
    expect(panel.querySelector('table').textContent).toMatch(/80% \((up|down) 60\)|20% \((up|down) 60\)/);
  });

  it('shows "Session open" on the menu for groups this phone has joined', async () => {
    const app = makeApp(localStorage);
    await server.create({ title: 'Straits drill', leader: 'LCDR Jones', group: 'Section 2', mode: 'map-click', minutes: 5, level: 2, ids: ['a', 'b', 'c', 'd', 'e'] });
    app.showMenu();
    await Promise.resolve();
    expect(panel.querySelector('.session-open').hidden).toBe(true); // not in that group yet
    app.sessionMode.store.addGroup('Section 2');
    app.showMenu();
    await vi.waitFor(() => expect(panel.querySelector('.session-open').hidden).toBe(false));
    expect(panel.querySelector('.session-open').textContent).toContain('Straits drill · Section 2');
    panel.querySelector('.session-open').click();
    await vi.waitFor(() => expect(panel.querySelector('input[name=code]').value).toBe('ABCDE'));
  });

  it('checks the Rank/Rate Lastname before starting', async () => {
    const app = makeApp(localStorage);
    await server.create({ title: 'Drill', leader: 'LCDR Jones', group: 'G1', mode: 'map-click', minutes: 5, level: 2, ids: repo.locations.slice(0, 5).map((l) => l.id) });
    app.openLink('#join=ABCDE');
    await vi.waitFor(() => expect(panel.textContent).toContain('Start'));
    panel.querySelector('input[name=name]').value = '=HYPERLINK()';
    click('button', 'Start');
    expect(panel.querySelector('[role=alert]').textContent).toContain('Rank/Rate');
    expect(app.round).toBeFalsy();
  });

  it('lets the app owner see every session with the admin key', async () => {
    const app = makeApp(localStorage);
    await server.create({ title: 'Drill', leader: 'LCDR Jones', group: 'G1', mode: 'map-click', minutes: 5, level: 2, ids: ['a', 'b', 'c', 'd', 'e'] });
    click('button.tile', 'Settings & help');
    // Hidden from everyone else: the owner opens it once on a phone with the #admin link.
    expect([...panel.querySelectorAll('button.link-row')].map((b) => b.textContent).join()).not.toContain('Admin');
    expect(app.openLink('#admin')).toBe(true);
    panel.querySelector('input[name=admin-key]').value = 'wrong';
    panel.querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }));
    await vi.waitFor(() => expect(panel.textContent).toContain("That admin key isn't right."));
    panel.querySelector('input[name=admin-key]').value = 'admin';
    panel.querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }));
    await vi.waitFor(() => expect(panel.textContent).toContain('LCDR Jones · G1'));
    expect(app.sessionMode.store.adminKey).toBe('admin');
    app.showMenu();
    click('button.tile', 'Settings & help');
    click('button.link-row', 'Admin'); // now saved on this phone, so Settings shows it
    await vi.waitFor(() => expect(panel.textContent).toContain('LCDR Jones · G1'));
  });

  it('runs an anonymous session: no name asked, no roster for the leader', async () => {
    const leader = makeApp(localStorage);
    leader.menu.setQuickMode('type-name'); // the form starts from the leader's own menu picks
    click('button.preset', 'Run a session');
    expect(panel.querySelector('input[name=mode]:checked').value).toBe('type-name');
    panel.querySelector('input[name=mode][value="map-click"]').checked = true; // this drill is on the map
    panel.querySelector('input[name=leader]').value = 'XO Smith';
    panel.querySelector('input[name=group]').value = 'Wardroom';
    panel.querySelector('input[name=level][value="3"]').checked = true;
    expect(panel.querySelector('input[name=anonymous]').checked).toBe(true); // the default
    panel.querySelector('form.session-setup').dispatchEvent(new Event('submit', { cancelable: true }));
    await vi.waitFor(() => expect(panel.querySelector('.join-code')).toBeTruthy());
    expect(server.create.mock.calls[0][0]).toMatchObject({ anonymous: true, mode: 'map-click' });
    expect(panel.textContent).toContain('Anonymous');

    const mem = new Map();
    const member = makeApp({ getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: (k) => mem.delete(k) });
    member.openLink('#join=ABCDE');
    await vi.waitFor(() => expect(panel.textContent).toContain('no names are collected'));
    expect(panel.querySelector('input[name=name]').closest('label').hidden).toBe(true);
    click('button', 'Start');
    while (member.round && !member.round.finished) {
      mapView.onSelect(member.round.session.current.target.id);
      click('button', member.round.isLast() ? 'See results' : 'Next');
    }
    await vi.waitFor(() => expect(server.submit).toHaveBeenCalled());
    expect(server.submit.mock.calls[0][0].name).toBe('');

    leader.sessionMode.openHost('ABCDE', 'leader-token');
    await vi.waitFor(() => expect(panel.textContent).toContain('1finished'));
    expect(panel.querySelector('tbody')).toBeNull();
    expect(panel.textContent).not.toContain('Everyone');
  });
});
