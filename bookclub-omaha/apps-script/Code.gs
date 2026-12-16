/**
 * Books, Bourbon & Beer, Omaha (Chewy's Hui) — backend for a Google Sheet (geogeniuses.win/bookclub-omaha).
 *
 * Tabs (the "setup" function creates them the first time):
 *   Members   — one name per row, IN HOSTING ORDER. The app suggests whoever comes after the last host.
 *   Emeritus  — former members. They can see everything, enter prescores and be scored, but don't schedule or host.
 *   History   — every meeting: number, year, month, book, author, host, whiskey and quote (both optional). Seeded with meetings I–XXV.
 *               The app adds a row when a host locks in a date.
 *   Scores    — 0–100 scores by meeting number. Seeded with every score from the old "Chewy's Hui Book Club" sheet.
 *   Prescores — 0–100 scores going in, before the discussion. Starts empty: the old sheet didn't have them.
 *               For meetings set up in the app they stay hidden until someone certifies them at the meeting.
 *   Reveals   — written by the app: which meetings' prescores have been certified and revealed.
 *   Meetings  — written by the app: upcoming meetings, the nights offered, the locked-in date.
 *   Responses — written by the app: one row per person per meeting with their answers.
 *
 * Deploy: Deploy > New deployment > Web app, Execute as "Me", Who has access "Anyone".
 * Paste the web app URL (ends in /exec) into bookclub-omaha/config.js.
 */

var MEMBERS = 'Members', EMERITUS = 'Emeritus', HISTORY = 'History', SCORES = 'Scores', PRESCORES = 'Prescores', REVEALS = 'Reveals', MEETINGS = 'Meetings', RESPONSES = 'Responses';
var START_MEMBERS = ['Chewy', 'Mark', 'Buey', 'Rob', 'Andy', 'Matt'];
var START_EMERITUS = ['Jon'];
var HISTORY_HEADERS = ['#', 'Year', 'Month', 'Book', 'Author', 'Host', 'Meeting ID', 'Whiskey', 'Quote'];
var SCORE_HEADERS = ['#', 'Name', 'Score', 'Updated'];
var PRESCORE_HEADERS = ['#', 'Name', 'Prescore', 'Updated'];
var REVEAL_HEADERS = ['#', 'Revealed at', 'By'];
var MEETING_HEADERS = ['ID', 'Host', 'Book', 'Author', 'Time', 'Notes', 'Dates offered', 'Locked date', 'Status', 'Created', 'Updated', 'Whiskey'];
var RESPONSE_HEADERS = ['Meeting ID', 'Name', 'Answers', 'Note', 'Updated'];
var ANSWERS = { yes: 1, maybe: 1, no: 1 };

