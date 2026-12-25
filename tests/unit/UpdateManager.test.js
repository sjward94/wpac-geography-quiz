import { describe, it, expect, vi } from 'vitest';
import { UpdateManager } from '../../app/js/pwa/UpdateManager.js';

function fakeSW({ waiting = null, controller = {} } = {}) {
  const listeners = {};
  const registration = {
    waiting,
    installing: null,
    active: controller,
    update: vi.fn(() => Promise.resolve()),
    addEventListener: (t, fn) => { listeners[`reg:${t}`] = fn; },
  };
  return {
    controller,
    listeners,
    registration,
    register: vi.fn(async () => registration),
    addEventListener: (t, fn) => { listeners[t] = fn; },
  };
}

function worker() {
  const w = { state: 'installing', handlers: [] };
  w.addEventListener = (t, fn) => w.handlers.push(fn);
  w.become = (s) => { w.state = s; w.handlers.forEach((h) => h()); };
  return w;
}

describe('UpdateManager', () => {
  it('announces an update already waiting when the page opens', async () => {
    const sw = fakeSW({ waiting: { postMessage: vi.fn() } });
    const onUpdateAvailable = vi.fn();
    await new UpdateManager(sw, { onUpdateAvailable, doc: document }).start();
    expect(onUpdateAvailable).toHaveBeenCalledTimes(1);
  });

  it('announces a newly installed worker, but not the very first install', async () => {
    const first = fakeSW({ controller: null });
    const onFirst = vi.fn();
    const m1 = new UpdateManager(first, { onUpdateAvailable: onFirst, doc: document });
    await m1.start();
    const w1 = worker();
    m1.watch(w1);
    w1.become('installed');
    expect(onFirst).not.toHaveBeenCalled();

    const sw = fakeSW();
    const onUpdate = vi.fn();
    const m2 = new UpdateManager(sw, { onUpdateAvailable: onUpdate, doc: document });
    await m2.start();
    const w2 = worker();
    m2.watch(w2);
    w2.become('installed');
    expect(onUpdate).toHaveBeenCalledTimes(1);
  });

  it('tells the waiting worker to take over, then reloads once', async () => {
    const waiting = { postMessage: vi.fn() };
    const sw = fakeSW({ waiting });
    const reload = vi.fn();
    const m = new UpdateManager(sw, { onUpdateAvailable: () => {}, reload, doc: document });
    await m.start();
    m.applyUpdate();
    expect(waiting.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
    sw.listeners.controllerchange();
    sw.listeners.controllerchange();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('checks for updates when the app returns to the foreground', async () => {
    const sw = fakeSW();
    await new UpdateManager(sw, { onUpdateAvailable: () => {}, doc: document }).start();
    document.dispatchEvent(new Event('visibilitychange'));
    expect(sw.registration.update).toHaveBeenCalled();
  });

  it('does not reload when the first offline copy takes over, only for later updates', async () => {
    const sw = fakeSW({ controller: null });
    const reload = vi.fn();
    await new UpdateManager(sw, { onUpdateAvailable: vi.fn(), reload, doc: document }).start();
    sw.listeners.controllerchange();
    expect(reload).not.toHaveBeenCalled();
    sw.listeners.controllerchange();
    expect(reload).toHaveBeenCalledOnce();
  });

  it('registers again when the first offline copy failed to download', async () => {
    const sw = fakeSW({ controller: null });
    const m = new UpdateManager(sw, { onUpdateAvailable: vi.fn(), doc: document });
    await m.start();
    await m.check('sw.js');
    expect(sw.register).toHaveBeenCalledTimes(2);
    expect(sw.registration.update).not.toHaveBeenCalled();
  });
});
