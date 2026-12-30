/**
 * Seed mock data Inventaris (D-042): contoh mengikuti referensi mockup.
 * DATA SIMULASI – bukan data inventaris asli YAPALA.
 *
 * Konsistensi: seluruh stok awal berada di kelompok "Tersedia" karena menu Transaksi,
 * Perawatan, dan Stock Opname belum diimplementasikan; kelompok lain akan terisi melalui
 * transaksi yang sah (D-032, D-041).
 */

export const SEED_USER = 'Aditya P. F.';

/** Kategori beserta kode (D-062) – kode katalog dibuat dari kode kategori: <KODE>-<3 digit>. */
export const categories = [
  { id: 'CAT-001', name: 'Climbing', code: 'CLB', is_active: true },
  { id: 'CAT-002', name: 'Safety', code: 'SFT', is_active: true },
  { id: 'CAT-003', name: 'Camping', code: 'CMP', is_active: true },
  { id: 'CAT-004', name: 'Pencahayaan', code: 'LGT', is_active: true },
  { id: 'CAT-005', name: 'Pendakian', code: 'HKG', is_active: true },
  { id: 'CAT-006', name: 'Masak', code: 'CKG', is_active: true },
];

export const brands = [
  { id: 'BRD-001', name: 'Petzl', is_active: true },
  { id: 'BRD-002', name: 'Black Diamond', is_active: true },
  { id: 'BRD-003', name: 'Eiger', is_active: true },
  { id: 'BRD-004', name: 'Consina', is_active: true },
];

export const uoms = [
  { id: 'UOM-001', name: 'Unit', is_active: true },
  { id: 'UOM-002', name: 'Meter', is_active: true },
];

/** Sumber pendanaan pengadaan (D-063) – master data, dapat ditambah tanpa mengubah kode. */
export const fundingSources = [
  { id: 'FND-001', name: 'Anggota', is_active: true },
  { id: 'FND-002', name: 'Sekolah', is_active: true },
  { id: 'FND-003', name: 'Alumni', is_active: true },
  { id: 'FND-004', name: 'Iuran Bersama', is_active: true },
  { id: 'FND-005', name: 'Sumbangan', is_active: true },
];

/**
 * Data pengadaan stok awal per varian contoh (D-063): { procurement_year, funding_source_id }.
 * DATA SIMULASI – contoh agar filter & riwayat terisi.
 */
export const seedProcurement = {
  'VAR-0001': { procurement_year: 2025, funding_source_id: 'FND-002' },
  'VAR-0002': { procurement_year: 2025, funding_source_id: 'FND-002' },
  'VAR-0003': { procurement_year: 2026, funding_source_id: 'FND-004' },
  'VAR-0004': { procurement_year: 2025, funding_source_id: 'FND-004' },
  'VAR-0005': { procurement_year: 2025, funding_source_id: 'FND-003' },
  'VAR-0006': { procurement_year: 2024, funding_source_id: 'FND-001' },
  'VAR-0007': { procurement_year: 2026, funding_source_id: 'FND-005' },
  'VAR-0008': { procurement_year: 2024, funding_source_id: 'FND-004' },
  'VAR-0009': { procurement_year: 2024, funding_source_id: 'FND-003' },
  'VAR-0010': { procurement_year: 2026, funding_source_id: 'FND-001' },
  'VAR-0011': { procurement_year: 2026, funding_source_id: 'FND-002' },
  'VAR-0012': { procurement_year: 2025, funding_source_id: 'FND-005' },
  'VAR-0013': { procurement_year: 2026, funding_source_id: 'FND-004' },
  'VAR-0014': { procurement_year: 2026, funding_source_id: 'FND-001' },
  'VAR-0015': { procurement_year: 2023, funding_source_id: 'FND-002' },
};

export const locations = [
  { id: 'LOC-001', name: 'Gudang Logistik YAPALA', description: 'Sekretariat YAPALA, Lt. 1', is_active: true },
  { id: 'LOC-002', name: 'Sekretariat YAPALA', description: 'Ruang Sekretariat', is_active: true },
];

