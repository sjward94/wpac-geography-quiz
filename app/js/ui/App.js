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

const TICK_MS = 250;
const CATEGORY_RANK = new Map(CATEGORIES.map((c, i) => [c.id, i]));

/** Study walks through items by category (menu order), then by name. */
export function studyOrder(locations) {
  return [...locations].sort((a, b) =>
    (CATEGORY_RANK.get(a.category) - CATEGORY_RANK.get(b.category)) || a.name.localeCompare(b.name));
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
  constructor({ panel, repo, mapView, scores, lists = null, generator = new QuestionGenerator(), release = { label: '', changelog: [] }, shareUrl = location.href }) {
    Object.assign(this, { panel, repo, mapView, scores, lists, generator, release });
    this.config = null;
    this.round = null;
    this.timerId = null;
    this.menu = new MenuView(panel, {
      available: repo.availableCategories(),
      bestFor: (mode, cats) => scores.best(mode, cats),
      onStart: (cfg) => this.start(cfg),
      lists,
      onShare: () => this.share.render(),
      onManageLists: () => this.listsView.render(),
      onWhatsNew: () => this.showWhatsNew(this.release.changelog, 'Release notes'),
      versionText: release.label,
    });
    this.listsView = lists ? new ListsView(panel, { lists, repo, onBack: () => this.showMenu() }) : null;
    this.share = new ShareView(panel, { url: shareUrl, onBack: () => this.showMenu() });
    this.whatsNew = new WhatsNewView(panel, { onBack: () => this.showMenu() });
    this.quizView = new QuizView(panel, {
      lists,
      onChoose: (id) => this.round?.choose(id),
      onNext: () => this.round?.next(),
      onQuit: () => this.showMenu(),
      onHint: () => this.round?.hint(),
      onGiveUp: () => this.round?.giveUp(),
    });
    this.results = new ResultsView(panel, {
      onRetryMissed: () => this.startRound(this.lastMissed),
      lists,
      missedIds: () => this.lastMissed.map((l) => l.id),
      onAgain: () => this.start(this.config),
      onMenu: () => this.showMenu(),
    });
    this.study = new StudyView(panel, {
      lists,
      onBack: () => this.showMenu(),
      onPrev: () => this.studyStep(-1),
      onNext: () => this.studyStep(1),
    });
    this.studyList = [];
    this.studyIndex = -1;
    // Arrow keys step through Study mode on a computer.
    globalThis.addEventListener?.('keydown', (e) => {
      if (!this.studyList.length || e.target?.closest?.('input, select, textarea')) return;
      if (e.key === 'ArrowRight') this.studyStep(1);
      if (e.key === 'ArrowLeft') this.studyStep(-1);
    });
  }

  showMenu() {
    this.stopTimer();
    this.studyList = [];
    this.round = null;
    this.mapView.showLocations([]);
    this.mapView.showRegion();
    this.menu.render(this.config ?? {});
  }

  showWhatsNew(entries, title) {
    this.stopTimer();
    this.whatsNew.render(entries, title);
  }

  start(cfg) {
    this.config = cfg;
    const pool = this.poolFor(cfg.categories);
    if (!pool.length) return this.menu.showError('Nothing to show yet. Star some places first.');
    if (cfg.mode === STUDY) this.startStudy(pool);
    else this.startRound(pool);
  }

  /** Locations for the chosen categories plus every place in the chosen lists, without duplicates. */
  poolFor(categories) {
    const picked = this.repo.inCategories(categories.filter((c) => !isListCategory(c)));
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

  startStudy(pool) {
    this.studyList = studyOrder(pool);
    this.studyIndex = -1;
    this.study.render();
    this.study.setPosition(-1, this.studyList.length);
    this.mapView.showLocations(pool, {
      onSelect: (id, hits = [id]) => this.studySelect(id, hits),
    });
  }

  /** Shows one place; other shapes under the same tap are offered as "Also here". */
  studySelect(id, hits = [id], { zoom = false } = {}) {
    this.studyIndex = this.studyList.findIndex((l) => l.id === id);
    if (zoom) this.mapView.focus(id);
    this.mapView.setAllStates('idle');
    this.mapView.setState(id, 'selected');
    this.study.show(this.repo.get(id), {
      alsoHere: hits.filter((h) => h !== id).map((h) => this.repo.get(h)),
      onPick: (other) => this.studySelect(other, hits),
    });
    this.study.setPosition(this.studyIndex, this.studyList.length);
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
    const questions = this.generator.buildRound({ targets, pool, mode, count: count || targets.length });
    const session = new QuizSession(questions, { timeLimitMs: timerMin ? timerMin * 60_000 : null });
    this.round = new RoundController({
      session, mode, pool, mapView: this.mapView, quizView: this.quizView,
      lookup: (id) => this.repo.get(id),
      onFinish: (summary) => this.finishRound(summary),
    });
    this.round.start();
    this.startTimer();
  }

  finishRound(summary) {
    this.stopTimer();
    const isBest = this.scores.record(this.config.mode, this.config.categories, summary);
    this.lastMissed = summary.missed.map((id) => this.repo.get(id));
    this.results.render({ ...summary, isBest, missedNames: this.lastMissed.map((l) => l.name) });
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
