import { buildNameIndex } from '../quiz/answerMatch.js';
import { MenuView, STUDY } from './MenuView.js';
import { QuizView } from './QuizView.js';
import { ResultsView } from './ResultsView.js';
import { StudyView } from './StudyView.js';
import { ShareView } from './ShareView.js';
import { WhatsNewView } from './WhatsNewView.js';
import { QuestionGenerator } from '../quiz/QuestionGenerator.js';
import { QuizSession } from '../quiz/QuizSession.js';
import { RoundController } from '../quiz/RoundController.js';

import { CATEGORIES } from '../data/categories.js';
import { isListCategory, listIdOf } from '../storage/ListsStore.js';
import { ListsView } from './ListsView.js';
import { OnboardingView } from './OnboardingView.js';
import { LocationRepository } from '../data/LocationRepository.js';
import { smartPick } from '../quiz/smartPick.js';
import { reviewQueue, nextBatches, caughtUpPlan, continueMode } from '../quiz/reviewQueue.js';
import { CaughtUpView } from './CaughtUpView.js';
import { ProgressView } from './ProgressView.js';
import { MODES } from '../quiz/QuestionGenerator.js';
import { dailyPick, dailyModes, dailySeed, answerMarks, dailyShareText, formatScore, isLegacyResult } from '../quiz/daily.js';
import { seededRandom } from '../quiz/random.js';
import { el } from './dom.js';
import { LEVELS, MAX_LEVEL } from '../quiz/scoring.js';
import { dayKey, dayLabel, isoWeek, previousDay } from '../time/day.js';
import { locationsInView } from '../geo/inView.js';
import { BlitzMode } from '../modes/BlitzMode.js';
import { TransitMode } from '../modes/TransitMode.js';
import { CardsMode, CARDS } from '../modes/CardsMode.js';
import { RoutesView } from './RoutesView.js';
import { CardsView } from './CardsView.js';
import { buildStats, rankFor, RANKS } from '../quiz/achievements.js';
import { allMedalIds, describeMedal, medalRows, medalTierCounts, MEDAL_TIER_MAX } from '../quiz/medals.js';
import { estimateLifetimePoints } from '../quiz/lifetimePoints.js';
import { RanksView } from './RanksView.js';
import { ResetPlacesView } from './ResetPlacesView.js';
import { StepTracker } from '../quiz/stepReport.js';
import { LEARNING_PATH, cleared, pathStep } from '../quiz/learningPath.js';
import { stepBlock } from './pathPips.js';
import { PathHelpView } from './PathHelpView.js';
import { LeaderboardView, postForm, boardButton } from './LeaderboardView.js';
import { StandingsView } from './StandingsView.js';
import { StandingsSync } from '../leaderboard/StandingsSync.js';
import { SettingsView } from './SettingsView.js';
import { AreaPickView } from './AreaPickView.js';
import { StudyDoneView } from './StudyDoneView.js';
import { InstallTip } from './InstallTip.js';
import { BackupView } from './BackupView.js';
import { searchPlaces } from '../quiz/placeSearch.js';
import { hasQuizLink } from '../sessions/quizLink.js';
import { SessionMode } from '../modes/SessionMode.js';

const TICK_MS = 250;
const DAILY_SIZE = 10;
const STANDING_TTL_MS = 60_000;
const START_HERE_COUNT = 5;
/** Below this many places studied, a low daily score gets a word of context (newcomerDailyNote). */
export const NEWCOMER_STUDIED = 20;
/** Every category, all levels, whole area, find on map. */
const WHOLE_MAP = Object.freeze({ categories: CATEGORIES.map((c) => c.id), mode: MODES.MAP_CLICK, timerMin: 0, maxDifficulty: MAX_LEVEL, region: 'both' });
const CATEGORY_RANK = new Map(CATEGORIES.map((c, i) => [c.id, i]));

/** Best scores are kept per category set, level and area, so an easier round can't beat a harder one. */
export function scoreKey({ categories, maxDifficulty = MAX_LEVEL, region = 'both' }) {
  const extra = [maxDifficulty < MAX_LEVEL ? `level<=${maxDifficulty}` : null, region !== 'both' ? `area:${region}` : null];
  return [...categories, ...extra.filter(Boolean)];
}

/**
 * Whether a finished round can set a best score. Bests compare percentages, so a short round (a
 * retry of what was missed, or a Smart review with fewer places ready than asked for) would beat
 * a full one with a single right answer. A "This map view" round covers whatever was on screen,
 * so one area's best says nothing about another's.
 */
export function countsForBest(config, questions) {
  return !config.partial && config.region !== 'view' && !(config.dueOnly && questions < config.count);
}

/** [west, south, east, north] -> Leaflet-style [[south, west], [north, east]]. */
export function viewToLatLngBounds([w, s, e, n]) {
  return [[s, w], [n, e]];
}

/** Study walks through items by category (menu order), then by name. */
export function studyOrder(locations) {
  return [...locations].sort((a, b) =>
    (CATEGORY_RANK.get(a.category) - CATEGORY_RANK.get(b.category)) || a.name.localeCompare(b.name));
}