export const equipment = [
  { id: 'EQP-001', catalog_code: 'CLB-001', name: 'Webbing', category_id: 'CAT-001', uom_id: 'UOM-001', tracking_type: 'NON_SERIALIZED', description: 'Webbing (tali planar) untuk berbagai keperluan kegiatan panjat tebing, anchor, dan rigging.', default_unit_price: 75000, created_at: '2026-11-12T14:32:00+07:00' },
  { id: 'EQP-002', catalog_code: 'CLB-002', name: 'Carabiner', category_id: 'CAT-001', uom_id: 'UOM-001', tracking_type: 'SERIALIZED', description: 'Pengait logam untuk sistem pengaman panjat dan rigging.', default_unit_price: 150000, created_at: '2026-10-02T09:10:00+07:00' },
  { id: 'EQP-003', catalog_code: 'CLB-003', name: 'Figure 8', category_id: 'CAT-001', uom_id: 'UOM-001', tracking_type: 'NON_SERIALIZED', description: 'Alat descender untuk rappelling.', default_unit_price: 200000, created_at: '2026-10-02T09:20:00+07:00' },
  { id: 'EQP-004', catalog_code: 'SFT-001', name: 'Helm', category_id: 'CAT-002', uom_id: 'UOM-001', tracking_type: 'SERIALIZED', description: 'Helm pelindung kepala untuk kegiatan panjat dan penelusuran.', default_unit_price: 450000, created_at: '2026-09-15T10:00:00+07:00' },
  { id: 'EQP-005', catalog_code: 'CMP-001', name: 'Tenda Dome', category_id: 'CAT-003', uom_id: 'UOM-001', tracking_type: 'SERIALIZED', description: 'Tenda dome untuk kegiatan berkemah dan ekspedisi.', default_unit_price: 1250000, created_at: '2026-08-20T13:45:00+07:00' },
  { id: 'EQP-006', catalog_code: 'LGT-001', name: 'Headlamp', category_id: 'CAT-004', uom_id: 'UOM-001', tracking_type: 'SERIALIZED', description: 'Lampu kepala untuk kegiatan malam dan penelusuran gua.', default_unit_price: 250000, created_at: '2026-08-20T14:00:00+07:00' },
  { id: 'EQP-007', catalog_code: 'CLB-004', name: 'Tali Dinamis', category_id: 'CAT-001', uom_id: 'UOM-002', tracking_type: 'NON_SERIALIZED', description: 'Tali kernmantle dinamis untuk panjat tebing.', default_unit_price: 35000, created_at: '2026-07-11T08:30:00+07:00' },
  { id: 'EQP-008', catalog_code: 'HKG-001', name: 'Trekking Pole', category_id: 'CAT-005', uom_id: 'UOM-001', tracking_type: 'SERIALIZED', description: 'Tongkat pendakian untuk menjaga keseimbangan.', default_unit_price: 300000, created_at: '2026-07-11T09:00:00+07:00' },
  { id: 'EQP-009', catalog_code: 'CMP-002', name: 'Sleeping Bag', category_id: 'CAT-003', uom_id: 'UOM-001', tracking_type: 'NON_SERIALIZED', description: 'Kantong tidur untuk kegiatan berkemah.', default_unit_price: 350000, created_at: '2026-06-05T11:00:00+07:00' },
  { id: 'EQP-010', catalog_code: 'CKG-001', name: 'Kompor Portable', category_id: 'CAT-006', uom_id: 'UOM-001', tracking_type: 'NON_SERIALIZED', description: 'Kompor lapangan untuk memasak.', default_unit_price: 275000, created_at: '2026-06-05T11:30:00+07:00' },
];

/**
 * Varian. stock (Non-Serialized) = [{ location_id, quantity }] → seluruhnya Tersedia.
 * units (Serialized) = [{ location_id, serial_number, acquisition_date, acquisition_price }].
 */
