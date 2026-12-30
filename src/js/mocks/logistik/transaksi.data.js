/**
 * Data contoh Transaksi (Fase 4) – dibangun dari inventaris contoh di inventaris.data.js.
 * Dijalankan lewat logika transaksi yang sama (create → return / cancel), sehingga stok,
 * nomor (LN-/US-YYYY-NNN), dan riwayat konsisten. BUKAN data asli.
 *
 * Catatan: tanggal tetap (Desember 2026); status "Terlambat" dihitung dari tanggal hari ini.
 * Varian yang angka stoknya dipakai tes otomatis (VAR-0001, -0002, -0004, -0006, -0008, -0015)
 * sengaja tidak dipakai, dan tidak ada barang Hilang (total stok tetap).
 *
 * items : Non-Serialized { variant_id, location_id, quantity } · Serialized { variant_id, units: n }
 *         (n unit Tersedia pertama berdasarkan kode unit).
 * return.lines[i] : hasil per item (urutan sama dengan items); tidak diisi = semua Baik.
 *   Non-Serialized → [{ condition, quantity, destination?, notes? }]
 *   Serialized     → [{ condition, destination?, notes? }] per unit (urutan unit yang keluar)
 */
export const sampleTransactions = [
  {
    at: '2026-12-02T08:15:00+07:00',
    data: {
      type: 'LOAN',
      borrower_name: 'Dimas Pratama',
      borrower_type: 'MEMBER',
      activity: 'Simulasi SAR',
      activity_location: 'Bumi Perkemahan Cikole, Lembang',
      transaction_date: '2026-12-02',
      due_date: '2026-12-06',
      notes: 'Simulasi pencarian dan pertolongan tingkat dasar.',
      pic_name: 'Dimas Pratama',
      pic_phone: '0812-1111-2233',
      items: [
        { variant_id: 'VAR-0012', units: 2 },
        { variant_id: 'VAR-0013', location_id: 'LOC-001', quantity: 2 },
      ],
    },
    return: { at: '2026-12-06T16:40:00+07:00', return_date: '2026-12-06', notes: 'Kembali lengkap dan bersih.' },
  },
  {
    at: '2026-12-10T07:30:00+07:00',
    data: {
      type: 'USAGE',
      borrower_name: 'Unit Pendidikan',
      borrower_type: 'ORGANIZATION',
      activity: 'Diklat Dasar Anggota',
      activity_location: 'Tebing Citatah, Bandung Barat',
      transaction_date: '2026-12-10',
      due_date: '2026-12-15',
      notes: 'Materi tali-temali dan rappelling.',
      pic_name: 'Salsabila Rahma',
      pic_phone: '0813-2222-3344',
      items: [
        { variant_id: 'VAR-0011', location_id: 'LOC-001', quantity: 30 },
        { variant_id: 'VAR-0007', location_id: 'LOC-001', quantity: 2 },
      ],
    },
    return: {
      at: '2026-12-15T17:05:00+07:00',
      return_date: '2026-12-15',
      notes: null,
      lines: [
        null,
        [
          { condition: 'GOOD', quantity: 1 },
          { condition: 'DAMAGED', quantity: 1, destination: 'MAINTENANCE', notes: 'Permukaan aus, perlu diperiksa sebelum dipakai lagi.' },
        ],
      ],
    },
  },
  {
    at: '2026-12-12T10:00:00+07:00',
    data: {
      type: 'LOAN',
      borrower_name: 'Fahri Alamsyah',
      borrower_type: 'MEMBER',
      activity: 'Kegiatan Mapala Sekolah',
      activity_location: null,
      transaction_date: '2026-12-12',
      due_date: '2026-12-14',
      notes: null,
      pic_name: null,
      pic_phone: null,
      items: [{ variant_id: 'VAR-0014', location_id: 'LOC-002', quantity: 1 }],
    },
    cancel: { at: '2026-12-12T13:20:00+07:00', reason: 'Kegiatan ditunda oleh pihak sekolah.' },
  },
  {
    at: '2026-12-20T06:45:00+07:00',
    data: {
      type: 'LOAN',
      borrower_name: 'Tim Ekspedisi',
      borrower_type: 'GROUP',
      activity: 'Ekspedisi Sungai Ciwulan',
      activity_location: 'Tasikmalaya',
      transaction_date: '2026-12-20',
      due_date: '2026-12-27',
      notes: 'Ekspedisi 7 hari, 8 orang.',
      pic_name: 'Fahri Alamsyah',
      pic_phone: '0857-3333-4455',
      items: [
        { variant_id: 'VAR-0009', units: 2 },
        { variant_id: 'VAR-0010', units: 3 },
        { variant_id: 'VAR-0013', location_id: 'LOC-001', quantity: 2 },
      ],
    },
  },
  {
    at: '2026-12-24T09:10:00+07:00',
    data: {
      type: 'LOAN',
      borrower_name: 'Salsabila Rahma',
      borrower_type: 'MEMBER',
      activity: 'Pendakian Gunung Ciremai',
      activity_location: 'Kuningan, Jawa Barat',
      transaction_date: '2026-12-24',
      due_date: '2027-01-03',
      notes: null,
      pic_name: 'Salsabila Rahma',
      pic_phone: '0821-4444-5566',
      items: [
        { variant_id: 'VAR-0003', location_id: 'LOC-001', quantity: 2 },
        { variant_id: 'VAR-0005', units: 1 },
        { variant_id: 'VAR-0012', units: 1 },
      ],
    },
  },
  {
    at: '2026-12-28T08:30:00+07:00',
    data: {
      type: 'USAGE',
      borrower_name: 'Rizki Maulana',
      borrower_type: 'MEMBER',
      activity: 'Latihan Panjat Tebing',
      activity_location: 'Tebing Citatah, Bandung',
      transaction_date: '2026-12-28',
      due_date: '2026-12-31',
      notes: 'Latihan rutin akhir tahun.',
      pic_name: 'Rizki Maulana',
      pic_phone: '0812-3456-7890',
      items: [
        { variant_id: 'VAR-0011', location_id: 'LOC-001', quantity: 40 },
        { variant_id: 'VAR-0003', location_id: 'LOC-002', quantity: 1 },
      ],
    },
  },
];
