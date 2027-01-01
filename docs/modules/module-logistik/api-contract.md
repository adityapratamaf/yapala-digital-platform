# API CONTRACT – MODULE LOGISTIK
# YAPALA Digital Platform

| Informasi | Keterangan |
|---|---|
| Module | Logistik |
| Versi | 1.7 |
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
Response : data = [{ id, variant_id, variant_code,
                     type: "INITIAL_STOCK"|"STOCK_IN"|"LOSS" (§5.3)|"DISPOSAL" (§5.4, D-094)
                           |"OPNAME_ADJUSTMENT"|"FOUND" (§5.5), date, notes,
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

Status: **Draft – Fase 4**. Keputusan: `module-logistik.md` §4.0, D-056, D-064 s.d. D-075.
Menu dulu bernama Peminjaman (D-036). Satu entitas `transaction` untuk dua jenis: `LOAN` (Peminjaman) dan `USAGE` (Penggunaan).

### Nilai tetap

```text
type           : "LOAN" (Peminjaman) | "USAGE" (Penggunaan)                         – D-067
status         : "ONGOING" (label "Dipinjam"/"Digunakan" sesuai type; tab/kartu "Berjalan")
                 | "COMPLETED" ("Selesai") | "CANCELLED" ("Batal", D-078)            – D-071
is_overdue     : boolean turunan = status ONGOING dan tanggal hari ini > due_date      – D-073
borrower_type  : "MEMBER" (Anggota) | "GROUP" (Kelompok) | "ORGANIZATION" (Organisasi) – D-065
condition      : "GOOD" (Baik) | "DAMAGED" (Rusak) | "LOST" (Hilang)                  – D-072
destination    : "MAINTENANCE" (Perawatan) | "QUARANTINE" (Karantina) – hanya untuk DAMAGED
number         : "LN-YYYY-NNN" (LOAN) | "US-YYYY-NNN" (USAGE); urut per type per tahun dari
                 transaction_date; dibuat sistem, terkunci                              – D-070
```

### Efek ke stok (D-056)

| Peristiwa | Non-Serialized (saldo per lokasi) | Serialized (unit) |
|---|---|---|
| `create` | `AVAILABLE` → `BORROWED` (LOAN) / `IN_USE` (USAGE) di lokasi asal | `availability` unit → `BORROWED` / `IN_USE` |
| `cancel` | dikembalikan ke `AVAILABLE` di lokasi asal | unit → `AVAILABLE` |
| `return` GOOD | → `AVAILABLE` di lokasi asal (D-074) | unit → `AVAILABLE` |
| `return` DAMAGED | → `MAINTENANCE` / `QUARANTINE` sesuai `destination` | unit → `MAINTENANCE` / `QUARANTINE` |
| `return` LOST | dikurangi dari stok (total berkurang) | unit → `LOST`: **tidak dihitung** di StockSummary, tetap tampil di daftar unit sebagai "Hilang" |

- LOST dicatat ke ledger stok (`stock_transaction.list`) sebagai type `"LOSS"` (jumlah negatif) beserta nomor transaksi.
- Perpindahan kelompok (create/cancel/return) tidak mengubah total stok; jejaknya ada di Riwayat Transaksi (`transaction.list` dengan filter `variant_id` / `equipment_id`).
- Varian nonaktif tidak bisa dipilih pada transaksi baru; transaksi berjalan atas varian yang kemudian dinonaktifkan tetap dapat dikembalikan.

### Bentuk data

```text
TransactionRow (baris daftar)
{
  id: string,                       // "TRX-00001" – identifier stabil
  transaction_number: string,       // "LN-2026-001"
  type, status, is_overdue,
  borrower_name: string, borrower_type,
  activity: string,                 // Kegiatan / Keperluan (D-066)
  transaction_date: "YYYY-MM-DD", due_date: "YYYY-MM-DD",
  item_count: number,               // jumlah jenis (varian unik)
  unit_count: number,               // total unit/stok keluar
  variant_unit_count?: number,      // hanya bila filter variant_id / equipment_id: jumlah milik varian tsb.
  updated_at: string                // penanda versi (D-026)
}

TransactionLine
{
  id: string,                       // "TXL-00001"
  variant: { id, variant_code, name, attributes, brand: {id,name}|null, uom: {id,name} },
  tracking_type,
  location: { id, name } | null,    // Non-Serialized: lokasi asal (D-069)
  quantity: number,                 // Non-Serialized: jumlah; Serialized: banyaknya unit
  units: [{ id, inventory_code, location: { id, name } }],   // Serialized saja (D-068)
  return: null | {                  // terisi setelah pengembalian
    outcomes: [{ condition, quantity, destination: string|null, notes: string|null }],  // Non-Serialized
    units:    [{ unit_id, inventory_code, condition, destination, notes }]              // Serialized
  }
}

TransactionDetail = TransactionRow + {
  activity_location: string | null,
  notes: string | null,                        // maks 250
  pic_name: string | null, pic_phone: string | null,   // Penanggung Jawab (D-075)
  lines: TransactionLine[],
  summary: { item_count, unit_count, returned_count, outstanding_count, lost_count, damaged_count },
  return_info: null | { return_date, notes, returned_at, returned_by },
  cancel_info: null | { reason, cancelled_at, cancelled_by },
  history: [{ action: "CREATE"|"UPDATE"|"CANCEL"|"RETURN", summary, at, by }],
  created_at, created_by, updated_by
}
```

### transaction.list
```text
Request  : page, page_size (10|25|50), search, sort_by, sort_order, filters
Filter   : type ("LOAN"|"USAGE")[],
           status ("ONGOING"|"OVERDUE"|"COMPLETED"|"CANCELLED")[] – OR antar nilai (D-077);
             "OVERDUE" = ONGOING dan lewat jatuh tempo; "ONGOING" mencakup yang terlambat,
           is_overdue (boolean) → hanya yang terlambat (setara status ["OVERDUE"]),
           borrower_type[], date_from / date_to ("YYYY-MM-DD", pada transaction_date),
           variant_id | equipment_id → transaksi yang memuat varian / equipment tsb. (Riwayat Transaksi di Detail Inventaris/Katalog)
Search   : nomor transaksi, nama peminjam, kegiatan, lokasi kegiatan
Sort     : transaction_date (default desc), transaction_number, due_date, borrower_name
Response : data = TransactionRow[], meta = pagination
Error    : VALIDATION_ERROR (sort_by / filter tidak valid)
Status   : Draft
```

### transaction.summary
```text
Tujuan   : 4 kartu statistik (D-075) – mengikuti search/filter, kecuali filter status & is_overdue.
Request  : search, filters
Response : data = { total, ongoing, completed, overdue, cancelled }
Rules    : persentase dihitung frontend terhadap total; tanpa badge "+N bulan ini"
Status   : Draft
```

### transaction.export
```text
Request  : search, sort_by, sort_order, filters, ids? (string[])
Response : data = TransactionRow[] + { activity_location, pic_name, pic_phone, notes } (tanpa pagination)
Rules    : CSV dibuat frontend (pemisah ";" + BOM UTF-8, sama dengan Inventaris)
Status   : Draft
```

### transaction.get
```text
Request  : { id }
Response : data = TransactionDetail
Error    : NOT_FOUND
Rules    : dipakai juga untuk Cetak Surat (template di frontend, D-075)
Status   : Draft
```

### transaction.next_number
```text
Tujuan   : Pratinjau nomor di form (seperti kode katalog D-062).
Request  : { type, transaction_date }
Response : data = { transaction_number }     // perkiraan; nomor final ditetapkan saat create
Status   : Draft
```

### transaction.available_items
```text
Tujuan   : Langkah 2 "Pilih Inventaris" – varian AKTIF yang punya stok/unit Tersedia.
Request  : page, page_size, search, filters: { category_id, tracking_type[] }
Search   : kode varian, kode katalog, nama, merk, atribut
Response : data = [{
             variant: { id, variant_code, name, attributes, brand, uom, category },
             tracking_type,
             available: number,                                        // total Tersedia
             locations: [{ location: {id,name}, available: number }],  // Non-Serialized
             units: [{ id, inventory_code, serial_number, location: {id,name} }]   // Serialized, hanya AVAILABLE
           }], meta = pagination
Status   : Draft
```

### transaction.create
```text
Request  :
  {
    type: "LOAN" | "USAGE",
    borrower_name: string,            // wajib, tidak boleh hanya spasi, maks 100
    borrower_type,                    // wajib
    activity: string,                 // wajib, maks 100
    activity_location: string|null,   // maks 100
    transaction_date: "YYYY-MM-DD",   // wajib
    due_date: "YYYY-MM-DD",           // wajib, ≥ transaction_date
    notes: string|null,               // maks 250
    pic_name: string|null, pic_phone: string|null,   // opsional; pic_phone hanya angka, spasi, +, -
    items: [                          // minimal 1
      { variant_id, location_id, quantity },   // Non-Serialized; pasangan variant_id+location_id unik
      { variant_id, unit_ids: string[] }       // Serialized; minimal 1 unit, unit milik varian & AVAILABLE
    ]
  }
Response : data = TransactionDetail
Error    : VALIDATION_ERROR – path mis. "borrower_name", "due_date", "items",
           "items[0].quantity" ("Stok tersedia di lokasi ini tinggal 3."),
           "items[1].unit_ids" ("Unit CLB-002-0001-02 sudah tidak tersedia.")
Rules    : ketersediaan dicek ulang saat simpan (backend, dalam lock); semua item berhasil atau tidak sama sekali;
           varian nonaktif ditolak; status awal ONGOING; efek stok sesuai tabel di atas
Status   : Draft
```

### transaction.update
```text
Tujuan   : Ubah data info (D-071) – TIDAK mengubah item, jenis, peminjam, atau tanggal transaksi.
Request  : { id, updated_at, activity, activity_location, due_date, notes, pic_name, pic_phone }
Response : data = TransactionDetail
Error    : NOT_FOUND, CONFLICT (updated_at berbeda / status bukan ONGOING), VALIDATION_ERROR
Status   : Draft
```

### transaction.cancel
```text
Request  : { id, updated_at, reason: string (wajib, maks 250) }
Response : data = TransactionDetail (status CANCELLED)
Error    : NOT_FOUND, CONFLICT (updated_at berbeda / status bukan ONGOING), VALIDATION_ERROR
Rules    : seluruh stok/unit kembali AVAILABLE di lokasi asal; tercatat di history
Status   : Draft
```

### transaction.return
```text
Tujuan   : Pengembalian seluruh item dalam satu sesi – tanpa parsial (D-064, D-072).
Request  :
  {
    id, updated_at,
    return_date: "YYYY-MM-DD",        // wajib, ≥ transaction_date, ≤ hari ini
    notes: string|null,               // maks 250
    lines: [                          // WAJIB memuat semua line transaksi, masing-masing sekali
      { line_id, outcomes: [{ condition, quantity, destination?, notes? }] },   // Non-Serialized: Σ quantity = quantity line
      { line_id, units: [{ unit_id, condition, destination?, notes? }] }        // Serialized: semua unit line, masing-masing sekali
    ]
  }
Response : data = TransactionDetail (status COMPLETED)
Error    : NOT_FOUND, CONFLICT (updated_at berbeda / status bukan ONGOING), VALIDATION_ERROR – path mis.
           "lines[0].outcomes" (jumlah tidak sama), "lines[1].units[0].destination", "lines[0].outcomes[1].notes"
Rules    : DAMAGED wajib destination; DAMAGED & LOST wajib notes; condition yang sama boleh muncul sekali per line;
           GOOD kembali ke lokasi asal (D-074); LOST masuk ledger "LOSS"; tanpa pengesahan (D-072)
Status   : Draft
```

Rencana penyimpanan GAS (backend mengikuti pola spike D-061): sheet `TRANSACTIONS`, `TRANSACTION_LINES` (unit & hasil pengembalian disimpan sebagai JSON per baris), dan `TRANSACTION_HISTORY`; operasi tulis (`create`, `update`, `cancel`, `return`) masuk `WRITE_OPERATIONS` dan dijalankan di bawah `LockService`.

## 5.4 Perawatan

Status: **Draft – Fase 5**. Keputusan: `module-logistik.md` §6.0, D-080 s.d. D-096.
Satu entitas `maintenance` berisi beberapa line (barang yang dirawat). Hasil pemeriksaan diisi saat **menyelesaikan** (D-082).

### Nilai tetap

```text
maintenance_type : "INSPECTION" (Pemeriksaan Rutin) | "CLEANING" (Pembersihan) | "REPAIR" (Perbaikan)
                   | "PART_REPLACEMENT" (Penggantian Komponen) | "PERIODIC" (Perawatan Berkala)     – D-087
priority         : "LOW" (Rendah) | "NORMAL" (Normal) | "HIGH" (Tinggi)                            – D-087
status           : "SCHEDULED" (Terjadwal) | "IN_PROGRESS" (Berjalan) | "COMPLETED" (Selesai)
                   | "CANCELLED" (Batal)                                                           – D-081
needs_action     : boolean turunan "Perlu Tindakan" (D-081, D-091), benar bila salah satu:
                   a. "LATE_START"   – status SCHEDULED dan hari ini > scheduled_date;
                   b. "NEEDS_REPAIR" – status COMPLETED, ada hasil NEEDS_REPAIR yang belum ditindaklanjuti
                      (unit yang sama / varian + lokasi yang sama belum masuk perawatan lain yang dibuat
                      setelah completed_at dan tidak CANCELLED).
needs_action_reasons : ("LATE_START"|"NEEDS_REPAIR")[]   – kosong bila needs_action = false
source           : kelompok stok asal barang – "AVAILABLE" | "MAINTENANCE" | "QUARANTINE"          – D-080
result           : "FIT" (Layak Digunakan) | "NEEDS_REPAIR" (Perlu Perbaikan)
                   | "UNFIT" (Tidak Layak) | "DISPOSED" (Dihapuskan)                               – D-083
action           : "NONE" (Tidak Ada Tindakan) | "CLEANING" (Pembersihan) | "REPAIR" (Perbaikan)
                   | "PART_REPLACEMENT" (Penggantian Komponen) | "LUBRICATION" (Pelumasan)         – D-087
number           : "PR-YYYY-NNN"; urut per tahun dari scheduled_date; dibuat sistem, terkunci     – D-087
```

### Efek ke stok (D-080, D-083, D-094)

Lokasi barang **tidak berubah** selama perawatan; yang berpindah hanya kelompok stok.

| Peristiwa | Non-Serialized (saldo per lokasi) | Serialized (unit) |
|---|---|---|
| `create` status `SCHEDULED` | tidak ada perpindahan (tidak memesan stok) | tidak ada perpindahan |
| `create` status `IN_PROGRESS` / `start` | `source` AVAILABLE → `MAINTENANCE`; MAINTENANCE/QUARANTINE tetap | unit AVAILABLE → `MAINTENANCE`; lainnya tetap |
| `cancel` dari `IN_PROGRESS` | yang tadinya AVAILABLE dikembalikan ke `AVAILABLE`; lainnya tetap | sama |
| `cancel` dari `SCHEDULED` | tidak ada perpindahan | tidak ada perpindahan |
| `complete` FIT | → `AVAILABLE` | unit → `AVAILABLE` |
| `complete` NEEDS_REPAIR | → `MAINTENANCE` | unit → `MAINTENANCE` |
| `complete` UNFIT | → `QUARANTINE` | unit → `QUARANTINE` |
| `complete` DISPOSED | dikurangi dari stok (total berkurang) | unit → `DISPOSED`: **tidak dihitung** di StockSummary, tetap tampil di daftar unit sebagai "Dihapuskan" |

- DISPOSED dicatat ke ledger stok (`stock_transaction.list`) sebagai type `"DISPOSAL"` (jumlah negatif) beserta nomor perawatan.
- **Barang yang sedang dirawat dikunci**: stok/unit yang dipegang perawatan `IN_PROGRESS` tidak bisa masuk perawatan `IN_PROGRESS` lain. Untuk Non-Serialized, jumlah yang bisa dipilih = saldo kelompok − jumlah yang sedang dipegang perawatan Berjalan lain di lokasi tsb.
- Perawatan `SCHEDULED` tidak memesan stok: barang yang sama boleh ada di beberapa perawatan Terjadwal, dan boleh dipinjam. Ketersediaan dicek ulang saat `start`.
- Varian nonaktif **tetap boleh** dirawat (mis. untuk dihapuskan); hanya tidak muncul di pintasan "Berdasarkan Kategori" (D-089).

### Bentuk data

```text
MaintenanceRow (baris daftar)
{
  id: string,                       // "MNT-00001" – identifier stabil
  maintenance_number: string,       // "PR-2026-001"
  maintenance_type, name: string, priority, status,
  needs_action: boolean, needs_action_reasons,
  scheduled_date: "YYYY-MM-DD",
  target_date: "YYYY-MM-DD" | null,       // Target Selesai (D-088)
  started_date: "YYYY-MM-DD" | null,
  completed_date: "YYYY-MM-DD" | null,
  executor_name: string,                  // Pelaksana (D-086)
  pic_name: string,                       // Penanggung Jawab (D-086)
  item_count: number,                     // jumlah jenis (varian unik)
  unit_count: number,                     // total unit/stok dirawat
  variant_unit_count?: number,            // hanya bila filter variant_id / equipment_id
  result_counts: null | { fit, needs_repair, unfit, disposed },   // terisi bila COMPLETED
  cost: number | null,                    // Rp, D-095
  updated_at: string                      // penanda versi (D-026)
}

MaintenanceLine
{
  id: string,                       // "MNL-00001"
  variant: { id, variant_code, name, attributes, brand: {id,name}|null, uom: {id,name}, category: {id,name} },
  tracking_type,
  location: { id, name } | null,    // Non-Serialized
  source: string | null,            // Non-Serialized: kelompok asal
  quantity: number,                 // Non-Serialized: jumlah; Serialized: banyaknya unit
  units: [{ id, inventory_code, location: { id, name }, source }],   // Serialized saja
  planned_action: action | null,    // rencana tindakan (langkah 3 wizard, D-082)
  result: null | {                  // terisi setelah complete
    outcomes: [{ result, quantity, action, action_notes: string|null, notes: string|null }],   // Non-Serialized
    units:    [{ unit_id, inventory_code, result, action, action_notes, notes }]               // Serialized
  }
}

MaintenanceDetail = MaintenanceRow + {
  description: string | null,                 // maks 250
  work_location: string | null,               // Lokasi pelaksanaan, teks bebas maks 100 (gudang/bengkel luar)
  pic_phone: string | null,                   // Kontak (D-086)
  plan_notes: string | null,                  // Rencana tindakan umum, maks 250
  next_maintenance_date: "YYYY-MM-DD" | null, // Rekomendasi perawatan berikutnya (D-088)
  source_transaction: { id, transaction_number } | null,   // bila dibuat dari pintasan Detail Transaksi (D-090)
  lines: MaintenanceLine[],
  summary: { item_count, unit_count, fit, needs_repair, unfit, disposed },
  completion_info: null | { completed_date, result_summary, follow_up, completed_at, completed_by },
  cancel_info: null | { reason, cancelled_at, cancelled_by },
  history: [{ action: "CREATE"|"UPDATE"|"START"|"COMPLETE"|"CANCEL", summary, at, by }],
  created_at, created_by, updated_by
}
```

### maintenance.list
```text
Request  : page, page_size (10|25|50), search, sort_by, sort_order, filters
Filter   : status ("SCHEDULED"|"IN_PROGRESS"|"COMPLETED"|"NEEDS_ACTION"|"CANCELLED")[] – OR antar nilai (D-093, pola D-077);
             "NEEDS_ACTION" = needs_action true (bisa Terjadwal atau Selesai),
           maintenance_type[], priority[],
           date_from / date_to ("YYYY-MM-DD", pada scheduled_date – filter Periode),
           category_id, location_id → perawatan yang memuat barang dari kategori / lokasi tsb.,
           variant_id | equipment_id → perawatan yang memuat varian / equipment tsb. (riwayat di Detail Inventaris/Katalog)
Search   : nomor perawatan, nama perawatan, pelaksana, penanggung jawab, kode/nama varian di line
Sort     : scheduled_date (default desc), maintenance_number, target_date, name, priority
Response : data = MaintenanceRow[], meta = pagination
Error    : VALIDATION_ERROR (sort_by / filter tidak valid)
Status   : Draft
```

### maintenance.summary
```text
Tujuan   : 4 kartu statistik (D-093) – mengikuti search/filter, kecuali filter status.
Request  : search, filters
Response : data = { total, scheduled, in_progress, completed, cancelled, needs_action }
Rules    : persentase dihitung frontend terhadap total; tanpa badge "+N bulan ini"
Status   : Draft
```

### maintenance.export
```text
Request  : search, sort_by, sort_order, filters, ids? (string[])
Response : data = MaintenanceRow[] + { description, work_location, pic_phone, next_maintenance_date } (tanpa pagination)
Rules    : CSV dibuat frontend (pemisah ";" + BOM UTF-8, sama dengan Inventaris/Transaksi)
Status   : Draft
```

### maintenance.get
```text
Request  : { id }
Response : data = MaintenanceDetail
Error    : NOT_FOUND
Rules    : dipakai juga untuk Cetak Laporan (template di frontend, D-090)
Status   : Draft
```

### maintenance.next_number
```text
Tujuan   : Pratinjau nomor di form.
Request  : { scheduled_date }
Response : data = { maintenance_number }     // perkiraan; nomor final ditetapkan saat create
Status   : Draft
```

### maintenance.available_items
```text
Tujuan   : Langkah 2 "Pilih Peralatan" – barang yang bisa dirawat (D-080).
Request  : page, page_size, search, filters: { category_id, tracking_type[], location_id,
                                               variant_id[] (isi otomatis dari pintasan "Buat Perawatan") },
           all?: boolean          // true → tanpa pagination, hanya varian AKTIF (pintasan "Berdasarkan Kategori", D-089)
Search   : kode varian, kode katalog, nama, merk, atribut, kode inventaris unit
Response : data = [{
             variant: { id, variant_code, name, attributes, brand, uom, category, is_active },
             tracking_type,
             maintainable: number,                         // total yang bisa dipilih (semua kelompok)
             locations: [{ location: {id,name},            // Non-Serialized; per kelompok, sudah dikurangi yang dipegang
                           AVAILABLE: number, MAINTENANCE: number, QUARANTINE: number }],   // perawatan Berjalan lain
             units: [{ id, inventory_code, serial_number, location: {id,name},
                       availability: "AVAILABLE"|"MAINTENANCE"|"QUARANTINE",
                       last_maintenance: { maintenance_number, completed_date, result } | null }],  // Serialized
             last_maintenance: { maintenance_number, completed_date } | null   // "Kondisi Terakhir" varian (D-084)
           }], meta = pagination
Rules    : varian tanpa barang yang bisa dirawat tidak ikut; varian nonaktif ikut kecuali all = true
Status   : Draft
```

### maintenance.create
```text
Request  :
  {
    status: "SCHEDULED" | "IN_PROGRESS",   // D-092
    maintenance_type,                      // wajib
    name: string,                          // wajib, tidak boleh hanya spasi, maks 100
    priority,                              // wajib (form default NORMAL)
    scheduled_date: "YYYY-MM-DD",          // wajib; bila IN_PROGRESS tidak boleh > hari ini
    target_date: "YYYY-MM-DD"|null,        // ≥ scheduled_date
    description: string|null,              // maks 250
    executor_name: string,                 // wajib, maks 100
    pic_name: string,                      // wajib, maks 100
    pic_phone: string|null,                // hanya angka, spasi, +, -
    work_location: string|null,            // maks 100
    plan_notes: string|null,               // maks 250
    next_maintenance_date: "YYYY-MM-DD"|null,   // > scheduled_date
    cost: number|null,                     // bilangan bulat ≥ 0
    source_transaction_id: string|null,    // opsional, harus transaksi yang ada
    items: [                               // minimal 1
      { variant_id, location_id, source, quantity, planned_action? },   // Non-Serialized; variant+location+source unik
      { variant_id, unit_ids: string[], planned_action? }               // Serialized; minimal 1 unit, unit milik varian
    ]
  }
Response : data = MaintenanceDetail
Error    : VALIDATION_ERROR – path mis. "name", "scheduled_date", "items",
           "items[0].quantity" ("Stok Perawatan di lokasi ini tinggal 2."),
           "items[1].unit_ids" ("Unit CLB-002-0001-02 sedang dipinjam.")
Rules    : barang dicek saat simpan (backend, dalam lock): unit harus AVAILABLE/MAINTENANCE/QUARANTINE dan tidak dipegang
           perawatan Berjalan lain; jumlah Non-Serialized ≤ saldo kelompok yang bisa dipilih. Semua item berhasil
           atau tidak sama sekali. IN_PROGRESS → started_date = hari ini + efek stok sesuai tabel di atas.
Status   : Draft
```

### maintenance.update
```text
Tujuan   : Edit (D-090). SCHEDULED: info + barang. IN_PROGRESS: info saja. COMPLETED/CANCELLED: ditolak.
Request  : { id, updated_at, maintenance_type, name, priority, target_date, description, executor_name, pic_name,
             pic_phone, work_location, plan_notes, next_maintenance_date, cost,
             scheduled_date?,                // hanya SCHEDULED (nomor tidak berubah)
             items? }                        // hanya SCHEDULED; bentuk sama dengan create, menggantikan seluruh line
Response : data = MaintenanceDetail
Error    : NOT_FOUND, CONFLICT (updated_at berbeda / status tidak boleh diedit), VALIDATION_ERROR
         (mengirim items/scheduled_date saat IN_PROGRESS → VALIDATION_ERROR)
Status   : Draft
```

### maintenance.start
```text
Tujuan   : Aksi "Mulai" – SCHEDULED → IN_PROGRESS (D-092).
Request  : { id, updated_at }
Response : data = MaintenanceDetail (status IN_PROGRESS, started_date = hari ini)
Error    : NOT_FOUND, CONFLICT (updated_at berbeda / status bukan SCHEDULED),
           VALIDATION_ERROR – barang sudah tidak tersedia, path "items[i].quantity" / "items[i].unit_ids"
Rules    : boleh dimulai lebih awal dari scheduled_date; ketersediaan dicek ulang; efek stok sesuai tabel
Status   : Draft
```

### maintenance.complete
```text
Tujuan   : Halaman "Selesaikan Perawatan" – hasil seluruh barang dalam satu sesi (D-082, pola transaction.return).
Request  :
  {
    id, updated_at,
    completed_date: "YYYY-MM-DD",          // wajib, ≥ started_date, ≤ hari ini
    result_summary: string|null,           // Ringkasan Hasil, maks 250
    follow_up: string|null,                // Rencana Tindak Lanjut, maks 250
    next_maintenance_date: "YYYY-MM-DD"|null,   // > completed_date
    cost: number|null,                     // D-095
    lines: [                               // WAJIB memuat semua line, masing-masing sekali
      { line_id, outcomes: [{ result, quantity, action, action_notes?, notes? }] },   // Non-Serialized: Σ quantity = quantity line
      { line_id, units: [{ unit_id, result, action, action_notes?, notes? }] }        // Serialized: semua unit line, masing-masing sekali
    ]
  }
Response : data = MaintenanceDetail (status COMPLETED)
Error    : NOT_FOUND, CONFLICT (updated_at berbeda / status bukan IN_PROGRESS), VALIDATION_ERROR – path mis.
           "lines[0].outcomes" (jumlah tidak sama), "lines[1].units[0].notes", "completed_date"
Rules    : result & action wajib per hasil; result yang sama boleh muncul sekali per line; DISPOSED wajib notes;
           action_notes & notes maks 250; efek stok sesuai tabel; DISPOSED masuk ledger "DISPOSAL"; setelah selesai terkunci
Status   : Draft
```

### maintenance.cancel
```text
Request  : { id, updated_at, reason: string (wajib, maks 250) }
Response : data = MaintenanceDetail (status CANCELLED)
Error    : NOT_FOUND, CONFLICT (updated_at berbeda / status bukan SCHEDULED atau IN_PROGRESS), VALIDATION_ERROR
Rules    : dari IN_PROGRESS, stok/unit yang tadinya AVAILABLE kembali ke AVAILABLE; tercatat di history
Status   : Draft
```

Pintasan frontend (tanpa operasi baru):
- **"Buat Perawatan"** dari Detail Inventaris (varian terisi) dan Detail Transaksi (barang yang kembali Rusak terisi dari `transaction.get`, `source_transaction_id` dikirim) – D-090.
- **"Jadwalkan perawatan berikutnya"** – form Tambah terisi barang & jenis yang sama, `scheduled_date` = `next_maintenance_date`, status Terjadwal (D-088).

Rencana penyimpanan GAS (pola D-061): sheet `MAINTENANCES`, `MAINTENANCE_LINES` (unit & hasil disimpan sebagai JSON per baris), dan `MAINTENANCE_HISTORY`; operasi tulis (`create`, `update`, `start`, `complete`, `cancel`) masuk `WRITE_OPERATIONS` dan dijalankan di bawah `LockService`. Unit `availability` bertambah `DISPOSED`; ledger bertambah type `DISPOSAL`.

## 5.5 Stock Opname

Status: **Draft – Fase 6**. Keputusan: `module-logistik.md` §5.0, D-098 s.d. D-113.
Satu entitas `stock_opname` berisi beberapa line. **Satu line = satu varian di satu lokasi** (D-107). Opname boleh mencakup beberapa lokasi.

### Nilai tetap

```text
status       : "DRAFT" (Draf) | "COUNTING" (Penghitungan) | "REVIEW" (Review) | "COMPLETED" (Selesai)
               | "CANCELLED" (Batal)                                                          – D-098
line_state   : turunan per line –
               "PENDING"  (Belum dihitung)   – hasil hitung belum diisi
               "MATCH"    (Sesuai)           – fisik = sistem
               "SHORT"    (Kurang)           – fisik < sistem, belum disesuaikan
               "ADJUSTED" (Disesuaikan)      – kurang, sudah Penyesuaian Stok (D-102)
               "OVER"     (Lebih)            – fisik > sistem; hanya dicatat (D-103)
scope        : "SELECTED" (Pilih Peralatan Tertentu) | "ALL_IN_LOCATIONS" (Semua Peralatan di Lokasi)  – D-107
number       : "SO-YYYY-NNN"; urut per tahun dari period_start; dibuat sistem, terkunci      – D-106
stok sistem  : Non-Serialized = AVAILABLE + MAINTENANCE + QUARANTINE di lokasi line (D-108);
               Serialized = unit AVAILABLE/MAINTENANCE/QUARANTINE di lokasi line
```

### Alur & efek ke stok

| Peristiwa | Status | Efek |
|---|---|---|
| `create` | → DRAFT | tidak ada; stok sistem ditampilkan live, barang belum terkunci |
| `start` (Mulai Hitung) | DRAFT → COUNTING | dicek syarat D-099; **snapshot** stok sistem per line disimpan; barang **terkunci** (D-100) |
| `save_count` (Simpan Sementara) | COUNTING / REVIEW | menyimpan hasil hitung (boleh sebagian saat COUNTING) |
| `submit_count` (Selesai Hitung) | COUNTING → REVIEW | semua line wajib terisi (D-109) |
| `adjust` (Penyesuaian Stok) | REVIEW | line SHORT → ADJUSTED. Non-Serialized: stok berkurang sejumlah selisih, diambil dari AVAILABLE → QUARANTINE → MAINTENANCE (D-108). Serialized: unit tidak ditemukan → `LOST`. Ledger type `"OPNAME_ADJUSTMENT"` (jumlah negatif). Tidak dapat dibatalkan (D-112) |
| `finalize` (Finalisasi) | REVIEW → COMPLETED | ditolak bila masih ada line SHORT (D-101); kunci barang dilepas; opname terkunci |
| `cancel` | DRAFT / COUNTING / REVIEW → CANCELLED | ditolak bila sudah ada line ADJUSTED (D-111); kunci barang dilepas |

- **Syarat `start`** (D-099): untuk setiap line, tidak ada stok/unit varian tsb. di lokasi tsb. yang sedang `BORROWED`/`IN_USE`, dan tidak ada yang dipegang perawatan `IN_PROGRESS`. Bila gagal → `VALIDATION_ERROR` path `"lines"` + `errors[].blockers`.
- **Barang terkunci** (D-100): varian + lokasi yang ada di opname COUNTING/REVIEW ditolak oleh `transaction.create/update`, `maintenance.create/update/start`, `equipment_variant.stock_in` dan `equipment_variant.recover` (lokasi tsb.), dengan pesan "Sedang dalam Stock Opname SO-2026-001.", dan tidak muncul di `transaction.available_items` / `maintenance.available_items`.
- Satu varian + lokasi hanya boleh ada di **satu** opname COUNTING/REVIEW sekaligus (dicek saat `start`).
- Fisik lebih (D-103): tidak mengubah stok; ditambahkan manual lewat `equipment_variant.stock_in`.

### Bentuk data

```text
StockOpnameRow (baris daftar)
{
  id: string,                        // "SOP-00001"
  opname_number: string,             // "SO-2026-001"
  name: string, status,
  locations: [{ id, name }],         // D-107
  organizer_name: string,            // Penyelenggara (D-105)
  period_start: "YYYY-MM-DD", period_end: "YYYY-MM-DD",
  started_date: "YYYY-MM-DD" | null,      // Mulai Hitung
  completed_date: "YYYY-MM-DD" | null,    // Finalisasi
  item_count: number,                // jumlah jenis (varian unik)
  line_count: number,                // jumlah line (varian × lokasi)
  counts: { system, physical, short, over, pending, adjusted },   // total unit; system/physical null saat DRAFT
  variant_line?: { system, physical, state } | null,   // hanya bila filter variant_id / equipment_id (riwayat)
  updated_at: string
}

StockOpnameLine
{
  id: string,                        // "SOL-00001"
  variant: { id, variant_code, name, attributes, brand, uom, category, is_active },
  tracking_type,
  location: { id, name },
  system_quantity: number,           // snapshot saat start; saat DRAFT = stok live
  physical_quantity: number | null,  // Non-Serialized: hasil hitung; Serialized: banyaknya unit ditemukan
  units: [{ id, inventory_code, serial_number, availability, found: boolean | null }],   // Serialized saja (snapshot)
  difference: number | null,         // physical − system
  state: line_state,
  notes: string | null,              // catatan hitung, maks 250 (mis. "2 dibawa Budi")
  adjustment: null | { quantity, reason, adjusted_at, adjusted_by, unit_ids? }
}

StockOpnameDetail = StockOpnameRow + {
  description: string | null,        // maks 250
  scope,
  lines: StockOpnameLine[],
  summary: { item_count, line_count, system, physical, difference, match, short, over, adjusted, pending },
  completion_info: null | { completed_date, summary_notes, completed_at, completed_by },
  cancel_info: null | { reason, cancelled_at, cancelled_by },
  history: [{ action: "CREATE"|"UPDATE"|"START"|"SAVE_COUNT"|"SUBMIT_COUNT"|"ADJUST"|"FINALIZE"|"CANCEL", summary, at, by }],
  created_at, created_by, updated_by
}
```

### stock_opname.list
```text
Request  : page, page_size (10|25|50), search, sort_by, sort_order, filters
Filter   : status ("DRAFT"|"COUNTING"|"REVIEW"|"COMPLETED"|"CANCELLED")[] – OR (D-110, pola D-077),
           date_from / date_to (pada period_start – filter Periode),
           location_id → opname yang mencakup lokasi tsb.,
           variant_id | equipment_id → opname yang memuat varian / equipment tsb. (riwayat Detail Inventaris/Katalog)
Search   : nomor, nama, penyelenggara, kode/nama varian di line
Sort     : period_start (default desc), opname_number, name, completed_date
Response : data = StockOpnameRow[], meta = pagination
Error    : VALIDATION_ERROR
Status   : Draft
```

### stock_opname.summary
```text
Tujuan   : 4 kartu (D-106) – mengikuti search/filter kecuali status.
Response : data = { total, draft, counting, review, completed, cancelled }   // kartu "Berjalan" = counting + review (D-110)
Status   : Draft
```

### stock_opname.export
```text
Request  : search, sort_by, sort_order, filters, ids?
Response : data = StockOpnameRow[] + { description } (tanpa pagination); CSV dibuat frontend
Status   : Draft
```

### stock_opname.get
```text
Request  : { id }
Response : data = StockOpnameDetail
Error    : NOT_FOUND
Rules    : dipakai juga untuk Cetak Berita Acara (template di frontend, D-106)
Status   : Draft
```

### stock_opname.next_number
```text
Request  : { period_start }
Response : data = { opname_number }   // perkiraan; final saat create
Status   : Draft
```

### stock_opname.available_items
```text
Tujuan   : Langkah 2 "Pilih Peralatan".
Request  : page, page_size, search, filters: { location_id[] (wajib, lokasi opname), category_id, tracking_type[] },
           all?: boolean        // true → tanpa pagination (mode "Semua Peralatan di Lokasi")
Response : data = [{ variant: {...}, tracking_type,
                     locations: [{ location: {id,name}, system_quantity, out_quantity, held_quantity,
                                   locked_by: { id, opname_number } | null }],
                     total_system }], meta
Rules    : varian (aktif maupun nonaktif) yang punya stok/unit di salah satu lokasi terpilih;
           out_quantity = BORROWED + IN_USE, held_quantity = dipegang perawatan Berjalan → ditampilkan
           sebagai peringatan (akan menghalangi Mulai Hitung, D-099)
Status   : Draft
```

### stock_opname.create
```text
Request  :
  {
    name: string,                       // wajib, maks 100
    period_start: "YYYY-MM-DD",         // wajib
    period_end: "YYYY-MM-DD",           // wajib, ≥ period_start
    location_ids: string[],             // wajib, minimal 1, lokasi aktif (D-107)
    organizer_name: string,             // wajib, maks 100 (D-105)
    description: string|null,           // maks 250
    scope: "SELECTED" | "ALL_IN_LOCATIONS",
    variant_ids?: string[]              // wajib bila SELECTED, minimal 1
  }
Response : data = StockOpnameDetail (status DRAFT)
Error    : VALIDATION_ERROR – "name", "period_end", "location_ids", "variant_ids"
Rules    : line dibuat untuk setiap varian × lokasi terpilih yang punya stok/unit di lokasi tsb.
           ALL_IN_LOCATIONS → semua varian tsb. saat create. Minimal 1 line.
Status   : Draft
```

### stock_opname.update
```text
Tujuan   : Edit. DRAFT: info + lokasi + barang (line dibangun ulang). COUNTING/REVIEW: name, period_end,
           organizer_name, description saja. COMPLETED/CANCELLED: ditolak.
Request  : { id, updated_at, name, period_start?, period_end, organizer_name, description,
             location_ids?, scope?, variant_ids? }     // field bertanda ? hanya DRAFT
Response : data = StockOpnameDetail
Error    : NOT_FOUND, CONFLICT, VALIDATION_ERROR
Status   : Draft
```

### stock_opname.start
```text
Request  : { id, updated_at }
Response : data = StockOpnameDetail (status COUNTING, started_date = hari ini)
Error    : NOT_FOUND, CONFLICT (status bukan DRAFT),
           VALIDATION_ERROR path "lines", errors[0].blockers = [{ variant_code, location, type: "TRANSACTION"|"MAINTENANCE"|"OPNAME",
                                                                ref: { id, number } }]
Rules    : syarat D-099; snapshot system_quantity & units; line yang stok sistemnya kini 0 tetap ikut (system 0)
Status   : Draft
```

### stock_opname.save_count
```text
Tujuan   : Simpan Sementara (D-101) – COUNTING atau REVIEW.
Request  : { id, updated_at,
             lines: [{ line_id, physical_quantity?: number|null,           // Non-Serialized: bilangan bulat ≥ 0
                       found_unit_ids?: string[],                          // Serialized: unit yang ditemukan
                       counted?: boolean,                                  // Serialized: false = belum dihitung
                       notes?: string|null }] }                            // boleh sebagian line
Response : data = StockOpnameDetail
Error    : CONFLICT (status bukan COUNTING/REVIEW), VALIDATION_ERROR (line ADJUSTED tidak bisa diubah,
           "lines[0].physical_quantity")
Status   : Draft
```

### stock_opname.submit_count
```text
Request  : { id, updated_at }
Response : data = StockOpnameDetail (status REVIEW)
Error    : CONFLICT (status bukan COUNTING), VALIDATION_ERROR path "lines" ("3 barang belum dihitung.")
Status   : Draft
```

### stock_opname.adjust
```text
Tujuan   : Penyesuaian Stok per line SHORT (D-102).
Request  : { id, updated_at, line_id, reason: string (wajib, maks 250) }
Response : data = StockOpnameDetail
Error    : CONFLICT (status bukan REVIEW), VALIDATION_ERROR (line bukan SHORT)
Rules    : lihat tabel; ledger "OPNAME_ADJUSTMENT" dengan nomor opname + reason; tidak dapat dibatalkan
Status   : Draft
```

### stock_opname.finalize
```text
Request  : { id, updated_at, summary_notes: string|null (maks 250) }
Response : data = StockOpnameDetail (status COMPLETED, completed_date = hari ini)
Error    : CONFLICT (status bukan REVIEW), VALIDATION_ERROR path "lines" ("2 barang kurang belum disesuaikan.")
Status   : Draft
```

### stock_opname.cancel
```text
Request  : { id, updated_at, reason: string (wajib, maks 250) }
Response : data = StockOpnameDetail (status CANCELLED)
Error    : CONFLICT (status COMPLETED/CANCELLED, atau sudah ada line ADJUSTED – D-111)
Status   : Draft
```

### equipment_variant.recover (Ditemukan Kembali, D-104, D-113)
```text
Request  : { id, updated_at, date: "YYYY-MM-DD" (≤ hari ini), notes: string (wajib, maks 250),
             unit_ids?: string[],                         // Serialized: unit berstatus LOST
             quantities?: [{ location_id, quantity }] }   // Non-Serialized: ≤ sisa hilang di lokasi tsb.
Response : data = VariantDetail
Error    : NOT_FOUND, CONFLICT, VALIDATION_ERROR ("quantities[0].quantity": "Sisa hilang di lokasi ini 2.")
Rules    : stok/unit kembali ke AVAILABLE di lokasinya; ledger type "FOUND" (jumlah positif).
           Sisa hilang Non-Serialized per lokasi = Σ LOSS + Σ OPNAME_ADJUSTMENT − Σ FOUND (semua sumber, D-113).
           VariantDetail bertambah lost: [{ location: {id,name}, quantity }] (Non-Serialized).
Status   : Draft
```

Rencana penyimpanan GAS (pola D-061): sheet `STOCK_OPNAMES`, `STOCK_OPNAME_LINES` (units & adjustment JSON), `STOCK_OPNAME_HISTORY`. Operasi tulis `stock_opname.create/update/start/save_count/submit_count/adjust/finalize/cancel` dan `equipment_variant.recover` masuk `WRITE_OPERATIONS`. Ledger bertambah type `OPNAME_ADJUSTMENT` ("Penyesuaian Opname") dan `FOUND` ("Ditemukan Kembali").

## 5.6 Laporan dan Dashboard

Status: **Draft – Fase 7**. Keputusan: `module-logistik.md` §8.0, D-115 s.d. D-125.
Semua angka dihitung backend dari data yang sama dengan menu lain (bukan angka UI). Chart (D-123), CSV (D-122), dan PDF (D-121) dibuat frontend dari response ini.

### Parameter bersama

```text
ReportFilter
{
  date_from: "YYYY-MM-DD",          // wajib; preset periode (D-119) dihitung frontend
  date_to:   "YYYY-MM-DD",          // wajib, ≥ date_from, rentang maks 24 bulan
  location_id?: string,             // D-120
  category_id?: string              // D-120
}
months     : daftar bulan dalam periode, "YYYY-MM" urut naik; seri chart tren selalu memuat semua bulan (nilai 0 bila kosong)
Tanggal acuan periode (D-125): Transaksi = transaction_date, Perawatan = scheduled_date, Stock Opname = period_start
           (sama dengan filter Periode di daftar masing-masing menu)
Lokasi/kategori pada Transaksi/Perawatan/Opname: data yang memuat ≥ 1 barang dari lokasi/kategori tsb. (sama dengan filter daftar)
```

### Tren total stok (dipakai Dashboard & tab Inventaris)

```text
total stok akhir bulan = Σ ledger stok (stock_transaction: INITIAL_STOCK, STOCK_IN, LOSS, DISPOSAL, OPNAME_ADJUSTMENT, FOUND)
                         dengan date ≤ akhir bulan, sesuai filter lokasi/kategori
Peminjaman/perawatan tidak mengubah total (hanya memindah kelompok), jadi tren dapat direkonstruksi dari ledger.
Bulan sebelum data pertama bernilai 0.
```

### dashboard.summary
```text
Tujuan   : Halaman Dashboard (D-116).
Request  : { date_from, date_to }     // periode chart "Statistik Peralatan" (preset, D-125)
Response : data = {
  cards: { total, available, out, maintenance_quarantine },     // stok saat ini, varian aktif; out = BORROWED + IN_USE
  stock_status: StockSummary,                                    // donut status (varian aktif)
  trend: { months: string[], total: number[] },                  // tren total stok per akhir bulan
  trend_footer: { total, active_stock, in_maintenance },         // angka di bawah chart (contoh pengguna)
  attention: {                                                   // daftar Perlu Perhatian, masing-masing maks 5 + count
    overdue_transactions: { count, items: [{ id, transaction_number, borrower_name, due_date, days_overdue }] },
    maintenance_needs_action: { count, items: [{ id, maintenance_number, name, needs_action_reasons }] },
    running_opnames: { count, items: [{ id, opname_number, name, status }] }
  },
  recent_activity: [{                                            // 10 terbaru dari semua menu
    module: "INVENTORY"|"TRANSACTION"|"MAINTENANCE"|"OPNAME",
    ref: { id, number },                                         // kode varian / nomor transaksi / PR / SO
    action, summary, at, by
  }]
}
Error    : VALIDATION_ERROR (tanggal tidak valid)
Status   : Draft
```

### report.inventory
```text
Tujuan   : Tab Inventaris (D-117, D-118).
Request  : ReportFilter
Response : data = {
  months,
  summary: { variant_count, total, available, out, maintenance_quarantine },   // saat ini (D-125)
  trend: { total: number[] },                                                  // per bulan dalam periode
  by_status: StockSummary,                                                     // saat ini
  by_category: [{ category: {id,name}, total }],                              // saat ini, urut terbesar
  rows: [{ id, variant_code, name, category, tracking_type, is_active, stock: StockSummary }]   // = CSV/tabel
}
Rules    : lokasi → stok hanya di lokasi tsb.; varian aktif & nonaktif ikut di rows (kolom status), kartu & chart
           hanya varian aktif (sama dengan kartu daftar Inventaris, D-046)
Status   : Draft
```

### report.transactions
```text
Request  : ReportFilter
Response : data = {
  months,
  summary: { total, loan, usage, ongoing, overdue, completed, cancelled, units_out },
  per_month: { loan: number[], usage: number[] },             // jumlah transaksi per bulan
  by_status: { ongoing, overdue, completed, cancelled },      // overdue = berjalan & lewat jatuh tempo
  top_items: [{ variant: {id, variant_code, name}, quantity }], // 5 teratas, total unit keluar (tidak termasuk Batal)
  rows: TransactionRow[]                                      // §5.3, tanpa pagination
}
Status   : Draft
```

### report.stock_opname
```text
Request  : ReportFilter
Response : data = {
  months,
  summary: { total, completed, running, draft, cancelled, short_units, over_units, adjusted_units },
  per_opname: [{ id, opname_number, match, short, over, adjusted }],   // jumlah baris barang; hanya yang sudah dihitung
  by_status: { draft, counting, review, completed, cancelled },
  rows: StockOpnameRow[]                                             // §5.5, tanpa pagination
}
Status   : Draft
```

### report.maintenance
```text
Request  : ReportFilter
Response : data = {
  months,
  summary: { total, completed, in_progress, scheduled, cancelled, needs_action, cost_total },
  per_month: { count: number[], cost: number[] },             // jumlah perawatan & biaya (Rp) per bulan
  by_result: { fit, needs_repair, unfit, disposed },           // unit, dari perawatan Selesai dalam periode
  rows: MaintenanceRow[]                                       // §5.4, tanpa pagination
}
Rules    : perawatan Batal tidak dihitung di biaya
Status   : Draft
```

### report.insight
```text
Tujuan   : Kartu AI Insight di Laporan (D-126 s.d. D-129) – membaca ringkasan HARI INI hasil job harian GAS.
           Tidak memanggil AI; tidak ikut filter halaman.
Request  : –
Response : data = { available: true,
                    generated_at: string, period: { date_from, date_to },          // 6 bulan terakhir, semua lokasi
                    sections: { inventaris|transaksi|opname|perawatan: { points: string[] (1–4), suggestion: string } } }
           | { available: false, reason: "NOT_GENERATED" | "FAILED" }              // belum dibuat / gagal (mis. kuota habis)
Rules    : frontend lokal (mock) tidak memanggil operasi ini → kartu nonaktif "Hanya tersedia di web app".
Status   : Draft
```

Job harian (bukan operasi API, D-127): `buatInsightYdp()` di `src/gas/Insight.js` – trigger tiap hari ±06.00 WIB,
menghitung report.* (6 bulan terakhir, semua lokasi), mengirim **angka agregat + kode/nama barang + nomor dokumen
tanpa nama orang/nomor HP** (D-128) ke Gemini API (key & model di Script Properties `GEMINI_API_KEY`, `GEMINI_MODEL`),
lalu menyimpan hasil ke sheet `AI_INSIGHTS` (status OK/FAILED, maks 30 baris terakhir).

Semua operasi di atas **read-only** (tidak masuk `WRITE_OPERATIONS`).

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

### system.last_updated
```text
Tujuan   : Kartu "Terakhir Pembaharuan" di kaki sidebar (D-130).
Request  : – (tanpa parameter)
Response : data = { last_updated_at: string | null }   // ISO 8601; waktu terbaru dari ledger stok, riwayat perubahan
                                                       // inventaris, riwayat transaksi, perawatan, dan stock opname
Rules    : read-only; dipanggil saat aplikasi dibuka & setiap pindah halaman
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
| 1.1 | 2026-12-31 | §5.3 Transaksi (Draft, Fase 4): `transaction.list`, `summary`, `export`, `get`, `next_number`, `available_items`, `create`, `update`, `cancel`, `return`; unit `availability` `LOST`; ledger type `LOSS` (D-064 s.d. D-075). |
| 1.2 | 2026-12-31 | D-077: filter `status` pada `transaction.list` menerima `"OVERDUE"` (Terlambat); nilai digabung OR. |
| 1.3 | 2026-12-31 | §5.4 Perawatan (Draft, Fase 5): `maintenance.list`, `summary`, `export`, `get`, `next_number`, `available_items`, `create`, `update`, `start`, `complete`, `cancel`; unit `availability` `DISPOSED`; ledger type `DISPOSAL` (D-080 s.d. D-096). |
| 1.4 | 2026-12-31 | §5.5 Stock Opname (Draft, Fase 6): `stock_opname.list`, `summary`, `export`, `get`, `next_number`, `available_items`, `create`, `update`, `start`, `save_count`, `submit_count`, `adjust`, `finalize`, `cancel`; `equipment_variant.recover`; ledger type `OPNAME_ADJUSTMENT` & `FOUND`; `VariantDetail.lost`; penguncian barang selama opname berlaku di Transaksi, Perawatan, dan Tambah Stok (D-098 s.d. D-113). |
| 1.5 | 2027-01-01 | §5.6 Laporan & Dashboard (Draft, Fase 7): `dashboard.summary`, `report.inventory`, `report.transactions`, `report.stock_opname`, `report.maintenance` – read-only (D-115 s.d. D-125). |
| 1.6 | 2027-01-01 | `report.insight` (AI Insight harian, read-only) + job harian GAS `buatInsightYdp` & sheet `AI_INSIGHTS` (D-127 s.d. D-129). |
| 1.7 | 2027-01-01 | §5.7 `system.last_updated` untuk kartu "Terakhir Pembaharuan" di sidebar (D-130). |
