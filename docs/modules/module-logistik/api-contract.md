# API CONTRACT – MODULE LOGISTIK
# YAPALA Digital Platform

| Informasi | Keterangan |
|---|---|
| Module | Logistik |
| Versi | 1.0 |
| Status | Standar umum disetujui; operasi per menu diisi bertahap |
| Requirement terkait | `module-logistik.md` (folder yang sama) |
| Decision Log | `docs/PRD.md` §16 (D-012 s.d. D-016, D-024 s.d. D-026) |

Dokumen ini adalah **kontrak data antara frontend dan backend** Module Logistik.

- Pada tahap frontend, mock service **wajib** mengikuti kontrak ini.
- Pada tahap backend, Google Apps Script **wajib** mengembalikan bentuk data yang sama.
- Dengan begitu, integrasi cukup mengganti adapter mock dengan adapter API tanpa mengubah UI.

Perubahan pada kontrak yang sudah disetujui memerlukan persetujuan pengguna dan harus dicatat pada bagian Changelog.

---

# 1. Prinsip Umum

## 1.1 Lapisan dan alur data

```text
UI (pages/components)
   │ memanggil
   ▼
Service (services/logistik/*.service.js)      ← kontrak operasi di dokumen ini
   │ memanggil
   ▼
Adapter
   ├── mock adapter   (tahap frontend – data di memory)
   └── api adapter    (tahap backend – transport ke Google Apps Script)
```

- UI hanya memanggil service, tidak pernah memanggil adapter atau mock data secara langsung.
- Service mengembalikan response envelope (§3) apa adanya ke UI.
- Pemilihan adapter dilakukan melalui konfigurasi aplikasi, bukan di kode UI.
- **Transport (D-061, menjawab OQ-001): `google.script.run`.** Frontend memanggil fungsi server `api(operation, payloadJson)`; payload dan response dikirim sebagai **JSON string** agar tipe data tidak berubah. Nama operasi (`equipment_variant.list`, dst.) dipakai apa adanya sebagai parameter `operation`.
- Adapter dipilih otomatis saat runtime: backend GAS bila halaman berjalan di web app Apps Script, mock bila di `npm run dev`/preview.
- Backend GAS menjalankan logika bisnis yang sama dengan mock (di-bundle dari `inventaris.mock.js`), sehingga perilaku kontrak identik. Operasi tulis dijalankan di bawah `LockService`.

## 1.2 Konvensi (D-012, D-015)

| Aspek | Aturan | Contoh |
|---|---|---|
| Nama field payload | `snake_case`, sama dengan nama kolom database | `default_unit_price`, `tracking_type` |
| Nilai enum | `UPPER_SNAKE_CASE`, hanya nilai yang sudah ditetapkan di `module-logistik.md` | `SERIALIZED`, `NON_SERIALIZED` |
| Identifier | String stabil, bukan row index spreadsheet | `"EQP-001"` |
| Tanggal | ISO 8601 `YYYY-MM-DD` | `"2026-12-29"` |
| Tanggal-waktu | ISO 8601 dengan offset zona waktu | `"2026-12-29T08:30:00+07:00"` |
| Harga, kuantitas | `number` (bukan string berformat) | `150000`, `5` |
| Nilai kosong | `null` (bukan string kosong) untuk field opsional yang tidak diisi | `"brand_id": null` |
| Format tampilan | Format Indonesia (`29 Des 2026`, `Rp 150.000`) **hanya di UI** | – |

Variabel JavaScript internal tetap memakai camelCase. Konversi tidak diperlukan karena payload langsung memakai snake_case.

# 2. Request

## 2.1 Request list (D-013)

```json
{
  "page": 1,
  "page_size": 10,
  "search": "webbing",
  "sort_by": "name",
  "sort_order": "asc",
  "filters": {
    "category_id": "CAT-001",
    "tracking_type": ["NON_SERIALIZED"]
  }
}
```

