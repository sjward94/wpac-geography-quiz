import { MenuView, STUDY } from './MenuView.js';
import { QuizView } from './QuizView.js';
import { ResultsView } from './ResultsView.js';
import { StudyView } from './StudyView.js';
import { ShareView } from './ShareView.js';
import { WhatsNewView } from './WhatsNewView.js';
import { QuestionGenerator } from '../quiz/QuestionGenerator.js';
import { QuizSession } from '../quiz/QuizSession.js';
import { RoundController } from '../quiz/RoundController.js';

const TICK_MS = 250;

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
   */
  constructor({ panel, repo, mapView, scores, generator = new QuestionGenerator(), release = { label: '', changelog: [] }, shareUrl = location.href }) {
    Object.assign(this, { panel, repo, mapView, scores, generator, release });
    this.config = null;
    this.round = null;
    this.timerId = null;
    this.menu = new MenuView(panel, {
      available: repo.availableCategories(),
      bestFor: (mode, cats) => scores.best(mode, cats),
      onStart: (cfg) => this.start(cfg),
      onShare: () => this.share.render(),
      onWhatsNew: () => this.showWhatsNew(this.release.changelog, 'Release notes'),
      versionText: release.label,
    });
    this.share = new ShareView(panel, { url: shareUrl, onBack: () => this.showMenu() });
    this.whatsNew = new WhatsNewView(panel, { onBack: () => this.showMenu() });
    this.quizView = new QuizView(panel, {
      onChoose: (id) => this.round?.choose(id),
      onNext: () => this.round?.next(),
      onQuit: () => this.showMenu(),
      onHint: () => this.round?.hint(),
      onGiveUp: () => this.round?.giveUp(),
    });
    this.results = new ResultsView(panel, {
      onRetryMissed: () => this.startRound(this.lastMissed),
      onAgain: () => this.start(this.config),
      onMenu: () => this.showMenu(),
    });
    this.study = new StudyView(panel, { onBack: () => this.showMenu() });
  }

  showMenu() {
    this.stopTimer();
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
    const pool = this.repo.inCategories(cfg.categories);
    if (cfg.mode === STUDY) this.startStudy(pool);
    else this.startRound(pool);
  }

  startStudy(pool) {
    this.study.render();
    this.mapView.showLocations(pool, {
      onSelect: (id, hits = [id]) => this.studySelect(id, hits),
    });
  }

  /** Shows one place; other shapes under the same tap are offered as "Also here". */
  studySelect(id, hits) {
    this.mapView.setAllStates('idle');
    this.mapView.setState(id, 'selected');
    this.study.show(this.repo.get(id), {
      alsoHere: hits.filter((h) => h !== id).map((h) => this.repo.get(h)),
      onPick: (other) => this.studySelect(other, hits),
    });
  }

  /** @param {object[]} targets locations to ask about */
  startRound(targets) {
    const { mode, count, timerMin, categories } = this.config;
    // Map-click shows every shape in the chosen categories, so a retry still has distractors.
    const pool = this.repo.inCategories(categories);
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
