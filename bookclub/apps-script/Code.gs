/**
 * Books, Bourbon & Beer — scheduling backend for a Google Sheet (geogeniuses.win/bookclub).
 *
 * Tabs (the "setup" function creates them the first time):
 *   Members   — one name per row. Edit here to add or remove guys.
 *   Meetings  — written by the app: host, book, time, notes, the dates the host offered, the locked-in date.
 *   Responses — written by the app: one row per person per meeting with their answers.
 *
 * Deploy: Deploy > New deployment > Web app, Execute as "Me", Who has access "Anyone".
 * Paste the web app URL (ends in /exec) into bookclub/config.js.
 */

var MEMBERS = 'Members';
var MEETINGS = 'Meetings';
var RESPONSES = 'Responses';
var START_MEMBERS = ['Chris', 'Szymon', 'Pete', 'Jof', 'John', 'Brian', 'Joe', 'Dana'];
var MEETING_HEADERS = ['ID', 'Host', 'Book', 'Time', 'Notes', 'Dates offered', 'Locked date', 'Status', 'Created', 'Updated'];
var RESPONSE_HEADERS = ['Meeting ID', 'Name', 'Answers', 'Note', 'Updated'];
var ANSWERS = { yes: 1, maybe: 1, no: 1 };

/** Run once from the editor (choose "setup", press Run). Safe to run again. */
function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var m = ss.getSheetByName(MEMBERS) || ss.insertSheet(MEMBERS);
  if (m.getLastRow() < 2) {
    var rows = [['Name']].concat(START_MEMBERS.map(function (n) { return [n]; }));
    m.getRange(1, 1, rows.length, 1).setValues(rows);
    m.getRange(1, 1).setFontWeight('bold');
    m.setFrozenRows(1);
  }
  sheet_(MEETINGS, MEETING_HEADERS);
  sheet_(RESPONSES, RESPONSE_HEADERS);
  var old = ss.getSheetByName('Sheet1');
  if (old && old.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(old);
}

function sheet_(name, headers) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
    sh.setFrozenRows(1);
    // Plain text everywhere so Sheets never turns "2027-01-14" into a date or "7:00 PM" into a time.
    sh.getRange(1, 1, sh.getMaxRows(), headers.length).setNumberFormat('@');
  }
  return sh;
}

function str_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  return String(v == null ? '' : v).trim();
}
function clip_(v, n) { return String(v == null ? '' : v).trim().slice(0, n); }
function isDate_(s) { return /^\d{4}-\d{2}-\d{2}$/.test(s); }

function members_() {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(MEMBERS);
  if (!sh || sh.getLastRow() < 2) return START_MEMBERS.slice();
  return sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues()
    .map(function (r) { return str_(r[0]); })
    .filter(function (n) { return n; });
}

function meetings_() {
  var sh = sheet_(MEETINGS, MEETING_HEADERS);
  if (sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, MEETING_HEADERS.length).getValues().map(function (r, i) {
    return {
      row: i + 2, id: str_(r[0]), host: str_(r[1]), book: str_(r[2]), time: str_(r[3]), notes: str_(r[4]),
      dates: str_(r[5]).split(/[,\s]+/).filter(isDate_).sort(),
      locked: isDate_(str_(r[6])) ? str_(r[6]) : '', status: str_(r[7]) || 'open',
      created: str_(r[8])
    };
  }).filter(function (m) { return m.id; });
}

function responses_() {
  var sh = sheet_(RESPONSES, RESPONSE_HEADERS);
  if (sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, RESPONSE_HEADERS.length).getValues().map(function (r, i) {
    var answers = {};
    str_(r[2]).split(',').forEach(function (pair) {
      var p = pair.split(':');
      var d = (p[0] || '').trim(), a = (p[1] || '').trim();
      if (isDate_(d) && ANSWERS[a]) answers[d] = a;
    });
    return { row: i + 2, meetingId: str_(r[0]), name: str_(r[1]), answers: answers, note: str_(r[3]), updated: str_(r[4]) };
  }).filter(function (x) { return x.meetingId && x.name; });
}

function publicMeeting_(m) {
  return { id: m.id, host: m.host, book: m.book, time: m.time, notes: m.notes, dates: m.dates, locked: m.locked, status: m.status, created: m.created };
}

