import { describe, it, expect, beforeEach } from 'vitest';
import { dailyPick, answerMarks, dailyShareText } from '../../app/js/quiz/daily.js';
import { DailyStore } from '../../app/js/storage/DailyStore.js';
import { dayKey, previousDay, dayLabel } from '../../app/js/time/day.js';
import { loc } from '../helpers.js';

const places = Array.from({ length: 40 }, (_, i) => loc(`p${String(i).padStart(2, '0')}`));
const ids = (locs) => locs.map((l) => l.id);

describe('day keys', () => {
  it('uses the local calendar day and steps back across months and years', () => {
    expect(dayKey(new Date(2026, 11, 9, 23, 59).getTime())).toBe('2026-12-09');
    expect(previousDay('2026-03-01')).toBe('2026-02-28');
    expect(previousDay('2027-01-01')).toBe('2026-12-31');
    expect(dayLabel('2026-12-09')).toBe('9 Dec 2026');
  });
});

describe('dailyPick', () => {
  it('gives every device the same 10 in the same order, whatever the file order', () => {
    const a = dailyPick(places, '2026-12-09');
    const b = dailyPick([...places].reverse(), '2026-12-09');
    expect(a).toHaveLength(10);
    expect(ids(a)).toEqual(ids(b));
  });

  it('mixes levels: 4 Basic, 4 Intermediate, 2 Advanced', () => {
    const mixed = Array.from({ length: 60 }, (_, i) => loc(`m${i}`, 'sea', { difficulty: (i % 3) + 1 }));
    const levels = dailyPick(mixed, '2026-12-09').map((l) => l.difficulty).sort();
    expect(levels).toEqual([1, 1, 1, 1, 2, 2, 2, 2, 3, 3]);
  });

  it('changes from day to day', () => {
    expect(ids(dailyPick(places, '2026-12-09'))).not.toEqual(ids(dailyPick(places, '2026-12-10')));
  });
});

describe('share text', () => {
  it('marks right, right-after-hint and missed answers', () => {
    expect(answerMarks([{ correct: true }, { correct: true, hinted: true }, { correct: false }])).toBe('🟩🟨🟥');
  });

  it('reads well in a group chat', () => {
    expect(dailyShareText({ day: '2026-12-09', score: 8, total: 10, marks: '🟩🟥' }, 'https://x.test/'))
      .toBe('WPAC Geography daily, 9 Dec 2026: 8/10\n🟩🟥\nhttps://x.test/');
  });
});

describe('DailyStore', () => {
  beforeEach(() => localStorage.clear());

  it('keeps only the first try of each day', () => {
    const store = new DailyStore(localStorage);
    expect(store.record('2026-12-09', { score: 7, total: 10, marks: '' })).toBe(true);
    expect(store.record('2026-12-09', { score: 10, total: 10, marks: '' })).toBe(false);
    expect(new DailyStore(localStorage).get('2026-12-09').score).toBe(7);
  });

  it('forgets results older than 60 days and survives corrupt storage', () => {
    const store = new DailyStore(localStorage);
    let day = '2026-12-09';
    const days = [];
    for (let i = 0; i < 65; i++) { days.push(day); day = previousDay(day); }
    for (const d of days.reverse()) store.record(d, { score: 1, total: 10, marks: '' });
    expect(Object.keys(store.results)).toHaveLength(60);
    expect(store.get(days[0])).toBeNull();
    localStorage.setItem('wpac-quiz:daily', 'nope');
    expect(new DailyStore(localStorage).get('2026-12-09')).toBeNull();
  });
});