// From the old "Chewy's Hui Book Club" sheet: history [#, year, month, book, author, host, quote]; scores [#, name, score].
// Meeting XXV (Dec 29, 2026) was already set, so it goes in as a locked-in meeting too.
var SEED = {"history":[[1,2024,6,"The Orphan Master's Son","Adam Johnson","Chewy",""],[2,2024,7,"Birnam Wood","Eleanor Catton","Mark",""],[3,2024,9,"Wayward Pines","Blake Crouch","Buey","“I feel bad that I enjoyed it.” — Buey"],[4,2024,10,"Boy Swallows Universe","Trent Dalton","Rob",""],[5,2024,11,"The Satanic Verses","Salman Rushdie","Andy",""],[6,2024,12,"Tender Is the Flesh","Agustina Bazterrica","Jon",""],[7,2025,1,"The Empusium","Olga Tokarczuk","Chewy",""],[8,2025,2,"O Beautiful","Jung Yun","Mark",""],[9,2025,4,"Child 44","Tom Rob Smith","Buey",""],[10,2025,5,"Never Let Me Go","Kazuo Ishiguro","Rob",""],[11,2025,6,"You Dreamed of Empires","Álvaro Enrigue","Andy",""],[12,2025,8,"Erasure","Percival Everett","Matt",""],[13,2025,10,"A Gentleman in Moscow","Amor Towles","Chewy",""],[14,2025,11,"The Women","Kristin Hannah","Mark","“Profoundly shallow” — Mark"],[15,2025,12,"James","Percival Everett","Buey","“Lazy book” — Buey"],[16,2026,1,"North Woods","Daniel Mason","Rob","Still have some gristle in my sausage"],[17,2026,2,"The Nickel Boys","Colson Whitehead","Andy",""],[18,2026,4,"The Natural","Bernard Malamud","Matt",""],[19,2026,5,"Titanium Noir","Nick Harkaway","Chewy",""],[20,2026,7,"The Every","Dave Eggers","Mark",""],[21,2026,8,"The Ministry of Time","Kaliane Bradley","Buey",""],[22,2026,9,"The Dog Stars","Peter Heller","Rob",""],[23,2026,10,"Monstrilio","Gerardo Sámano Córdova","Andy",""],[24,2026,11,"One Hundred Years of Solitude","Gabriel García Márquez","Matt",""],[25,2026,12,"A Masterpiece of Violence","Jordan Harper","Chewy",""]],"scores":[[1,"Andy",85],[1,"Rob",60],[1,"Mark",71],[1,"Chewy",75],[1,"Buey",65],[2,"Andy",78],[2,"Rob",70],[2,"Mark",74],[2,"Chewy",70],[2,"Buey",80],[3,"Andy",43],[3,"Rob",75],[3,"Mark",53],[3,"Chewy",55],[3,"Buey",25],[4,"Andy",72],[4,"Rob",70],[4,"Mark",77],[4,"Chewy",64],[4,"Buey",65],[5,"Andy",79],[5,"Rob",66.6],[5,"Mark",69],[5,"Chewy",71],[5,"Buey",21],[6,"Andy",54],[6,"Rob",81],[6,"Mark",80],[6,"Chewy",72],[6,"Buey",35],[6,"Jon",81],[7,"Andy",73],[7,"Rob",62],[7,"Mark",70],[7,"Chewy",50],[7,"Jon",32],[8,"Andy",79],[8,"Rob",78],[8,"Mark",82],[8,"Chewy",75],[8,"Buey",60],[8,"Jon",86],[9,"Andy",61],[9,"Rob",60],[9,"Mark",63],[9,"Chewy",70],[9,"Buey",75],[9,"Jon",52],[9,"Matt",70],[10,"Andy",73],[10,"Rob",72],[10,"Mark",61],[10,"Chewy",60],[10,"Jon",69],[10,"Matt",80],[11,"Andy",83],[11,"Rob",55],[11,"Mark",72],[11,"Chewy",65],[11,"Buey",70],[11,"Matt",79],[12,"Andy",87],[12,"Rob",89],[12,"Mark",64],[12,"Chewy",79],[12,"Buey",65],[12,"Matt",85],[13,"Andy",68],[13,"Rob",85],[13,"Mark",78],[13,"Chewy",85],[13,"Buey",76],[13,"Matt",80],[14,"Andy",19],[14,"Rob",39],[14,"Mark",57],[14,"Chewy",48],[14,"Buey",75],[14,"Matt",55],[15,"Andy",78],[15,"Rob",75],[15,"Mark",83],[15,"Chewy",75],[15,"Buey",62],[15,"Matt",80],[16,"Andy",92],[16,"Rob",88],[16,"Mark",82],[16,"Chewy",86],[16,"Matt",87],[17,"Andy",58],[17,"Rob",62],[17,"Mark",63],[17,"Chewy",60],[17,"Matt",60],[18,"Andy",70],[18,"Rob",63],[18,"Mark",60],[18,"Chewy",66],[18,"Buey",75],[18,"Matt",72],[19,"Andy",54],[19,"Rob",65],[19,"Mark",62],[19,"Chewy",85],[19,"Buey",75],[19,"Matt",60],[20,"Andy",82],[20,"Rob",79],[20,"Mark",87],[20,"Chewy",85],[20,"Matt",82],[21,"Andy",58],[21,"Rob",50],[21,"Mark",62],[21,"Chewy",35],[21,"Buey",72],[21,"Matt",55],[22,"Andy",63],[22,"Rob",84],[22,"Mark",64],[22,"Chewy",75],[22,"Buey",73],[22,"Matt",75],[23,"Andy",87],[23,"Rob",91],[23,"Mark",59],[23,"Chewy",80],[23,"Matt",87],[24,"Rob",75],[24,"Mark",65],[24,"Chewy",69],[24,"Matt",82]]};
var SEED_MEETING = { id: 'omaha025', n: 25, date: '2026-12-29' };

