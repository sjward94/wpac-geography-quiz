import { describe, it, expect, vi } from 'vitest';
import { SessionHostView, topicLevel } from '../../app/js/ui/SessionHostView.js';

const session = { code: 'ABCDE', title: 'Drill', leader: 'LCDR Jones', group: 'G1', ids: ['a'], minutes: 5 };

function make(load, analyze = () => ({ count: 0, avgPct: 0, byCategory: [], mostMissed: [] })) {
  document.body.innerHTML = '<section id="p"></section>';
  const root = document.getElementById('p');
  const timers = [];
  const view = new SessionHostView(root, {
    load, analyze,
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

describe('SessionHostView join QR and weak topics', () => {
  it('shows a QR code for the join link that enlarges on tap', () => {
    const { root, view } = make(vi.fn(async () => ({ ok: true, open: true, results: [] })));
    view.render(session);
    const qr = root.querySelector('.join-qr');
    expect(qr.querySelector('svg[role="img"]').getAttribute('aria-label')).toContain('ABCDE');
    expect(qr.querySelector('path').getAttribute('d').length).toBeGreaterThan(100);
    qr.click();
    expect(qr.classList.contains('big')).toBe(true);
    expect(qr.getAttribute('aria-pressed')).toBe('true');
  });

  it('marks topics under 70% as needing work, with red under 50%', async () => {
    const report = { count: 2, avgPct: 60, mostMissed: [], byCategory: [
      { label: 'Straits', pct: 30 }, { label: 'Seas', pct: 60 }, { label: 'Islands', pct: 90 }] };
    const { root, view } = make(vi.fn(async () => ({ ok: true, open: true, results: [] })), () => report);
    view.render(session);
    await vi.waitFor(() => expect(root.querySelectorAll('.cat-row')).toHaveLength(3));
    const rows = [...root.querySelectorAll('.cat-row')];
    expect(rows.map((r) => r.querySelector('.bar i').className)).toEqual(['weak', 'shaky', 'strong']);
    expect(rows.map((r) => !!r.querySelector('.needs-work'))).toEqual([true, true, false]);
  });

  it('draws the line between levels at 50% and 70%', () => {
    expect([49, 50, 69, 70].map(topicLevel)).toEqual(['weak', 'shaky', 'shaky', 'strong']);
  });
});
