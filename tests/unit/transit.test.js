import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadRoutes, transitQuestions } from '../../app/js/quiz/transit.js';
import { RouteStore } from '../../app/js/storage/RouteStore.js';
import { BlitzStore } from '../../app/js/storage/BlitzStore.js';
import { LocationRepository } from '../../app/js/data/LocationRepository.js';
import { loc } from '../helpers.js';

const places = ['port', 'sea1', 'strait1', 'sea2', 'chan'].map((id) => loc(id));
const repo = { get: (id) => places.find((p) => p.id === id) };
const route = { id: 'r', name: 'Port to Sea 2', from: 'port', to: 'Sea 2', steps: [{ id: 'sea1' }, { id: 'strait1', accept: ['chan'] }, { id: 'sea2' }] };

describe('transit routes', () => {
  it('skips routes that name unknown places', () => {
    const warnings = [];
    const ok = loadRoutes({ routes: [route, { ...route, id: 'bad', steps: [{ id: 'nowhere' }] }] }, repo, (m) => warnings.push(m));
    expect(ok.map((r) => r.id)).toEqual(['r']);
    expect(warnings[0]).toContain('nowhere');
  });

  it('asks for each step in order without naming it, keeping the route so far', () => {
    const qs = transitQuestions(route, repo);
    expect(qs.map((q) => q.target.id)).toEqual(['sea1', 'strait1', 'sea2']);
    expect(qs[0].prompt).toBe('Port to Sea 2 · step 1 of 3: tap the next waters or chokepoint leaving PORT');
    expect(qs[2].prompt).toContain('after STRAIT1');
    expect(qs[2].marks).toEqual({ port: 'selected', sea1: 'correct', strait1: 'correct' });
    expect(qs[1].accept).toEqual(['chan']);
    qs.forEach((q) => expect(q.prompt).not.toContain(q.target.name));
  });

  it('every shipped route uses real question-bank places', () => {
    const read = (p) => JSON.parse(readFileSync(resolve(process.cwd(), 'app/data', p), 'utf8'));
    const real = LocationRepository.fromGeoJSON(read('locations.geojson'), read('basemap.geojson'));
    const data = read('routes.json');
    const warnings = [];
    expect(loadRoutes(data, real, (m) => warnings.push(m))).toHaveLength(data.routes.length);
    expect(warnings).toEqual([]);
  });
});

describe('RouteStore and BlitzStore', () => {
  beforeEach(() => localStorage.clear());

  it('keeps the best result per route and counts clean transits', () => {
    const s = new RouteStore(localStorage);
    expect(s.record('r', { score: 2, total: 3 })).toBe(true);
    expect(s.record('r', { score: 1, total: 3 })).toBe(false);
    expect(s.clearedCount([route])).toBe(0);
    s.record('r', { score: 3, total: 3 });
    expect(new RouteStore(localStorage).clearedCount([route, { id: 'other' }])).toBe(1);
  });

  it('keeps the blitz personal best', () => {
    const b = new BlitzStore(localStorage);
    expect(b.record(12)).toBe(true);
    expect(b.record(9)).toBe(false);
    expect(new BlitzStore(localStorage).best).toBe(12);
  });
});