/**
 * What a round is called on its status line ("Daily · Name it · 1/10"), so a player can tell
 * the daily, Continue and Smart review apart mid-round.
 */
export function roundTitle(config) {
  if (!config) return null;
  if (config.daily) return 'Daily';
  if (config.session) return 'Group session';
  return config.preset ?? 'Custom round';
}

/** A daily round as DailyStore keeps it. */
function dailyResult(session) {
  return { score: session.score, total: session.maxScore, marks: answerMarks(session.answers) };
}

/** Top-level controller: switches screens and starts rounds. */
export class App {
  /**
   * @param {object} deps
   * @param {HTMLElement} deps.panel
   * @param {object} deps.repo
   * @param {object} deps.mapView
   * @param {object} deps.scores
   * @param {QuestionGenerator} [deps.generator]
   * @param {{label: string, changelog: object[]}} [deps.release] version text and notes
   * @param {string} [deps.shareUrl]
   * @param {import('../storage/ListsStore.js').ListsStore} [deps.lists]
   */
  constructor({ panel, repo, mapView, scores, lists = null, settings = null, progress = null, daily = null, effects = null, badges = null, points = null, blitz = null, routes = [], routeStore = null, installer = null, backup = null, reloadRestored = () => {}, leaderboard = null, standings = null, sessions = null, sessionStore = null, quizzes = null, today = () => dayKey(), generator = new QuestionGenerator(), release = { label: '', changelog: [] }, shareUrl = location.href, notify = () => {} }) {
    Object.assign(this, { panel, repo, mapView, scores, lists, settings, progress, daily, effects, badges, points, blitz, routes, routeStore, installer, leaderboard, standings, sessions, sessionStore, quizzes, today, generator, release, shareUrl });
    if (points && progress) points.seed(() => estimateLifetimePoints(repo.locations, progress));
    this.config = null;
    this.round = null;
    this.timerId = null;
    this.menu = new MenuView(panel, {
      heroStats: progress ? () => this.heroStats() : null,
      available: repo.availableCategories(),
      bestFor: (cfg) => (cfg.region === 'view' ? null : scores.best(cfg.mode, scoreKey(cfg))),
      onStart: (cfg) => this.start(cfg),
      lists,
      onManageLists: () => this.listsView.render(),
      onSettings: () => this.settingsView.render(),
      onStartHere: () => this.startHere(),
      onContinue: progress ? () => this.continueLearning() : null,
      onPathHelp: () => this.pathHelp.render(() => this.showMenu()),
      isNew: progress ? () => progress.summary(repo.locations.map((l) => l.id)).seen === 0 : null,
      levelCount: (level) => repo.locations.filter((l) => l.difficulty <= level).length,
      reviewStatus: progress ? (level, mode) => this.reviewStatus(level, mode) : null,
      settings,
      daily: daily ? () => ({ label: dayLabel(this.today()), result: daily.get(this.today()), answered: daily.attempt(this.today())?.answers.length ?? 0, count: DAILY_SIZE }) : null,
      onDaily: () => this.startDaily(),
      onProgress: progress ? () => this.progressView.render() : null,
      onBlitz: blitz ? () => this.blitzMode.start() : null,
      blitzBest: () => blitz?.best ?? 0,
      onTransit: routes.length && routeStore ? () => this.transitMode.showRoutes() : null,
      onLeaderboard: leaderboard && daily && settings ? () => this.leaderboardView.render() : null,
      standing: leaderboard && daily && settings ? () => this.weeklyStanding() : null,
      onJoinSession: sessions && sessionStore ? () => this.sessionMode.showJoin() : null,
      onRunSession: sessions && sessionStore ? () => this.sessionMode.showSetup() : null,
      openSession: sessions && sessionStore ? () => this.sessionMode.openSession() : null,
      onOpenSession: (code) => this.sessionMode.showJoin(code),
      onWhatsNew: () => this.showWhatsNew(this.release.changelog, 'Release notes'),
      versionText: release.label,
    });
    this.progressView = progress ? new ProgressView(panel, {
      repo, progress, onPractice: (locs) => this.practice(locs),
      achievements: badges ? () => this.achievements() : null,
      news: () => this.checkAchievements(),
      onRanks: badges ? () => this.ranksView.render(() => this.progressView.render()) : null,
      onPathHelp: () => this.pathHelp.render(() => this.progressView.render()),
      onResetPlaces: () => this.resetPlacesView.render(() => this.progressView.render()),
    }) : null;
    this.resetPlacesView = progress ? new ResetPlacesView(panel, {
      repo, progress,
      // Rank follows progress, so tell the standings straight away (best effort, retried after the next round).
      onReset: (moved) => {
        if (!moved) return;
        this.checkAchievements(); // a rank given up on purpose isn't news for the Progress screen
        this.standingsSync?.sync().catch(() => {});
      },
    }) : null;
    this.ranksView = progress && badges ? new RanksView(panel, {
      achievements: () => this.achievements(),
      onStandings: () => (this.leaderboardView?.standings ? () => this.leaderboardView.render('ranks') : null),
    }) : null;
    this.blitzMode = blitz ? new BlitzMode(this, blitz) : null;
    this.transitMode = routeStore ? new TransitMode(this, {
      routes, store: routeStore,
      view: new RoutesView(panel, { routes, store: routeStore, onPick: (r) => this.transitMode.start(r), onBack: () => this.showMenu() }),
    }) : null;
    this.standingsSync = standings && settings && progress && badges
      ? new StandingsSync({ client: standings, settings, snapshot: () => this.standingSnapshot() }) : null;
    this.leaderboardView = leaderboard && daily && settings ? new LeaderboardView(panel, {
      client: leaderboard, settings, pending: () => this.unpostedDaily(), onPost: (nick, entry) => this.postDaily(nick, entry), onBack: () => this.showMenu(),
      standings: this.standingsSync ? (root) => new StandingsView(root, { client: standings, sync: this.standingsSync, settings }) : null,
    }) : null;
    this.cardsMode = new CardsMode(this, new CardsView(panel, {
      onFlip: () => this.cardsMode.flip(), onGrade: (knew) => this.cardsMode.grade(knew), onQuit: () => this.showMenu(),
    }));
    this.onboarding = new OnboardingView(panel, {
      installer,
      onDone: () => { settings?.markOnboarded(); this.showMenu(); },
      onStartHere: () => { settings?.markOnboarded(); this.startHere(); },
    });
    this.listsView = lists ? new ListsView(panel, { lists, repo, onBack: () => this.showMenu() }) : null;
    this.sessionMode = sessions && sessionStore ? new SessionMode(this, { client: sessions, store: sessionStore, quizzes, shareUrl, notify }) : null;
    this.settingsView = new SettingsView(panel, {
      settings, onAdmin: this.sessionMode ? () => this.sessionMode.showAdmin() : null,
      // Admin shows only where the owner's key is saved; a new phone opens it once with ...#admin.
      adminVisible: () => !!sessionStore?.adminKey, versionText: release.label, onBack: () => this.showMenu(),
      onBackup: backup ? () => this.backupView.render() : null,
      onHowTo: () => this.onboarding.render(), onShare: () => this.share.render(),
      onWhatsNew: () => this.showWhatsNew(this.release.changelog, 'Release notes'),
      onRanks: progress && badges ? () => this.ranksView.render(() => this.settingsView.render()) : null,
      onPathHelp: () => this.pathHelp.render(() => this.settingsView.render()),
    });
    this.backupView = backup ? new BackupView(panel, { backup, onBack: () => this.settingsView.render(), onRestored: reloadRestored }) : null;
    this.pathHelp = new PathHelpView(panel);
    this.areaPick = new AreaPickView(panel, { onStart: () => {} });
    this.studyDone = new StudyDoneView(panel, { onCards: () => this.cardsNext() });
    this.installTip = new InstallTip({ settings, installer });
    this.share = new ShareView(panel, { url: shareUrl, onBack: () => this.showMenu() });
    this.whatsNew = new WhatsNewView(panel, { onBack: () => this.showMenu() });
    this.caughtUp = new CaughtUpView(panel, { onLevel: (level) => this.moveUpTo(level), onMode: (mode) => this.switchModeTo(mode), onBack: () => this.showMenu() });
    this.quizView = new QuizView(panel, {
      lists,
      onChoose: (id) => this.round?.choose(id),
      onNext: () => this.round?.next(),
      onQuit: () => this.showMenu(),
      onHint: () => this.round?.hint(),
      onGiveUp: () => this.round?.giveUp(),
      onType: (text) => this.round?.typeAnswer(text),
      stepBlock: (id) => (this.lastStep?.id === id ? stepBlock(this.lastStep) : null),
    });
    this.results = new ResultsView(panel, {
      onRetryMissed: () => this.retryMissed(),
      lists,
      missedIds: () => this.lastMissed.map((l) => l.id),
      onStudyMissed: () => this.studyPlaces(this.lastMissed),
      onAgain: () => (this.again ? this.again() : this.start(this.config)),
      onMenu: () => this.showMenu(),
    });
    this.study = new StudyView(panel, {
      lists,
      onBack: () => this.showMenu(),
      onPrev: () => this.studyStep(-1),
      onNext: () => this.studyStep(1),
      onSearch: (text) => searchPlaces(this.repo.locations, text),
      onFind: (id) => this.studyFind(id),
      onGotIt: progress ? (id) => this.studyGotIt(id) : null,
      pathOf: progress ? (id) => ({ p: progress.get(id), now: progress.now() }) : null,
    });
    this.steps = new StepTracker();
    this.studyList = [];
    this.studyIndex = -1;
    // On a computer: arrow keys step through Study; in a round, 1-4 pick, H hints, Enter goes on.
    globalThis.addEventListener?.('keydown', (e) => {
      if (e.target?.closest?.('input, select, textarea') || e.ctrlKey || e.metaKey || e.altKey) return;
      if (this.round && !this.round.finished && this.quizView.handleKey(e.key, e.target)) { e.preventDefault(); return; }
      if (!this.studyList.length) return;
      if (e.key === 'ArrowRight') this.studyStep(1);
      if (e.key === 'ArrowLeft') this.studyStep(-1);
    });
  }