/** Run once from the editor (choose "setup", press Run). Safe to run again: it never overwrites a tab that has data. */
function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var m = ss.getSheetByName(MEMBERS) || ss.insertSheet(MEMBERS);
  if (m.getLastRow() < 2) {
    var rows = [['Name (hosting order)']].concat(START_MEMBERS.map(function (n) { return [n]; }));
    m.getRange(1, 1, rows.length, 1).setValues(rows);
    m.getRange(1, 1).setFontWeight('bold');
    m.setFrozenRows(1);
  }
  var em = ss.getSheetByName(EMERITUS) || ss.insertSheet(EMERITUS);
  if (em.getLastRow() < 2) {
    var er = [['Name']].concat(START_EMERITUS.map(function (n) { return [n]; }));
    em.getRange(1, 1, er.length, 1).setValues(er);
    em.getRange(1, 1).setFontWeight('bold');
    em.setFrozenRows(1);
  }
  var h = sheet_(HISTORY, HISTORY_HEADERS, false);
  if (h.getLastRow() < 2) {
    var hr = SEED.history.map(function (r) {
      return [r[0], r[1], r[2], r[3], r[4], r[5], r[0] === SEED_MEETING.n ? SEED_MEETING.id : '', '', r[6] || ''];
    });
    h.getRange(2, 4, hr.length, 2).setNumberFormat('@');
    h.getRange(2, 9, hr.length, 1).setNumberFormat('@');
    h.getRange(2, 1, hr.length, HISTORY_HEADERS.length).setValues(hr);
  }
  var s = sheet_(SCORES, SCORE_HEADERS, false);
  if (s.getLastRow() < 2) {
    var sr = SEED.scores.map(function (r) { return r.concat(['']); });
    s.getRange(2, 1, sr.length, SCORE_HEADERS.length).setValues(sr);
  }
  sheet_(PRESCORES, PRESCORE_HEADERS, false);
  sheet_(REVEALS, REVEAL_HEADERS, false);
  var mt = sheet_(MEETINGS, MEETING_HEADERS, true);
  if (mt.getLastRow() < 2) {
    var sm = SEED.history.filter(function (r) { return r[0] === SEED_MEETING.n; })[0];
    if (sm) writeMeeting_({ id: SEED_MEETING.id, host: sm[5], book: sm[3], author: sm[4], time: '', notes: '',
      dates: [SEED_MEETING.date], locked: SEED_MEETING.date, status: 'set', created: new Date().toISOString(), whiskey: '' });
  }
  // Tabs made by an earlier version: add the Whiskey column header.
  if (!str_(h.getRange(1, 8).getValue())) h.getRange(1, 8).setValue('Whiskey').setFontWeight('bold');
  if (!str_(h.getRange(1, 9).getValue())) h.getRange(1, 9).setValue('Quote').setFontWeight('bold');
  if (!str_(mt.getRange(1, 12).getValue())) { mt.getRange(1, 12).setValue('Whiskey').setFontWeight('bold'); mt.getRange(1, 12, mt.getMaxRows(), 1).setNumberFormat('@'); }
  sheet_(RESPONSES, RESPONSE_HEADERS, true);
  var old = ss.getSheetByName('Sheet1');
  if (old && old.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(old);
}