| Parameter | Tipe | Wajib | Aturan |
|---|---|---|---|
| `page` | number | Tidak | Mulai dari 1. Bila tidak dikirim, backend memakai halaman 1. |
| `page_size` | number | Tidak | Nilai yang diizinkan per daftar ditentukan pada operasi masing-masing. |
| `search` | string | Tidak | Teks bebas; field yang dicari didefinisikan per operasi. String kosong = tanpa pencarian. |
| `sort_by` | string | Tidak | Hanya field yang tercantum sebagai sortable pada operasi tersebut. |
| `sort_order` | `"asc"` \| `"desc"` | Tidak | – |
| `filters` | object | Tidak | Key = nama field filter yang didefinisikan per operasi. Nilai tunggal atau array (array = salah satu dari / OR). Antar key digabung (AND). |

Catatan:
- Contoh di atas ilustrasi format. Daftar `sort_by` dan `filters` yang valid **ditetapkan per operasi** di §5.
- Frontend menyimpan state list (page, search, sort, filters) di query parameter hash route agar halaman dapat di-refresh atau dibagikan (D-004).
- Saat `search` atau `filters` berubah, frontend mengembalikan `page` ke 1 (`module-logistik.md` §3.2).

## 2.2 Request detail

```json
{ "id": "EQP-001" }
```

## 2.3 Request create / update

- **Create:** body berisi field entity tanpa `id`. Identifier dibuat oleh backend; mock service mensimulasikan hal yang sama.
- **Update:** body berisi `id`, `updated_at` (§2.6), dan field yang diubah. Field yang boleh diubah ditetapkan per operasi.
- **Update biasa tidak boleh mengubah status proses.** Perubahan status dilakukan lewat operasi aksi (§2.5).
- Field sistem (`created_at`, `updated_at`, `created_by`, `updated_by`) diisi backend. Frontend tidak mengirim nilai baru untuk field ini; `updated_at` hanya dikirim kembali sebagai penanda versi (§2.6).

```json
// create
{ "name": "Webbing", "category_id": "CAT-001", "tracking_type": "NON_SERIALIZED" }

// update
{ "id": "EQP-001", "updated_at": "2026-12-27T09:15:00+07:00", "name": "Webbing Tubular" }
```

Contoh field di atas hanya ilustrasi format; field final ditetapkan per operasi di §5.

## 2.4 Request delete – soft delete / archive (D-024)

Semua operasi delete adalah **soft delete**: data ditandai archived, tidak dihapus permanen, sehingga histori transaksi tetap dapat dibaca (`module-logistik.md` §9 butir 7).

```json
// request
{ "id": "EQP-001", "updated_at": "2026-12-27T09:15:00+07:00" }

// sukses
{
  "success": true,
  "message": "Data berhasil dihapus.",
  "data": { "id": "EQP-001", "is_archived": true },
  "meta": null
}

// ditolak oleh aturan bisnis
{
  "success": false,
  "code": "CONFLICT",
  "message": "Inventaris sudah dipakai di transaksi. Nonaktifkan saja.",
  "data": null,
  "meta": null
}
```

- Data archived tidak muncul di daftar default dan tidak dapat dipakai untuk transaksi baru.
- Backend menolak delete dengan `CONFLICT` bila aturan bisnis tidak mengizinkan; `message` menjelaskan alasannya.
- **Menu mana yang menyediakan delete, dan dalam kondisi apa, ditetapkan per operasi** di §5. Standar ini tidak otomatis mengizinkan tombol Hapus di setiap menu (lihat konflik K6 untuk Edit Inventaris).
- UI wajib menampilkan confirmation dialog sebelum mengirim delete (`module-logistik.md` §10.1).

## 2.5 Operasi aksi proses (D-025)

Perubahan status dan proses bisnis dilakukan melalui **operasi aksi khusus**, bukan update biasa. Contoh penamaan: `loan.return`, `stock_opname.approve`, `stock_opname.close`, `maintenance.complete`.