  showMenu() {
    this.refreshStores();
    this.resetMap();
    this.renderMenu();
  }

  /** Picks up what another open tab has saved. Stores also check this before every change. */
  refreshStores() {
    for (const store of [this.progress, this.daily, this.badges, this.points, this.blitz, this.routeStore, this.lists, this.sessionStore, this.quizzes]) store?.refresh?.();
  }

  /**
   * The app came back to the front, maybe days later: the menu's daily, places ready and open
   * session may be out of date, so draw it again. A form someone is filling in is left alone
   * unless the day has changed.
   */
  onReturn() {
    if (!this.menu.showing || (this.menu.busy && this.menuDay === this.today())) return;
    this.refreshStores();
    this.renderMenu();
  }

  /** Sends anything that couldn't go out earlier: session results, standings updates or a request to leave them. */
  sendWaiting() {
    this.sessionMode?.sendPending();
    this.standingsSync?.sync().catch(() => {});
  }

  renderMenu() {
    this.menuDay = this.today();
    this.menu.render(this.config ?? {});
  }

  /** Clears any round or study session and shows the whole area. */
  resetMap() {
    this.stopTimer();
    this.studyList = [];
    this.round?.stop(); // a blitz question already on its way mustn't appear over the next screen
    this.round = null;
    this.mapView.showLocations([]);
    this.mapView.showRegion();
  }

