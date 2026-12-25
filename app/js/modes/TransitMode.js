import { MODES } from '../quiz/QuestionGenerator.js';
import { transitQuestions, routePlaceIds } from '../quiz/transit.js';

/** Waters and chokepoints a route can pass, drawn as choices on the map. */
const ROUTE_CATEGORIES = ['strait', 'sea', 'island_chain'];

/** Transit challenge: tap each step of a real route in order. */
export class TransitMode {
  /**
   * @param {import('../ui/App.js').App} app
   * @param {{routes: object[], store: import('../storage/RouteStore.js').RouteStore, view: import('../ui/RoutesView.js').RoutesView}} deps
   */
  constructor(app, { routes, store, view }) {
    Object.assign(this, { app, routes, store, view });
  }

  showRoutes() {
    this.app.resetMap();
    this.view.render();
  }

  start(route) {
    const { app } = this;
    app.config = { ...app.wholeMap(), transit: route.id };
    app.again = () => this.start(route);
    const pool = [...new Map([...app.repo.inCategories(ROUTE_CATEGORIES), ...routePlaceIds(route).map((id) => app.repo.get(id))]
      .map((l) => [l.id, l])).values()];
    app.runRound({
      questions: transitQuestions(route, app.repo), mode: MODES.MAP_CLICK, pool, countOnly: true, title: 'Transit', showMode: false,
      onFinish: (s) => this.finish(route, s),
    });
  }

  /** Scored in steps right, not points: a route is cleared or not. */
  finish(route, points) {
    const summary = { ...points, score: points.correct, total: points.questions };
    const isBest = this.store.record(route.id, summary);
    const clean = summary.score === summary.total;
    this.app.showResults({
      ...summary, isBest,
      title: clean ? `${route.name}: clean transit!` : `${route.name}: ${summary.score} of ${summary.total}`,
      againText: 'Try again', extraAction: { text: 'Other routes', onClick: () => this.showRoutes() },
    });
  }
}
