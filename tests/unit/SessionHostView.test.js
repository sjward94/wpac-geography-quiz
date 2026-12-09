import { describe, it, expect, vi } from 'vitest';
import { SessionHostView } from '../../app/js/ui/SessionHostView.js';

const session = { code: 'ABCDE', title: 'Drill', leader: 'LCDR Ward', group: 'G1', ids: ['a'], minutes: 5 };

function make(load) {
  document.body.innerHTML = '<section id="p"></section>';
  const root = document.getElementById('p');
  const timers = [];
  const view = new SessionHostView(root, {
    load, analyze: () => ({ count: 0, avgPct: 0, byCategory: [], mostMissed: [] }),
    onClose: vi.fn(), onReview: vi.fn(), onBack: vi.fn(), joinUrl: (c) => `https://x.test/#join=${c}`,
    setTimer: (fn) => timers.push(fn), nav: {},
  });
  return { root, view, timers };
}

describe('SessionHostView polling', () => {
  it('keeps refreshing while the session is open and on screen', async () => {
    const load = vi.fn(async () => ({ ok: true, open: true, results: [] }));
    const { view, timers } = make(load);
    view.render(session);
    await vi.waitFor(() => expect(timers).toHaveLength(1));
    await timers[0]();
    expect(load).toHaveBeenCalledTimes(2);
    expect(timers).toHaveLength(2);
  });

  it('stops once the session closes or the leader leaves the screen', async () => {
    const load = vi.fn(async () => ({ ok: true, open: false, results: [] }));
    const { root, view, timers } = make(load);
    view.render(session);
    await vi.waitFor(() => expect(load).toHaveBeenCalledTimes(1));
    expect(timers).toHaveLength(0);
    expect(root.textContent).toContain('Session closed');

    const open = vi.fn(async () => ({ ok: true, open: true, results: [] }));
    const second = make(open);
    second.view.render(session);
    second.root.replaceChildren(); // went back to the menu
    await vi.waitFor(() => expect(open).toHaveBeenCalledTimes(1));
    expect(second.timers).toHaveLength(0);
  });
});
