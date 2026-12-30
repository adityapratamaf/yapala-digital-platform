/**
 * Persiapan database Google Sheets (D-061). Jalankan SEKALI dari editor Apps Script:
 *   pilih fungsi `setupYdp` → Run → izinkan akses.
 *
 * - Membuat Spreadsheet "YDP Logistik – Data" di Drive pemilik bila belum ada,
 *   dan menyimpan ID-nya di Script Properties (SPREADSHEET_ID). Tidak ada ID di kode.
 * - Membuat sheet per tabel beserta header.
 * - Mengisi data contoh (sama dengan mock frontend) HANYA bila semua sheet data masih kosong.
 * Aman dijalankan ulang: tidak menimpa data yang sudah ada.
 */
function setupYdp() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty(SPREADSHEET_ID_KEY);
  var ss;
  if (id) {
    ss = SpreadsheetApp.openById(id);
  } else {
    ss = SpreadsheetApp.create('YDP Logistik – Data');
    props.setProperty(SPREADSHEET_ID_KEY, ss.getId());
  }

  var created = [];
  YDP.TABLES.forEach(function (table) {
    var name = YDP.SCHEMA[table].sheet;
    if (!ss.getSheetByName(name)) {
      var sheet = ss.insertSheet(name);
      writeTable_(sheet, table, []);
      created.push(name);
    }
  });
  var defaultSheet = ss.getSheetByName('Sheet1') || ss.getSheetByName('Lembar1');
  if (defaultSheet && ss.getSheets().length > 1) ss.deleteSheet(defaultSheet);

  var empty = YDP.TABLES.every(function (table) {
    return ss.getSheetByName(YDP.SCHEMA[table].sheet).getLastRow() <= 1;
  });
  if (empty) {
    var seed = YDP.buildSeedDb();
    YDP.TABLES.forEach(function (table) {
      writeTable_(ss.getSheetByName(YDP.SCHEMA[table].sheet), table, seed[table]);
    });
    console.log('Data contoh diisi.');
  }

  console.log('Spreadsheet: ' + ss.getUrl());
  console.log('Sheet baru: ' + (created.length ? created.join(', ') : '-'));
  return ss.getUrl();
}

/**
 * ⚠️ MENGHAPUS SELURUH DATA di semua sheet YDP lalu mengisi ulang data contoh.
 * Dipakai saat struktur/format data contoh berubah (mis. D-062: format kode katalog baru).
 * Hanya untuk tahap spike/pengembangan – JANGAN dijalankan bila sudah berisi data asli.
 */
function resetDataContohYdp() {
  var ss = getSpreadsheet_();
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var seed = YDP.buildSeedDb();
    YDP.TABLES.forEach(function (table) {
      var name = YDP.SCHEMA[table].sheet;
      var sheet = ss.getSheetByName(name) || ss.insertSheet(name);
      writeTable_(sheet, table, seed[table]);
    });
    SpreadsheetApp.flush();
    console.log('Data contoh diisi ulang: ' + ss.getUrl());
  } finally {
    lock.releaseLock();
  }
}
