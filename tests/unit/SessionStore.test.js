import { describe, it, expect, beforeEach } from 'vitest';
import { SessionStore } from '../../app/js/sessions/SessionStore.js';

describe('SessionStore', () => {
  beforeEach(() => localStorage.clear());

  it('keeps groups most recent first, ignoring case, at most 10', () => {
    const s = new SessionStore(localStorage);
    for (let i = 0; i < 12; i++) s.addGroup(`G${i}`);
    s.addGroup('g3');
    expect(s.groups[0]).toBe('g3');
    expect(s.groups).toHaveLength(10);
    expect(s.groups.filter((g) => g.toLowerCase() === 'g3')).toHaveLength(1);
  });

  it('remembers led sessions with their tokens, and results already sent', () => {
    const s = new SessionStore(localStorage);
    s.addLed({ code: 'ABCDE', token: 'secret', title: 'Drill', group: 'Section 2' });
    s.markDone('FGHJK', { score: 8, total: 10 });
    const again = new SessionStore(localStorage);
    expect(again.tokenFor('ABCDE')).toBe('secret');
    expect(again.tokenFor('ZZZZZ')).toBeNull();
    expect(again.groups).toEqual(['Section 2']);
    expect(again.doneFor('FGHJK')).toEqual({ score: 8, total: 10 });
  });

  it('starts fresh when saved data is broken', () => {
    localStorage.setItem('wpac-quiz:sessions', '{not json');
    expect(new SessionStore(localStorage)).toMatchObject({ name: '', groups: [], led: [] });
  });
});
