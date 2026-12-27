import { describe, it, expect, beforeEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { BlitzMode } from '../../app/js/modes/BlitzMode.js';
import { App, studyOrder, countsForBest, scoreKey } from '../../app/js/ui/App.js';
import { HomeButton } from '../../app/js/ui/HomeButton.js';
import { LocationRepository } from '../../app/js/data/LocationRepository.js';
import { ScoreStore } from '../../app/js/storage/ScoreStore.js';
import { ListsStore } from '../../app/js/storage/ListsStore.js';
import { Settings } from '../../app/js/storage/Settings.js';
import { ProgressStore } from '../../app/js/storage/ProgressStore.js';
import { DailyStore } from '../../app/js/storage/DailyStore.js';
import { BadgeStore } from '../../app/js/storage/BadgeStore.js';
import { PointsStore } from '../../app/js/storage/PointsStore.js';
import { BlitzStore } from '../../app/js/storage/BlitzStore.js';
import { RouteStore } from '../../app/js/storage/RouteStore.js';
import { dailyPick } from '../../app/js/quiz/daily.js';
import { pointsFor } from '../../app/js/quiz/scoring.js';
import { QuestionGenerator } from '../../app/js/quiz/QuestionGenerator.js';
import { isMastered, migrateBox, stageOf } from '../../app/js/quiz/learningPath.js';
import { fakeMapView, seededRng } from '../helpers.js';

const readFile = (...parts) => JSON.parse(readFileSync(resolve(process.cwd(), ...parts), 'utf8'));
const read = (p) => readFile('app/data', p);
// UI flows run on a small fixed fixture so they do not break when the question bank changes.
const fixture = () => readFile('tests/fixtures', 'locations.sample.geojson');

describe('App with real data and views', () => {
  let panel, mapView, app, repo, lists;

  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    document.body.innerHTML = '<section id="panel"></section>';
    panel = document.getElementById('panel');
    repo = LocationRepository.fromGeoJSON(fixture(), read('basemap.geojson'));
    mapView = fakeMapView();
    lists = new ListsStore(localStorage);
    app = new App({ panel, repo, mapView, scores: new ScoreStore(localStorage), lists, generator: new QuestionGenerator(seededRng(3)) });
    app.showMenu();
  });

  const click = (selector, text) => {
    const btn = [...panel.querySelectorAll(selector)].find((b) => !text || b.textContent === text);
    btn.click();
  };

  /** Picks an option in one of the menu's segmented switches. */
  const pick = (name, value) => panel.querySelector(`input[name=${name}][value="${value}"]`).dispatchEvent(new Event('change', { bubbles: true }));

  function startWith({ mode, categories }) {
    panel.querySelectorAll('input[name=category]').forEach((i) => { i.checked = categories.includes(i.value); });
    pick('quick-mode', mode);
    pick('level', '3');
    panel.querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }));
  }

  it('starts a round from a quick-start preset in one tap', () => {
    click('button.preset'); // the first preset is Quick 10
    expect(app.round).toBeTruthy();
    expect(app.config).toMatchObject({ maxDifficulty: 3, mode: 'map-click' });
    expect(app.round.session.questions.every((q) => q.target.difficulty <= 3)).toBe(true);
  });

  it('walks a new user through 3 steps and into an easy first round', () => {
    const settings = new Settings(localStorage, null);
    const fresh = new App({ panel, repo, mapView, scores: new ScoreStore(localStorage), settings });
    fresh.showStart();
    expect(panel.querySelector('.tip h2').textContent).toBe('Welcome aboard');
    click('button', 'Next');
    click('button', 'Back');
    expect(panel.querySelector('.tip h2').textContent).toBe('Welcome aboard');
    click('button', 'Next');
    click('button', 'Next');
    expect(panel.querySelector('.tip').getAttribute('aria-label')).toBe('Step 3 of 3');
    click('button', '▶ Start here');
    expect(settings.onboarded).toBe(true);
    expect(fresh.config).toMatchObject({ mode: 'study', count: 5 });
    expect(panel.querySelector('.study-nav')).toBeTruthy();
    // Easiest level that has enough places (the fixture is small).
    const easiest = [1, 2, 3].find((lv) => repo.locations.filter((l) => l.difficulty <= lv).length >= 5);
    expect(fresh.config.maxDifficulty).toBe(easiest);
  });

  it('offers a Menu button on every screen but the menu and first-run tips, and it goes home in one tap', async () => {
    const flush = () => vi.advanceTimersByTimeAsync(0); // lets the MutationObserver run
    document.body.insertAdjacentHTML('afterbegin', '<div id="bar"><button id="home" hidden>Menu</button></div>');
    const button = document.getElementById('home');
    const settings = new Settings(localStorage, null);
    const withHome = new App({ panel, repo, mapView, scores: new ScoreStore(localStorage), settings });
    new HomeButton({ button, bar: document.getElementById('bar'), panel, onHome: () => withHome.showMenu() });
    withHome.showStart(); // first run: tips
    await flush();
    expect(button.hidden).toBe(true);
    click('button', 'Skip');
    await flush();
    expect(button.hidden).toBe(true); // the menu
    withHome.settingsView.render();
    await flush();
    expect(button.hidden).toBe(false);
    withHome.showMenu();
    click('button.preset');
    await flush();
    expect(withHome.round).toBeTruthy();
    expect(button.hidden).toBe(false);
    button.click();
    expect(withHome.round).toBeNull();
    expect(panel.querySelector('.app-title')).toBeTruthy();
    expect(button.hidden).toBe(true);
  });

  it('keeps the round buttons in the pinned bar at the bottom of the panel', () => {
    app.start({ categories: ['strait'], mode: 'map-click', count: 2, timerMin: 0, maxDifficulty: 3, region: 'both' });
    const bar = panel.querySelector('.round-bar');
    expect(bar).toBe(panel.lastElementChild);
    expect([...bar.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Hint', 'Give up', 'Skip']);
  });

  it('opens the menu on a header card with rank, streak and places seen once you have started', () => {
    const progress = new ProgressStore(localStorage);
    const fresh = new App({ panel, repo, mapView, scores: new ScoreStore(localStorage), progress });
    fresh.showMenu();
    expect(panel.querySelector('.hero .app-title').textContent).toBe('Western Pacific Geography');
    expect(panel.querySelector('.hero-stats')).toBeNull(); // a newcomer sees Start here, not empty stats
    progress.gotIt(repo.locations[0].id, 'study');
    fresh.showMenu();
    const stats = [...panel.querySelectorAll('.hero-stat')].map((s) => s.textContent);
    expect(stats).toEqual(['SRSeaman Recruit', '1 daystreak', `1/${repo.locations.length}places seen`]);
  });

  it('ends Start here with a finish screen that leads to Cards', () => {
    const progress = new ProgressStore(localStorage);
    const fresh = new App({ panel, repo, mapView, scores: new ScoreStore(localStorage), progress });
    fresh.showMenu();
    click('button.start-here');
    expect(panel.querySelector('input[name=place-search]')).toBeNull(); // no search on the 5-place intro
    const studied = fresh.studyList.map((l) => l.id);
    for (let i = 0; i < 4; i++) click('button.got-it');
    expect(panel.querySelector('.place-name').textContent).toBe(repo.get(studied[4]).name);
    click('button.got-it'); // the last one: no wrapping back to the first place
    expect(panel.querySelector('h2').textContent).toBe('5 places studied');
    click('button', 'Try them on Cards');
    expect(fresh.config).toMatchObject({ mode: 'cards' });
    expect(fresh.cardsMode.queue.map((l) => l.id).sort()).toEqual([...studied].sort());
  });

  it('offers "Start here" on the menu until the first answer', () => {
    const progress = new ProgressStore(localStorage);
    const fresh = new App({ panel, repo, mapView, scores: new ScoreStore(localStorage), progress });
    fresh.showMenu();
    // Until then, everything else waits behind one fold so Start here is the obvious way in.
    const fold = panel.querySelector('details.more-ways');
    expect(fold.open).toBe(false);
    expect(fold.querySelector('.presets')).toBeTruthy();
    expect(panel.querySelector('.tiles').closest('details')).toBeNull(); // Settings & help stays in reach
    click('button.start-here');
    expect(fresh.config).toMatchObject({ preset: 'Start here', mode: 'study' });
    expect(fresh.studyList).toHaveLength(5);
    expect(panel.querySelector('.place-name').textContent).toBe(fresh.studyList[0].name); // opens on the first place
    click('button.got-it');
    expect(fresh.progress.get(fresh.studyList[0].id).k.study[0]).toBe(1);
    expect(panel.querySelector('.place-name').textContent).toBe(fresh.studyList[1].name); // moved on to the next place
    fresh.showMenu();
    expect(panel.querySelector('button.start-here')).toBeNull();
    expect(panel.querySelector('details.more-ways')).toBeNull();
    expect(panel.querySelector('button.continue').textContent).toMatch(/Continue learning1 to review in Cards · Level \d/);
    // A returning user: Continue does the everyday job, the rest of Practice folds away.
    const own = panel.querySelector('details.pick-own');
    expect(own.open).toBe(false);
    expect(own.querySelector('.presets')).toBeTruthy();
    own.open = true;
    own.dispatchEvent(new Event('toggle'));
    fresh.showMenu();
    expect(panel.querySelector('details.pick-own').open).toBe(true); // stays as the user left it
  });

  it('quick-start rounds follow the Level switch, which shows how many places it covers', () => {
    const settings = new Settings(localStorage, null);
    const leveled = new App({ panel, repo, mapView, scores: new ScoreStore(localStorage), settings });
    leveled.showMenu();
    expect(panel.querySelector('.mode-note').textContent).toBe('4 of 5 · Find it on the map · 5 steps over 32 days');
    expect(panel.querySelector('.level-note').textContent).toMatch(/^Proficient · \d+ places · up to 45 pts each \(Find it ×1\.5\)$/);
    expect(panel.querySelectorAll('input[name=level]')).toHaveLength(5);
    panel.querySelector('input[name=level][value="5"]').dispatchEvent(new Event('change', { bubbles: true }));
    expect(settings.level).toBe(5);
    expect(panel.querySelector('.level-note').textContent).toBe(`Expert · ${repo.locations.length} places · up to 75 pts each (Find it ×1.5)`);
    pick('quick-mode', 'type-name');
    expect(panel.querySelector('.level-note').textContent).toBe(`Expert · ${repo.locations.length} places · up to 100 pts each (Type it ×2)`);
    pick('quick-mode', 'cards');
    expect(panel.querySelector('.level-note').textContent).toBe(`Expert · ${repo.locations.length} places · practice, no points`);
    pick('quick-mode', 'map-click');
    click('button.preset');
    expect(leveled.config.maxDifficulty).toBe(5);
  });

  it('Study search finds a place by other name, even outside the chosen set, and offers a request when missing', () => {
    const fresh = new App({ panel, repo, mapView, scores: new ScoreStore(localStorage) });
    fresh.showMenu();
    fresh.start({ categories: ['sea'], mode: 'study', count: 0, timerMin: 0, maxDifficulty: 3, region: 'both' });
    const target = repo.locations.find((l) => l.category === 'strait' && l.aliases.length);
    const input = panel.querySelector('input[name=place-search]');
    input.value = target.aliases[0];
    input.dispatchEvent(new Event('input'));
    const hit = [...panel.querySelectorAll('button.hit')].find((b) => b.querySelector('strong').textContent === target.name);
    expect(hit.textContent).toContain(`aka ${target.aliases[0]}`);
    hit.click();
    expect(panel.querySelector('.info .place-name').textContent).toBe(target.name);
    expect(fresh.studyList.some((l) => l.id === target.id)).toBe(true);
    expect(mapView.calls).toContainEqual(['focus', target.id]);
    input.value = 'Diego Garcia';
    input.dispatchEvent(new Event('input'));
    const link = panel.querySelector('.not-found a');
    expect(panel.querySelector('.not-found').textContent).toContain('No place called "Diego Garcia" in the app yet.');
    expect(new URL(link.href).searchParams.get('entry.1420114278')).toBe('Feature request');
    expect(new URL(link.href).searchParams.get('entry.90921872')).toBe('Please add "Diego Garcia" to the quiz.');
  });

  it('quick-start buttons follow the mode switch, and the choice is remembered', () => {
    const settings = new Settings(localStorage, null);
    const withSettings = new App({ panel, repo, mapView, scores: new ScoreStore(localStorage), settings, generator: new QuestionGenerator(seededRng(3)) });
    withSettings.showMenu();
    const pick = (value) => {
      const radio = panel.querySelector(`input[name=quick-mode][value=${value}]`);
      radio.checked = true;
      radio.dispatchEvent(new Event('change', { bubbles: true }));
    };
    pick('multiple-choice');
    click('button.preset', 'Straits & seasChokepoints and waters');
    expect(withSettings.config).toMatchObject({ mode: 'multiple-choice', categories: ['strait', 'sea'] });
    expect(panel.querySelectorAll('.choices button').length).toBeGreaterThan(1);
    withSettings.showMenu();
    expect(panel.querySelector('input[name=quick-mode]:checked').value).toBe('multiple-choice');
    pick('study');
    click('button.preset');
    expect(withSettings.studyList.length).toBeGreaterThan(0);
    expect(panel.querySelector('.study-nav')).toBeTruthy();
  });

  // Stephen: show the extra info with the right answer every time, to help it stick.
  it('shows the place\'s fact after every answer, right or wrong', () => {
    startWith({ mode: 'multiple-choice', categories: ['strait'] });
    const target = app.round.session.current.target;
    panel.querySelector(`.choices button[data-id="${target.id}"]`).click();
    expect(panel.querySelector('.answer-info').textContent).toContain(target.fact);
    click('button', 'Next');
    const second = app.round.session.current.target;
    panel.querySelector(`.choices button:not([data-id="${second.id}"])`).click();
    expect(panel.querySelector('.feedback').className).toContain('bad');
    expect(panel.querySelector('.answer-info').textContent).toContain(second.fact);
    expect(panel.querySelectorAll('.answer-info')).toHaveLength(1);
  });

  // Stephen: after a wrong pick in Name it, show where the picked place really is.
  it('draws a wrong Name it pick on the map, labelled, next to the answer', () => {
    startWith({ mode: 'multiple-choice', categories: ['strait'] });
    const target = app.round.session.current.target;
    const wrongBtn = panel.querySelector(`.choices button:not([data-id="${target.id}"])`);
    wrongBtn.click();
    const picked = wrongBtn.dataset.id;
    expect(mapView.calls.filter((c) => c[0] === 'showLocations').at(-1)).toEqual(['showLocations', [target.id, picked], 'correct']);
    expect(mapView.states.get(picked)).toBe('wrong');
    expect(mapView.calls).toContainEqual(['addLabel', picked, { text: `Your pick: ${repo.get(picked).name}`, variant: 'pick' }]);
    expect(mapView.calls).toContainEqual(['fitAll', [target.id, picked]]);
  });

  it('shows "why it matters" after answering a strait that has one', () => {
    const geo = fixture();
    geo.features.find((f) => f.properties.id === 'luzon-strait').properties.significance = 'Main deep-water route between the Pacific and the South China Sea.';
    const repo2 = LocationRepository.fromGeoJSON(geo, read('basemap.geojson'));
    const app2 = new App({ panel, repo: repo2, mapView, scores: new ScoreStore(localStorage), generator: new QuestionGenerator(seededRng(3)) });
    app2.practice([repo2.get('luzon-strait')]);
    app2.round.giveUp();
    expect(panel.querySelector('.answer-info .why').textContent).toBe('Why it matters: Main deep-water route between the Pacific and the South China Sea.');
  });

  it('shows how to say it after an answer and folds the deeper notes', () => {
    const notes = { notes: { 'luzon-strait': { say: 'loo-ZON', origin: 'Tagalog lusong, a rice mortar.', trivia: 'Has three channels.' } } };
    const repo2 = LocationRepository.fromGeoJSON(fixture(), read('basemap.geojson'), () => {}, notes);
    const app2 = new App({ panel, repo: repo2, mapView, scores: new ScoreStore(localStorage), generator: new QuestionGenerator(seededRng(3)) });
    app2.practice([repo2.get('luzon-strait')]);
    app2.round.giveUp();
    expect(panel.querySelector('.answer-info .say').textContent).toBe('Say it: loo-ZON');
    const more = panel.querySelector('.answer-info details.more-about');
    expect(more.open).toBe(false);
    expect(more.querySelector('.origin').textContent).toBe('Name means: Tagalog lusong, a rice mortar.');
    expect(more.querySelector('.trivia').textContent).toBe('Did you know: Has three channels.');
  });

  it('shows the offline badge once the app is saved, and keeps it across menus', () => {
    app.menu.setOffline('saving');
    expect(panel.querySelector('.offline-badge').textContent).toBe('Saving for offline use…');
    app.menu.setOffline('ready');
    click('button.preset');
    app.showMenu();
    const badge = panel.querySelector('.offline-badge');
    expect(badge.textContent).toContain('Ready offline');
    expect(badge.className).toContain('ready');
  });

  it('groups the menu into Today, Practice and Challenges, with tiles instead of loose buttons', () => {
    const settings = new Settings(localStorage, null);
    new App({ panel, repo, mapView, scores: new ScoreStore(localStorage), settings, progress: new ProgressStore(localStorage), daily: new DailyStore(localStorage), lists: new ListsStore(localStorage) }).showMenu();
    expect([...panel.querySelectorAll('h3.section')].map((h) => h.textContent)).toEqual(['Today', 'Practice']);
    expect([...panel.querySelectorAll('.tiles .tile')].map((t) => t.textContent)).toEqual(['Progress', 'My lists', 'Settings & help']);
    expect(panel.textContent).not.toContain('Theme');
    expect(panel.textContent).not.toContain('Share & install');
  });

  it('changes theme, text size and sound on the Settings & help screen', () => {
    const settings = new Settings(localStorage, document.documentElement);
    new App({ panel, repo, mapView, scores: new ScoreStore(localStorage), settings }).showMenu();
    click('button.tile', 'Settings & help');
    const pick = (name, value) => panel.querySelector(`input[name=${name}][value=${value}]`).dispatchEvent(new Event('change', { bubbles: true }));
    pick('theme', 'dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    pick('text-size', 'large');
    expect(settings.largeText).toBe(true);
    pick('sound', 'off');
    expect(settings.effects).toBe(false);
    expect(panel.textContent).toContain('Share & install');
    app.showMenu(); // the Menu button above the panel (HomeButton)
    expect(panel.querySelector('.app-title').textContent).toBe('Western Pacific Geography');
    delete document.documentElement.dataset.theme;
    document.documentElement.classList.remove('large-text');
  });

  it('plays a type-the-name round, accepting other names', () => {
    startWith({ mode: 'type-name', categories: ['strait'] });
    const target = app.round.session.current.target;
    const input = panel.querySelector('.type-answer input');
    input.value = target.aliases[0] ?? target.name;
    panel.querySelector('.type-answer').dispatchEvent(new Event('submit', { cancelable: true }));
    expect(panel.querySelector('.feedback').className).toContain('ok');
    expect(input.disabled).toBe(true);
    expect(panel.querySelector('.answer-info').textContent).toContain(target.fact);
  });

  it('drills an area picked on the map, and keeps that view for the round', () => {
    click('button.preset', 'This map viewPick an area on the map, then drill it');
    expect(app.round).toBeNull(); // the map comes back first so the area can be picked
    expect(panel.querySelector('[data-map]').textContent).toBe('Pick an area');
    mapView.view = [128, 30, 135, 40]; // around Tsushima and Korea
    click('button', 'Start');
    const ids = app.round.session.questions.map((q) => q.target.id);
    expect(ids).toContain('tsushima-strait');
    expect(ids).not.toContain('malacca-strait');
    expect(mapView.calls).toContainEqual(['showRegion', [[30, 128], [40, 135]]]);
    app.showMenu();
    click('button.preset', 'This map viewPick an area on the map, then drill it');
    mapView.view = [170, -40, 175, -35]; // empty ocean
    click('button', 'Start');
    expect(panel.querySelector('.error').textContent).toContain('No places in this view');
    expect(panel.textContent).toContain('Pick an area'); // stays put so the user can zoom out
  });

  it('plays sound and vibration on answers, with a mute switch in Settings', () => {
    const settings = new Settings(localStorage, null);
    const effects = { answer: vi.fn() };
    const withFx = new App({ panel, repo, mapView, scores: new ScoreStore(localStorage), settings, effects, generator: new QuestionGenerator(seededRng(3)) });
    withFx.showMenu();
    click('button.tile', 'Settings & help');
    panel.querySelector('input[name=sound][value=off]').dispatchEvent(new Event('change', { bubbles: true }));
    expect(settings.effects).toBe(false);
    withFx.showMenu(); // the Menu button above the panel (HomeButton)
    click('button.preset');
    mapView.onSelect(withFx.round.session.current.target.id);
    expect(effects.answer).toHaveBeenCalledWith(expect.objectContaining({ correct: true }));
  });

  it('Smart review records answers on the path and brings missed places back first', () => {
    const progress = new ProgressStore(localStorage, () => Date.now());
    const settings = new Settings(localStorage, null);
    const smart = new App({ panel, repo, mapView, scores: new ScoreStore(localStorage), progress, settings, generator: new QuestionGenerator(seededRng(3)) });
    repo.locations.forEach((l) => { progress.gotIt(l.id, 'study'); progress.gotIt(l.id, 'cards'); });
    settings.setQuickMode('multiple-choice');
    smart.showMenu();
    const preset = panel.querySelector('button.preset.smart');
    expect(preset.textContent).toContain('Smart review');
    preset.click();
    expect(smart.config).toMatchObject({ smart: true, mode: 'multiple-choice' });
    const first = smart.round.session.current.target.id;
    smart.round.giveUp();
    expect(progress.get(first).k['multiple-choice']).toEqual([0, Date.now() + 10 * 60_000, 1]);
    expect(panel.querySelector('.step-note').textContent).toMatch(/^Missed · it comes back in Name it in 10 min/);
    expect(panel.querySelector('.step-note .path-pips').getAttribute('aria-label')).toBe('Study done, Cards done, Name it 0 of 3, Find it 0 of 5, Type it 0 of 5');
    smart.round.next();
    click('button.choice', smart.round.session.current.target.name);
    expect(panel.querySelector('.step-note').textContent).toMatch(/^✓ Name it step 1 of 3 · next check in 24 h/);
    expect(panel.querySelector('.step-note .pp-seg.current .on')).toBeTruthy();
  });

  describe('Smart review along the learning path', () => {
    let progress, smart, settings;
    const HARD = ['luzon-strait', 'tsushima-strait', 'malacca-strait'];
    beforeEach(() => {
      const data = fixture();
      data.features.forEach((f) => { if (HARD.includes(f.properties.id)) f.properties.difficulty = 3; });
      const hardRepo = LocationRepository.fromGeoJSON(data, read('basemap.geojson'));
      progress = new ProgressStore(localStorage, () => Date.now());
      settings = new Settings(localStorage, null);
      settings.setLevel(2);
      settings.markOnboarded();
      settings.setQuickMode('multiple-choice');
      smart = new App({ panel, repo: hardRepo, mapView, scores: new ScoreStore(localStorage), progress, settings, generator: new QuestionGenerator(seededRng(3)) });
      // Every place up to Level 2: studied, carded and named once, so Name it waits a day.
      hardRepo.locations.filter((l) => l.difficulty <= 2).forEach((l) => {
        progress.gotIt(l.id, 'study');
        progress.gotIt(l.id, 'cards');
        progress.record(l.id, { correct: true, mode: 'multiple-choice' });
      });
      smart.showMenu();
    });
    const smartButton = () => panel.querySelector('button.preset.smart');
    const badge = (mode) => panel.querySelector(`input[name=quick-mode][value="${mode}"]`).nextElementSibling.querySelector('.badge:not(.empty)'); // a padlock carries data-badge="locked"
    const badgeOf = (mode) => { const b = badge(mode); return b ? (b.dataset.badge ?? b.textContent) : null; };

    it('says all caught up on the menu with when the next round is ready, and badges the modes', () => {
      expect(smartButton().textContent).toContain('All caught up · 10 places ready in 24 h');
      expect(badgeOf('multiple-choice')).toBeNull();
      expect(badgeOf('map-click')).toMatch(/^\d+$/); // Find it's first step opened right away
      expect(badgeOf('study')).toBeNull();
      expect(panel.querySelector('button.continue').textContent).toMatch(/\d+ to review in Find it/);
    });

    it('shows a caught-up screen that points to the next mode with places ready', () => {
      smartButton().click();
      expect(smart.round).toBeFalsy();
      expect(panel.querySelector('h2').textContent).toBe('All caught up in Name it at Level 2');
      expect(panel.textContent).toMatch(/Find it has \d+ places ready at this level/);
      click('button', 'Switch to Find it');
      expect(settings.quickMode).toBe('map-click');
      expect(smart.config.mode).toBe('map-click');
      expect(smart.round.session.questions.length).toBeGreaterThan(0);
    });

    it('moves Study up a level to only the new places', () => {
      pick('quick-mode', 'study');
      smartButton().click();
      expect(panel.querySelector('h2').textContent).toBe('All caught up in Study at Level 2');
      expect(panel.textContent).toContain('Level 3 has 3 new places to learn');
      click('button', 'Move up to Level 3');
      expect(settings.level).toBe(3);
      expect(smart.studyList.map((l) => l.id).sort()).toEqual([...HARD].sort());
    });

    it('serves places again once they are due, and never ones that are not', () => {
      vi.advanceTimersByTime(24 * 60 * 60_000 + 1000);
      smart.showMenu();
      expect(smartButton().textContent).toMatch(/\d+ ready · /);
      expect(badgeOf('multiple-choice')).toMatch(/^\d+$/);
      smartButton().click();
      expect(smart.round.session.questions.every((q) => q.target.difficulty <= 2)).toBe(true);
    });

    it('locks modes the place has not reached, and Continue picks the earliest mode with places to review', () => {
      progress.reset();
      progress.gotIt(smart.repo.locations.find((l) => l.difficulty <= 2).id, 'study');
      smart.showMenu();
      expect(badgeOf('cards')).toBe('1');
      expect(badgeOf('type-name')).toBe('locked');
      pick('quick-mode', 'type-name');
      expect(panel.querySelector('.mode-note').textContent).toBe('5 of 5 · Spell it from memory · 5 steps over 32 days');
      expect(smartButton().textContent).toContain('Practice only for now: places open here after Name it');
      smartButton().click();
      expect(panel.textContent).toMatch(/\d+ places open here once you clear them in Name it\./);
      smart.showMenu(); // the Menu button above the panel (HomeButton)
      click('button.continue'); // the studied place is ready in Cards: reviews before new places
      expect(smart.config.mode).toBe('cards');
      expect(settings.quickMode).toBe('cards');
    });
  });

  describe('daily challenge and progress', () => {
    let daily, progress, full, clipboard;
    const DAY = '2026-12-09';
    const make = () => new App({
      panel, repo, mapView, scores: new ScoreStore(localStorage), progress, daily, today: () => DAY,
      generator: new QuestionGenerator(seededRng(3)), shareUrl: 'https://x.test/',
    });
    const playDaily = (answerRight) => {
      click('button.preset.daily');
      expect(panel.querySelector('.status').textContent).toMatch(/^Daily · Name it · 1\/10/); // the daily opens with Name it
      while (full.round && !full.round.finished) {
        const { target, mode } = full.round.session.current;
        const right = answerRight(target.id);
        if (mode === 'map-click') mapView.onSelect(right ? target.id : (target.id === 'guam' ? 'hainan' : 'guam'));
        else if (mode === 'type-name') {
          panel.querySelector('.type-answer input').value = right ? target.name : 'zzzz';
          panel.querySelector('.type-answer').dispatchEvent(new Event('submit', { cancelable: true }));
        } else {
          const choices = [...panel.querySelectorAll('.choices button')];
          (choices.find((b) => (b.dataset.id === target.id) === right) ?? choices[0]).click();
        }
        click('button', full.round.isLast() ? 'See results' : 'Next');
      }
    };

    beforeEach(() => {
      progress = new ProgressStore(localStorage);
      daily = new DailyStore(localStorage);
      clipboard = vi.fn(() => Promise.resolve());
      full = make();
      full.results.nav = { clipboard: { writeText: clipboard } };
      full.showMenu();
    });

    it('plays the same 10 for the day, keeps the first score and offers share text', async () => {
      const expected = dailyPick(repo.locations, DAY).map((l) => l.id);
      expect(panel.querySelector('button.preset.daily').textContent).toContain('9 Dec 2026');
      click('button.preset.daily');
      expect(full.round.session.questions.map((q) => q.target.id)).toEqual(expected);
      full.showMenu();
      playDaily((id) => id !== expected[0]);
      const total = expected.reduce((s, id) => s + pointsFor(repo.get(id).difficulty), 0);
      const score = total - pointsFor(repo.get(expected[0]).difficulty);
      const result = `${score}/${total} pts`;
      expect(panel.querySelector('.share-text').textContent).toBe(`WPAC Geography daily, 9 Dec 2026: ${result}\n✗${'✓'.repeat(9)}\nhttps://x.test/`);
      click('button', 'Copy score');
      await Promise.resolve();
      expect(clipboard).toHaveBeenCalledWith(expect.stringContaining(result));
      full.showMenu(); // the Menu button above the panel (HomeButton)
      expect(panel.querySelector('button.preset.daily').textContent).toContain(`Done: ${result}`);
      playDaily(() => true); // a replay doesn't change the day's result
      expect(panel.textContent).toContain(`first try today (${result})`);
      expect(daily.get(DAY).score).toBe(score);
    });

    /** Answers the current daily question. */
    const answerOne = (right) => {
      const { target, mode } = full.round.session.current;
      if (mode === 'map-click') mapView.onSelect(right ? target.id : (target.id === 'guam' ? 'hainan' : 'guam'));
      else if (mode === 'type-name') full.round.typeAnswer(right ? target.name : 'zzzz');
      else [...panel.querySelectorAll('.choices button')].find((b) => (b.dataset.id === target.id) === right).click();
    };

    it('picks the daily up where it was left, so quitting cannot restart the first try', () => {
      // Regression: nothing was saved until the end, so a quit and a replay scored a perfect "first try".
      const expected = dailyPick(repo.locations, DAY).map((l) => l.id);
      click('button.preset.daily');
      for (let i = 0; i < 2; i += 1) { full.round.giveUp(); click('button', 'Next'); }
      full.round.hint();
      full.showMenu();
      expect(panel.querySelector('button.preset.daily').textContent).toContain('2 of 10 done · tap to carry on');

      daily = new DailyStore(localStorage); // the app was closed and opened again
      full = make();
      full.showMenu();
      click('button.preset.daily');
      expect(full.round.session.current.target.id).toBe(expected[2]);
      expect(panel.querySelector('.feedback').textContent).toContain('half points'); // the hint is still used
      while (!full.round.finished) { answerOne(true); click('button', full.round.isLast() ? 'See results' : 'Next'); }
      const pts = (id) => pointsFor(repo.get(id).difficulty);
      const total = expected.reduce((s, id) => s + pts(id), 0);
      expect(daily.get(DAY)).toMatchObject({ total, score: total - pts(expected[0]) - pts(expected[1]) - pts(expected[2]) / 2 });
      expect(panel.textContent).not.toContain('This was a replay');
    });

    it('redraws the menu when the app comes back on a new day, but not over a form being filled in', () => {
      // Regression: left open overnight, the menu still said yesterday's daily was done.
      let today = DAY;
      full = new App({ panel, repo, mapView, scores: new ScoreStore(localStorage), progress, daily, today: () => today });
      progress.gotIt('guam', 'study');
      daily.record(DAY, { score: 100, total: 240, marks: '' });
      full.showMenu();
      const text = () => panel.querySelector('button.preset.daily').textContent;
      expect(text()).toContain('Done: 100/240');
      const form = [...panel.querySelectorAll('details.custom')].find((d) => d.querySelector('form'));
      [...panel.querySelectorAll('details.custom')].filter((d) => d.querySelector('form')).forEach((d) => { d.open = true; });
      full.onReturn();
      expect(form.isConnected).toBe(true);
      today = '2026-12-10';
      full.onReturn();
      expect(text()).toContain('10 Dec 2026');
      expect(text()).not.toContain('Done');
      click('button.preset.daily');
      full.onReturn(); // mid-round: nothing changes
      expect(full.round.finished).toBe(false);
      expect(panel.querySelector('.choices')).toBeTruthy();
    });

    it('keeps the daily score once the last answer is in, even if the results are never opened', () => {
      click('button.preset.daily');
      while (!full.round.isLast()) { answerOne(true); click('button', 'Next'); }
      answerOne(true);
      full.showMenu();
      expect(daily.get(DAY).score).toBe(daily.get(DAY).total);
      expect(daily.attempt(DAY)).toBeNull();
    });

    it("offers yesterday's score when it missed its day, and says which board it goes to", async () => {
      // Regression: only today's result could be posted, so one played offline or past midnight was lost.
      const leaderboard = { post: vi.fn(async () => ({ ok: true })), week: vi.fn(async () => ({ ok: true, rows: [] })) };
      const settings = new Settings(localStorage, null);
      settings.setNickname('Sub Hunter');
      let today = '2026-12-13'; // a Sunday
      full = new App({ panel, repo, mapView, scores: new ScoreStore(localStorage), progress, daily, settings, leaderboard, today: () => today });
      daily.record('2026-12-12', { score: 100, total: 240, marks: '' });
      full.showMenu();
      await vi.waitFor(() => expect(panel.querySelector('.board-strip').textContent).toContain("Yesterday's score isn't posted yet"));
      click('button.board-strip');
      expect(panel.querySelector('.post-score button').textContent).toBe("Post yesterday's score");
      panel.querySelector('.post-score').dispatchEvent(new Event('submit', { cancelable: true }));
      await vi.waitFor(() => expect(leaderboard.post).toHaveBeenCalledWith({ day: '2026-12-12', nickname: 'Sub Hunter', score: 100, total: 240, marks: '', device: settings.deviceId }));
      await vi.waitFor(() => expect(panel.querySelector('.post-score')).toBeNull());

      daily.record('2026-12-13', { score: 90, total: 240, marks: '' });
      today = '2026-12-14';
      expect(full.unpostedDaily()).toMatchObject({ day: '2026-12-13', late: true, lastWeek: true });
      full.leaderboardView.render();
      panel.querySelector('.post-score').dispatchEvent(new Event('submit', { cancelable: true }));
      await vi.waitFor(() => expect(panel.textContent).toContain("Posted ✓ to last week's board"));
      today = '2026-12-16';
      daily.results['2026-12-13'].posted = false;
      expect(full.unpostedDaily()).toBeNull(); // too old
    });

    it('posts the first daily score to the unit leaderboard under a nickname', async () => {
      const leaderboard = {
        post: vi.fn(async () => ({ ok: true })),
        week: vi.fn(async () => ({ ok: true, week: '2026-W50', rows: [{ nickname: 'Bubblehead', points: 18, days: 2, perfect: 1 }, { nickname: 'Sub Hunter', points: 9, days: 1, perfect: 0 }] })),
      };
      const settings = new Settings(localStorage, null);
      const withBoard = new App({ panel, repo, mapView, scores: new ScoreStore(localStorage), progress, daily, settings, leaderboard, today: () => DAY, generator: new QuestionGenerator(seededRng(3)) });
      full = withBoard;
      withBoard.showMenu();
      playDaily(() => true);
      const form = panel.querySelector('.post-score');
      form.querySelector('input').value = 'Sub Hunter';
      form.dispatchEvent(new Event('submit', { cancelable: true }));
      await vi.waitFor(() => expect(form.textContent).toContain('Posted ✓'));
      expect(form.querySelector('.board-strip').textContent).toContain('See this week');
      const total = dailyPick(repo.locations, DAY).reduce((s, l) => s + pointsFor(l.difficulty), 0);
      expect(leaderboard.post).toHaveBeenCalledWith(expect.objectContaining({ day: DAY, nickname: 'Sub Hunter', score: total, total, device: settings.deviceId }));
      expect(daily.get(DAY).posted).toBe(true);
      full.showMenu(); // the Menu button above the panel (HomeButton)
      await vi.waitFor(() => expect(panel.querySelector('.board-strip').textContent).toContain("You're #2 of 2 this week"));
      click('button.board-strip');
      await vi.waitFor(() => expect(panel.querySelector('.board-list')).toBeTruthy());
      expect(panel.querySelector('.post-score')).toBeNull(); // already posted today
      expect(panel.querySelector('.board-row.me').textContent).toContain('Sub Hunter');
    });

    it('shares rank and medals once opted in, and keeps them updated after rounds', async () => {
      const leaderboard = { post: vi.fn(async () => ({ ok: true })), week: vi.fn(async () => ({ ok: true, rows: [] })) };
      const standings = {
        share: vi.fn(async () => ({ ok: true, rank_index: 0 })),
        remove: vi.fn(async () => ({ ok: true })),
        board: vi.fn(async () => ({ ok: true, rows: [{ nickname: 'Sub Hunter', rank_index: 11, mastered: 9, total: 30, gold: 1, silver: 2, bronze: 3, updated_at: '2026-12-09T00:00:00Z' }] })),
        feed: vi.fn(async () => ({ ok: true, rows: [{ nickname: 'Sub Hunter', kind: 'promotion', rank_index: 11, n: 1, created_at: '2026-12-09T00:00:00Z' }] })),
      };
      const settings = new Settings(localStorage, null);
      full = new App({ panel, repo, mapView, scores: new ScoreStore(localStorage), progress, daily, settings, leaderboard, standings, badges: new BadgeStore(localStorage), today: () => DAY, generator: new QuestionGenerator(seededRng(3)) });
      full.showMenu();
      playDaily(() => true);
      await Promise.resolve();
      expect(standings.share).not.toHaveBeenCalled(); // opt-in only

      full.showMenu(); // the Menu button above the panel (HomeButton)
      click('button.board-strip');
      pick('board-tab', 'ranks');
      const form = await vi.waitFor(() => panel.querySelector('.post-score') ?? Promise.reject(new Error('no form')));
      form.querySelector('input').value = 'Sub Hunter';
      form.dispatchEvent(new Event('submit', { cancelable: true }));
      await vi.waitFor(() => expect(panel.querySelector('.standings-me')).toBeTruthy());
      expect(standings.share).toHaveBeenCalledTimes(1);
      expect(standings.share.mock.calls[0][0]).toMatchObject({ nickname: 'Sub Hunter', device: settings.deviceId, total: repo.locations.length, mastered: 0 });
      await vi.waitFor(() => expect(panel.querySelector('.board-row.me').textContent).toContain('LT'));
      expect(panel.querySelector('.board-row.me .board-who span').textContent).toBe('LT · 30% mastered');
      expect(panel.querySelector('.board-row.me .board-medals').getAttribute('aria-label')).toBe('1 gold, 2 silver, 3 bronze medals');
      expect(panel.querySelector('.board-list').compareDocumentPosition(panel.querySelector('.standings-feed')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy(); // board first, Recent below
      expect(panel.querySelector('.standings-feed').textContent).toContain('Sub Hunter made LT');

      full.showMenu(); // the Menu button above the panel (HomeButton)
      playDaily(() => true); // nothing changed: no new post
      await Promise.resolve();
      expect(standings.share).toHaveBeenCalledTimes(1);
    });

    it('hides the leaderboard when no script URL is set', () => {
      expect(panel.textContent).not.toContain('Leaderboard');
    });

    it('shows progress by category and practices the places missed most', () => {
      const missedId = dailyPick(repo.locations, DAY)[0].id;
      playDaily((id) => id !== missedId);
      full.showMenu(); // the Menu button above the panel (HomeButton)
      click('button.tile', 'Progress');
      expect(panel.querySelector('h2').textContent).toBe('Your progress');
      expect(panel.querySelector('.stats').textContent).toContain('1day streak');
      expect(panel.querySelectorAll('.cat-row').length).toBeGreaterThan(3);
      // Only topics already started get a bar; the rest are folded away.
      const labels = [...panel.querySelectorAll('.cat-row .bar')].map((b) => b.getAttribute('aria-label'));
      expect(labels.every((l) => !l.endsWith(', 0 seen'))).toBe(true);
      // One answer is too few to call it a weak spot, so it's all in the "Too soon to tell" fold, opened.
      const fold = panel.querySelector('.too-soon');
      expect(fold.open).toBe(true);
      expect(fold.textContent).toContain(`${repo.get(missedId).name}: missed 1 of 1`);
      click('button', 'Practice these');
      expect(full.round.session.questions.map((q) => q.target.id)).toEqual([missedId]);
    });

    it('lists places by share missed, with barely answered ones folded below', () => {
      const [weak, early] = repo.locations;
      [false, false, false, true].forEach((correct) => progress.record(weak.id, { correct }));
      progress.record(early.id, { correct: false });
      click('button.tile', 'Progress');
      const section = panel.querySelector('.missed-most');
      expect(section.querySelector('.missed').textContent).toContain(`${weak.name}: missed 75% (3 of 4)`);
      expect(section.querySelector('.missed').textContent).not.toContain(early.name);
      expect(section.querySelector('.too-soon').open).toBe(false);
      expect(section.querySelector('.too-soon').textContent).toContain(`${early.name}: missed 1 of 1`);
      click('button', 'Practice these');
      expect(full.round.session.questions.map((q) => q.target.id)).toEqual([weak.id]);
    });

    it('tells a newcomer with a low daily score that low scores are normal, and points to Continue learning', () => {
      playDaily(() => false);
      const note = panel.querySelector('.newcomer-note');
      expect(note.textContent).toContain('same 10 for everyone');
      click('button', 'Continue learning');
      expect(full.config.daily).toBeFalsy();
    });

    it('leaves the daily results plain once a player has studied a fair number of places', () => {
      repo.locations.slice(0, 20).forEach((l) => progress.gotIt(l.id, 'study')); // 20, or every place in a small bank
      playDaily(() => false);
      expect(panel.querySelector('.newcomer-note')).toBeNull();
    });

    it('resets progress only after confirming', () => {
      playDaily(() => false);
      full.showMenu(); // the Menu button above the panel (HomeButton)
      click('button.tile', 'Progress');
      expect(panel.textContent).not.toContain('Reset progress'); // moved off Progress, away from everyday buttons
      click('button', 'Reset places');
      full.resetPlacesView.confirm = () => false;
      click('button', 'Reset everything');
      expect(progress.summary(repo.locations.map((l) => l.id)).seen).toBe(10);
      full.resetPlacesView.confirm = () => true;
      click('button', 'Reset everything');
      expect(progress.summary(repo.locations.map((l) => l.id)).seen).toBe(0);
      expect(panel.querySelector('[role=status]').textContent).toBe('All progress reset. Every place is back to New.');
    });
    it('sends chosen old-rule mastered places back to a chosen level after confirming', () => {
      const [a, b] = repo.locations;
      progress.items[a.id] = { seen: 4, right: 4, k: migrateBox({ box: 4, due: 0 }) };
      progress.items[b.id] = { seen: 4, right: 4, k: migrateBox({ box: 4, due: 0 }) };
      click('button.tile', 'Progress');
      click('button', 'Reset places');
      expect(panel.querySelector('h2').textContent).toBe('Reset places');
      expect(panel.querySelectorAll('.reset-list li')).toHaveLength(2);
      expect(panel.querySelector('.reset-list').textContent).toContain('Old rules');
      const apply = [...panel.querySelectorAll('.actions button')].find((x) => x.textContent.startsWith('Reset'));
      expect(apply.disabled).toBe(true);
      click('button', 'Select old-rule places (2)');
      panel.querySelector(`.reset-list input[value="${b.id}"]`).click(); // untick one
      panel.querySelector('select[name=reset-level]').value = 'name-it';
      full.resetPlacesView.confirm = () => false;
      click('button', 'Reset 1 place');
      expect(isMastered(progress.get(a.id))).toBe(true);
      full.resetPlacesView.confirm = () => true;
      click('button', 'Reset 1 place');
      expect(isMastered(progress.get(a.id))).toBe(false);
      expect(stageOf(progress.get(a.id))).toBe('multiple-choice');
      expect(isMastered(progress.get(b.id))).toBe(true);
      expect(panel.querySelector('[role=status]').textContent).toContain('1 place sent back to Name it');
      click('button', 'Back');
      expect(panel.querySelector('h2').textContent).toBe('Your progress');
    });
  });

  describe('blitz, transit, cards and badges', () => {
    let full, progress, blitz, routeStore, points;
    const route = { id: 'luzon-run', name: 'Luzon run', from: 'hainan', to: 'Philippine Sea',
      steps: [{ id: 'south-china-sea' }, { id: 'luzon-strait' }, { id: 'philippine-sea' }] };

    beforeEach(() => {
      progress = new ProgressStore(localStorage);
      blitz = new BlitzStore(localStorage);
      routeStore = new RouteStore(localStorage);
      points = new PointsStore(localStorage);
      full = new App({
        panel, repo, mapView, scores: new ScoreStore(localStorage), progress, blitz, routeStore, routes: [route],
        badges: new BadgeStore(localStorage), points, generator: new QuestionGenerator(seededRng(3)),
      });
      full.showMenu();
    });

    it('runs a 60-second blitz that moves on by itself and keeps a best', () => {
      click('button.preset.challenge', '60-second blitzName as many as you can');
      expect(panel.textContent).not.toContain('I give up');
      for (let i = 0; i < 3; i++) {
        const target = full.round.session.current.target.id;
        panel.querySelector(`.choices button[data-id="${target}"]`).click();
        vi.advanceTimersByTime(700);
      }
      expect(full.round.session.index).toBe(3);
      vi.advanceTimersByTime(60_000);
      expect(panel.querySelector('h2').textContent).toBe('3 right in 60 seconds');
      expect(blitz.best).toBe(3);
      full.showMenu(); // the Menu button above the panel (HomeButton)
      expect(panel.textContent).toContain('Best: 3 right');
    });

    it('plays a transit route in order and records a clean run', () => {
      click('button.preset.challenge', 'Transit challengeChokepoints in order on real routes');
      click('button.preset.route');
      expect(panel.querySelector('.prompt').textContent).toBe('Luzon run · step 1 of 3: tap the next waters or chokepoint leaving Hainan');
      for (const id of ['south-china-sea', 'luzon-strait', 'philippine-sea']) {
        mapView.onSelect(id, [id]);
        click('button', full.round.isLast() ? 'See results' : 'Next');
      }
      expect(panel.querySelector('h2').textContent).toBe('Luzon run: clean transit!');
      expect(routeStore.clearedCount([route])).toBe(1);
      expect(panel.querySelector('.celebrate').textContent).toContain('New medal: Navigator (Gold)');
      // No test-out: these places haven't been through Study, Cards and Name it yet.
      // One line instead of the same words for every topic.
      expect(panel.querySelector('.steps-headline').textContent).toBe("This round was practice. These places count in Find it once they're done in Name it. Continue learning takes them there step by step.");
      expect(panel.querySelector('.step-topics')).toBeNull();
      click('button', 'Other routes');
      expect(panel.querySelector('.preset.route').textContent).toContain('✓ Best 3/3');
    });

    it('deals flashcards: flip, Got it! or Again, and Again cards come back once', () => {
      repo.locations.forEach((l) => progress.gotIt(l.id, 'study'));
      full.start({ categories: ['strait'], mode: 'cards', count: 2, timerMin: 0, maxDifficulty: 3, region: 'both' });
      expect(panel.textContent).toContain('What is the highlighted place?');
      const first = full.cardsMode.current;
      click('button', 'Flip');
      expect(panel.querySelector('.card.back h2').textContent).toBe(first.name);
      // Regression: the grade buttons sat below the open facts, a screen down on a phone.
      const back = panel.querySelector('.card.back');
      const grade = back.querySelector('.actions.grade');
      expect(grade.textContent).toContain('Got it!');
      expect([...back.children].indexOf(grade)).toBe(2); // name, prompt, then the buttons, before any facts
      expect(back.querySelector('details[open]')).toBeNull();
      expect(panel.querySelector('.path-pips .pp-seg.current .pp-label').textContent).toBe('Cards');
      click('button', '↺ Again');
      click('button', 'Flip');
      click('button', '✓ Got it!');
      expect(full.cardsMode.current.id).toBe(first.id); // the missed card comes back at the end
      expect(progress.get(first.id).k.cards[0]).toBe(0);
      click('button', 'Flip');
      click('button', '✓ Got it!');
      expect(panel.querySelector('h2').textContent).toBe('Got 1 of 2');
      expect(progress.get(first.id).k.cards[0]).toBe(1); // Got it! clears Cards and opens Name it
      expect(panel.querySelector('.steps-headline').textContent).toBe('Cards 2 up a step');
    });

    it('adds practice round points to lifetime points, but not blitz answers', () => {
      expect(points.total).toBe(0); // a new player starts at 0
      full.start({ categories: ['strait'], mode: 'mc', count: 2, timerMin: 0, maxDifficulty: 5, region: 'both' });
      while (full.round && !full.round.finished) {
        const target = full.round.session.current.target.id;
        panel.querySelector(`.choices button[data-id="${target}"]`).click();
        click('button', full.round.isLast() ? 'See results' : 'Next');
      }
      const earned = full.round.session.score;
      expect(earned).toBeGreaterThan(0);
      expect(points.total).toBe(earned);
      full.showMenu(); // the Menu button above the panel (HomeButton)
      click('button.preset.challenge', '60-second blitzName as many as you can');
      const target = full.round.session.current.target.id;
      panel.querySelector(`.choices button[data-id="${target}"]`).click();
      expect(points.total).toBe(earned);
    });

    it('seeds lifetime points from past right answers and awards the medal', () => {
      localStorage.clear();
      const past = new ProgressStore(localStorage);
      const many = repo.locations.find((l) => l.difficulty === 5) ?? repo.locations[0];
      for (let i = 0; i < 25; i++) past.record(many.id, { correct: true });
      const seeded = new PointsStore(localStorage);
      const app2 = new App({ panel, repo, mapView, scores: new ScoreStore(localStorage), progress: past, badges: new BadgeStore(localStorage), points: seeded });
      expect(seeded.total).toBe(25 * pointsFor(many.difficulty));
      app2.progressView.render();
      const card = [...panel.querySelectorAll('.medal-card')].find((c) => c.textContent.includes('Points on the board'));
      expect(card.classList.contains('earned')).toBe(seeded.total >= 1000);
      expect(panel.textContent).toContain('Lifetime points');
    });

    it('shows rank insignia and medals on the Progress screen', () => {
      click('button.tile', 'Progress');
      expect(panel.querySelector('.rank-card').textContent).toContain('Seaman Recruit');
      expect(panel.querySelector('.rank-card svg.insignia').getAttribute('aria-label')).toBe('Seaman Recruit: no insignia');
      expect(panel.querySelector('.medals').textContent).toContain('Bronze: Master 1 of 3 straits (0 so far)');
      expect(panel.querySelectorAll('.medal-card.earned')).toHaveLength(0);
    });

    it('reports path steps by mode and topic after a round, including answers that were not due', () => {
      repo.locations.forEach((l) => { progress.gotIt(l.id, 'study'); progress.gotIt(l.id, 'cards'); });
      full.start({ categories: ['strait'], mode: 'multiple-choice', count: 3, timerMin: 0, maxDifficulty: 5, region: 'both' });
      const answerAll = () => {
        while (full.round && !full.round.finished) {
          const target = full.round.session.current.target.id;
          panel.querySelector(`.choices button[data-id="${target}"]`).click();
          click('button', full.round.isLast() ? 'See results' : 'Next');
        }
      };
      answerAll();
      expect(panel.querySelector('.steps-headline').textContent).toBe('Name it 3 up a step');
      expect(panel.querySelector('.step-topics').textContent).toBe('Straits: 3 up a step · now 0 of 3 mastered');
      expect(panel.querySelector('.step-topics').closest('details').open).toBe(false); // folded: the headline is enough at a glance
      click('button', 'New round');
      answerAll();
      expect(panel.querySelector('.steps-headline').textContent).toBe('Name it 3 right but not due yet');
      expect(panel.querySelector('.step-places').textContent).toContain('Name it: step 1 of 3 (not due yet, so no step)');
    });

    it('masters a place on its last Find it step once Type it is done, and sends it back a mode after two misses', () => {
      const straits = repo.locations.filter((l) => l.category === 'strait');
      const at = (find) => ({ seen: 9, right: 9, k: { study: [1, 0, 0], cards: [1, 0, 0], 'multiple-choice': [3, 0, 0], 'map-click': [find, 0, 0], 'type-name': [5, 0, 0] } });
      for (const l of straits) progress.items[l.id] = at(4);
      full.start({ categories: ['strait'], mode: 'map-click', count: straits.length, timerMin: 0, maxDifficulty: 5, region: 'both' });
      while (full.round && !full.round.finished) {
        const id = full.round.session.current.target.id;
        mapView.onSelect(id, [id]);
        if (full.round.isLast()) expect(panel.querySelector('.step-note').textContent).toMatch(/^Mastered!/);
        click('button', full.round.isLast() ? 'See results' : 'Next');
      }
      expect(progress.summary(straits.map((l) => l.id)).mastered).toBe(straits.length);
      expect(panel.querySelector('.steps-headline').textContent).toBe(`Find it ${straits.length} mastered`);
      expect(panel.querySelector('h2 + p').textContent).toContain('Find it ×1.5 points');

      const one = straits[0];
      progress.items[one.id] = at(3);
      full.practice([one, one]);
      full.round.giveUp();
      expect(panel.querySelector('.step-note').textContent).toMatch(/^↓ Back one step in Find it · again in 24 h/);
      click('button', 'Next');
      full.round.giveUp();
      expect(panel.querySelector('.step-note').textContent).toBe('↓ Missed twice in a row: back one step in Find it and in Name it' + panel.querySelector('.step-note .path-pips').textContent);
      expect(progress.get(one.id).k['multiple-choice'][0]).toBe(2);
    });

    it('ranks by the weighted mastery score, shows progress to the next rank, and tells a lost rank', () => {
      // The fixture's places are all Level 2, so Level 1 counts as done (nothing to master) and the gate is Level 2.
      // Study, Cards, Name it and 3 steps each of Find it and Type it = 23 of 83 points (27.71%), enough for LTJG,
      // but nothing is mastered, so the Level 2 gate holds it at Master Chief.
      const named = (n, later = 0) => ({ seen: 3, right: 3, k: { study: [1, 0, 0], cards: [1, 0, 0], 'multiple-choice': [n, 0, 0], 'map-click': [later, 0, 0], 'type-name': [later, 0, 0] } });
      repo.locations.forEach((l) => { progress.items[l.id] = named(3, 3); });
      click('button.tile', 'Progress');
      const card = panel.querySelector('.rank-card');
      expect(card.textContent).toContain('MCPO · Master Chief Petty Officer');
      expect(card.textContent).toContain(`Mastery score 27.71% · Master all Level 2 places for Ensign (0 of ${repo.locations.length})`);
      expect(card.querySelector('[role="progressbar"]').getAttribute('aria-valuenow')).toBe('0');
      click('button.rank-card');
      expect(panel.querySelector('.rank-row.current').textContent).toContain('MCPO');
      expect(panel.querySelector('.rank-ladder').textContent).toContain('8% + Level 1');
      expect(panel.querySelector('.rank-ladder').textContent).toContain('20% + Levels 1-2');
      expect(panel.querySelector('.rank-ladder').textContent).toContain('All mastered');
      click('button', 'Back');

      // Drop to Name it step 1 everywhere (3 of 83 = 3.61%: PO2), then finish a round: the results say so.
      repo.locations.forEach((l) => { progress.items[l.id] = named(1); });
      const one = repo.locations[0];
      full.practice([one]);
      full.round.giveUp();
      click('button', 'See results');
      expect(panel.querySelector('.celebrate .rank-down').textContent).toContain('Now Petty Officer 2nd Class');
    });

    it('opens the rank ladder and mastery rules from Progress and from Settings & help', () => {
      click('button.tile', 'Progress');
      click('button.rank-card');
      expect(panel.querySelector('h2').textContent).toBe('Ranks & mastery');
      expect(panel.querySelector('.rules').textContent).toContain('Mastered = the 21-day step cleared in both Find it and Type it');
      expect(panel.querySelectorAll('.rank-row')).toHaveLength(20);
      expect(panel.querySelector('.rank-row.current').textContent).toContain('SR Seaman Recruit');
      expect(panel.querySelector('.rank-ladder').textContent).toContain('FADM Fleet Admiral');
      click('button', 'Back');
      expect(panel.querySelector('h2').textContent).toBe('Your progress');
      full.showMenu(); // the Menu button above the panel (HomeButton)
      click('button.tile', 'Settings & help');
      click('button.link-row', 'Ranks & masteryWhat mastered means, every rank›');
      expect(panel.querySelector('h2').textContent).toBe('Ranks & mastery');
      click('button', 'Back');
      expect(panel.querySelector('h2').textContent).toBe('Settings & help');
    });

    it('explains the learning path on one screen from Settings & help, the menu and Progress', () => {
      click('button.tile', 'Settings & help');
      click('button.link-row', 'Learning pathStudy → Cards → Name it → Find it + Type it›');
      expect(panel.querySelector('h2').textContent).toBe('How the learning path works');
      expect([...panel.querySelectorAll('.path-node strong')].map((n) => n.textContent)).toEqual(['Study', 'Cards', 'Name it', 'Find it', 'Type it', '✓ Mastered']);
      expect(panel.querySelector('.path-pips').getAttribute('aria-label')).toBe('Study done, Cards done, Name it 3 of 3, Find it 2 of 5, Type it 1 of 5');
      click('button', 'Back');
      expect(panel.querySelector('h2').textContent).toBe('Settings & help');
      full.showMenu();
      click('button.link-button', 'How the learning path works ›');
      expect(panel.querySelector('h2').textContent).toBe('How the learning path works');
      full.progressView.render();
      expect(panel.querySelector('.path-legend').textContent).toContain(`New ${repo.locations.length}`);
    });
  });

  it('shows a memory tip with the answer when the place has one', () => {
    const geo = fixture();
    geo.features.find((f) => f.properties.id === 'tsushima-strait').properties.mnemonic = 'TsuSHIMA: the island in the Korea Strait.';
    const repo2 = LocationRepository.fromGeoJSON(geo, read('basemap.geojson'));
    const app2 = new App({ panel, repo: repo2, mapView, scores: new ScoreStore(localStorage) });
    app2.practice([repo2.get('tsushima-strait')]);
    app2.round.giveUp();
    expect(panel.querySelector('.answer-info .tip-line').textContent).toBe('Memory tip: TsuSHIMA: the island in the Korea Strait.');
  });

  it('shows the tips on first launch only', () => {
    const settings = new Settings(localStorage, null);
    const first = new App({ panel, repo, mapView, scores: new ScoreStore(localStorage), settings });
    first.showStart();
    expect(panel.textContent).toContain('Welcome');
    click('button', 'Skip');
    expect(panel.querySelector('.app-title').textContent).toBe('Western Pacific Geography');
    new App({ panel, repo, mapView, scores: new ScoreStore(localStorage), settings }).showStart();
    expect(panel.textContent).not.toContain('Welcome');
  });

  it('plays a perfect multiple-choice round and saves the best score', () => {
    startWith({ mode: 'multiple-choice', categories: ['base_cn', 'base_ru'] });
    const n = app.round.session.questions.length;
    const total = app.round.session.maxScore;
    for (let i = 0; i < n; i++) {
      const target = app.round.session.current.target;
      click('button.choice', target.name);
      expect(panel.querySelector('.feedback').textContent).toBe(`Correct: ${target.name} · +${pointsFor(target.difficulty)} pts`);
      click('button.primary');
    }
    expect(panel.querySelector('h2').textContent).toBe(`${total} / ${total} pts`);
    expect(panel.querySelector('.scorecard .ring').textContent).toBe('100%'); // the score ring
    expect(panel.querySelector('.ring').style.getPropertyValue('--p')).toBe('100');
    expect(panel.textContent).toContain(`${n} of ${n} right`);
    expect(panel.textContent).toContain('New best on this device.');
    expect(new ScoreStore(localStorage).best('multiple-choice', ['base_cn', 'base_ru', 'level<=3'])).toMatchObject({ score: total, total });
  });

  it('does not cheer a "new best" for a round with no points', () => {
    startWith({ mode: 'multiple-choice', categories: ['base_cn', 'base_ru'] });
    while (!app.round.finished) {
      click('button', 'Give up');
      click('button.primary');
    }
    expect(panel.querySelector('h2').textContent).toMatch(/^0 \//);
    expect(panel.textContent).not.toContain('New best');
  });

  it('offers a retry of only the missed items after a map-click round', () => {
    startWith({ mode: 'map-click', categories: ['strait'] });
    const firstTarget = app.round.session.current.target.id;
    const wrong = repo.inCategories(['strait']).find((l) => l.id !== firstTarget).id;
    mapView.onSelect(wrong);
    expect(mapView.states.get(wrong)).toBe('wrong');
    click('button.primary'); // Next
    click('button.primary'); // Skip
    click('button.primary'); // Skip -> results
    expect(panel.querySelectorAll('.missed li')).toHaveLength(3);

    click('button', 'Retry missed');
    expect(app.round.session.questions).toHaveLength(3);
  });

  it('never saves a retry of missed places as the best score', () => {
    // Regression: one retried place, right, beat a full round's 89%.
    startWith({ mode: 'map-click', categories: ['strait'] });
    const questions = app.round.session.questions.length;
    app.round.giveUp();
    click('button.primary');
    while (!app.round.finished) { mapView.onSelect(app.round.session.current.target.id); click('button.primary'); }
    const best = () => app.scores.best('map-click', scoreKey(app.config));
    const full = best();
    expect(full.score).toBeLessThan(full.total);
    click('button', 'Retry missed');
    expect(app.round.session.questions).toHaveLength(1);
    mapView.onSelect(app.round.session.current.target.id);
    click('button.primary');
    expect(best()).toEqual(full);
    expect(panel.textContent).not.toMatch(/New best/);
    app.results.handlers.onAgain(); // back to the full round, which counts again
    expect(app.round.session.questions).toHaveLength(questions);
    expect(app.config.partial).toBeUndefined();
  });

  it('stops a blitz when you leave, so its next question cannot appear over the menu', () => {
    vi.useFakeTimers();
    try {
      app.blitz = new BlitzStore(localStorage);
      new BlitzMode(app, app.blitz).start();
      app.round.choose(app.round.session.current.target.id);
      app.showMenu();
      vi.advanceTimersByTime(5000);
      expect(panel.querySelector('.app-title')).toBeTruthy();
      expect(panel.querySelector('.choices')).toBeNull();
    } finally { vi.useRealTimers(); }
  });

  it('counts a Smart review for the best score only when it is as long as asked for', () => {
    expect(countsForBest({ dueOnly: true, count: 10 }, 1)).toBe(false);
    expect(countsForBest({ dueOnly: true, count: 10 }, 10)).toBe(true);
    expect(countsForBest({ count: 0 }, 3)).toBe(true);
    expect(countsForBest({ count: 0, partial: true }, 3)).toBe(false);
    expect(countsForBest({ count: 10, region: 'view' }, 10)).toBe(false); // every area shared one best
  });

  it('opens the missed places in Study from the results', () => {
    startWith({ mode: 'map-click', categories: ['strait'] });
    const firstTarget = app.round.session.current.target.id;
    const wrong = repo.inCategories(['strait']).find((l) => l.id !== firstTarget).id;
    mapView.onSelect(wrong);
    click('button.primary'); // Next
    click('button.primary'); // Skip
    click('button.primary'); // Skip -> results
    const missed = app.lastMissed.map((l) => l.id);
    expect(missed).toHaveLength(3);
    click('button', 'Study them on the map');
    expect(app.config.mode).toBe('study');
    expect(app.studyList.map((l) => l.id).sort()).toEqual([...missed].sort());
  });

  // Stephen: in Name it, the two answers a hint removes were hard to tell apart.
  it('marks choices ruled out by a hint so they stand out', () => {
    startWith({ mode: 'multiple-choice', categories: ['strait', 'sea'] });
    click('button', 'Hint');
    const out = [...panel.querySelectorAll('.choices button.eliminated')];
    expect(out).toHaveLength(2);
    expect(out.every((b) => b.disabled && b.getAttribute('aria-label').endsWith('(ruled out)'))).toBe(true);
    expect(out.map((b) => b.dataset.id)).not.toContain(app.round.session.current.target.id);
  });

  it('names the round and the mode on the status line', () => {
    click('button.preset', 'Quick 10A mix of everything');
    expect(panel.querySelector('.status').textContent).toBe('Quick 10 · Find it · 1/10 · 0 pts');
    app.showMenu();
    startWith({ mode: 'type-name', categories: ['strait'] });
    expect(panel.querySelector('.status').textContent).toMatch(/^Custom round · Type it · 1\/\d+ · 0 pts$/);
  });

  it('answers from the keyboard: 1-4 pick, H hints, Enter goes on only once answered', () => {
    startWith({ mode: 'multiple-choice', categories: ['base_cn', 'base_ru'] });
    const press = (key, target = document.body) => target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    press('Enter');
    expect(app.round.session.index).toBe(0); // Enter never skips an unanswered question
    press('h');
    expect(panel.querySelectorAll('button.choice:disabled')).toHaveLength(2); // the hint ruled two out
    const open = [...panel.querySelectorAll('button.choice')].findIndex((b) => !b.disabled);
    press(String(open + 1));
    expect(app.round.session.hasAnsweredCurrent).toBe(true);
    press('Enter');
    expect(app.round.session.index).toBe(1);
  });

  it('ignores round shortcuts while typing an answer', () => {
    startWith({ mode: 'type-name', categories: ['strait'] });
    const input = panel.querySelector('.type-answer input');
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'h', bubbles: true }));
    expect(panel.querySelector('.feedback').className).not.toContain('hint');
  });

  it('offers Hint and Give up in untimed rounds, with Skip only when a timer runs', () => {
    startWith({ mode: 'multiple-choice', categories: ['strait'] });
    const visible = () => [...panel.querySelectorAll('.actions button')].filter((b) => !b.hidden).map((b) => b.textContent);
    expect(visible()).toEqual(['Hint', 'Give up']); // no Quit: the Menu button above the panel ends a round
    click('button', 'Give up');
    expect(visible()).toEqual(['Next']);
    app.start({ ...app.config, timerMin: 2 });
    expect(visible()).toEqual(['Hint', 'Give up', 'Skip']);
  });

  it('lets a player ask for a hint and then give up', () => {
    startWith({ mode: 'multiple-choice', categories: ['base_cn', 'base_ru'] });
    click('button', 'Hint');
    expect(panel.querySelectorAll('button.choice:disabled')).toHaveLength(2);
    click('button', 'Give up');
    const target = app.round.session.current.target;
    expect(panel.querySelector('.feedback').textContent).toBe(`Answer: ${target.name}`);
    expect(panel.querySelector('button.choice.ok').dataset.id).toBe(target.id);
  });

  it('shows details for a tapped shape in study mode', () => {
    startWith({ mode: 'study', categories: ['base_cn', 'base_ru'] });
    mapView.onSelect('yulin-naval-base');
    expect(panel.querySelector('.info .place-name').textContent).toBe('Yulin Naval Base');
    expect(mapView.states.get('yulin-naval-base')).toBe('selected');
  });

  it('steps through study items with Next and Previous, zooming to each', () => {
    startWith({ mode: 'study', categories: ['base_cn', 'base_ru'] });
    const names = studyOrder(repo.inCategories(['base_cn', 'base_ru'])).map((l) => l.name);
    click('button', 'Next ▶');
    expect(panel.querySelector('.info .place-name').textContent).toBe(names[0]);
    expect(panel.querySelector('.position').textContent).toBe(`1 of ${names.length}`);
    click('button', 'Next ▶');
    expect(panel.querySelector('.info .place-name').textContent).toBe(names[1]);
    click('button', '◀ Prev');
    click('button', '◀ Prev'); // wraps to the last item
    expect(panel.querySelector('.info .place-name').textContent).toBe(names.at(-1));
    expect(mapView.calls.filter((c) => c[0] === 'focus')).toHaveLength(4);
  });

  it('continues Next from a tapped item', () => {
    startWith({ mode: 'study', categories: ['base_cn', 'base_ru'] });
    const names = studyOrder(repo.inCategories(['base_cn', 'base_ru'])).map((l) => l.name);
    mapView.onSelect('vladivostok');
    expect(panel.querySelector('.position').textContent).toBe(`${names.indexOf('Vladivostok') + 1} of ${names.length}`);
  });

  const typeAndCreate = (name) => {
    const input = panel.querySelector('.list-picker input[type=text]');
    input.value = name;
    click('.list-picker button', '+ New list');
  };

  it('saves places into named lists from Study mode and quizzes on one list', () => {
    startWith({ mode: 'study', categories: ['strait'] });
    mapView.onSelect('luzon-strait');
    click('button.star');
    typeAndCreate('Week 1');
    expect(panel.querySelector('button.star').textContent).toBe('★ In 1 list');
    mapView.onSelect('malacca-strait');
    click('button.star');
    typeAndCreate('Chokepoints');
    app.showMenu(); // the Menu button above the panel (HomeButton)

    expect(panel.textContent).toContain('★ Week 1 (1)');
    expect(panel.textContent).toContain('★ Chokepoints (1)');
    const week1 = lists.all().find((l) => l.name === 'Week 1');
    panel.querySelectorAll('input[name=category]').forEach((i) => { i.checked = i.value === `list:${week1.id}`; });
    pick('quick-mode', 'map-click');
    panel.querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }));

    expect(app.round.session.questions.map((q) => q.target.id)).toEqual(['luzon-strait']);
    // Every strait is still drawn, so the round is a real test.
    const drawn = mapView.calls.filter((c) => c[0] === 'showLocations').at(-1)[1];
    expect(drawn).toEqual(expect.arrayContaining(repo.inCategories(['strait']).map((l) => l.id)));
  });

  it('puts a place in several lists from the same picker', () => {
    lists.create('A');
    lists.create('B');
    startWith({ mode: 'study', categories: ['island'] });
    mapView.onSelect('guam');
    click('button.star');
    panel.querySelectorAll('.list-picker input[type=checkbox]').forEach((c) => { c.checked = true; c.dispatchEvent(new Event('change', { bubbles: true })); });
    expect(lists.listsWith('guam').map((l) => l.name)).toEqual(['A', 'B']);
    expect(panel.querySelector('button.star').textContent).toBe('★ In 2 lists');
  });

  it('saves all missed places to a list from the results screen', () => {
    startWith({ mode: 'map-click', categories: ['sea'] });
    while (app.round && !app.round.finished) click('button.primary');
    click('button', '☆ Save these to a list');
    typeAndCreate('Missed seas');
    expect(lists.all()[0].ids).toHaveLength(repo.inCategories(['sea']).length);
  });

  it('manages lists: rename and delete (with confirmation)', () => {
    lists.create('Old name');
    app.showMenu();
    click('button.tile', 'My lists');
    panel.querySelector('.list-row input').value = 'New name';
    click('.list-row button', 'Rename');
    expect(lists.all()[0].name).toBe('New name');
    globalThis.confirm = vi.fn(() => false);
    click('.list-row button', 'Delete');
    expect(lists.all()).toHaveLength(1);
    globalThis.confirm = vi.fn(() => true);
    click('.list-row button', 'Delete');
    expect(lists.all()).toHaveLength(0);
    expect(panel.textContent).toContain('No lists yet.');
  });

  it('offers the other shapes under a tap in study mode', () => {
    startWith({ mode: 'study', categories: ['island', 'base_cn'] });
    mapView.onSelect('yulin-naval-base', ['yulin-naval-base', 'hainan']);
    click('.also button', 'Hainan');
    expect(panel.querySelector('.info .place-name').textContent).toBe('Hainan');
    expect(mapView.states.get('hainan')).toBe('selected');
  });

  it('ends a timed round when time runs out', () => {
    panel.querySelector('select[name=timer]').value = '2';
    startWith({ mode: 'map-click', categories: ['sea'] });
    vi.advanceTimersByTime(2 * 60_000 + 500);
    expect(panel.textContent).toContain("Time's up.");
  });
});

