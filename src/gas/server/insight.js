/**
 * AI Insight Laporan (D-127 s.d. D-129): bagian murni (tanpa API GAS) agar bisa diuji di Node.
 * - buildInsightInput : angka agregat dari report.* → objek ringkas TANPA nama orang/nomor HP (D-128).
 * - buildInsightPrompt: instruksi bahasa Indonesia + format JSON 4 bagian (satu panggilan per hari, D-127).
 * - parseInsightText  : validasi jawaban model → { inventaris, transaksi, opname, perawatan }.
 * Pemanggilan Gemini (UrlFetchApp), trigger harian, dan penyimpanan ada di src/gas/Insight.js.
 */

export const INSIGHT_SECTIONS = ['inventaris', 'transaksi', 'opname', 'perawatan'];
const POINT_MAX = 300;

const variantRef = (v) => ({ kode: v.variant_code, nama: v.name });

/**
 * @param report fungsi (operation, filter) → data report.* (sudah sukses)
 * @param filter { date_from, date_to } – 6 bulan terakhir, semua lokasi (D-127)
 */
export function buildInsightInput(report, filter) {
  const inv = report('report.inventory', filter);
  const trx = report('report.transactions', filter);
  const so = report('report.stock_opname', filter);
  const mnt = report('report.maintenance', filter);
  const today = filter.date_to;
  return {
    periode: { dari: filter.date_from, sampai: filter.date_to, lokasi: 'Semua lokasi' },
    inventaris: {
      ringkasan_saat_ini: inv.summary,
      tren_total_stok_per_bulan: inv.months.map((m, i) => ({ bulan: m, total: inv.trend.total[i] })),
      stok_per_status: inv.by_status,
      stok_per_kategori: inv.by_category.map((c) => ({ kategori: c.category.name, total: c.total })),
      barang_aktif_stok_tersedia_habis: inv.rows.filter((r) => r.is_active && r.stock.AVAILABLE === 0).map((r) => ({ kode: r.variant_code, nama: r.name, total: r.stock.total })),
    },
    transaksi: {
      ringkasan: trx.summary,
      per_bulan: trx.months.map((m, i) => ({ bulan: m, peminjaman: trx.per_month.loan[i], penggunaan: trx.per_month.usage[i] })),
      status: trx.by_status,
      barang_paling_sering_keluar: trx.top_items.map((t) => ({ ...variantRef(t.variant), unit: t.quantity })),
      // Tanpa nama peminjam (D-128).
      terlambat: trx.rows.filter((r) => r.is_overdue).map((r) => ({ nomor: r.transaction_number, jatuh_tempo: r.due_date, unit: r.unit_count })),
    },
    opname: {
      ringkasan: so.summary,
      hasil_per_opname: so.per_opname.map((o) => ({ nomor: o.opname_number, sesuai: o.match, kurang: o.short, disesuaikan: o.adjusted, lebih: o.over })),
      status: so.by_status,
      // Tanpa nama penyelenggara (D-128).
      berjalan: so.rows.filter((r) => r.status === 'COUNTING' || r.status === 'REVIEW').map((r) => ({ nomor: r.opname_number, status: r.status })),
    },
    perawatan: {
      ringkasan: mnt.summary,
      per_bulan: mnt.months.map((m, i) => ({ bulan: m, jumlah: mnt.per_month.count[i], biaya_rp: mnt.per_month.cost[i] })),
      hasil_unit: mnt.by_result,
      // Tanpa pelaksana/penanggung jawab (D-128).
      perlu_tindakan: mnt.rows.filter((r) => r.needs_action).map((r) => ({ nomor: r.maintenance_number, alasan: r.needs_action_reasons })),
    },
    tanggal_dibuat: today,
  };
}

export function buildInsightPrompt(input) {
  return [
    'Kamu adalah analis logistik untuk organisasi pecinta alam YAPALA.',
    'Buat ringkasan laporan dalam Bahasa Indonesia yang baku tetapi santai, untuk 4 bagian: inventaris, transaksi, opname (stock opname), perawatan.',
    'Aturan:',
    '- Tiap bagian berisi 3–4 poin; tiap poin SATU kalimat pendek dan memuat angka dari data.',
    '- Tiap bagian ditutup SATU saran tindakan singkat.',
    '- HANYA gunakan angka dan fakta yang ada di data. Jangan menebak, jangan menambah fakta, jangan menyebut nama orang.',
    '- Bila sebuah bagian tidak punya aktivitas, katakan apa adanya.',
    '- Sebut bulan dalam bahasa Indonesia (mis. "Desember 2026"), angka rupiah dengan format "Rp 85.000".',
    'Jawab HANYA dengan JSON valid (tanpa markdown) berbentuk:',
    '{"inventaris":{"points":["..."],"suggestion":"..."},"transaksi":{"points":["..."],"suggestion":"..."},"opname":{"points":["..."],"suggestion":"..."},"perawatan":{"points":["..."],"suggestion":"..."}}',
    '',
    'DATA:',
    JSON.stringify(input),
  ].join('\n');
}

const clean = (v) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, POINT_MAX);

/** Validasi jawaban model. Gagal → throw Error (dicatat sebagai FAILED, kartu nonaktif). */
export function parseInsightText(text) {
  const raw = String(text ?? '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```$/, '')
    .trim();
  let obj;
  try {
    obj = JSON.parse(raw);
  } catch {
    throw new Error('Jawaban AI bukan JSON yang valid.');
  }
  const out = {};
  INSIGHT_SECTIONS.forEach((key) => {
    const s = obj?.[key];
    const points = Array.isArray(s?.points) ? s.points.map(clean).filter(Boolean).slice(0, 4) : [];
    const suggestion = clean(s?.suggestion);
    if (!points.length || !suggestion) throw new Error(`Bagian "${key}" pada jawaban AI tidak lengkap.`);
    out[key] = { points, suggestion };
  });
  return out;
}