  /**
   * The first step for a new user: Study Smart review on 5 Basic places, the start of the
   * learning path (each needs "Got it!" before Cards and Name it open).
   */
  startHere() {
    // Basic, unless the data has too few Basic places for a round.
    const level = LEVELS.map((l) => l.level).find((lv) => this.repo.locations.filter((l) => l.difficulty <= lv).length >= START_HERE_COUNT) ?? MAX_LEVEL;
    this.start({ ...WHOLE_MAP, mode: STUDY, count: START_HERE_COUNT, maxDifficulty: level, smart: true, dueOnly: true, preset: 'Start here' });
  }

  /**
   * "Continue": Smart review in the earliest mode on the learning path with places ready at
   * the chosen level, so nobody has to pick a mode. With none ready, the caught-up screen.
   */
  continueLearning() {
    const level = this.menu.level;
    const mode = this.nextModeAt(level) ?? this.menu.quickMode;
    this.menu.setQuickMode(mode);
    this.start({ ...WHOLE_MAP, mode, count: 10, maxDifficulty: level, smart: true, dueOnly: true, preset: 'Continue' });
  }

  /**
   * Where to continue at this level: the earliest mode on the path with places already
   * started that are ready (reviews come before new places), else Study for new places. Null if nothing is ready.
   */
  nextModeAt(level) {
    return continueMode(LEARNING_PATH.map((m) => ({ id: m.id, ...this.reviewStatus(level, m.id) })))?.id ?? null;
  }

  /** Study mode on given places, e.g. what a group session missed most. */
  studyPlaces(locs) {
    this.config = { ...WHOLE_MAP, mode: STUDY, count: 0 };
    this.startStudy(locs);
  }

  /** Handles links like ...#join=ABCDE, #quiz=... (a shared quiz), #admin (app owner) and #restored after a restore; returns true when it opened something. */
  openLink(hash) {
    if (hash === '#restored' && this.backupView) {
      this.settings?.markOnboarded();
      this.backupView.render('Progress restored on this device.');
      return true;
    }
    if (hash === '#admin' && this.sessionMode) {
      this.resetMap();
      this.sessionMode.showAdmin();
      return true;
    }
    if (hasQuizLink(hash) && this.sessionMode) {
      this.resetMap();
      this.sessionMode.openQuizLink(hash);
      return true;
    }
    const code = /^#join=([A-Za-z2-9]{5})$/.exec(hash ?? '')?.[1];
    if (!code || !this.sessionMode) return false;
    this.resetMap(); // ends a round in progress, or its results would replace the join screen
    this.sessionMode.showJoin(code.toUpperCase());
    return true;
  }

  /** Every category, all levels, whole area, find on map. */
  wholeMap() {
    return { ...WHOLE_MAP };
  }

  showWhatsNew(entries, title) {
    this.stopTimer();
    this.whatsNew.render(entries, title);
  }

