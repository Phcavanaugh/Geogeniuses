/**
 * Christmas List 2026 — backend for a Google Sheet (geogeniuses.win/christmaslist2026).
 *
 * Tabs (the "setup" function creates and fills them the first time):
 *   People — Name | Group (Adults/Kids) | Gives to. Edit here to change names or pairings.
 *   Items  — written by the app. Leave it alone unless you mean to change something.
 *
 * The pairings live only in this Sheet, so they never appear in the public page code.
 *
 * Deploy: Deploy > New deployment > Web app, Execute as "Me", Who has access "Anyone".
 * Paste the web app URL (ends in /exec) into christmaslist2026/config.js.
 */

var PEOPLE = 'People';
var ITEMS = 'Items';
var ITEM_HEADERS = ['ID', 'Owner', 'Item', 'Link', 'Details', 'Added', 'Bought by', 'Bought at', 'Removed'];

// Pairings are left out of this public copy on purpose. Pete has the filled-in version
// to paste into Apps Script; or just type them into the People tab's "Gives to" column.
var START_PAIRS = { Adults: [], Kids: [] };

/** Run once from the editor (choose "setup", press Run). Safe to run again: it won't overwrite People. */
function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var p = ss.getSheetByName(PEOPLE) || ss.insertSheet(PEOPLE);
  if (p.getLastRow() < 2) {
    var rows = [['Name', 'Group', 'Gives to']];
    ['Adults', 'Kids'].forEach(function (g) {
      START_PAIRS[g].forEach(function (pr) { rows.push([pr[0], g, pr[1]]); });
    });
    p.getRange(1, 1, rows.length, 3).setValues(rows);
    p.setFrozenRows(1);
    p.getRange(1, 1, 1, 3).setFontWeight('bold');
  }
  itemsSheet_();
}

function itemsSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(ITEMS);
  if (!sh) {
    sh = ss.insertSheet(ITEMS);
    sh.getRange(1, 1, 1, ITEM_HEADERS.length).setValues([ITEM_HEADERS]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

function people_() {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(PEOPLE);
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, 3).getValues()
    .map(function (r) { return { name: String(r[0]).trim(), group: String(r[1]).trim() || 'Adults', givesTo: String(r[2]).trim() }; })
    .filter(function (r) { return r.name; });
}
function person_(name) {
  var all = people_();
  for (var i = 0; i < all.length; i++) if (all[i].name === name) return all[i];
  return null;
}

function items_() {
  var sh = itemsSheet_();
  if (sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, ITEM_HEADERS.length).getValues().map(function (r, i) {
    return {
      row: i + 2, id: String(r[0]), owner: String(r[1]), text: String(r[2]), link: String(r[3]), details: String(r[4]),
      added: r[5] instanceof Date ? r[5].getTime() : Number(r[5]) || 0,
      boughtBy: String(r[6]), removed: r[8] === true || String(r[8]).toUpperCase() === 'TRUE'
    };
  });
}
function publicItem_(it) {
  return { id: it.id, owner: it.owner, text: it.text, link: it.link, details: it.details, added: it.added, boughtBy: it.boughtBy, removed: it.removed };
}

function doGet(e) {
  var q = (e && e.parameter) || {};
  if (q.action === 'people') {
    return json_({ ok: true, people: people_().map(function (p) { return { name: p.name, group: p.group }; }) });
  }
  if (q.action === 'recipient') {
    var me = person_(String(q.name || ''));
    return json_(me ? { ok: true, recipient: me.givesTo } : { ok: false, error: 'Name not found.' });
  }
  if (q.action === 'items') {
    // Removed items are only sent if someone already bought them, so the buyer still sees them.
    var list = items_().filter(function (it) { return !it.removed || it.boughtBy; }).map(publicItem_);
    return json_({ ok: true, items: list });
  }
  return json_({ ok: true, message: 'Christmas List 2026 is running.' });
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var b = JSON.parse((e.postData && e.postData.contents) || '{}');
    var who = String(b.name || '').trim();
    if (!person_(who)) return json_({ ok: false, error: 'Pick your name first.' });
    var sh = itemsSheet_();

    if (b.action === 'add') {
      var owner = String(b.owner || who).trim();
      if (!person_(owner)) return json_({ ok: false, error: 'Unknown list.' });
      var text = clip_(b.text, 200);
      if (!text) return json_({ ok: false, error: 'Type what you want first.' });
      var id = Utilities.getUuid().slice(0, 8);
      sh.appendRow([id, owner, text, clip_(b.link, 500), clip_(b.details, 400), new Date(), '', '', false]);
      return json_({ ok: true, id: id });
    }

    var it = find_(String(b.id || ''));
    if (!it) return json_({ ok: false, error: 'That item is gone. Refresh and try again.' });

    if (b.action === 'edit') {
      if (it.owner !== who) return json_({ ok: false, error: 'Only ' + it.owner + ' can edit that.' });
      var t = clip_(b.text, 200);
      if (!t) return json_({ ok: false, error: 'The item can\'t be blank.' });
      sh.getRange(it.row, 3, 1, 3).setValues([[t, clip_(b.link, 500), clip_(b.details, 400)]]);
      return json_({ ok: true });
    }
    if (b.action === 'remove') {
      if (it.owner !== who) return json_({ ok: false, error: 'Only ' + it.owner + ' can remove that.' });
      sh.getRange(it.row, 9).setValue(true);
      return json_({ ok: true });
    }
    if (b.action === 'buy') {
      if (it.owner === who) return json_({ ok: false, error: 'No peeking at your own list!' });
      if (it.boughtBy && it.boughtBy !== who) return json_({ ok: false, error: 'Someone already got this one.' });
      sh.getRange(it.row, 7, 1, 2).setValues([[who, new Date()]]);
      return json_({ ok: true });
    }
    if (b.action === 'unbuy') {
      if (it.boughtBy !== who) return json_({ ok: false, error: 'Only the person who checked it can uncheck it.' });
      sh.getRange(it.row, 7, 1, 2).setValues([['', '']]);
      return json_({ ok: true });
    }
    return json_({ ok: false, error: 'Unknown action.' });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function find_(id) {
  var all = items_();
  for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i];
  return null;
}
function clip_(v, n) { return String(v == null ? '' : v).trim().slice(0, n); }
function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
