import { describe, it, expect, beforeEach, vi } from 'vitest';
import { MyListStore } from '../../app/js/storage/MyListStore.js';

describe('MyListStore', () => {
  beforeEach(() => localStorage.clear());

  it('toggles, persists and reloads starred ids', () => {
    const a = new MyListStore(localStorage);
    expect(a.toggle('luzon-strait')).toBe(true);
    a.addAll(['guam', 'luzon-strait']);
    expect(new MyListStore(localStorage).size).toBe(2);
    expect(a.toggle('guam')).toBe(false);
    expect(new MyListStore(localStorage).has('guam')).toBe(false);
  });

  it('drops ids that no longer exist in the data', () => {
    const s = new MyListStore(localStorage);
    s.addAll(['kept', 'gone']);
    expect(s.idsIn({ get: (id) => (id === 'kept' ? {} : undefined) })).toEqual(['kept']);
  });

  it('notifies listeners and survives corrupt or blocked storage', () => {
    const s = new MyListStore({ getItem: () => '{oops', setItem: () => { throw new Error('blocked'); } });
    const fn = vi.fn();
    s.onChange(fn);
    s.toggle('x');
    expect(s.has('x')).toBe(true);
    expect(fn).toHaveBeenCalledTimes(1);
  });
});