function sheet_(name, headers, asText) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    // Plain text so Sheets never turns "2027-01-14" into a date or "19:00" into a time.
    if (asText) sh.getRange(1, 1, sh.getMaxRows(), headers.length).setNumberFormat('@');
    sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

function str_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  return String(v == null ? '' : v).trim();
}
function clip_(v, n) { return String(v == null ? '' : v).trim().slice(0, n); }
function isDate_(s) { return /^\d{4}-\d{2}-\d{2}$/.test(s); }
function rows_(sh, width) {
  return sh.getLastRow() < 2 ? [] : sh.getRange(2, 1, sh.getLastRow() - 1, width).getValues();
}

function members_() {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(MEMBERS);
  if (!sh || sh.getLastRow() < 2) return START_MEMBERS.slice();
  return rows_(sh, 1).map(function (r) { return str_(r[0]); }).filter(function (n) { return n; });
}

function emeritus_() {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(EMERITUS);
  if (!sh || sh.getLastRow() < 2) return [];
  var active = members_();
  return rows_(sh, 1).map(function (r) { return str_(r[0]); }).filter(function (n) { return n && active.indexOf(n) < 0; });
}

function history_() {
  return rows_(sheet_(HISTORY, HISTORY_HEADERS, false), HISTORY_HEADERS.length).map(function (r, i) {
    return { row: i + 2, n: Number(r[0]) || 0, year: Number(r[1]) || 0, month: Number(r[2]) || 0,
      book: str_(r[3]), author: str_(r[4]), host: str_(r[5]), meetingId: str_(r[6]), whiskey: str_(r[7]), quote: str_(r[8]) };
  }).filter(function (h) { return h.n > 0; });
}

function scores_(tab) {
  var name = tab || SCORES;
  return rows_(sheet_(name, name === PRESCORES ? PRESCORE_HEADERS : SCORE_HEADERS, false), 4).map(function (r, i) {
    var v = parseFloat(String(r[2]).replace(/[^\d.]/g, ''));
    return { row: i + 2, n: Number(r[0]) || 0, name: str_(r[1]), score: isNaN(v) ? null : v };
  }).filter(function (x) { return x.n > 0 && x.name && x.score !== null; });
}

function meetings_() {
  return rows_(sheet_(MEETINGS, MEETING_HEADERS, true), MEETING_HEADERS.length).map(function (r, i) {
    return {
      row: i + 2, id: str_(r[0]), host: str_(r[1]), book: str_(r[2]), author: str_(r[3]), time: str_(r[4]), notes: str_(r[5]),
      dates: str_(r[6]).split(/[,\s]+/).filter(isDate_).sort(),
      locked: isDate_(str_(r[7])) ? str_(r[7]) : '', status: str_(r[8]) || 'open', created: str_(r[9]), whiskey: str_(r[11])
    };
  }).filter(function (m) { return m.id; });
}
function writeMeeting_(m) {
  var sh = sheet_(MEETINGS, MEETING_HEADERS, true);
  var row = [m.id, m.host, m.book, m.author, m.time, m.notes, m.dates.join(', '), m.locked, m.status, m.created, new Date().toISOString(), m.whiskey || ''];
  var at = m.row || sh.getLastRow() + 1;
  sh.getRange(at, 1, 1, row.length).setNumberFormat('@').setValues([row]);
}

function responses_() {
  return rows_(sheet_(RESPONSES, RESPONSE_HEADERS, true), RESPONSE_HEADERS.length).map(function (r, i) {
    var answers = {};
    str_(r[2]).split(',').forEach(function (pair) {
      var p = pair.split(':');
      var d = (p[0] || '').trim(), a = (p[1] || '').trim();
      if (isDate_(d) && ANSWERS[a]) answers[d] = a;
    });
    return { row: i + 2, meetingId: str_(r[0]), name: str_(r[1]), answers: answers, note: str_(r[3]) };
  }).filter(function (x) { return x.meetingId && x.name; });
}