```json
// contoh ilustrasi: loan.return
{
  "id": "LN-2026-047",
  "updated_at": "2026-12-29T08:30:00+07:00",
  "items": [
    { "loan_detail_id": "LND-001", "returned_quantity": 2, "condition_on_return": "..." }
  ],
  "notes": "..."
}
```

- Setiap aksi membawa `id`, `updated_at`, dan payload yang dibutuhkan aksi tersebut.
- Backend memvalidasi apakah transisi status diizinkan dari status saat ini. Jika tidak, backend mengembalikan `CONFLICT`.
- Response sukses mengembalikan data entity terbaru (termasuk status dan `updated_at` baru).
- Daftar aksi, payload, dan transisi yang valid **ditetapkan per menu** di §5 setelah status dan alur dikonfirmasi pengguna. Nama aksi di atas hanya contoh pola, bukan daftar final.

## 2.6 Konkurensi – optimistic locking (D-026)

- Setiap request update, delete, dan aksi **wajib** mengirim `updated_at` terakhir yang diterima frontend dari server.
- Jika `updated_at` di server berbeda (data sudah diubah orang lain), backend menolak dengan `CONFLICT` dan tidak menyimpan perubahan.
- UI menampilkan pesan bahwa data sudah berubah dan menawarkan memuat ulang data terbaru.
- Mock adapter mensimulasikan perilaku yang sama.

## 2.7 Submit ganda

- Frontend menonaktifkan tombol submit dan menampilkan loading selama request berjalan (`module-logistik.md` §10.1).
- Backend tetap wajib menangani request ganda (misalnya double click atau jaringan lambat) dengan validasi ulang dan pengecekan `updated_at`.

## 2.8 Upload file / lampiran

`OPEN QUESTION` (OQ-002): cara mengirim file ke backend GAS dan Google Drive (misalnya base64 dalam payload atau mekanisme lain), batas ukuran, dan tipe file. Diputuskan saat menu pertama yang membutuhkan lampiran dikerjakan (Inventaris, Fase 2).

Sampai diputuskan, komponen upload di frontend hanya menyiapkan dan menampilkan preview file di sisi UI. Komponen itu tidak mengirim file melalui service.

# 3. Response (D-014)

## 3.1 Sukses – list

```json
{
  "success": true,
  "message": "Data berhasil diambil.",
  "data": [
    { "id": "EQP-001", "name": "Webbing" }
  ],
  "meta": {
    "page": 1,
    "page_size": 10,
    "total_items": 328,
    "total_pages": 33
  }
}
```

## 3.2 Sukses – detail / create / update

```json
{
  "success": true,
  "message": "Data berhasil disimpan.",
  "data": { "id": "EQP-001", "name": "Webbing" },
  "meta": null
}
```

## 3.3 Gagal

```json
{
  "success": false,
  "code": "VALIDATION_ERROR",
  "message": "Data tidak valid.",
  "data": null,
  "meta": null,
  "errors": [
    { "field": "name", "message": "Nama wajib diisi." },
    { "field": "variants[0].unit_price", "message": "Harga tidak boleh negatif." }
  ]
}
```

| Field | Ada saat | Keterangan |
|---|---|---|
| `success` | selalu | `true` / `false` |
| `code` | gagal | Salah satu kode pada §3.4 |
| `message` | selalu | Pesan Bahasa Indonesia yang aman ditampilkan ke pengguna |
| `data` | selalu | Payload atau `null` |
| `meta` | selalu | Objek pagination untuk list, `null` untuk lainnya |
| `errors` | `VALIDATION_ERROR` | Array `{ field, message }`. `field` memakai path snake_case; item array memakai index, mis. `items[1].quantity` |

## 3.4 Kode error

