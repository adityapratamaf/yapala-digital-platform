/**
 * AI Insight Laporan – job harian (D-127 s.d. D-129).
 *
 * Persiapan (sekali, lihat docs/deploy-gas.md):
 *   1. Script Properties: GEMINI_API_KEY (dari Google AI Studio) dan GEMINI_MODEL (nama model Flash gratis).
 *   2. Jalankan pasangTriggerInsightYdp() dari editor → ringkasan dibuat otomatis tiap hari ±06.00 WIB.
 *   3. (Opsional) jalankan buatInsightYdp() untuk membuat ringkasan hari ini sekarang juga.
 *
 * - API key hanya ada di Script Properties (server), tidak pernah dikirim ke frontend.
 * - Data yang dikirim: angka agregat + kode/nama barang + nomor dokumen, TANPA nama orang/nomor HP (D-128).
 * - Gagal (kuota habis, key salah, jawaban tidak valid) → baris FAILED; kartu di Laporan nonaktif (fallback).
 * - Halaman Laporan hanya membaca hasil (operasi report.insight); tidak pernah memanggil AI.
 */

var INSIGHT_KEEP_ROWS = 30;

/** Buat ringkasan AI hari ini dan simpan ke sheet AI_INSIGHTS. Dipanggil trigger harian atau manual. */
function buatInsightYdp() {
  var props = PropertiesService.getScriptProperties();
  var key = props.getProperty('GEMINI_API_KEY');
  var model = props.getProperty('GEMINI_MODEL');
  var ss = getSpreadsheet_();
  var now = new Date();
  var today = Utilities.formatDate(now, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  var at = Utilities.formatDate(now, Session.getScriptTimeZone(), "yyyy-MM-dd'T'HH:mm:ssXXX");
  var record = { id: 'AIN-' + today.replace(/-/g, '') + '-' + Utilities.formatDate(now, Session.getScriptTimeZone(), 'HHmmss'), generated_date: today, generated_at: at, period_from: '', period_to: '', status: 'FAILED', model: model || '', sections: null, error: '' };

  try {
    if (!key || !model) throw new Error('GEMINI_API_KEY / GEMINI_MODEL belum diisi di Script Properties.');
    var built = YDP.insightPrompt(loadDb_(ss), today);
    record.period_from = built.filter.date_from;
    record.period_to = built.filter.date_to;
    var text = callGemini_(key, model, built.prompt);
    record.sections = YDP.parseInsightText(text);
    record.status = 'OK';
    console.log('AI Insight dibuat untuk ' + today + ' (' + model + ').');
  } catch (err) {
    record.error = String(err && err.message ? err.message : err).slice(0, 500);
    console.error('AI Insight gagal: ' + record.error);
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var db = loadDb_(ss);
    var rows = (db.aiInsights || []).concat([record]);
    rows = rows.slice(Math.max(0, rows.length - INSIGHT_KEEP_ROWS));
    writeTable_(ss.getSheetByName(YDP.SCHEMA.aiInsights.sheet), 'aiInsights', rows);
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
  return record.status;
}

/** Panggil Gemini API (generateContent). Kode HTTP non-200 → error (mis. 429 = kuota habis). */
function callGemini_(key, model, prompt) {
  var url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent';
  var res = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    headers: { 'x-goog-api-key': key },
    payload: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.3, responseMimeType: 'application/json' },
    }),
    muteHttpExceptions: true,
  });
  var code = res.getResponseCode();
  if (code === 429) throw new Error('Kuota Gemini habis (HTTP 429).');
  if (code !== 200) throw new Error('Gemini API HTTP ' + code + ': ' + res.getContentText().slice(0, 300));
  var json = JSON.parse(res.getContentText());
  var parts = json && json.candidates && json.candidates[0] && json.candidates[0].content && json.candidates[0].content.parts;
  if (!parts || !parts.length) throw new Error('Jawaban Gemini kosong.');
  return parts.map(function (p) { return p.text || ''; }).join('');
}

/** Pasang trigger harian ±06.00 (zona waktu project: Asia/Jakarta). Aman dijalankan ulang. */
function pasangTriggerInsightYdp() {
  hapusTriggerInsightYdp();
  ScriptApp.newTrigger('buatInsightYdp').timeBased().everyDays(1).atHour(6).nearMinute(0).create();
  console.log('Trigger AI Insight terpasang: tiap hari sekitar 06.00 WIB.');
}

/** Hapus trigger harian AI Insight (mematikan fitur). */
function hapusTriggerInsightYdp() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'buatInsightYdp') ScriptApp.deleteTrigger(t);
  });
}