function revealed_() {
  var set = {};
  rows_(sheet_(REVEALS, REVEAL_HEADERS, false), 1).forEach(function (r) { if (Number(r[0])) set[Number(r[0])] = true; });
  return set;
}
/** Old meetings (no app meeting ID) are always open; app meetings open once certified. */
function isRevealedFn_(hist) {
  var rev = revealed_(), fromApp = {};
  hist.forEach(function (h) { if (h.meetingId) fromApp[h.n] = true; });
  return function (n) { return !fromApp[n] || !!rev[n]; };
}

/** Keep the History tab in step with a meeting's locked date. */
function syncHistory_(m) {
  var sh = sheet_(HISTORY, HISTORY_HEADERS, false);
  var all = history_();
  var mine = all.filter(function (h) { return h.meetingId === m.id; })[0];
  if (!m.locked || m.status === 'cancelled') {
    if (mine) sh.deleteRow(mine.row);
    return;
  }
  var y = Number(m.locked.slice(0, 4)), mo = Number(m.locked.slice(5, 7));
  var n = mine ? mine.n : all.reduce(function (a, h) { return Math.max(a, h.n); }, 0) + 1;
  var at = mine ? mine.row : sh.getLastRow() + 1;
  sh.getRange(at, 4, 1, 2).setNumberFormat('@');
  sh.getRange(at, 8, 1, 2).setNumberFormat('@');
  var whiskey = m.whiskey || (mine && mine.whiskey) || '';
  var quote = (mine && mine.quote) || '';
  sh.getRange(at, 1, 1, HISTORY_HEADERS.length).setValues([[n, y, mo, m.book, m.author, m.host, m.id, whiskey, quote]]);
}