export const variants = [
  { id: 'VAR-0001', equipment_id: 'EQP-001', variant_code: 'CLB-001-0001', brand_id: null, color: 'Orange', length: '1 m', size: null, model: null, specification: 'Lebar ± 25 mm, material nylon/polyester', unit_price: null, is_active: true, created_at: '2026-11-12T14:32:00+07:00', stock: [{ location_id: 'LOC-001', quantity: 7 }] },
  { id: 'VAR-0002', equipment_id: 'EQP-001', variant_code: 'CLB-001-0002', brand_id: null, color: 'Biru', length: '1 m', size: null, model: null, specification: 'Lebar ± 25 mm, material nylon/polyester', unit_price: null, is_active: true, created_at: '2026-11-12T14:32:00+07:00', stock: [{ location_id: 'LOC-001', quantity: 3 }] },
  { id: 'VAR-0003', equipment_id: 'EQP-001', variant_code: 'CLB-001-0003', brand_id: null, color: 'Hijau', length: '2 m', size: null, model: null, specification: 'Lebar ± 25 mm, material nylon/polyester', unit_price: 95000, is_active: true, created_at: '2026-11-20T10:00:00+07:00', stock: [{ location_id: 'LOC-001', quantity: 4 }, { location_id: 'LOC-002', quantity: 2 }] },
  { id: 'VAR-0004', equipment_id: 'EQP-002', variant_code: 'CLB-002-0001', brand_id: 'BRD-001', color: 'Silver', length: null, size: null, model: 'Screw Lock', specification: 'Kekuatan 25 kN', unit_price: 165000, is_active: true, created_at: '2026-10-02T09:10:00+07:00',
    units: [1, 2, 3, 4].map((n) => ({ location_id: 'LOC-001', serial_number: `PZ-24A-00${n}`, acquisition_date: '2025-03-10', acquisition_price: 160000 })) },
  { id: 'VAR-0005', equipment_id: 'EQP-002', variant_code: 'CLB-002-0002', brand_id: 'BRD-002', color: 'Hitam', length: null, size: null, model: 'Snap Gate', specification: null, unit_price: null, is_active: true, created_at: '2026-10-02T09:15:00+07:00',
    units: [1, 2, 3].map(() => ({ location_id: 'LOC-001', serial_number: null, acquisition_date: '2025-06-01', acquisition_price: 140000 })) },
  { id: 'VAR-0006', equipment_id: 'EQP-003', variant_code: 'CLB-003-0001', brand_id: 'BRD-001', color: 'Hitam', length: null, size: null, model: null, specification: null, unit_price: null, is_active: true, created_at: '2026-10-02T09:20:00+07:00', stock: [{ location_id: 'LOC-001', quantity: 2 }] },
  { id: 'VAR-0007', equipment_id: 'EQP-003', variant_code: 'CLB-003-0002', brand_id: 'BRD-002', color: 'Hitam', length: null, size: null, model: null, specification: null, unit_price: 220000, is_active: true, created_at: '2026-10-03T08:00:00+07:00', stock: [{ location_id: 'LOC-001', quantity: 3 }] },
  { id: 'VAR-0008', equipment_id: 'EQP-004', variant_code: 'SFT-001-0001', brand_id: 'BRD-003', color: 'Merah', length: null, size: 'M', model: null, specification: null, unit_price: null, is_active: true, created_at: '2026-09-15T10:00:00+07:00',
    units: [1, 2, 3, 4, 5, 6].map((n) => ({ location_id: 'LOC-001', serial_number: null, acquisition_date: '2024-08-17', acquisition_price: n <= 4 ? 430000 : 455000 })) },
  { id: 'VAR-0009', equipment_id: 'EQP-005', variant_code: 'CMP-001-0001', brand_id: 'BRD-004', color: 'Hijau', length: null, size: null, model: null, specification: 'Kapasitas 4 Orang', unit_price: null, is_active: true, created_at: '2026-08-20T13:45:00+07:00',
    units: [1, 2, 3, 4].map((n) => ({ location_id: n === 4 ? 'LOC-002' : 'LOC-001', serial_number: null, acquisition_date: '2024-01-20', acquisition_price: 1200000 })) },
  { id: 'VAR-0010', equipment_id: 'EQP-006', variant_code: 'LGT-001-0001', brand_id: null, color: 'Biru', length: null, size: null, model: null, specification: null, unit_price: null, is_active: true, created_at: '2026-08-20T14:00:00+07:00',
    units: [1, 2, 3, 4, 5].map(() => ({ location_id: 'LOC-001', serial_number: null, acquisition_date: null, acquisition_price: null })) },
  { id: 'VAR-0011', equipment_id: 'EQP-007', variant_code: 'CLB-004-0001', brand_id: null, color: 'Kuning', length: null, size: null, model: 'Ø 10,5 mm', specification: null, unit_price: null, is_active: true, created_at: '2026-07-11T08:30:00+07:00', stock: [{ location_id: 'LOC-001', quantity: 100 }] },
  { id: 'VAR-0012', equipment_id: 'EQP-008', variant_code: 'HKG-001-0001', brand_id: null, color: 'Hitam', length: null, size: null, model: null, specification: null, unit_price: null, is_active: true, created_at: '2026-07-11T09:00:00+07:00',
    units: [1, 2, 3, 4].map(() => ({ location_id: 'LOC-001', serial_number: null, acquisition_date: '2025-02-14', acquisition_price: 290000 })) },
  { id: 'VAR-0013', equipment_id: 'EQP-009', variant_code: 'CMP-002-0001', brand_id: null, color: 'Merah', length: null, size: null, model: null, specification: null, unit_price: null, is_active: true, created_at: '2026-06-05T11:00:00+07:00', stock: [{ location_id: 'LOC-001', quantity: 6 }] },
  { id: 'VAR-0014', equipment_id: 'EQP-010', variant_code: 'CKG-001-0001', brand_id: null, color: null, length: null, size: null, model: null, specification: null, unit_price: null, is_active: true, created_at: '2026-06-05T11:30:00+07:00', stock: [{ location_id: 'LOC-002', quantity: 3 }] },
  { id: 'VAR-0015', equipment_id: 'EQP-002', variant_code: 'CLB-002-0003', brand_id: 'BRD-001', color: 'Silver', length: null, size: null, model: 'Oval', specification: null, unit_price: null, is_active: false, created_at: '2025-05-01T09:00:00+07:00',
    units: [1, 2].map(() => ({ location_id: 'LOC-001', serial_number: null, acquisition_date: '2023-04-01', acquisition_price: 120000 })) },
];

/** Perubahan master tambahan (selain pembuatan) untuk mengisi Riwayat Perubahan. */
export const extraChangeLogs = [
  { entity_id: 'VAR-0001', action: 'UPDATE', summary: 'Perubahan spesifikasi inventaris', changed_at: '2026-12-20T10:22:00+07:00' },
  { entity_id: 'VAR-0015', action: 'DEACTIVATE', summary: 'Varian dinonaktifkan', changed_at: '2026-01-15T08:00:00+07:00' },
];
