import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SessionOutbox } from '../../app/js/sessions/SessionOutbox.js';
import { SessionStore } from '../../app/js/sessions/SessionStore.js';

const entry = (code) => ({ payload: { code, answers: [] }, title: `Drill ${code}`, result: { score: 10, total: 20 } });

describe('SessionOutbox', () => {
  let store, submit, onSettled, outbox;
  beforeEach(() => {
    localStorage.clear();
    store = new SessionStore(localStorage);
    submit = vi.fn();
    onSettled = vi.fn();
    outbox = new SessionOutbox({ client: { submit }, store, onSettled });
  });

  it('saves the result before sending it', async () => {
    let savedDuringSend;
    submit.mockImplementation(async () => { savedDuringSend = new SessionStore(localStorage).pending.length; return { ok: true }; });
    await outbox.add(entry('AAAAA'));
    expect(savedDuringSend).toBe(1);
    expect(store.pending).toEqual([]);
    expect(store.doneFor('AAAAA')).toEqual({ score: 10, total: 20 });
  });

  it('keeps it through network trouble, and drops it with a report when the server refuses', async () => {
    submit.mockResolvedValue({ ok: false, error: 'network' });
    await outbox.add(entry('AAAAA'));
    expect(store.pending).toHaveLength(1);
    expect(onSettled).not.toHaveBeenCalled();
    submit.mockResolvedValue({ ok: false, error: 'closed' });
    await outbox.flush();
    expect(store.pending).toEqual([]);
    expect(store.doneFor('AAAAA')).toBeUndefined();
    expect(onSettled).toHaveBeenCalledWith(entry('AAAAA'), { ok: false, error: 'closed' });
  });

  it('sends a result once when two triggers overlap', async () => {
    let finish;
    submit.mockReturnValue(new Promise((r) => { finish = r; }));
    const first = outbox.add(entry('AAAAA'));
    const second = outbox.flush();
    finish({ ok: true });
    await Promise.all([first, second]);
    expect(submit).toHaveBeenCalledTimes(1);
    expect(onSettled).toHaveBeenCalledTimes(1);
  });
});