  start(cfg) {
    // "This map view": show the map to pick an area first; New round then drills the same area.
    if (cfg.region === 'view' && !cfg.view) return this.pickArea(cfg);
    this.config = cfg;
    this.again = null;
    let pool = this.poolFor(cfg.categories);
    if (!pool.length) {
      if (cfg.region === 'view' && this.areaPick.showing) return this.areaPick.showError('No places in this view. Zoom out a little, or go to the Menu and pick other topics.');
      return this.menu.showError(cfg.region === 'view'
        ? 'No places in that map area. Pick a bigger area or other topics.'
        : 'Nothing to show yet. Star some places first.');
    }
    // Smart review asks only about the places this mode serves now (due, or new where the
    // mode takes new places; quiz/learningPath.js); with none left, say what's next.
    if (cfg.dueOnly && this.progress) {
      pool = reviewQueue(pool, this.progress, cfg.mode).ready;
      if (!pool.length) return this.showCaughtUp(cfg);
    }
    // Smart review in Study mode walks through the places you need most.
    if (cfg.mode === STUDY) {
      const smart = !!(cfg.smart && this.progress);
      this.startStudy(smart ? smartPick(pool, this.progress, cfg.count || pool.length, Math.random, STUDY) : pool, { openFirst: smart });
    }
    else if (cfg.mode === CARDS) this.cardsMode.start(pool);
    else this.startRound(pool);
  }

  /** Shows the map so the user can zoom to the area a "This map view" round should drill. */
  pickArea(cfg) {
    this.stopTimer();
    this.areaPick.onStart = () => this.start({ ...cfg, view: this.mapView.viewBounds() });
    this.areaPick.render();
  }

  /** "All caught up": another mode or the next level with places ready, and when more come due. */
  showCaughtUp(cfg) {
    this.resetMap();
    const queueAt = (level, mode) => reviewQueue(this.poolFor(cfg.categories, { ...cfg, maxDifficulty: level }), this.progress, mode);
    this.caughtUp.render(caughtUpPlan(cfg.maxDifficulty, queueAt, cfg.mode));
  }

  /** Saves the mode for every quick round and starts Smart review in it. */
  switchModeTo(mode) {
    this.menu.setQuickMode(mode);
    this.start({ ...this.config, mode });
  }

  /** Saves the higher level for every quick round and starts Smart review there. */
  moveUpTo(level) {
    this.settings?.setLevel(level);
    this.menu.levelLocal = level;
    this.start({ ...this.config, maxDifficulty: level });
  }

  /**
   * Smart review counts at a level (whole area, every topic) for one mode: places ready
   * in that mode (`ready`, `fresh`), overall `seen` and `mastered`, and when more come due.
   */
  reviewStatus(level, mode = null) {
    const pool = LocationRepository.filter(this.repo.locations, { maxDifficulty: level });
    const q = reviewQueue(pool, this.progress, mode);
    const { seen, mastered } = this.progress.summary(pool.map((l) => l.id));
    return { seen, mastered, ready: q.ready.length, fresh: q.fresh, due: q.due, waiting: q.waiting.length, locked: q.locked, done: q.done, batches: nextBatches(q) };
  }

  /** Today's challenge: the same 10 places, in the same order and modes, on every device. */
  startDaily() {
    const day = this.today();
    // Only the first try counts, so it's saved as it goes and picked up where it was left.
    this.config = { ...WHOLE_MAP, count: DAILY_SIZE, daily: day, firstTry: !this.daily?.get(day) };
    this.again = () => this.startDaily();
    this.startRound(dailyPick(this.repo.locations, day, DAILY_SIZE));
  }

  /** The places just missed, asked again. "New round" afterwards goes back to the full round. */
  retryMissed() {
    const full = this.config;
    this.again ??= () => this.start(full);
    // After a group session it's plain practice: no session name or clock.
    this.config = { ...full, daily: null, ...(full.session ? { session: null, timerMin: 0 } : {}), preset: 'Retry missed', partial: true };
    this.startRound(this.lastMissed);
  }

  /** Saves the daily's first try after each answer or hint; the last answer settles the day's score. */
  saveDaily(session) {
    const { daily: day, firstTry } = this.config;
    if (!firstTry || !this.daily) return;
    if (session.answers.length < session.questions.length) this.daily.saveAttempt(day, session.snapshot());
    else this.config.firstTry = this.daily.record(day, dailyResult(session)); // false if another tab finished first
  }

  /** A map-click round on chosen places (e.g. "Missed most" on the Progress screen). */
  practice(locs) {
    this.config = { ...WHOLE_MAP, count: 0, preset: 'Missed most', partial: true };
    this.again = () => this.practice(locs);
    this.startRound(locs);
  }

  /** First launch shows the tips; afterwards the menu. */
  showStart() {
    if (this.settings && !this.settings.onboarded) this.onboarding.render();
    else this.showMenu();
  }

  /**
   * Locations for the chosen categories (narrowed by level and area) plus every place
   * in the chosen lists, without duplicates.
   */
  poolFor(categories, filters = this.config ?? {}) {
    const inView = filters.region === 'view' && filters.view;
    let picked = LocationRepository.filter(this.repo.inCategories(categories.filter((c) => !isListCategory(c))),
      inView ? { ...filters, region: 'both' } : filters);
    if (inView) picked = locationsInView(picked, filters.view);
    const ids = new Set(picked.map((l) => l.id));
    for (const cat of categories.filter(isListCategory)) {
      for (const id of this.lists?.idsIn(listIdOf(cat), this.repo) ?? []) {
        if (!ids.has(id)) { ids.add(id); picked.push(this.repo.get(id)); }
      }
    }
    return picked;
  }

