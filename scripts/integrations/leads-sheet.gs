/**
 * طلبات موقع سين ← Google Sheet (seen-leads-sheet-crm-task.md، المرحلة 3).
 *
 * يُلصق في Extensions ← Apps Script داخل الشيت، وينشر كـ Web app
 * (README-leads.md). خادم سين يرسل:
 *   { secret, action: 'upsert' | 'delete', lead }
 * ويرد هذا السكربت { ok: true } أو { ok: false, error }.
 *
 * لا سر في هذا الملف: السر في Script Properties باسم SEEN_SECRET، ونفسه في
 * Vercel باسم LEADS_SHEET_SECRET.
 */
var SHEET_NAME = 'طلبات الموقع';
// ق3: هذي الحقول بس، وبهذا الترتيب.
var FIELDS = ['lead_id', 'date', 'source', 'name', 'phone', 'city', 'activity', 'interest', 'status'];
var HEADERS = ['رقم الطلب في سين', 'التاريخ (الرياض)', 'المصدر', 'الاسم', 'الجوال', 'المدينة', 'النشاط', 'الاهتمام', 'الحالة'];

function doPost(e) {
  var body;
  try {
    body = JSON.parse(e.postData.contents);
  } catch (err) {
    return reply_({ ok: false, error: 'bad request' });
  }
  var expected = PropertiesService.getScriptProperties().getProperty('SEEN_SECRET');
  if (!expected || !sameText_(String((body && body.secret) || ''), expected)) {
    return reply_({ ok: false, error: 'bad secret' });
  }
  var lead = body.lead || {};
  var id = String(lead.lead_id || '');
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    return reply_({ ok: false, error: 'bad request' });
  }
  if (body.action !== 'upsert' && body.action !== 'delete') {
    return reply_({ ok: false, error: 'bad request' });
  }

  // طلبين بنفس الوقت ما يتلخبطون: واحد ورا الثاني.
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return reply_({ ok: false, error: 'busy' });
  try {
    var sheet = leadsSheet_();
    var row = findRow_(sheet, id);
    if (body.action === 'upsert') {
      var values = FIELDS.map(function (f) { return asText_(lead[f]); });
      if (row) {
        sheet.getRange(row, 1, 1, FIELDS.length).setNumberFormat('@').setValues([values]);
      } else {
        // appendRow turns 0550000000 into 550000000: write the row as text instead.
        var next = sheet.getLastRow() + 1;
        sheet.getRange(next, 1, 1, FIELDS.length).setNumberFormat('@').setValues([values]);
      }
    } else if (row) {
      sheet.deleteRow(row);
    }
    return reply_({ ok: true });
  } catch (err) {
    return reply_({ ok: false, error: 'sheet error' });
  } finally {
    lock.releaseLock();
  }
}

/** ورقة «طلبات الموقع»، ولو مو موجودة يسويها بعناوينها، وكل خلاياها نص (عشان صفر الجوال). */
function leadsSheet_() {
  var book = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = book.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = book.insertSheet(SHEET_NAME);
    sheet.getRange(1, 1, sheet.getMaxRows(), FIELDS.length).setNumberFormat('@');
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight('bold');
    sheet.setFrozenRows(1);
    sheet.setRightToLeft(true);
  }
  return sheet;
}

/** رقم سطر الطلب (العمود A)، أو 0. */
function findRow_(sheet, id) {
  if (sheet.getLastRow() < 2) return 0;
  var cell = sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).createTextFinder(id).matchEntireCell(true).findNext();
  return cell ? cell.getRow() : 0;
}

/** نص كما هو. واللي يبدأ بـ = أو + أو - أو @ ما يصير معادلة (الاسم يكتبه الزائر). */
function asText_(value) {
  var text = value == null ? '' : String(value);
  return /^[=+\-@]/.test(text) ? "'" + text : text;
}

function sameText_(a, b) {
  if (a.length !== b.length) return false;
  var diff = 0;
  for (var i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function reply_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
