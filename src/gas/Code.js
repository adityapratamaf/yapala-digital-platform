/**
 * YAPALA Digital Platform – backend Google Apps Script (spike, D-061).
 *
 * - doGet()  : menyajikan frontend (dist/index.html hasil build single-file, D-021).
 * - api()    : pintu tunggal untuk google.script.run (OQ-001 → D-061).
 *              Menerima (operation, payloadJson) dan mengembalikan JSON envelope
 *              { success, code?, message, data, meta, errors? } sesuai api-contract.md §3.
 * - Logika bisnis berada di Server.js (global YDP, hasil bundle src/gas/server/index.js).
 *
 * Akses spike: web app "Execute as: Me" + "Who has access: Only myself" (appsscript.json).
 * Tidak ada credential di frontend. Validasi bisnis diulang di sini (bukan hanya di UI).
 */

var SPREADSHEET_ID_KEY = 'SPREADSHEET_ID';
var LOCK_WAIT_MS = 15000;

function doGet() {
  return HtmlService.createHtmlOutputFromFile('index')
    .setTitle('YAPALA Digital Platform')
    // HtmlService mengabaikan <meta name="viewport"> di file HTML (README §3.4).
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT);
}

/**
 * Dipanggil frontend lewat google.script.run.api(operation, payloadJson).
 * @param {string} operation  mis. "equipment_variant.list"
 * @param {string} payloadJson JSON payload (string agar tipe data tidak berubah di perjalanan)
 * @return {string} JSON envelope
 */
function api(operation, payloadJson) {
  var started = Date.now();
  try {
    var payload = payloadJson ? JSON.parse(payloadJson) : {};
    var user = currentUser_();

    if (operation === 'current_user.get') {
      return JSON.stringify(YDP.ok(user, 'Data pengguna berhasil diambil.'));
    }

    var isWrite = YDP.WRITE_OPERATIONS.indexOf(operation) >= 0;
    var lock = null;
    if (isWrite) {
      // D-026 + LockService: hanya satu perubahan diproses pada satu waktu.
      lock = LockService.getScriptLock();
      if (!lock.tryLock(LOCK_WAIT_MS)) {
        return JSON.stringify(YDP.fail('CONFLICT', 'Sistem sedang memproses perubahan lain. Silakan coba lagi.'));
      }
    }
    try {
      var ss = getSpreadsheet_();
      var db = loadDb_(ss);
      var result = YDP.handle(operation, payload, db, user);
      if (isWrite && result.response.success && result.changedTables.length) {
        saveTables_(ss, result.db, result.changedTables);
        SpreadsheetApp.flush();
      }
      console.log(operation + ' ' + (result.response.success ? 'OK' : result.response.code) + ' ' + (Date.now() - started) + 'ms');
      return JSON.stringify(result.response);
    } finally {
      if (lock) lock.releaseLock();
    }
  } catch (err) {
    console.error('api ' + operation + ' gagal: ' + (err && err.stack ? err.stack : err));
    var message = err && err.ydpSetup ? err.message : 'Terjadi kesalahan pada server. Silakan coba lagi.';
    return JSON.stringify(YDP.fail('SERVER_ERROR', message));
  }
}

/** Pengguna dari sesi Google (bukan dari client). Role belum ada (RBAC belum diputuskan). */
function currentUser_() {
  var email = Session.getActiveUser().getEmail() || Session.getEffectiveUser().getEmail() || 'pemilik';
  return { id: email, name: email, role_name: 'Pemilik (spike)', is_simulated: false };
}

function getSpreadsheet_() {
  var id = PropertiesService.getScriptProperties().getProperty(SPREADSHEET_ID_KEY);
  if (!id) {
    var e = new Error('Database belum disiapkan. Jalankan fungsi setupYdp() dari editor Apps Script.');
    e.ydpSetup = true;
    throw e;
  }
  return SpreadsheetApp.openById(id);
}

/** Baca semua tabel dari sheet. */
function loadDb_(ss) {
  var db = {};
  YDP.TABLES.forEach(function (table) {
    var name = YDP.SCHEMA[table].sheet;
    var sheet = ss.getSheetByName(name);
    if (!sheet) {
      var e = new Error('Sheet ' + name + ' tidak ditemukan. Jalankan fungsi setupYdp() dari editor Apps Script.');
      e.ydpSetup = true;
      throw e;
    }
    db[table] = YDP.fromValues(table, sheet.getDataRange().getDisplayValues());
  });
  return db;
}

/** Tulis ulang tabel yang berubah (dipanggil di bawah lock). Semua sel berformat teks. */
function saveTables_(ss, db, tables) {
  tables.forEach(function (table) {
    writeTable_(ss.getSheetByName(YDP.SCHEMA[table].sheet), table, db[table]);
  });
}

function writeTable_(sheet, table, list) {
  var header = YDP.headerFor(table);
  var values = [header].concat(YDP.toRows(table, list));
  sheet.clearContents();
  sheet.getRange(1, 1, values.length, header.length).setNumberFormat('@').setValues(values);
  sheet.setFrozenRows(1);
}
