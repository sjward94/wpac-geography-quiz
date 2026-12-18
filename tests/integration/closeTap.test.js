import { describe, it, expect, beforeEach } from 'vitest';
import { App } from '../../app/js/ui/App.js';
import { ScoreStore } from '../../app/js/storage/ScoreStore.js';
import { ProgressStore } from '../../app/js/storage/ProgressStore.js';
import { MODES } from '../../app/js/quiz/QuestionGenerator.js';
import { LocationRepository } from '../../app/js/data/LocationRepository.js';
import { feature, square, fakeMapView, placeAt } from '../helpers.js';

const MAP = MODES.MAP_CLICK;
const MC = MODES.MULTIPLE_CHOICE;
// a is the 1-degree square at 120-121 E, 10-11 N; b sits well away from it.
const repo = LocationRepository.fromGeoJSON({
  type: 'FeatureCollection',
  features: [feature({ id: 'a', name: 'A', difficulty: 1 }), feature({ id: 'b', name: 'B', difficulty: 1 }, square(130, 10))],
}, { type: 'FeatureCollection', features: [] });
const [a, b] = ['a', 'b'].map((id) => repo.get(id));
const hit = (id) => ({ id, kind: 'area', rank: 1, contains: false, size: -1 });

describe('close Find it taps on the learning path', () => {
  let app, mapView, progress, panel;

  beforeEach(() => {
    localStorage.clear();
    document.body.innerHTML = '<section id="panel"></section>';
    panel = document.getElementById('panel');
    mapView = fakeMapView();
    progress = new ProgressStore(localStorage, () => Date.now());
    const start = placeAt({ study: 1, cards: 1, [MC]: 3, [MAP]: 2 });
    progress.items.a = { seen: 5, right: 5, k: start.k };
    app = new App({ panel, repo, mapView, scores: new ScoreStore(localStorage), progress });
    app.runRound({ questions: [{ target: a }], mode: MAP, pool: [a, b], onFinish: () => {} });
  });

  it('keeps the place on its step after a wrong tap within partial-credit range', () => {
    const before = progress.get('a').k[MAP];
    mapView.onSelect('b', ['b'], { hits: [hit('b')], at: [121.3, 10.5], canZoomIn: true }); // about 33 km off
    expect(app.round.session.answers[0]).toMatchObject({ correct: false, close: true });
    expect(progress.get('a').k[MAP]).toEqual(before);
    expect(panel.querySelector('.step-note').textContent).toMatch(/^Close, so it stays on step 2 of 5 in Find it/);
  });

  it('still drops a step after a wrong tap far away', () => {
    mapView.onSelect('b', ['b'], { hits: [hit('b')], at: [126, 10.5], canZoomIn: true });
    expect(progress.get('a').k[MAP][0]).toBe(1);
  });
});