describe('bundled data', () => {
  it('every place note is valid and matches a real place', () => {
    const warnings = [];
    const repo = LocationRepository.fromGeoJSON(read('locations.geojson'), read('basemap.geojson'), (w) => warnings.push(w), read('place-notes.json'));
    expect(warnings).toEqual([]);
    // Respellings mark the stressed syllable in capitals so they read the same for everyone.
    const unstressed = repo.locations.filter((l) => l.pronunciation && !/[A-Z]{2,}/.test(l.pronunciation)).map((l) => l.id);
    expect(unstressed).toEqual([]);
  });

  it('the fixture also loads cleanly', () => {
    const warnings = [];
    LocationRepository.fromGeoJSON(fixture(), read('basemap.geojson'), (w) => warnings.push(w));
    expect(warnings).toEqual([]);
  });

  // Regression (v1.49.0): Camp Melchor Dela Cruz sat about 14 km from the camp. Point places keep
  // their lat/lon fields and drawn point together, and the corrected camp stays at Gamu, Isabela.
  it('keeps point places where their lat/lon say', () => {
    const points = read('locations.geojson').features.filter((f) => f.geometry?.type === 'Point');
    const drift = points.filter((f) => {
      const [lon, lat] = f.geometry.coordinates;
      return Math.abs(lat - f.properties.lat) > 0.001 || Math.abs(lon - f.properties.lon) > 0.001;
    }).map((f) => f.properties.id);
    expect(drift).toEqual([]);
    const camp = points.find((f) => f.properties.id === 'camp-melchor-dela-cruz');
    expect(camp.geometry.coordinates).toEqual([121.865, 17.072]);
  });

  // Stephen 12-20: Ream is a Cambodian base, so it sits with Other bases, not Chinese bases.
  it('lists Ream Naval Base under other bases', () => {
    const ream = read('locations.geojson').features.find((f) => f.properties.id === 'ream-naval-base');
    expect(ream.properties.operator).toBe('other');
  });

  it('loads every feature without warnings', () => {
    const warnings = [];
    LocationRepository.fromGeoJSON(read('locations.geojson'), read('basemap.geojson'), (w) => warnings.push(w));
    expect(warnings).toEqual([]);
  });
});
