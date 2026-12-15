import { describe, it, expect } from 'vitest';
import { validateNote, readNotes, noteFields } from '../../app/js/data/placeNotes.js';

describe('validateNote', () => {
  it('accepts any subset of the known fields', () => {
    expect(validateNote({ say: 'tsoo-GAH-roo', why: 'Chokepoint.' })).toEqual([]);
  });

  it('rejects unknown fields, empty text and non-objects', () => {
    expect(validateNote({ sae: 'x' })).toEqual(['unknown field "sae"']);
    expect(validateNote({ say: '  ' })).toEqual(['say must be non-empty text']);
    expect(validateNote({ trivia: 3 })).toEqual(['trivia must be non-empty text']);
    expect(validateNote(['say'])).toEqual(['note must be an object']);
  });
});

describe('readNotes', () => {
  it('keeps valid notes and reports bad ones', () => {
    const warnings = [];
    const notes = readNotes({ notes: { a: { say: 'AY' }, b: { bogus: 'x' } } }, (w) => warnings.push(w));
    expect([...notes.keys()]).toEqual(['a']);
    expect(warnings).toEqual(['Note "b" skipped: unknown field "bogus"']);
  });

  it('treats a missing file as no notes', () => {
    expect(readNotes(null).size).toBe(0);
  });
});

describe('noteFields', () => {
  const note = { say: 'SAY', origin: 'ORIGIN', trivia: 'TRIVIA', why: 'WHY', tip: 'TIP' };

  it('maps note fields onto location fields', () => {
    expect(noteFields({}, note)).toEqual({ pronunciation: 'SAY', nameOrigin: 'ORIGIN', trivia: 'TRIVIA', significance: 'WHY', mnemonic: 'TIP' });
  });

  it("lets the bank's own significance and mnemonic win", () => {
    const f = noteFields({ significance: 'BANK WHY', mnemonic: 'BANK TIP' }, note);
    expect(f.significance).toBe('BANK WHY');
    expect(f.mnemonic).toBe('BANK TIP');
  });

  it('adds nothing for a place with no note', () => {
    expect(noteFields({ significance: 'BANK WHY' }, undefined)).toEqual({});
  });
});