function doGet(e) {
  var q = (e && e.parameter) || {};
  if (q.action === 'all') {
    return json_({
      ok: true,
      members: members_(),
      meetings: meetings_().filter(function (m) { return m.status !== 'cancelled'; }).map(publicMeeting_),
      responses: responses_().map(function (x) { return { meetingId: x.meetingId, name: x.name, answers: x.answers, note: x.note, updated: x.updated }; })
    });
  }
  return json_({ ok: true, message: 'Books, Bourbon & Beer scheduler is running.' });
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var b = JSON.parse((e.postData && e.postData.contents) || '{}');
    var who = str_(b.name);
    var members = members_();
    if (members.indexOf(who) < 0) return json_({ ok: false, error: 'Pick your name first.' });
    var now = new Date().toISOString();

    if (b.action === 'create') {
      var host = str_(b.host) || who;
      if (members.indexOf(host) < 0) return json_({ ok: false, error: 'Unknown host.' });
      var dates = cleanDates_(b.dates);
      if (!dates.length) return json_({ ok: false, error: 'Pick at least one date.' });
      var id = Utilities.getUuid().slice(0, 8);
      var sh = sheet_(MEETINGS, MEETING_HEADERS);
      var row = [id, host, clip_(b.book, 150), clip_(b.time, 40), clip_(b.notes, 500), dates.join(', '), '', 'open', now, now];
      var r = sh.getLastRow() + 1;
      sh.getRange(r, 1, 1, row.length).setNumberFormat('@').setValues([row]);
      return json_({ ok: true, id: id });
    }

    var m = findMeeting_(str_(b.id));
    if (!m) return json_({ ok: false, error: 'That meeting is gone. Refresh and try again.' });
    var ms = sheet_(MEETINGS, MEETING_HEADERS);

    if (b.action === 'update') {
      var nd = cleanDates_(b.dates);
      if (!nd.length) return json_({ ok: false, error: 'Keep at least one date.' });
      var nh = str_(b.host) || m.host;
      if (members.indexOf(nh) < 0) return json_({ ok: false, error: 'Unknown host.' });
      var lockedKeep = nd.indexOf(m.locked) >= 0 ? m.locked : '';
      ms.getRange(m.row, 2, 1, 9).setNumberFormat('@').setValues([[
        nh, clip_(b.book, 150), clip_(b.time, 40), clip_(b.notes, 500), nd.join(', '), lockedKeep, lockedKeep ? 'set' : 'open', m.created, now
      ]]);
      return json_({ ok: true });
    }
    if (b.action === 'respond') {
      var parts = [];
      var given = b.answers || {};
      m.dates.forEach(function (d) { if (ANSWERS[given[d]]) parts.push(d + ':' + given[d]); });
      var rs = sheet_(RESPONSES, RESPONSE_HEADERS);
      var mine = responses_().filter(function (x) { return x.meetingId === m.id && x.name === who; })[0];
      var vals = [[m.id, who, parts.join(', '), clip_(b.note, 300), now]];
      var at = mine ? mine.row : rs.getLastRow() + 1;
      rs.getRange(at, 1, 1, RESPONSE_HEADERS.length).setNumberFormat('@').setValues(vals);
      return json_({ ok: true });
    }
    if (b.action === 'lock') {
      var d = str_(b.date);
      if (m.dates.indexOf(d) < 0) return json_({ ok: false, error: 'That date isn\'t one of the options.' });
      ms.getRange(m.row, 7, 1, 2).setNumberFormat('@').setValues([[d, 'set']]);
      ms.getRange(m.row, 10).setNumberFormat('@').setValue(now);
      return json_({ ok: true });
    }
    if (b.action === 'unlock') {
      ms.getRange(m.row, 7, 1, 2).setNumberFormat('@').setValues([['', 'open']]);
      ms.getRange(m.row, 10).setNumberFormat('@').setValue(now);
      return json_({ ok: true });
    }
    if (b.action === 'cancel') {
      ms.getRange(m.row, 8).setNumberFormat('@').setValue('cancelled');
      ms.getRange(m.row, 10).setNumberFormat('@').setValue(now);
      return json_({ ok: true });
    }
    return json_({ ok: false, error: 'Unknown action.' });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function cleanDates_(list) {
  var seen = {};
  return (Array.isArray(list) ? list : []).map(str_).filter(function (d) {
    if (!isDate_(d) || seen[d]) return false;
    seen[d] = true;
    return true;
  }).sort().slice(0, 40);
}

function findMeeting_(id) {
  var all = meetings_();
  for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i];
  return null;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
