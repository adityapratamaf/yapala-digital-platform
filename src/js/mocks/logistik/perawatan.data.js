/**
 * Data contoh Perawatan (Fase 5, D-096) – dibangun dari inventaris contoh SETELAH data contoh
 * Transaksi diproses. Dijalankan lewat logika perawatan yang sama (create → complete / cancel),
 * sehingga stok, nomor (PR-YYYY-NNN), dan riwayat konsisten. BUKAN data asli.
 *
 * Catatan:
 * - Varian yang angka stoknya dipakai tes otomatis (VAR-0001, -0002, -0004, -0006, -0007, -0008, -0015)
 *   sengaja tidak dipakai, dan tidak ada barang Dihapuskan (total stok tetap 156).
 * - "Perlu Tindakan" dihitung dari tanggal hari ini: PR-2026-004 (Terjadwal 27 Des, belum dimulai)
 *   dan PR-2026-001 (ada hasil Perlu Perbaikan yang belum ditindaklanjuti).
 *
 * items : Non-Serialized { variant_id, location_id, source, quantity } · Serialized { variant_id, units: n }
 *         (n unit Tersedia pertama berdasarkan kode unit).
 * complete.lines[i] : hasil per item (urutan sama dengan items); tidak diisi = semua Layak, tanpa tindakan.
 */
const team = { executor_name: 'Tim Logistik YAPALA', pic_name: 'Dimas Pratama', pic_phone: '0812-1111-2233' };

export const sampleMaintenances = [
  {
    at: '2026-12-05T09:00:00+07:00',
    data: {
      status: 'IN_PROGRESS',
      maintenance_type: 'INSPECTION',
      name: 'Pemeriksaan Rutin Tali Dinamis',
      priority: 'HIGH',
      scheduled_date: '2026-12-05',
      target_date: '2026-12-06',
      description: 'Pemeriksaan selubung dan inti tali sebelum Diklat Dasar.',
      ...team,
      work_location: 'Gudang Logistik YAPALA',
      plan_notes: 'Periksa per 10 m, tandai bagian yang aus.',
      next_maintenance_date: null,
      cost: null,
      items: [{ variant_id: 'VAR-0011', location_id: 'LOC-001', source: 'AVAILABLE', quantity: 20, planned_action: 'NONE' }],
    },
    complete: {
      at: '2026-12-06T15:30:00+07:00',
      completed_date: '2026-12-06',
      result_summary: '18 m layak, 2 m selubung aus dan perlu perbaikan.',
      follow_up: 'Potong dan ganti bagian yang aus.',
      lines: [
        [
          { result: 'FIT', action: 'CLEANING', quantity: 18 },
          { result: 'NEEDS_REPAIR', action: 'NONE', quantity: 2, notes: 'Selubung aus di dua titik.' },
        ],
      ],
    },
  },
  {
    at: '2026-12-16T08:30:00+07:00',
    data: {
      status: 'IN_PROGRESS',
      maintenance_type: 'CLEANING',
      name: 'Pembersihan Sleeping Bag',
      priority: 'NORMAL',
      scheduled_date: '2026-12-16',
      target_date: '2026-12-17',
      description: 'Pencucian setelah kegiatan Simulasi SAR.',
      executor_name: 'Laundry Outdoor Bandung',
      pic_name: 'Salsabila Rahma',
      pic_phone: '0813-2222-3344',
      work_location: 'Laundry Outdoor Bandung',
      plan_notes: null,
      next_maintenance_date: null,
      cost: 60000,
      items: [{ variant_id: 'VAR-0013', location_id: 'LOC-001', source: 'AVAILABLE', quantity: 2, planned_action: 'CLEANING' }],
    },
    complete: {
      at: '2026-12-17T16:00:00+07:00',
      completed_date: '2026-12-17',
      result_summary: 'Bersih dan kering, siap dipakai.',
      lines: [[{ result: 'FIT', action: 'CLEANING', quantity: 2 }]],
    },
  },
  {
    at: '2026-12-29T10:00:00+07:00',
    data: {
      status: 'IN_PROGRESS',
      maintenance_type: 'REPAIR',
      name: 'Perbaikan Pengunci Trekking Pole',
      priority: 'HIGH',
      scheduled_date: '2026-12-29',
      target_date: '2027-01-05',
      description: 'Pengunci (flick lock) longgar setelah dipakai.',
      ...team,
      work_location: 'Gudang Logistik YAPALA',
      plan_notes: 'Kencangkan baut pengunci, ganti bila retak.',
      next_maintenance_date: null,
      cost: 25000,
      items: [{ variant_id: 'VAR-0012', units: 1, planned_action: 'REPAIR' }],
    },
  },
  {
    at: '2026-12-20T11:00:00+07:00',
    data: {
      status: 'SCHEDULED',
      maintenance_type: 'INSPECTION',
      name: 'Pemeriksaan Tenda Dome',
      priority: 'NORMAL',
      scheduled_date: '2026-12-27',
      target_date: '2026-12-28',
      description: 'Cek frame, flysheet, dan resleting.',
      ...team,
      work_location: 'Sekretariat YAPALA',
      plan_notes: null,
      next_maintenance_date: null,
      cost: null,
      items: [{ variant_id: 'VAR-0009', units: 1, planned_action: 'NONE' }],
    },
  },
  {
    at: '2026-12-30T09:15:00+07:00',
    data: {
      status: 'SCHEDULED',
      maintenance_type: 'PERIODIC',
      name: 'Perawatan Berkala Kompor Portable',
      priority: 'LOW',
      scheduled_date: '2027-01-10',
      target_date: '2027-01-10',
      description: 'Pembersihan nozzle dan pengecekan regulator.',
      ...team,
      work_location: 'Sekretariat YAPALA',
      plan_notes: null,
      next_maintenance_date: '2027-07-10',
      cost: null,
      items: [{ variant_id: 'VAR-0014', location_id: 'LOC-002', source: 'AVAILABLE', quantity: 2, planned_action: 'CLEANING' }],
    },
  },
  {
    at: '2026-12-18T13:00:00+07:00',
    data: {
      status: 'SCHEDULED',
      maintenance_type: 'CLEANING',
      name: 'Pembersihan Webbing Hijau',
      priority: 'LOW',
      scheduled_date: '2026-12-22',
      target_date: null,
      description: null,
      ...team,
      work_location: null,
      plan_notes: null,
      next_maintenance_date: null,
      cost: null,
      items: [{ variant_id: 'VAR-0003', location_id: 'LOC-001', source: 'AVAILABLE', quantity: 1, planned_action: 'CLEANING' }],
    },
    cancel: { at: '2026-12-19T08:00:00+07:00', reason: 'Digabung dengan pemeriksaan rutin bulan depan.' },
  },
];
