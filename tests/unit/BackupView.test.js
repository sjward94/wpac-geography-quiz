import { describe, it, expect, vi, beforeEach } from 'vitest';
import { BackupView } from '../../app/js/ui/BackupView.js';

const found = { at: '2026-12-25T00:00:00.000Z', started: 40, data: {} };

describe('BackupView', () => {
  let root;
  const open = async ({ started = 3, read = found, ok = true, yes = true } = {}) => {
    const deps = {
      backup: { started: () => started, createCode: async () => 'WPG1.z.abc', readCode: vi.fn(async () => read), restore: vi.fn(() => ok) },
      onRestored: vi.fn(), onBack: vi.fn(), confirm: vi.fn(() => yes), nav: { clipboard: { writeText: vi.fn(async () => {}) } },
    };
    await new BackupView(root, deps).render();
    return deps;
  };
  const submit = async () => {
    root.querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }));
    await new Promise((r) => { setTimeout(r); });
  };
  beforeEach(() => { document.body.innerHTML = '<section id="panel"></section>'; root = document.getElementById('panel'); });

  it('copies the code', async () => {
    const { nav } = await open();
    [...root.querySelectorAll('button')].find((b) => b.textContent === 'Copy code').click();
    expect(nav.clipboard.writeText).toHaveBeenCalledWith('WPG1.z.abc');
  });

  it('asks before replacing progress, and leaves it alone on no', async () => {
    const no = await open({ yes: false });
    await submit();
    expect(no.confirm.mock.calls[0][0]).toMatch(/3 places.*40 places/);
    expect(no.backup.restore).not.toHaveBeenCalled();

    const yes = await open();
    await submit();
    expect(yes.backup.restore).toHaveBeenCalledWith(found);
    expect(yes.onRestored).toHaveBeenCalledOnce();
  });

  it('restores straight onto an empty device', async () => {
    const d = await open({ started: 0 });
    await submit();
    expect(d.confirm).not.toHaveBeenCalled();
    expect(d.onRestored).toHaveBeenCalledOnce();
  });

  it('explains a bad code and a failed save without reloading', async () => {
    const bad = await open({ read: null });
    await submit();
    expect(root.querySelector('.error').textContent).toMatch(/isn't complete/);
    const full = await open({ ok: false });
    await submit();
    expect(root.querySelector('.error').textContent).toMatch(/hasn't changed/);
    expect(bad.onRestored).not.toHaveBeenCalled();
    expect(full.onRestored).not.toHaveBeenCalled();
  });
});
