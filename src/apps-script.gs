// Trade Journal: Google Apps Script backend.
// Paste into Extensions > Apps Script in your Google Sheet, then deploy as a
// Web app (Execute as: Me, Who has access: Anyone). See the README.
//
// Before you deploy: Project Settings > Script Properties > add KEY with a long random
// value (at least 24 characters; the app's Generate button makes one), and type the same
// value into the app. Every request must carry it (&key=...), so only someone who has both
// the URL and the key can read, change or clear the sheet. After 20 wrong keys the script
// refuses everything for 15 minutes.
// The key travels in the URL (JSONP cannot send headers), so it also shows up in Google's
// logs: change KEY in Script Properties and in the app if it ever leaks.

var MIN_KEY_LENGTH = 24;
var MAX_WRONG_KEYS = 20;
var LOCK_SECONDS = 900;

function doGet(e) {
  // Only a plain function name, so the reply can't carry other code.
  var cb = /^[A-Za-z_$][\w$]*$/.test(e.parameter.callback || '') ? e.parameter.callback : 'callback';

  // Checked first, before the sheet is touched. No KEY set means closed, not open.
  var key = PropertiesService.getScriptProperties().getProperty('KEY');
  var cache = CacheService.getScriptCache();
  if (cache.get('locked')) {
    return out(cb, { status: 'locked' });
  }
  if (!key) {
    return out(cb, { status: 'unauthorized' });
  }
  if (key.length < MIN_KEY_LENGTH) {
    return out(cb, { status: 'weak_key' });
  }
  if (!sameText(String(e.parameter.key || ''), key)) {
    var wrong = Number(cache.get('wrong') || 0) + 1;
    cache.put('wrong', String(wrong), LOCK_SECONDS);
    if (wrong >= MAX_WRONG_KEYS) {
      cache.put('locked', '1', LOCK_SECONDS);
    }
    return out(cb, { status: 'unauthorized' });
  }

  var payload = e.parameter.payload;
  var ss = SpreadsheetApp.getActiveSpreadsheet();

  // find or create the Trades sheet
  var sheet = ss.getSheetByName('Trades');
  if (!sheet) {
    var s = ss.getSheets()[0];
    s.setName('Trades');
    sheet = s;
  }

  if (payload) {
    var data;
    try {
      data = JSON.parse(decodeURIComponent(payload));
    } catch (err) {
      return out(cb, { status: 'bad_request' });
    }
    if (!data || typeof data !== 'object') {
      return out(cb, { status: 'bad_request' });
    }

    if (data.action === 'setup') {
      sheet.clearContents();
      sheet.appendRow(data.headers);
      var r = sheet.getRange(1, 1, 1, data.headers.length);
      r.setBackground('#2a2a2a');
      r.setFontColor('#c8f56a');
      r.setFontWeight('bold');
      r.setFontFamily('DM Mono');
      sheet.setFrozenRows(1);
      sheet.setColumnWidth(1, 180);
      for (var i = 2; i <= data.headers.length; i++) {
        sheet.setColumnWidth(i, 140);
      }
      return out(cb, { status: 'ok' });
    }

    if (data.action === 'append') {
      sheet.appendRow(data.row);
      return out(cb, { status: 'ok' });
    }

    if (data.action === 'update') {
      var id = data.row[0];
      var vals = sheet.getDataRange().getValues();
      for (var i = 1; i < vals.length; i++) {
        if (String(vals[i][0]) === String(id)) {
          sheet.getRange(i + 1, 1, 1, data.row.length).setValues([data.row]);
          return out(cb, { status: 'ok' });
        }
      }
      return out(cb, { status: 'not_found' });
    }

    if (data.action === 'delete') {
      var ids = sheet.getDataRange().getValues();
      for (var j = 1; j < ids.length; j++) {
        if (String(ids[j][0]) === String(data.id)) {
          sheet.deleteRow(j + 1);
          return out(cb, { status: 'ok' });
        }
      }
      return out(cb, { status: 'not_found' });
    }
  }

  var values = sheet.getDataRange().getDisplayValues();
  return out(cb, { values: values });
}

// Compares every character, so the time taken does not show how much of the key matched.
function sameText(a, b) {
  var diff = a.length ^ b.length;
  for (var i = 0; i < Math.max(a.length, b.length); i++) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}

function out(cb, data) {
  return ContentService
    .createTextOutput(cb + '(' + JSON.stringify(data) + ')')
    .setMimeType(ContentService.MimeType.JAVASCRIPT);
}