  /**
   * Shapes drawn and used as wrong options: every place in the targets' categories,
   * so a short "My list" round is still a real test.
   */
  contextFor(targets) {
    const cats = new Set([...targets.map((t) => t.category), ...this.config.categories.filter((c) => !isListCategory(c))]);
    return this.repo.inCategories([...cats]);
  }

  /** `openFirst` (Smart review, Start here): open on the first place, with Got it! ready, instead of the overview. */
  startStudy(pool, { openFirst = false } = {}) {
    this.studyList = studyOrder(pool);
    this.studyIndex = -1;
    this.study.render({ search: this.config?.preset !== 'Start here' }); // no search box on the 5-place intro
    this.study.setPosition(-1, this.studyList.length);
    this.showStudyMap();
    if (openFirst && this.studyList.length) this.studyStep(1);
  }

  showStudyMap() {
    this.mapView.showLocations(this.studyList, {
      onSelect: (id, hits = [id]) => this.studySelect(id, hits),
    });
  }

  /**
   * Jumps to a searched place. Search covers the whole app, so a place outside
   * the chosen categories or level is added to this study set first.
   */
  studyFind(id) {
    if (!this.studyList.some((l) => l.id === id)) {
      this.studyList = studyOrder([...this.studyList, this.repo.get(id)]);
      this.showStudyMap();
    }
    this.studySelect(id, undefined, { zoom: true });
  }

  /** Shows one place; other shapes under the same tap are offered as "Also here". */
  studySelect(id, hits = [id], { zoom = false } = {}) {
    this.studyIndex = this.studyList.findIndex((l) => l.id === id);
    if (zoom) this.mapView.focus(id);
    this.mapView.setAllStates('idle');
    this.mapView.setState(id, 'selected');
    this.mapView.showLabel(id);
    this.study.show(this.repo.get(id), {
      studied: this.progress ? cleared(this.progress.get(id), STUDY) > 0 : null,
      alsoHere: hits.filter((h) => h !== id).map((h) => this.repo.get(h)),
      onPick: (other) => this.studySelect(other, hits),
    });
    this.study.setPosition(this.studyIndex, this.studyList.length);
  }

  /**
   * "Got it!" in Study: clears the place's Study step (opening it in Cards), then moves on
   * to the next place in a Smart review, or just updates the panel otherwise.
   */
  studyGotIt(id) {
    this.gotIt(id, STUDY);
    if (!this.config?.smart) return this.studySelect(id);
    // Smart review: on to the next place not yet studied; once all are, a finish with the next step.
    const studied = (l) => cleared(this.progress.get(l.id), STUDY) > 0;
    const n = this.studyList.length;
    const next = [...Array(n).keys()].map((k) => (this.studyIndex + 1 + k) % n).find((i) => !studied(this.studyList[i]));
    if (next == null) return this.finishStudy();
    return this.studySelect(this.studyList[next].id, undefined, { zoom: true });
  }

  /** Every place in this Smart Study round is studied: say so and offer Cards. */
  finishStudy() {
    const count = this.studyList.length;
    this.resetMap();
    this.studyDone.render({ count });
    this.installTip.offerIn(this.panel);
  }

  /** Cards on the places now ready there (the ones just studied, plus any others due). */
  cardsNext() {
    this.menu.setQuickMode(CARDS);
    this.start({ ...this.config, mode: CARDS, count: 10, smart: true, dueOnly: true, preset: 'Continue' });
  }

  /** Moves to the next or previous item in Study mode, wrapping around, and zooms to it. */
  studyStep(delta) {
    const n = this.studyList.length;
    if (!n) return;
    const next = this.studyIndex < 0 ? (delta > 0 ? 0 : n - 1) : (this.studyIndex + delta + n) % n;
    this.studySelect(this.studyList[next].id, undefined, { zoom: true });
  }

  /** @param {object[]} targets locations to ask about */
  startRound(targets) {
    const { mode, count, timerMin } = this.config;
    // Map-click shows every shape in the targets' categories, so a retry still has distractors.
    const pool = this.contextFor(targets);
    const n = count || targets.length;
    const picked = this.config.daily ? targets
      : this.config.smart && this.progress ? smartPick(targets, this.progress, n, Math.random, mode) : null;
    // The daily mixes Name it, Find it and Type it, with the same wrong options on every device.
    const daily = this.config.daily;
    const generator = daily ? new QuestionGenerator(seededRandom(dailySeed(daily))) : this.generator;
    const questions = generator.buildRound({ targets, pool, mode, count: n, picked, modes: daily ? dailyModes(n) : null });
    this.runRound({
      questions, mode, pool, timeLimitMs: timerMin ? timerMin * 60_000 : null, weighted: !this.config.daily,
      onFinish: (summary) => this.finishRound(summary),
      resume: daily && this.config.firstTry ? this.daily?.attempt(daily) : null,
      onChange: daily ? (session) => this.saveDaily(session) : undefined,
      regionBounds: this.config.view ? viewToLatLngBounds(this.config.view) : null,
    });
  }

