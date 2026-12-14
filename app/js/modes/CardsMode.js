import { shuffle } from '../quiz/random.js';
import { smartPick } from '../quiz/smartPick.js';

export const CARDS = 'cards';
const DECK_SIZE = 10;

/**
 * Flashcard deck: map side first, then name and facts. Cards are self-graded, so "Knew it"
 * never moves a place up a mastery step; "Again" sends it back to the start so Smart review
 * brings it back sooner, and the card comes back once at the end of the deck.
 */
export class CardsMode {
  /** @param {import('../ui/App.js').App} app @param {import('../ui/CardsView.js').CardsView} view */
  constructor(app, view, rng = Math.random) {
    Object.assign(this, { app, view, rng });
  }

  start(pool) {
    const { app } = this;
    const n = Math.min(app.config.count || DECK_SIZE, pool.length);
    const deck = app.config.smart && app.progress ? smartPick(pool, app.progress, n, this.rng, CARDS) : shuffle(pool, this.rng).slice(0, n);
    app.again = () => this.start(pool);
    app.resetSteps?.();
    this.queue = [...deck];
    this.size = deck.length;
    this.requeued = new Set();
    this.missed = [];
    this.known = 0;
    this.done = 0;
    this.app.mapView.showLocations([]);
    this.showFront();
  }

  get current() { return this.queue[0]; }

  position() { return `${Math.min(this.done + 1, this.size)} of ${this.size}${this.queue.length + this.done > this.size ? ' (+ again)' : ''}`; }

  showFront() {
    const loc = this.current;
    this.app.mapView.showLocations([loc], { state: 'target' });
    this.app.mapView.focus(loc.id);
    this.view.front({ position: this.position() });
  }

  flip() {
    const loc = this.current;
    if (!loc) return;
    this.app.mapView.showLabel(loc.id);
    this.view.back({ position: this.position(), loc });
  }

  grade(knew) {
    const loc = this.queue.shift();
    if (!loc) return;
    this.app.recordAnswer(loc.id, { correct: knew, mode: CARDS });
    if (!this.requeued.has(loc.id)) {
      this.done += 1;
      if (knew) this.known += 1;
      else this.missed.push(loc);
    }
    if (!knew && !this.requeued.has(loc.id)) { this.requeued.add(loc.id); this.queue.push(loc); }
    if (this.queue.length) this.showFront();
    else this.finish();
  }

  finish() {
    this.app.showResults({
      score: this.known, total: this.size, elapsedMs: 0, missed: this.missed.map((l) => l.id), isBest: false,
      title: `🃏 Knew ${this.known} of ${this.size}`, subtitle: 'Cards you marked Again come back sooner in Smart review.',
    });
  }
}
