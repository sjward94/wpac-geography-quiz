import { describe, it, expect } from 'vitest';
import { judgeTap } from '../../app/js/quiz/tapJudge.js';
import { measureHits } from '../../app/js/geo/hitTest.js';

const box = (x, y, s) => [[[x, y], [x + s, y], [x + s, y + s], [x, y + s], [x, y]]];
const sea = { id: 'sea', kind: 'area', polygons: [box(0, 0, 400)] };
const strait = { id: 'strait', kind: 'area', polygons: [box(100, 100, 6)] };
const otherStrait = { id: 'other-strait', kind: 'area', polygons: [box(120, 100, 6)] };
const base = (id, x, y) => ({ id, kind: 'point', at: [x, y] });
const ridge = { id: 'ridge', kind: 'line', paths: [[[0, 300], [400, 300]]] };

/** Measure a tap against shapes (in screen px) and judge it for `target`. */
function judge(tap, shapes, target, { reach = 28, canZoomIn = true } = {}) {
  return judgeTap(measureHits(tap, shapes, { tolerance: reach, pointRadius: 10 }), { accept: [target], canZoomIn });
}

describe('judgeTap', () => {
  it('ignores a tap on nothing', () => {
    expect(judgeTap([], { accept: ['a'] })).toBeNull();
  });

  it('counts a tap inside the target area, even on a smaller place inside it', () => {
    expect(judge([103, 103], [sea, strait], 'sea')).toEqual({ id: 'sea' });
    expect(judge([200, 200], [sea, base('b', 200, 200)], 'sea')).toEqual({ id: 'sea' });
  });

  it('counts a near miss on a line or point when only the surrounding sea is nearer', () => {
    expect(judge([50, 310], [sea, ridge], 'ridge')).toEqual({ id: 'ridge' });
    expect(judge([215, 200], [sea, base('b', 200, 200)], 'b')).toEqual({ id: 'b' });
  });

  it('does not count a tap inside a different strait of similar size', () => {
    expect(judge([123, 103], [sea, strait, otherStrait], 'strait')).toEqual({ id: 'other-strait' });
  });

  // Regression for the "zoom out and tap the general area" exploit: when zoomed out, places
  // crowd together and a fingertip reached several; any of them under the finger used to count.
  it('does not count the target when another place is nearer the tap', () => {
    const shapes = [base('near', 100, 100), base('target', 125, 100)];
    expect(judge([100, 100], shapes, 'target')).toEqual({ id: 'near' });
  });

  it('asks to zoom in when two places are about equally near, whichever is the target', () => {
    const crowd = [base('a', 100, 100), base('b', 104, 100)];
    expect(judge([102, 100], crowd, 'a')).toEqual({ zoomIn: true });
    expect(judge([102, 100], crowd, 'b')).toEqual({ zoomIn: true });
  });

  it('picks the nearest at full zoom instead of asking to zoom in', () => {
    const crowd = [base('a', 100, 100), base('b', 104, 100)];
    expect(judge([101, 100], crowd, 'a', { canZoomIn: false })).toEqual({ id: 'a' });
  });

  it('a small reach (zoomed out) no longer snaps onto a line from afar', () => {
    expect(judge([50, 320], [sea, ridge], 'ridge', { reach: 28 })).toEqual({ id: 'ridge' });
    expect(judge([50, 320], [sea, ridge], 'ridge', { reach: 6 })).toEqual({ id: 'sea' });
  });
});
