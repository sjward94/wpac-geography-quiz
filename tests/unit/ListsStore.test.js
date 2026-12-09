import { describe, it, expect, beforeEach } from 'vitest';
import { ListsStore, listCategory, isListCategory, listIdOf } from '../../app/js/storage/ListsStore.js';

describe('ListsStore', () => {
  beforeEach(() => localStorage.clear());

  it('creates, renames, fills and deletes lists, persisting each change', () => {
    const s = new ListsStore(localStorage);
    const week1 = s.create('  Week 1  ');
    const subs = s.create('');
    expect([week1.name, subs.name]).toEqual(['Week 1', 'List 2']);
    s.toggle(week1.id, 'luzon-strait');
    s.addAll(subs.id, ['yulin', 'yulin', 'vilyuchinsk']);
    s.rename(subs.id, 'Sub bases');
    s.rename(subs.id, '   '); // blank names are ignored

    const reloaded = new ListsStore(localStorage);
    expect(reloaded.all().map((l) => [l.name, l.ids])).toEqual([['Week 1', ['luzon-strait']], ['Sub bases', ['yulin', 'vilyuchinsk']]]);
    expect(reloaded.listsWith('yulin').map((l) => l.name)).toEqual(['Sub bases']);

    reloaded.remove(week1.id);
    expect(new ListsStore(localStorage).all().map((l) => l.name)).toEqual(['Sub bases']);
  });

  it('never reuses an id after a delete', () => {
    const s = new ListsStore(localStorage);
    s.create('a');
    const b = s.create('b');
    s.remove(b.id);
    const c = s.create('c');
    expect(c.id).not.toBe(b.id);
    expect(new Set(s.all().map((l) => l.id)).size).toBe(s.all().length);
  });

  it('carries over the single v1.3 "My list"', () => {
    localStorage.setItem('wpac-quiz:my-list', JSON.stringify(['guam', 'hainan']));
    expect(new ListsStore(localStorage).all()).toEqual([{ id: 'l1', name: 'My list', ids: ['guam', 'hainan'] }]);
  });

  it('drops places that no longer exist in the data', () => {
    const s = new ListsStore(localStorage);
    const l = s.create('x');
    s.addAll(l.id, ['kept', 'gone']);
    expect(s.idsIn(l.id, { get: (id) => (id === 'kept' ? {} : undefined) })).toEqual(['kept']);
  });

  it('survives corrupt or blocked storage', () => {
    const s = new ListsStore({ getItem: () => '{oops', setItem: () => { throw new Error('blocked'); } });
    const l = s.create('x');
    expect(s.toggle(l.id, 'guam')).toBe(true);
  });

  it('encodes list menu categories', () => {
    expect(listCategory('l3')).toBe('list:l3');
    expect(isListCategory('list:l3')).toBe(true);
    expect(isListCategory('strait')).toBe(false);
    expect(listIdOf('list:l3')).toBe('l3');
  });
});