| Code | Arti | Perilaku UI |
|---|---|---|
| `VALIDATION_ERROR` | Input tidak lolos validasi | Tandai field sesuai `errors`, tampilkan `message` |
| `NOT_FOUND` | Data dengan identifier tersebut tidak ada | Tampilkan not-found state |
| `CONFLICT` | Bertentangan dengan state terbaru (mis. stok berubah, unit sudah dipinjam, data duplikat, `updated_at` tidak cocok, transisi status tidak diizinkan, delete tidak diizinkan) | Tampilkan `message`, minta pengguna memuat ulang data |
| `UNAUTHORIZED` | Belum terautentikasi | Ditangani terpusat di API client (detail ditentukan saat auth dibuat) |
| `FORBIDDEN` | Tidak memiliki hak akses | Tampilkan pesan akses ditolak |
| `SERVER_ERROR` | Kesalahan tak terduga di server | Tampilkan error state dengan opsi coba lagi |

`OPEN QUESTION` (OQ-LOG-001): kegagalan jaringan atau timeout terjadi sebelum ada response dari server. Perlu diputuskan apakah API client memetakannya ke `SERVER_ERROR` atau ke kode client-side terpisah (mis. `NETWORK_ERROR`). Ini tidak memblokir frontend, karena mock adapter dapat mensimulasikan `SERVER_ERROR`.

# 4. Perilaku Mock Adapter (Tahap Frontend)

- Mengembalikan envelope yang sama persis dengan §3.
- Data disimpan di memory selama sesi berjalan. **Ini bukan persistence**; data kembali ke kondisi awal setelah reload.
- Mensimulasikan latency agar loading state terlihat.
- Dapat mensimulasikan response `NOT_FOUND`, `VALIDATION_ERROR`, `CONFLICT`, dan `SERVER_ERROR` untuk pengujian state UI.
- Validasi di mock adapter meniru aturan `module-logistik.md` hanya untuk keperluan simulasi. Backend tetap wajib melakukan validasi ulang.

# 5. Daftar Operasi per Menu

Operasi didefinisikan **bertahap saat menu dikerjakan**. Field, filter, sort, dan enum hanya diisi bila sudah ada di `module-logistik.md` atau sudah diputuskan pengguna. Nama operasi final (endpoint/action) bergantung pada `OQ-001`.

Format setiap operasi:

```text
### <service>.<operation>
Tujuan     :
Request    : (tabel parameter / body)
Response   : (bentuk data)
Filter     : (key yang valid)
Sort       : (field yang valid)
Error      : (kode yang mungkin + kondisinya)
Rules      : (rujukan ke module-logistik.md)
Status     : Draft / Disetujui
```

## 5.1 Inventaris

Status: **Draft – dipakai Fase 2** (mock service `src/js/mocks/logistik/inventaris.mock.js`). Keputusan: `module-logistik.md` §16.3 (D-028 s.d. D-047).

### Bentuk data bersama

```text
VariantRow (baris daftar, satu per varian – D-028)
{
  id: string,                    // identifier stabil varian, mis. "VAR-0001"
  variant_code: string,          // "WEB-0001" (dibuat sistem, D-030)
  equipment_id: string,          // "EQP-001"
  catalog_code: string,          // "WEB"
  name: string,                  // nama equipment
  category: { id, name },
  brand: { id, name } | null,    // level varian (D-031)
  tracking_type: "SERIALIZED" | "NON_SERIALIZED",
  uom: { id, name },
  attributes: { color, length, size, model, specification },   // string | null
  is_active: boolean,
  stock: StockSummary,
  procurement_years: number[],   // D-063: tahun pengadaan dari seluruh penerimaan stok, terbaru dulu
  funding_sources: [{ id, name }],// D-063: sumber pendanaan dari seluruh penerimaan stok
  updated_at: string             // ISO 8601, penanda versi (D-026)
}

StockSummary (D-034)
{ AVAILABLE, IN_USE, BORROWED, MAINTENANCE, QUARANTINE, total }   // number

VariantDetail = VariantRow + {
  unit_price: number | null,             // harga varian (opsional)
  effective_unit_price: number | null,   // unit_price ?? equipment.default_unit_price
  photos: [],                            // OQ-002
  equipment: { id, catalog_code, name, description, category, uom, tracking_type, default_unit_price, variant_count },
  locations: [{ location: { id, name, description }, stock: StockSummary }],          // D-033
  units: [{ id, inventory_code, serial_number, location, acquisition_date, acquisition_price,
            procurement_year: number|null, funding_source: {id,name}|null,   // D-063
            availability }], // Serialized saja
  created_at, created_by, updated_by
}
```