function doGet(e) {
  var q = (e && e.parameter) || {};
  if (q.action === 'all') {
    var hist = history_();
    var open = isRevealedFn_(hist);
    var me = str_(q.name);
    var pres = scores_(PRESCORES);
    return json_({
      ok: true,
      members: members_(),
      emeritus: emeritus_(),
      history: hist.map(function (h) { return { n: h.n, year: h.year, month: h.month, book: h.book, author: h.author, host: h.host, meetingId: h.meetingId, whiskey: h.whiskey, quote: h.quote }; }),
      scores: scores_().map(function (x) { return [x.n, x.name, x.score]; }),
      // Hidden prescores are left out, except your own; prescoreStatus says who has entered one.
      prescores: pres.filter(function (x) { return open(x.n) || (me && x.name === me); }).map(function (x) { return [x.n, x.name, x.score]; }),
      prescoreStatus: pres.filter(function (x) { return !open(x.n); }).map(function (x) { return [x.n, x.name]; }),
      revealed: Object.keys(revealed_()).map(Number),
      meetings: meetings_().filter(function (m) { return m.status !== 'cancelled'; }).map(function (m) {
        return { id: m.id, host: m.host, book: m.book, author: m.author, time: m.time, notes: m.notes, dates: m.dates, locked: m.locked, status: m.status, created: m.created, whiskey: m.whiskey };
      }),
      responses: responses_().map(function (x) { return { meetingId: x.meetingId, name: x.name, answers: x.answers, note: x.note }; })
    });
  }
  return json_({ ok: true, message: 'Books, Bourbon & Beer, Omaha is running.' });
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var b = JSON.parse((e.postData && e.postData.contents) || '{}');
    var who = str_(b.name);
    var members = members_();
    var emeritus = emeritus_();
    var isMember = members.indexOf(who) >= 0, isEmeritus = emeritus.indexOf(who) >= 0;
    if (!isMember && !isEmeritus) return json_({ ok: false, error: 'Pick your name first.' });
    var now = new Date().toISOString();
    // Emeritus members can score, prescore, certify and add whiskey, but scheduling is for current members.
    var scoringActions = { whiskey: 1, prescore: 1, reveal: 1, scoresheet: 1, score: 1 };
    if (!isMember && !scoringActions[b.action]) return json_({ ok: false, error: 'Scheduling is for current members.' });

    if (b.action === 'score') {
      var n = Number(b.n);
      if (!history_().some(function (h) { return h.n === n; })) return json_({ ok: false, error: 'Unknown meeting.' });
      var ss = sheet_(SCORES, SCORE_HEADERS, false);
      var mineS = rows_(ss, 2).map(function (r, i) { return { row: i + 2, n: Number(r[0]), name: str_(r[1]) }; })
        .filter(function (x) { return x.n === n && x.name === who; })[0];
      var raw = String(b.score == null ? '' : b.score).trim();
      if (raw === '') { if (mineS) ss.deleteRow(mineS.row); return json_({ ok: true }); }
      var sc = Math.round(parseFloat(raw) * 10000) / 10000;
      if (isNaN(sc) || sc < 0 || sc > 100) return json_({ ok: false, error: 'Scores go from 0 to 100.' });
      ss.getRange(mineS ? mineS.row : ss.getLastRow() + 1, 1, 1, SCORE_HEADERS.length).setValues([[n, who, sc, now]]);
      return json_({ ok: true });
    }

    if (b.action === 'whiskey') {
      var wn = Number(b.n), wv = clip_(b.whiskey, 100);
      var wh = history_().filter(function (h) { return h.n === wn; })[0];
      if (!wh) return json_({ ok: false, error: 'Unknown meeting.' });
      var hs = sheet_(HISTORY, HISTORY_HEADERS, false);
      hs.getRange(wh.row, 8).setNumberFormat('@').setValue(wv);
      var wm = wh.meetingId && findMeeting_(wh.meetingId);
      if (wm) { wm.whiskey = wv; writeMeeting_(wm); }
      return json_({ ok: true });
    }
    if (b.action === 'prescore') {
      var pn = Number(b.n);
      if (!history_().some(function (h) { return h.n === pn; })) return json_({ ok: false, error: 'That meeting needs a locked-in date first.' });
      var pr = String(b.score == null ? '' : b.score).trim();
      if (pr !== '') { var pf = parseFloat(pr); if (isNaN(pf) || pf < 0 || pf > 100) return json_({ ok: false, error: 'Scores go from 0 to 100.' }); }
      saveColumn_(PRESCORES, pn, [{ name: who, pre: pr }], 'pre', now);
      return json_({ ok: true });
    }
    if (b.action === 'reveal') {
      var rn = Number(b.n);
      if (!history_().some(function (h) { return h.n === rn; })) return json_({ ok: false, error: 'Unknown meeting.' });
      if (!revealed_()[rn]) sheet_(REVEALS, REVEAL_HEADERS, false).appendRow([rn, now, who]);
      return json_({ ok: true });
    }

    if (b.action === 'scoresheet') {
      var sn = Number(b.n);
      if (!history_().some(function (h) { return h.n === sn; })) return json_({ ok: false, error: 'Unknown meeting.' });
      var list = Array.isArray(b.rows) ? b.rows : [];
      for (var k = 0; k < list.length; k++) {
        var bad = [list[k].pre, list[k].score].some(function (v) {
          var t = String(v == null ? '' : v).trim(); if (t === '') return false;
          var f = parseFloat(t); return isNaN(f) || f < 0 || f > 100;
        });
        if (bad) return json_({ ok: false, error: 'Scores go from 0 to 100 (check ' + str_(list[k].name) + ').' });
      }
      saveColumn_(SCORES, sn, list, 'score', now);
      saveColumn_(PRESCORES, sn, list, 'pre', now);
      return json_({ ok: true });
    }

    if (b.action === 'create') {
      var host = str_(b.host) || who;
      if (members.indexOf(host) < 0) return json_({ ok: false, error: 'Unknown host.' });
      var dates = cleanDates_(b.dates);
      if (!dates.length) return json_({ ok: false, error: 'Pick at least one date.' });
      var id = Utilities.getUuid().slice(0, 8);
      writeMeeting_({ id: id, host: host, book: clip_(b.book, 150), author: clip_(b.author, 100), time: clip_(b.time, 40), notes: clip_(b.notes, 500),
        dates: dates, locked: '', status: 'open', created: now, whiskey: clip_(b.whiskey, 100) });
      return json_({ ok: true, id: id });
    }

    var m = findMeeting_(str_(b.id));
    if (!m) return json_({ ok: false, error: 'That meeting is gone. Refresh and try again.' });

    if (b.action === 'update') {
      var nd = cleanDates_(b.dates);
      if (!nd.length) return json_({ ok: false, error: 'Keep at least one date.' });
      var nh = str_(b.host) || m.host;
      if (members.indexOf(nh) < 0) return json_({ ok: false, error: 'Unknown host.' });
      m.host = nh; m.book = clip_(b.book, 150); m.author = clip_(b.author, 100); m.time = clip_(b.time, 40); m.notes = clip_(b.notes, 500); m.dates = nd; m.whiskey = clip_(b.whiskey, 100);
      if (nd.indexOf(m.locked) < 0) { m.locked = ''; m.status = 'open'; }
      writeMeeting_(m); syncHistory_(m);
      return json_({ ok: true });
    }
    if (b.action === 'respond') {
      var parts = [];
      var given = b.answers || {};
      m.dates.forEach(function (d) { if (ANSWERS[given[d]]) parts.push(d + ':' + given[d]); });
      var rs = sheet_(RESPONSES, RESPONSE_HEADERS, true);
      var mine = responses_().filter(function (x) { return x.meetingId === m.id && x.name === who; })[0];
      rs.getRange(mine ? mine.row : rs.getLastRow() + 1, 1, 1, RESPONSE_HEADERS.length).setNumberFormat('@')
        .setValues([[m.id, who, parts.join(', '), clip_(b.note, 300), now]]);
      return json_({ ok: true });
    }
    if (b.action === 'lock') {
      var d = str_(b.date);
      if (m.dates.indexOf(d) < 0) return json_({ ok: false, error: 'That date isn\'t one of the options.' });
      m.locked = d; m.status = 'set'; writeMeeting_(m); syncHistory_(m);
      return json_({ ok: true });
    }
    if (b.action === 'unlock') {
      m.locked = ''; m.status = 'open'; writeMeeting_(m); syncHistory_(m);
      return json_({ ok: true });
    }
    if (b.action === 'cancel') {
      m.status = 'cancelled'; writeMeeting_(m); syncHistory_(m);
      return json_({ ok: true });
    }
    return json_({ ok: false, error: 'Unknown action.' });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

/** Upsert one book's scores (or prescores) for many people at once. Blank = remove. */
function saveColumn_(tab, n, list, key, now) {
  var sh = sheet_(tab, tab === PRESCORES ? PRESCORE_HEADERS : SCORE_HEADERS, false);
  var existing = {};
  rows_(sh, 2).forEach(function (r, i) { if (Number(r[0]) === n) existing[str_(r[1])] = i + 2; });
  var appends = [], deletes = [];
  list.forEach(function (row) {
    var who = clip_(row.name, 40);
    if (!who) return;
    if (row[key] === undefined || row[key] === null) return; // not sent: leave as is (hidden prescores)
    var raw = String(row[key]).trim();
    var at = existing[who];
    if (raw === '') { if (at) deletes.push(at); return; }
    var v = Math.round(parseFloat(raw) * 10000) / 10000;
    if (at) sh.getRange(at, 1, 1, 4).setValues([[n, who, v, now]]);
    else appends.push([n, who, v, now]);
  });
  if (appends.length) sh.getRange(sh.getLastRow() + 1, 1, appends.length, 4).setValues(appends);
  deletes.sort(function (a, b) { return b - a; }).forEach(function (r) { sh.deleteRow(r); });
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
