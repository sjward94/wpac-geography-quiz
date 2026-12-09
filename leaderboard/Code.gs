/**
 * WPAC Geography unit leaderboard: a Google Apps Script web app over one Google Sheet.
 * Stores only: time, day, week, nickname, score, total, result squares and a random
 * device id (no names, emails or accounts). Setup: docs/leaderboard.md.
 *
 * POST (text/plain JSON): { day: "YYYY-MM-DD", nickname, score, total, marks, device }
 * GET ?week=YYYY-Www (optional): weekly totals, best first.
 */

var SHEET_NAME = 'Scores';
var HEADERS = ['Time', 'Day', 'Week', 'Nickname', 'Score', 'Total', 'Marks', 'Device'];
var NICKNAME = /^[A-Za-z0-9][A-Za-z0-9 _.']{1,19}$/; // no leading = + - @ (no spreadsheet formulas)
var DEVICE = /^[a-z0-9-]{8,40}$/;
var MARKS = /^[\u{1F7E9}\u{1F7E8}\u{1F7E5}]{0,20}$/u;
var TOP = 50;

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(5000);
  try {
    var entry = validateEntry(JSON.parse(e.postData.contents), todayKey(new Date()));
    if (entry.error) return json({ ok: false, error: entry.error });
    var sheet = scoresSheet();
    if (alreadyPosted(sheet.getDataRange().getValues(), entry)) return json({ ok: false, error: 'already-posted' });
    sheet.appendRow([new Date(), entry.day, isoWeek(entry.day), entry.nickname, entry.score, entry.total, entry.marks, entry.device]);
    return json({ ok: true, week: isoWeek(entry.day) });
  } catch (err) {
    return json({ ok: false, error: 'bad-request' });
  } finally {
    lock.releaseLock();
  }
}

function doGet(e) {
  var week = (e && e.parameter && e.parameter.week) || isoWeek(todayKey(new Date()));
  var values = scoresSheet().getDataRange().getValues();
  return json({ ok: true, week: week, rows: weeklyTotals(values.slice(1), week).slice(0, TOP) });
}

/** Checks a posted score. Days must be today or yesterday (time zones differ). */
function validateEntry(body, today) {
  if (!body || typeof body !== 'object') return { error: 'bad-request' };
  var nickname = String(body.nickname || '').trim().replace(/\s+/g, ' ');
  var score = Number(body.score);
  var total = Number(body.total);
  var day = String(body.day || '');
  if (!NICKNAME.test(nickname)) return { error: 'bad-nickname' };
  if (!DEVICE.test(String(body.device || ''))) return { error: 'bad-device' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Math.abs(dayNumber(day) - dayNumber(today)) > 1) return { error: 'bad-day' };
  if (total !== 10 || !(score >= 0 && score <= total) || Math.floor(score) !== score) return { error: 'bad-score' };
  var marks = String(body.marks || '');
  if (!MARKS.test(marks)) return { error: 'bad-marks' };
  return { day: day, nickname: nickname, score: score, total: total, marks: marks, device: String(body.device) };
}

/** One score per phone per day: the first try. */
function alreadyPosted(values, entry) {
  for (var i = 1; i < values.length; i++) {
    if (dayString(values[i][1]) === entry.day && String(values[i][7]) === entry.device) return true;
  }
  return false;
}

/** Sum of daily scores per nickname (case-insensitive) for one ISO week, best first; ties go to fewer days played. */
function weeklyTotals(rows, week) {
  var byName = {};
  rows.forEach(function (r) {
    if (String(r[2]) !== week) return;
    var key = String(r[3]).toLowerCase();
    var row = byName[key] || (byName[key] = { nickname: String(r[3]), points: 0, days: 0, perfect: 0 });
    row.points += Number(r[4]) || 0;
    row.days += 1;
    if (Number(r[4]) >= Number(r[5])) row.perfect += 1;
  });
  return Object.keys(byName).map(function (k) { return byName[k]; })
    .sort(function (a, b) { return b.points - a.points || a.days - b.days || a.nickname.localeCompare(b.nickname); });
}

/** ISO week of a "YYYY-MM-DD" day, e.g. "2026-W50". Weeks start on Monday. */
function isoWeek(day) {
  var p = day.split('-').map(Number);
  var d = new Date(Date.UTC(p[0], p[1] - 1, p[2]));
  var dow = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dow);
  var yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  var week = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return d.getUTCFullYear() + '-W' + (week < 10 ? '0' : '') + week;
}

function dayNumber(day) {
  var p = day.split('-').map(Number);
  return Date.UTC(p[0], p[1] - 1, p[2]) / 86400000;
}

/** Sheets may turn "2026-12-09" into a Date; read it back as a day key. */
function dayString(v) {
  if (v instanceof Date) return todayKey(v);
  return String(v);
}

function todayKey(date) {
  var pad = function (n) { return (n < 10 ? '0' : '') + n; };
  return date.getUTCFullYear() + '-' + pad(date.getUTCMonth() + 1) + '-' + pad(date.getUTCDate());
}

function scoresSheet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    sheet.getRange('B:B').setNumberFormat('@'); // keep days as text
  }
  return sheet;
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
