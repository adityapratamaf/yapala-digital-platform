/**
 * Data contoh Stock Opname (D-106, D-114 #11) – diproses lewat handler stock_opname.* agar snapshot,
 * nomor, dan riwayat konsisten. Tidak ada Penyesuaian Stok → total stok tetap 156.
 * Varian dipilih agar tidak mengganggu tes: VAR-0006, VAR-0008 (Selesai, tidak terkunci), VAR-0007 (Selesai, lebih),
 * VAR-0014 @ Sekretariat (Review → terkunci), Draf & Batal tidak mengunci.
 *
 * data   : payload stock_opname.create
 * start  : { at } → Mulai Hitung
 * count  : { at, submit_at, lines: [{ diff? (Non-Serialized), missing? (Serialized), notes? }] } (urutan = urutan line)
 * finalize / cancel : { at, ... }
 */
export const sampleStockOpnames = [
  {
    at: '2026-06-10T09:00:00+07:00',
    data: {
      name: 'Stock Opname Semester 1',
      period_start: '2026-06-15',
      period_end: '2026-06-15',
      location_ids: ['LOC-001'],
      organizer_name: 'Dimas Pratama',
      description: 'Pencocokan stok Figure 8 dan Helm setelah kegiatan semester 1.',
      scope: 'SELECTED',
      variant_ids: ['VAR-0006', 'VAR-0008'],
    },
    start: { at: '2026-06-15T08:15:00+07:00' },
    count: { at: '2026-06-15T10:30:00+07:00', submit_at: '2026-06-15T10:45:00+07:00', lines: [{}, {}] },
    finalize: { at: '2026-06-15T15:20:00+07:00', summary_notes: 'Semua barang sesuai.' },
  },
  {
    at: '2026-11-05T09:00:00+07:00',
    data: {
      name: 'Opname Peralatan Climbing',
      period_start: '2026-11-10',
      period_end: '2026-11-10',
      location_ids: ['LOC-001'],
      organizer_name: 'Rani Kusuma',
      description: null,
      scope: 'SELECTED',
      variant_ids: ['VAR-0007'],
    },
    start: { at: '2026-11-10T08:00:00+07:00' },
    count: { at: '2026-11-10T11:00:00+07:00', submit_at: '2026-11-10T11:10:00+07:00', lines: [{ diff: 1, notes: 'Ada 1 Figure 8 tanpa label, akan ditambahkan lewat Tambah Stok.' }] },
    finalize: { at: '2026-11-10T13:00:00+07:00', summary_notes: 'Kelebihan 1 dicatat, ditambahkan manual.' },
  },
  {
    at: '2026-12-26T09:00:00+07:00',
    data: {
      name: 'Stock Opname Akhir Tahun 2026',
      period_start: '2026-12-27',
      period_end: '2026-12-31',
      location_ids: ['LOC-002'],
      organizer_name: 'Dimas Pratama',
      description: 'Pemeriksaan dan pencocokan stok di Sekretariat akhir tahun 2026.',
      scope: 'SELECTED',
      variant_ids: ['VAR-0014'],
    },
    start: { at: '2026-12-27T08:12:00+07:00' },
    count: { at: '2026-12-27T10:30:00+07:00', submit_at: '2026-12-27T15:20:00+07:00', lines: [{ diff: -1, notes: '1 kompor kemungkinan dibawa pengurus, masih dicari.' }] },
  },
  {
    at: '2026-12-18T09:00:00+07:00',
    data: {
      name: 'Opname Peralatan Camping',
      period_start: '2026-12-20',
      period_end: '2026-12-20',
      location_ids: ['LOC-001'],
      organizer_name: 'Rani Kusuma',
      description: null,
      scope: 'SELECTED',
      variant_ids: ['VAR-0013'],
    },
    cancel: { at: '2026-12-19T10:00:00+07:00', reason: 'Digabung ke stock opname akhir tahun.' },
  },
  {
    at: '2026-12-30T09:00:00+07:00',
    data: {
      name: 'Opname Sekretariat Januari',
      period_start: '2027-01-15',
      period_end: '2027-01-16',
      location_ids: ['LOC-002'],
      organizer_name: 'Dimas Pratama',
      description: 'Seluruh peralatan di Sekretariat.',
      scope: 'ALL_IN_LOCATIONS',
    },
  },
];
