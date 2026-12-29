# API CONTRACT – MODULE LOGISTIK
# YAPALA Digital Platform

| Informasi | Keterangan |
|---|---|
| Module | Logistik |
| Versi | 0.1 |
| Status | Standar umum disetujui; operasi per menu diisi bertahap |
| Requirement terkait | `module-logistik.md` (folder yang sama) |
| Decision Log | `docs/PRD.md` §16 (D-012 s.d. D-016) |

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
- **Transport ke Google Apps Script belum diputuskan** (`OQ-001`: `fetch` ke Web App URL atau `google.script.run`). Kontrak ini tidak bergantung pada transport.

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
- **Update:** body berisi `id` dan field yang diubah. Field yang boleh diubah ditetapkan per operasi.
- Field sistem (`created_at`, `updated_at`, `created_by`, `updated_by`) diisi backend dan tidak dikirim oleh frontend.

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
| `CONFLICT` | Bertentangan dengan state terbaru (mis. stok berubah, unit sudah dipinjam, data duplikat) | Tampilkan `message`, minta pengguna memuat ulang data |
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

## 5.1 Peralatan
Status: belum didefinisikan (Fase 2).

## 5.2 Katalog
Status: belum didefinisikan (Fase 3).

## 5.3 Peminjaman dan Pengembalian
Status: belum didefinisikan (Fase 4).

## 5.4 Perawatan
Status: belum didefinisikan (Fase 5).

## 5.5 Stock Opname
Status: belum didefinisikan (Fase 6).

## 5.6 Laporan dan Dashboard
Status: belum didefinisikan (Fase 7).

## 5.7 Shared / Master Data
Contoh: kategori, brand, unit, lokasi, user simulasi (D-008).
Status: belum didefinisikan; diisi saat dibutuhkan oleh menu pertama yang memakainya.

# 6. Changelog

| Versi | Tanggal | Perubahan |
|---|---|---|
| 0.1 | 2026-12-29 | Standar umum: konvensi, request list/detail, response envelope, kode error, perilaku mock (D-012 s.d. D-016). |
