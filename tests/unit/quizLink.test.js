import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { quizLink, readQuizLink } from '../../app/js/sessions/quizLink.js';

const APP = 'https://example.test/quiz/';
const quiz = { name: "Week 1. Straits (easy) & 'seas' 100% é", questions: [{ id: 'luzon-strait', mode: 'multiple-choice' }, { id: 'guam', mode: 'map-click' }, { id: 'sea-of-japan', mode: 'type-name' }] };

describe('quiz links', () => {
  it('carry the name, order and types through a link, or a message around it', () => {
    const link = quizLink(quiz, APP);
    expect(readQuizLink(link)).toEqual(quiz);
    expect(readQuizLink(`Try this one: ${link}. See you Saturday`)).toEqual(quiz);
    expect(link).not.toMatch(/[()'\s&]/); // chat apps end a link early at these
  });

  it('refuse a link that was cut short, doubled up or tampered with', () => {
    const link = quizLink(quiz, APP);
    expect(readQuizLink(link.slice(0, link.lastIndexOf('.')))).toBeNull();
    for (const bad of ['', '#quiz=', '#quiz=1.2.x.fguam.fguam', '#quiz=1.1.x.zguam', '#quiz=1.1.%E0%A4%A.fguam', '#quiz=2.1.x.fguam', '#quiz=1.0.x.f']) expect(readQuizLink(bad)).toBeNull();
    expect(readQuizLink(`#quiz=1.51.x.${Array.from({ length: 51 }, (_, i) => `fp${i}`).join('.')}`)).toBeNull();
  });

  it('fit every place in the question bank', () => {
    const { features } = JSON.parse(readFileSync('app/data/locations.geojson', 'utf8'));
    for (let i = 0; i < features.length; i += 50) {
      const questions = features.slice(i, i + 50).map((f) => ({ id: f.properties.id, mode: 'map-click' }));
      expect(readQuizLink(quizLink({ name: 'All', questions }, APP))?.questions).toEqual(questions);
    }
  });
});