### equipment_variant.list
```text
Tujuan   : Daftar Inventaris per varian dengan ringkasan stok.
Request  : page, page_size (10|25|50), search, sort_by, sort_order, filters (§2.1)
Response : data = VariantRow[], meta = pagination
Filter   : category_id (string|string[]), brand_id (string|string[]),
           tracking_type ("SERIALIZED"|"NON_SERIALIZED")[], is_active (boolean[]),
           availability (AVAILABLE|IN_USE|BORROWED|MAINTENANCE|QUARANTINE)[]
           → varian yang memiliki stok/unit > 0 pada kelompok tersebut (D-035)
           procurement_year (number|number[]), funding_source_id (string|string[])
           → varian yang pernah menerima stok dari tahun / sumber pendanaan tsb. (D-063)
Search   : kode varian, kode katalog, nama, kategori, merk, atribut varian
Sort     : variant_code (default), name, category, stock_available, stock_total
Error    : VALIDATION_ERROR (sort_by tidak valid), SERVER_ERROR
Rules    : §3.2; halaman melebihi total → backend mengembalikan halaman terakhir
Status   : Draft
```

### equipment_variant.summary
```text
Tujuan   : Kartu statistik Daftar Inventaris (D-046).
Request  : search, filters (sama dengan list; tanpa pagination)
Response : data = { variant_count, AVAILABLE, IN_USE, BORROWED, MAINTENANCE, QUARANTINE, total }
Rules    : dihitung dari varian AKTIF yang cocok dengan search/filter
Status   : Draft
```

### equipment_variant.export
```text
Tujuan   : Data untuk export CSV (D-043).
Request  : search, sort_by, sort_order, filters, ids? (string[] – export terpilih, D-044)
Response : data = VariantRow[] (tanpa pagination)
Rules    : file CSV dibuat di frontend (pemisah ";" + BOM UTF-8)
Status   : Draft
```

### equipment_variant.get
```text
Request  : { id }
Response : data = VariantDetail
Error    : NOT_FOUND (id tidak ada / kosong)
Status   : Draft
```

### equipment.list
```text
Tujuan   : Daftar equipment untuk "Tambah varian ke inventaris yang ada" (D-029).
Response : data = [{ id, catalog_code, name, category, uom, tracking_type, default_unit_price, description, variant_count }]
Status   : Draft
```

### equipment.create
```text
Tujuan   : Membuat equipment baru + varian, ATAU menambah varian ke equipment yang ada (D-029).
Request  :
  {
    equipment_id?: string,                 // diisi bila menambah varian ke equipment yang ada
    equipment?: {                          // diisi bila equipment baru
      // catalog_code TIDAK dikirim – dibuat sistem: <kode kategori>-<3 digit> (D-062); bila dikirim, diabaikan
      name: string,                        // wajib, tidak boleh hanya spasi
      category_id: string, uom_id: string, // wajib, valid & aktif; kategori wajib memiliki code
      tracking_type: "SERIALIZED" | "NON_SERIALIZED",
      description: string | null,          // maks 250 karakter
      default_unit_price: number | null    // ≥ 0
    },
    variants: [{                           // minimal 1
      brand_id: string | null,
      color, length, size, model, specification: string | null,
      unit_price: number | null,           // ≥ 0
      initial_stock?: [{ location_id, quantity }],     // Non-Serialized; quantity bilangan bulat > 0; lokasi unik per varian
      units?: [{ location_id, serial_number: string|null, acquisition_date: "YYYY-MM-DD"|null, acquisition_price: number|null }], // Serialized
      procurement_year?: number,          // D-063: wajib bila initial_stock/units berisi; 4 digit ≤ tahun berjalan
      funding_source_id?: string          // D-063: wajib bila initial_stock/units berisi; sumber aktif
    }]
  }
Response : data = { equipment_id, variants: VariantRow[] }
Error    : VALIDATION_ERROR – path field mis. "equipment.catalog_code" (termasuk duplikat),
           "variants[0].initial_stock[1].quantity", "variants" (kosong)
Rules    : kode varian & kode unit dibuat sistem; stok awal tercatat sebagai stock transaction
           type "INITIAL_STOCK" (D-032); stok awal boleh kosong (stok 0)
Status   : Draft
```