  /** Starts tracking step changes for a new round. */
  resetSteps() { this.steps = new StepTracker(); }

  /**
   * Feeds the learning path and notes the place's step change for the results screen.
   * `lastStep` lets the answer screen show what the answer did (ui/pathPips.js).
   */
  recordAnswer(id, { correct, hinted = false, close = false, mode = null }) {
    if (!this.progress) return null;
    const before = cleared(this.progress.get(id), mode);
    const outcome = this.progress.record(id, { correct, hinted, close, mode });
    return this.noteStep(id, mode, outcome, before);
  }

  /** "Got it!" in Study or Cards: clears that mode's step if it's open. */
  gotIt(id, mode) {
    if (!this.progress) return null;
    const before = cleared(this.progress.get(id), mode);
    const outcome = this.progress.gotIt(id, mode);
    return this.noteStep(id, mode, outcome, before);
  }

  noteStep(id, mode, outcome, before) {
    const p = this.progress.get(id);
    if (pathStep(mode)) this.steps.note(id, mode, outcome, before, cleared(p, mode));
    this.lastStep = { id, mode, outcome, p, now: this.progress.now() };
    return outcome;
  }

  /**
   * Starts a round of ready-made questions; every answer feeds Smart review and sound.
   * `weighted`: points use the mode's weight (practice rounds). The daily and group sessions
   * pass false: everyone plays them the same way, so they score by level only.
   * `resume` (QuizSession.snapshot) carries on a round left part way; `onChange(session)` runs after each answer or hint.
   */
  runRound({ questions, mode, pool, timeLimitMs = null, onFinish, regionBounds = null, autoAdvanceMs = null, countOnly = false, weighted = true, title = roundTitle(this.config), showMode = true, resume = null, onChange = () => {} }) {
    this.studyList = [];
    this.resetSteps();
    const session = new QuizSession(questions, { timeLimitMs, pointsMode: weighted && !countOnly ? mode : null });
    if (resume) session.resume(resume);
    this.round?.stop();
    this.round = new RoundController({
      session, mode, pool, mapView: this.mapView, quizView: this.quizView,
      lookup: (id) => this.repo.get(id),
      onFinish: (summary) => { this.stopTimer(); onFinish(summary); },
      onAnswer: (r) => {
        // A close miss (map tap in partial-credit range, or a 60%+ alike spelling) holds the step.
        this.recordAnswer(r.correctId, { correct: r.correct, hinted: r.hinted, close: Boolean(r.close), mode: r.mode ?? mode });
        if (!countOnly) this.points?.add(r.points); // blitz and transit count answers, not points
        this.effects?.answer(r);
        onChange(session);
      },
      onHint: () => onChange(session),
      regionBounds, autoAdvanceMs, countOnly, title, showMode,
      names: (this.nameIndex ??= buildNameIndex(this.repo.locations)),
    });
    this.startTimer(); // first: a resumed round can already be over, which stops it
    this.round.start();
  }

  /** Results screen for any round, with any new badge or promotion. */
  showResults(summary) {
    this.lastMissed = summary.missed.map((id) => this.repo.get(id));
    const steps = this.progress && this.steps.size ? this.steps.report((id) => this.repo.get(id), this.progress, this.repo.locations) : null;
    this.results.render({ ...summary, missedNames: this.lastMissed.map((l) => l.name), celebrate: this.checkAchievements(), steps });
    this.installTip.offerIn(this.panel); // once, after the first finished round
    this.standingsSync?.sync().catch(() => {}); // best effort: retried after the next round
  }

  /** New medals and promotions since last time, for the results and Progress screens. */
  checkAchievements() {
    if (!this.badges || !this.progress) return null;
    const stats = this.stats();
    const { badges, rankUp, rankDown } = this.badges.update(stats);
    return { medals: badges.map(describeMedal).filter(Boolean), rankUp, rankDown, rank: rankUp || rankDown ? rankFor(stats) : null };
  }

  stats() {
    return buildStats({ locations: this.repo.locations, progress: this.progress, daily: this.daily, blitz: this.blitz, routes: this.routes, routeStore: this.routeStore, points: this.points });
  }

  /** Rank, streak and places seen for the menu's header card. Reads only: medals are recorded where they're announced. */
  heroStats() {
    const stats = this.stats();
    const rank = rankFor(stats);
    return { abbr: RANKS[rank.index].abbr, rank: rank.name, streak: stats.streak, seen: stats.seen, total: stats.total };
  }

  /** Rank and every medal (earned or not) for the Progress and Ranks screens. */
  achievements() {
    const stats = this.stats();
    this.badges.record(stats);
    return {
      rank: rankFor(stats), total: stats.total, mastered: stats.mastered, journey: stats.journey, journeyMax: stats.journeyMax,
      medals: medalRows(stats, (id) => this.badges.earnedAt(id)),
      medalCount: { earned: allMedalIds(stats).filter((id) => this.badges.earnedAt(id)).length, total: allMedalIds(stats).length },
    };
  }

