import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';

/** Loads leaderboard/Code.gs with fake Google services, the way Apps Script runs it. */
function loadScript() {
  const rows = [];
  const sheet = {
    getLastRow: () => rows.length,
    appendRow: (r) => rows.push(r),
    getRange: () => ({ setNumberFormat: () => {} }),
    getDataRange: () => ({ getValues: () => rows.map((r) => [...r]) }),
  };
  const ctx = {
    rows,
    SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: () => sheet, insertSheet: () => sheet }) },
    LockService: { getScriptLock: () => ({ waitLock: () => {}, releaseLock: () => {} }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (text) => ({ text, setMimeType() { return this; } }) },
  };
  vm.createContext(ctx);
  vm.runInContext(readFileSync(resolve(process.cwd(), 'leaderboard/Code.gs'), 'utf8'), ctx);
  return ctx;
}

const today = new Date().toISOString().slice(0, 10);
const post = (gs, body) => JSON.parse(gs.doPost({ postData: { contents: JSON.stringify(body) } }).text);
const entry = (over = {}) => ({ day: today, nickname: 'Sub Hunter', score: 8, total: 10, marks: '🟩🟩🟥', device: 'abcd-1234-efgh', ...over });

describe('leaderboard Apps Script', () => {
  let gs;
  beforeEach(() => { gs = loadScript(); });

  it('works out ISO weeks (Monday start, year edges)', () => {
    expect(gs.isoWeek('2026-12-07')).toBe('2026-W50'); // Monday
    expect(gs.isoWeek('2026-12-13')).toBe('2026-W50'); // Sunday
    expect(gs.isoWeek('2026-12-14')).toBe('2026-W51');
    expect(gs.isoWeek('2027-01-01')).toBe('2026-W53');
  });

  it('rejects bad nicknames, days, scores and spreadsheet formulas', () => {
    expect(gs.validateEntry(entry({ nickname: '=HYPERLINK("x")' }), today).error).toBe('bad-nickname');
    expect(gs.validateEntry(entry({ nickname: 'a' }), today).error).toBe('bad-nickname');
    expect(gs.validateEntry(entry({ day: '2020-01-01' }), today).error).toBe('bad-day');
    expect(gs.validateEntry(entry({ score: 11 }), today).error).toBe('bad-score');
    expect(gs.validateEntry(entry({ score: 7.5 }), today).error).toBe('bad-score');
    expect(gs.validateEntry(entry({ marks: '<script>' }), today).error).toBe('bad-marks');
    expect(gs.validateEntry(entry({ nickname: '  Sub   Hunter ' }), today).nickname).toBe('Sub Hunter');
  });

  it('takes one score per phone per day and totals the week by nickname', () => {
    expect(post(gs, entry())).toMatchObject({ ok: true });
    expect(post(gs, entry({ score: 10 }))).toEqual({ ok: false, error: 'already-posted' });
    post(gs, entry({ device: 'other-phone-1', nickname: 'Bubblehead', score: 10, marks: '' }));
    const board = JSON.parse(gs.doGet({ parameter: {} }).text);
    expect(board.rows.map((r) => [r.nickname, r.points, r.days, r.perfect])).toEqual([['Bubblehead', 10, 1, 1], ['Sub Hunter', 8, 1, 0]]);
    expect(gs.rows[0]).toEqual(['Time', 'Day', 'Week', 'Nickname', 'Score', 'Total', 'Marks', 'Device']);
  });

  it('answers garbage with an error instead of throwing', () => {
    expect(JSON.parse(gs.doPost({ postData: { contents: 'not json' } }).text)).toEqual({ ok: false, error: 'bad-request' });
  });
});
