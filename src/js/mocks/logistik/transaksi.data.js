/**
 * Data contoh transaksi (Peminjaman & Penggunaan) – SIMULASI (D-057).
 * Tujuan: memperlihatkan aturan D-056 (status ketersediaan Inventaris mengikuti transaksi)
 * sebelum menu Transaksi dirancang di Fase 4.
 *
 * - Struktur ini MINIMAL dan BUKAN struktur final; field, status, dan alur detail
 *   diputuskan di Fase 4 (OQ-LOG-004).
 * - Format nomor mengikuti contoh mockup (LN-YYYY-NNN); format final masih OPEN QUESTION.
 * - Isi diambil dari contoh di mockup Peminjaman (ui/module-logistik/peminjaman/).
 *
 * items:
 *   Non-Serialized → { variant_id, location_id, quantity }
 *   Serialized     → { variant_id, inventory_codes: [...] }
 * return_exceptions (hanya transaksi yang sudah kembali):
 *   { inventory_code | (variant_id, location_id, quantity), to: 'MAINTENANCE' | 'QUARANTINE', note }
 */
export const transactions = [
  {
    id: 'TRX-0047',
    number: 'LN-2026-047',
    transaction_type: 'LOAN',
    borrower_name: 'Rizki Maulana',
    notes: 'Latihan Panjat Tebing',
    loan_date: '2026-12-29',
    expected_return_date: '2027-01-03',
    returned_at: null,
    items: [
      { variant_id: 'VAR-0001', location_id: 'LOC-001', quantity: 2 },
      { variant_id: 'VAR-0004', inventory_codes: ['CAR-0001-01'] },
      { variant_id: 'VAR-0007', location_id: 'LOC-001', quantity: 1 },
    ],
  },
  {
    id: 'TRX-0045',
    number: 'LN-2026-045',
    transaction_type: 'LOAN',
    borrower_name: 'Salsabila Rahma',
    notes: 'Pendakian Gunung Ciremai',
    loan_date: '2026-12-24',
    expected_return_date: '2026-12-28',
    returned_at: null,
    items: [
      { variant_id: 'VAR-0009', inventory_codes: ['TEN-0001-01'] },
      { variant_id: 'VAR-0012', inventory_codes: ['TRP-0001-01', 'TRP-0001-02'] },
    ],
  },
  {
    id: 'TRX-0042',
    number: 'LN-2026-042',
    transaction_type: 'USAGE',
    borrower_name: 'Unit Pendidikan',
    notes: 'Diklat Dasar Anggota',
    loan_date: '2026-12-15',
    expected_return_date: '2027-01-05',
    returned_at: null,
    items: [
      { variant_id: 'VAR-0008', inventory_codes: ['HEL-0001-01', 'HEL-0001-02', 'HEL-0001-03'] },
      { variant_id: 'VAR-0013', location_id: 'LOC-001', quantity: 4 },
    ],
  },
  {
    id: 'TRX-0046',
    number: 'LN-2026-046',
    transaction_type: 'LOAN',
    borrower_name: 'Dimas Pratama',
    notes: 'Simulasi SAR',
    loan_date: '2026-12-18',
    expected_return_date: '2026-12-22',
    returned_at: '2026-12-22T16:00:00+07:00',
    items: [
      { variant_id: 'VAR-0002', location_id: 'LOC-001', quantity: 1 },
      { variant_id: 'VAR-0010', inventory_codes: ['HLP-0001-01'] },
    ],
    return_exceptions: [{ inventory_code: 'HLP-0001-01', to: 'MAINTENANCE', note: 'Saklar rusak saat dikembalikan' }],
  },
];
