import { describe, it, expect } from 'vitest';
import { earnedMedalIds, allMedalIds, medalRows, migrateBadges, describeMedal, MEDALS } from '../../app/js/quiz/medals.js';
import { CATEGORIES } from '../../app/js/data/categories.js';
import { achievementStats as stats } from '../helpers.js';

describe('medals', () => {
  it('has bronze, silver and gold in every family, with rising targets', () => {
    const byCategory = Object.fromEntries(CATEGORIES.map((c) => [c.id, { total: 20, mastered: 0 }]));
    const s = stats({ byCategory, expert: { total: 91, mastered: 0 }, routesTotal: 10, total: 382 });
    for (const f of MEDALS) {
      const t = f.targets(s).filter((n) => n > 0);
      t.slice(1).forEach((n, i) => expect(n).toBeGreaterThanOrEqual(t[i]));
    }
    expect(allMedalIds(s).length).toBe(MEDALS.length * 3);
  });

  it('awards tiers by quarter, half and all of a category, and skips empty categories', () => {
    expect(earnedMedalIds(stats())).toEqual([]);
    expect(earnedMedalIds(stats({ byCategory: { strait: { total: 45, mastered: 23 } } }))).toEqual(['strait:bronze', 'strait:silver']);
    expect(allMedalIds(stats()).some((id) => id.startsWith('sea:'))).toBe(false);
  });

  it('awards habit and challenge medals by their thresholds', () => {
    const ids = earnedMedalIds(stats({ streak: 30, activeDays: 50, dailyPlayed: 5, dailyPerfect: 1, blitzBest: 20, routesCleared: 1, comebacks: 1, right: 100 }));
    expect(ids).toEqual(expect.arrayContaining(['streak:gold', 'longhaul:bronze', 'days:silver', 'daily:bronze', 'perfect:bronze', 'blitz:silver', 'routes:silver', 'comeback:bronze', 'right:bronze']));
    expect(ids).not.toContain('longhaul:silver');
  });

  it('shows each family with its best tier earned and the next goal', () => {
    const s = stats({ byCategory: { strait: { total: 45, mastered: 13 } } });
    const row = medalRows(s, (id) => (id === 'strait:bronze' ? 1 : null)).find((r) => r.id === 'strait');
    expect(row.best.id).toBe('bronze');
    expect(row.next).toMatchObject({ id: 'silver', target: 23, how: 'Master 23 of 45 straits' });
  });

  it('maps old badge ids to medals and describes medal ids', () => {
    expect(Object.keys(migrateBadges({ blitz20: 5, unknown: 6 }))).toEqual(['blitz:bronze', 'blitz:silver']);
    expect(describeMedal('sea:gold')).toMatchObject({ family: { name: 'Blue water' }, tier: { label: 'Gold' } });
    expect(describeMedal('nope:gold')).toBeNull();
  });
});