### equipment_variant.update
```text
Request  :
  {
    id, updated_at,
    equipment: { name, category_id, uom_id, description, default_unit_price },  // berlaku untuk semua varian (D-040)
    variant:   { brand_id, color, length, size, model, specification, unit_price }
  }
Response : data = VariantDetail
Error    : NOT_FOUND, CONFLICT (updated_at berbeda, D-026), VALIDATION_ERROR
Rules    : category_id ditolak bila berbeda dari nilai saat ini (VALIDATION_ERROR, D-062).
           catalog_code, variant_code, tracking_type, dan stok TIDAK dapat diubah lewat operasi ini
           (D-030, D-032, D-038). Bila field equipment berubah, updated_at seluruh varian equipment ikut berubah.
Status   : Draft
```

### equipment_variant.deactivate / equipment_variant.activate
```text
Tujuan   : Nonaktifkan / aktifkan kembali satu atau banyak varian (D-037, D-044). Pengganti "Hapus".
Request  : { items: [{ id, updated_at }] }     // minimal 1
Response : data = { items: [{ id, is_active, updated_at }] }
Error    : VALIDATION_ERROR (items kosong), NOT_FOUND, CONFLICT
Rules    : semua-atau-tidak-sama-sekali; varian nonaktif tidak dapat dipakai transaksi baru;
           riwayat tetap utuh
Status   : Draft
```

### equipment_variant.stock_in
```text
Tujuan   : Tambah Stok/Unit (D-032, D-047).
Request  : { id, updated_at, date: "YYYY-MM-DD", notes: string (wajib, maks 250),
             procurement_year: number (wajib, 4 digit ≤ tahun berjalan), funding_source_id: string (wajib) // D-063
             quantities?: [{ location_id, quantity }],      // Non-Serialized, minimal 1
             units?: [{ location_id, serial_number, acquisition_date, acquisition_price }] }  // Serialized, minimal 1
Response : data = VariantDetail
Error    : CONFLICT (updated_at berbeda / varian nonaktif), VALIDATION_ERROR, NOT_FOUND
Rules    : tercatat sebagai stock transaction type "STOCK_IN"; stok masuk kelompok AVAILABLE
Status   : Draft
```

### stock_transaction.list
```text
Request  : { filters: { variant_id } | { equipment_id } }
Response : data = [{ id, variant_id, variant_code, type: "INITIAL_STOCK"|"STOCK_IN", date, notes,
                     procurement_year: number|null, funding_source_id, funding_source: {id,name}|null,   // D-063
                     lines: [{ location, quantity, unit_id?, inventory_code? }], created_at, created_by }]
Rules    : ledger stok (§3.5); tipe transaksi lain ditambahkan oleh menu Transaksi/Perawatan/Stock Opname
Status   : Draft
```

### change_log.list
```text
Request  : { filters: { entity_id } | { equipment_id } }
Response : data = [{ id, entity_id, variant_code, action: "CREATE"|"UPDATE"|"STOCK_IN"|"ACTIVATE"|"DEACTIVATE", summary, changed_at, changed_by }]
Rules    : riwayat perubahan master (D-041); changed_by diisi backend dari sesi login
Status   : Draft
```