  /** What the rank & medal standings get: mastered of total, and medals held by tier. */
  standingSnapshot() {
    const stats = this.stats();
    this.badges.record(stats);
    const held = allMedalIds(stats).filter((id) => this.badges.earnedAt(id));
    return { mastered: stats.mastered, journey: stats.journey, journeyMax: stats.journeyMax, levelGate: stats.levelGate, total: stats.total, rank: rankFor(stats).index, ...medalTierCounts(held, MEDAL_TIER_MAX) };
  }

  finishRound(summary) {
    this.stopTimer();
    if (this.config.daily) return this.finishDaily(summary);
    const isBest = countsForBest(this.config, summary.questions) && this.scores.record(this.config.mode, scoreKey(this.config), summary);
    this.showResults({ ...summary, isBest });
  }

  /** Saves the first try of the day and offers the score as share text. */
  finishDaily(summary) {
    const day = this.config.daily;
    const result = dailyResult(this.round.session);
    const first = this.config.firstTry; // saveDaily has recorded it
    const shown = first ? result : this.daily.get(day);
    this.showResults({
      ...summary, isBest: false, againText: 'Play again',
      share: {
        text: dailyShareText({ day, ...shown }, this.shareUrl),
        note: first ? null : `This was a replay. Your first try today (${formatScore(shown.score, shown.total)}) is the one that counts.`,
      },
      notice: this.newcomerDailyNote(summary),
      extra: this.leaderboardExtra(),
    });
  }

  /**
   * The daily is the same 10 for everyone, across all 5 levels, so a newcomer's first scores are
   * low. Below half marks and with few places studied, say so and point to Continue learning.
   */
  newcomerDailyNote({ score, total }) {
    if (!this.progress || !total || score / total >= 0.5) return null;
    const studied = this.repo.locations.filter((l) => cleared(this.progress.get(l.id), STUDY) > 0).length;
    if (studied >= Math.min(NEWCOMER_STUDIED, this.repo.locations.length)) return null;
    return el('div', { class: 'newcomer-note' },
      el('p', { text: "The daily mixes every level, from Basic to Expert, so low scores are normal at first. It's the same 10 for everyone, and it gets easier as you learn." }),
      el('button', { type: 'button', class: 'primary', text: 'Continue learning', onClick: () => this.continueLearning() }));
  }

  /** Under daily results: the post box while a score is unposted, then a link to the standings. */
  leaderboardExtra() {
    if (!this.leaderboardView) return null;
    const view = () => this.leaderboardView.render();
    const entry = this.unpostedDaily();
    return entry ? postForm(this.settings, entry, (nick) => this.postDaily(nick, entry), view) : boardButton(view);
  }

  /**
   * This week's rank for the menu, cached for a minute so going back and forth
   * doesn't call the server each time. Resolves null when the board can't be reached.
   */
  async weeklyStanding() {
    // Someone who posts gets told about a score that missed its day (no signal, or finished after midnight).
    if (this.settings.nickname && this.unpostedDaily()?.late) return { unposted: true };
    const fresh = this.standingCache && Date.now() - this.standingCache.at < STANDING_TTL_MS;
    if (!fresh) this.standingCache = { at: Date.now(), res: this.leaderboard.week() };
    const res = await this.standingCache.res;
    if (!res.ok) { this.standingCache = null; return null; }
    const mine = (this.settings.nickname ?? '').toLowerCase();
    const index = mine ? res.rows.findIndex((r) => r.nickname.toLowerCase() === mine) : -1;
    return { rank: index >= 0 ? index + 1 : null, players: res.rows.length };
  }

  /**
   * A first-try daily result that hasn't gone to the leaderboard yet: today's, else yesterday's
   * (`late`), e.g. played with no signal or finished after midnight. `lastWeek`: it belongs on the
   * board that ended on Sunday.
   */
  unpostedDaily() {
    const today = this.today();
    for (const day of [today, previousDay(today)]) {
      const result = this.daily?.get(day);
      // A result saved before points can't go on the points board.
      if (result && !result.posted && !isLegacyResult(result)) {
        return { day, ...result, late: day !== today, lastWeek: isoWeek(day) !== isoWeek(today) };
      }
    }
    return null;
  }

  /** Sends a first-try score to the unit leaderboard under a nickname. */
  async postDaily(nickname, entry = this.unpostedDaily()) {
    if (!entry) return { ok: false, error: 'already-posted' };
    this.settings.setNickname(nickname);
    const { day, score, total, marks } = entry;
    const res = await this.leaderboard.post({ day, score, total, marks, nickname, device: this.settings.deviceId });
    if (res.ok || res.error === 'already-posted') this.daily.markPosted(entry.day);
    if (res.ok) this.standingCache = null;
    return res;
  }

  startTimer() {
    this.stopTimer();
    this.timerId = setInterval(() => this.round?.tick(), TICK_MS);
  }

  stopTimer() {
    clearInterval(this.timerId);
    this.timerId = null;
  }
}
