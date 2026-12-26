import { describe, it, expect, vi } from 'vitest';
import { groupProgress, groupsToCompare } from '../../app/js/sessions/groupProgress.js';
import { GroupProgressView } from '../../app/js/ui/GroupProgressView.js';
import { loc } from '../helpers.js';

const places = { a: loc('a', 'strait'), b: loc('b', 'strait'), c: loc('c', 'sea') };
const lookup = (id) => places[id];
const result = (score, right, ids) => ({ score, total: 100, answers: ids.map((id) => ({ id, ok: right.includes(id) })) });
const session = (createdAt, ids, results) => ({ title: `Drill ${createdAt}`, createdAt, level: 2, mode: 'map-click', ids, results });

describe('group progress', () => {
  it('orders sessions by date, with the change since the one before, and skips empty ones', () => {
    const { sessions, topics } = groupProgress([
      session('2026-12-20', ['a', 'b', 'c'], [result(80, ['a', 'b'], ['a', 'b', 'c']), result(60, ['a', 'c'], ['a', 'b', 'c'])]),
      session('2026-12-10', ['a', 'b'], [result(50, ['a'], ['a', 'b'])]),
      session('2026-12-15', ['a'], []),
    ], lookup);
    expect(sessions.map((s) => [s.createdAt, s.count, s.avgPct, s.change])).toEqual([['2026-12-10', 1, 50, null], ['2026-12-20', 2, 70, 20]]);
    // Seas came up only once, so there's nothing to compare.
    expect(topics).toEqual([{ id: 'strait', label: expect.any(String), first: 50, latest: 75, times: 2 }]);
  });

  it('offers only groups led more than once, ignoring case', () => {
    expect(groupsToCompare([{ group: 'Section 2' }, { group: 'G1' }, { group: 'section 2' }, {}])).toEqual(['Section 2']);
  });

  it('shows what loaded and offers Try again for the rest', async () => {
    document.body.innerHTML = '<section id="panel"></section>';
    const root = document.getElementById('panel');
    const data = groupProgress([session('2026-12-10', ['a'], [result(50, [], ['a'])]), session('2026-12-20', ['a'], [result(40, ['a'], ['a'])])], lookup);
    const load = vi.fn().mockResolvedValueOnce({ ...data, missing: 1 }).mockResolvedValueOnce({ ...data, missing: 0 });
    const view = new GroupProgressView(root, { load, onBack: vi.fn() });
    await view.render('Section 2');
    expect(root.textContent).toContain("1 of your sessions didn't load");
    expect(root.querySelector('table').textContent).toContain('40% (down 10)');
    [...root.querySelectorAll('button')].find((b) => b.textContent === 'Try again').click();
    await vi.waitFor(() => expect(root.textContent).not.toContain("didn't load"));
  });
});