## 5.2 Katalog

Status: **Draft – dipakai Fase 3**. Seluruh operasi **read-only** (D-059); tidak ada operasi tambah/ubah/hapus katalog.

```text
CatalogRow (satu per equipment – D-028)
{ id, catalog_code, name, description, category: {id,name}, uom: {id,name},
  tracking_type, default_unit_price, brands: [{id,name}],
  variant_count, active_variant_count,
  is_active,                       // true bila ≥ 1 varian aktif (D-059)
  stock: StockSummary }            // gabungan semua varian
```

### catalog.list
```text
Request  : page, page_size, search, sort_by, sort_order, filters
Filter   : category_id, tracking_type[], is_active (boolean[])
Search   : kode katalog, nama, deskripsi, kategori, merk varian
Sort     : name (default), catalog_code, category, variant_count
Response : data = CatalogRow[], meta = pagination
Error    : VALIDATION_ERROR (sort_by tidak valid)
Status   : Draft
```

### catalog.summary
```text
Request  : search, filters (sama dengan list)
Response : data = { catalog_count, category_count, variant_count, active_variant_count, inactive_variant_count,
                   serialized_count, non_serialized_count,
                   value_total, value_active, value_inactive,     // number (Rp), D-060
                   unpriced_variant_count }
Rules    : value_* = Σ (unit_price ?? default_unit_price) × total stok/unit per varian; aktif/nonaktif per varian;
           varian tanpa harga dihitung 0 dan dihitung di unpriced_variant_count. Estimasi – bukan harga perolehan (§2.4).
Status   : Draft
```

### catalog.export
```text
Request  : search, sort_by, sort_order, filters
Response : data = CatalogRow[] (tanpa pagination) – CSV dibuat di frontend
Status   : Draft
```

### catalog.get
```text
Request  : { id }   // id equipment, mis. "EQP-001"
Response : data = CatalogRow + { variants: VariantRow[], created_at, updated_at, created_by, updated_by }
Error    : NOT_FOUND
Status   : Draft
```

### catalog.master_summary
```text
Tujuan   : Tab Kategori / Merek / Satuan / Sumber Pendanaan (daftar baca).
Request  : { type: "category" | "brand" | "uom" | "funding" }
Response : data = [{ id, code, name, is_active, catalog_count, variant_count }]
Rules    : funding (D-063) → varian/katalog yang pernah menerima stok dari sumber tsb.
Error    : VALIDATION_ERROR (type tidak dikenal)
Status   : Draft
```

Riwayat gabungan per equipment memakai operasi yang sudah ada dengan filter tambahan
`equipment_id`: `stock_transaction.list` dan `change_log.list` (§5.1). Setiap item menyertakan `variant_code`.

## 5.3 Transaksi (Peminjaman, Penggunaan, dan Pengembalian)
Status: belum didefinisikan (Fase 4). Menu dulu bernama Peminjaman (D-036). Aturan D-056 (status ketersediaan mengikuti transaksi) wajib tercermin pada operasi Transaksi & Pengembalian.

## 5.4 Perawatan
Status: belum didefinisikan (Fase 5).

## 5.5 Stock Opname
Status: belum didefinisikan (Fase 6).

## 5.6 Laporan dan Dashboard
Status: belum didefinisikan (Fase 7).

## 5.7 Shared / Master Data

### category.list / brand.list / uom.list / location.list / funding_source.list
```text
Tujuan   : Pilihan dropdown master data (dipakai Inventaris, Fase 2).
Request  : – (tanpa parameter)
Response : data = [{ id, name, is_active, code? (category, D-062), description? (location) }]  – hanya data aktif
           meta = pagination (satu halaman berisi semua data)
Rules    : pengelolaan master data (tambah/ubah) belum termasuk scope; frontend meng-cache selama sesi.
           funding_source.list (D-063): Anggota, Sekolah, Alumni, Iuran Bersama, Sumbangan.
Status   : Draft
```

### procurement_year.list
```text
Tujuan   : Pilihan filter Tahun Pengadaan di daftar Inventaris (D-063).
Request  : – (tanpa parameter)
Response : data = number[]   // tahun unik dari seluruh penerimaan stok, terbaru dulu
Status   : Draft
```

### current_user.get
```text
Tujuan   : Mengambil data pengguna aktif untuk ditampilkan di navbar.
Request  : – (tanpa parameter)
Response : data = { id: string, name: string, role_name: string, is_simulated: boolean }
Filter   : –
Sort     : –
Error    : UNAUTHORIZED (saat auth sudah ada), SERVER_ERROR
Rules    : D-008 – tahap frontend memakai user simulasi (is_simulated = true).
           role_name hanya label tampilan, BUKAN dasar otorisasi. Bentuk final
           mengikuti keputusan auth/RBAC pada tahap backend.
Status   : Draft (dipakai Fase 1)
```

## 5.8 Operasi khusus development

Operasi `demo_item.*` hanya dipakai halaman demo komponen (`#/dev/components`, D-027). Operasi ini tidak ikut build produksi dan **bukan bagian kontrak backend**.

# 6. Changelog

| Versi | Tanggal | Perubahan |
|---|---|---|
| 0.1 | 2026-12-29 | Standar umum: konvensi, request list/detail, response envelope, kode error, perilaku mock (D-012 s.d. D-016). |
| 0.2 | 2026-12-29 | Standar soft delete (D-024), operasi aksi proses (D-025), optimistic locking `updated_at` (D-026), submit ganda, dan OQ-002 upload file. |
| 0.3 | 2026-12-29 | Operasi pertama `current_user.get` (Draft, Fase 1) dan catatan operasi khusus development (§5.8). |
| 0.4 | 2026-12-30 | Operasi Inventaris §5.1 (list, summary, export, get, equipment.list, create, update, activate/deactivate, stock_in, stock_transaction.list, change_log.list) dan master data §5.7 (Draft, Fase 2). |
| 0.5 | 2026-12-30 | Operasi simulasi `loan.list` (§5.3) sempat ditambahkan lalu **dicabut** (D-057 dibatalkan); §5.3 kembali belum didefinisikan dan mencatat aturan D-056 untuk Fase 4. |
| 0.6 | 2026-12-30 | Operasi Katalog read-only §5.2 (`catalog.list`, `summary`, `export`, `get`, `master_summary`) dan filter `equipment_id` pada riwayat (D-059). |
| 0.7 | 2026-12-30 | `catalog.summary` ditambah estimasi nilai inventaris (`value_total`, `value_active`, `value_inactive`, `unpriced_variant_count`) dan jumlah varian aktif/nonaktif (D-060). |
| 0.8 | 2026-12-30 | Transport ditetapkan `google.script.run` → `api(operation, payloadJson)` (D-061, OQ-001 dijawab); backend spike GAS mengimplementasikan operasi Inventaris, Katalog, master data, dan `current_user.get` (identitas dari sesi Google). |
| 0.9 | 2026-12-31 | D-062: kategori memiliki `code`; `equipment.create` tidak lagi menerima `catalog_code` (dibuat sistem `<KODE KATEGORI>-<3 digit>`); `equipment_variant.update` menolak perubahan `category_id`; `catalog.master_summary` (kategori) menyertakan `code`. |
| 1.0 | 2026-12-31 | D-063: Tahun Pengadaan & Sumber Pendanaan per penerimaan stok – field `procurement_year`/`funding_source_id` pada `equipment.create` (per varian) dan `stock_in`; `VariantRow.procurement_years`/`funding_sources`; unit & ledger menyertakan data pengadaan; filter `procurement_year`, `funding_source_id`; operasi baru `funding_source.list`, `procurement_year.list`; `catalog.master_summary` type `funding`. |
