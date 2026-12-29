# Aturan Dokumentasi
# YAPALA Digital Platform

Folder `docs/` berisi **seluruh dokumentasi tertulis** project (D-018). Tidak ada source code di folder ini; source code berada di `src/` (D-017). Mockup UI berada di folder `ui/` di root repository (D-020).

Dokumen ini menjelaskan apa saja isi `docs/`, di mana setiap jenis informasi ditulis, dan bagaimana dokumentasi diperbarui.

---

## 1. Struktur Folder

```text
docs/
├── README.md                      # aturan dokumentasi (dokumen ini)
├── PRD.md                         # product requirements & decision log platform
├── deploy-gas.md                  # panduan uji deploy frontend ke Google Apps Script (D-023)
├── modules/                       # satu folder per module (D-016)
│   └── module-<nama>/
│       ├── module-<nama>.md       # requirement, business rules, decision log module
│       └── api-contract.md        # kontrak data FE ↔ BE module
└── prompts/                       # prompt kerja untuk AI coding agent

ui/                                # di ROOT repository, bukan di docs/ (D-020)
└── module-<nama>/
    └── <menu>/                    # satu folder per menu/submenu
```

Module yang sudah memiliki dokumen: **Logistik** (`docs/modules/module-logistik/`, mockup di `ui/module-logistik/`).

Folder module lain dibuat **hanya saat module tersebut mulai dikerjakan** dan disetujui. Jangan membuat folder atau dokumen kosong untuk module masa depan.

## 2. Jenis Dokumen dan Tanggung Jawabnya

Setiap informasi hanya punya **satu tempat utama**. Dokumen lain cukup merujuk, tidak menyalin isi.

| Dokumen | Berisi | Tidak berisi |
|---|---|---|
| `/README.md` (root) | Gambaran umum project, tech stack, struktur repository, standar UI/UX & responsive, cara menjalankan project | Business rules detail module |
| `docs/PRD.md` | Scope produk, navigasi platform, kebutuhan non-fungsional, acceptance criteria tingkat produk, **Decision Log & Open Question platform** | Detail field, validasi, dan status per module |
| `docs/deploy-gas.md` | Langkah build, `Code.gs` minimal, deploy Web App, dan checklist uji kompatibilitas GAS | Kode backend/business logic |
| `docs/modules/module-<nama>/module-<nama>.md` | Menu/submenu, aktor, alur proses, business rules, data requirement, validasi, constraint, status & transisi, acceptance criteria, **Decision Log & Open Question module** | Bentuk request/response API |
| `docs/modules/module-<nama>/api-contract.md` | Konvensi payload, format request/response, kode error, perilaku mock adapter, **daftar operasi service per menu**, changelog kontrak | Business rules (cukup dirujuk ke dokumen module) |
| `ui/module-<nama>/<menu>/` (root repository) | File mockup/gambar referensi UI per menu | Catatan keputusan (ditulis di dokumen module) |
| `docs/prompts/` | Prompt kerja yang diberikan ke AI coding agent | Requirement baru (requirement harus masuk PRD/dokumen module) |

### 2.1 Isi minimal dokumen module (`module-<nama>.md`)

1. Tujuan dan ruang lingkup.
2. Daftar parent menu, menu, dan submenu.
3. Aktor dan hak akses.
4. Use case dan alur proses.
5. Business rules.
6. Data requirements dan rancangan entity.
7. Validation rules.
8. Constraints dan relasi data.
9. Status dan state transition.
10. Frontend behavior.
11. Backend/API behavior (detail kontrak di `api-contract.md`).
12. Error handling.
13. Audit trail dan attachment rules.
14. Acceptance criteria dan test scenarios.
15. Decision Log dan Open Question module.

### 2.2 Isi minimal kontrak API (`api-contract.md`)

1. Prinsip lapisan data (UI → Service → Adapter).
2. Konvensi payload (naming, enum, ID, tanggal, angka, null).
3. Format request list, detail, create, dan update.
4. Format response sukses dan gagal, serta kode error.
5. Perilaku mock adapter.
6. Daftar operasi per menu dengan format baku (tujuan, request, response, filter, sort, error, rules, status).
7. Changelog kontrak.

Standar umum kontrak berlaku untuk semua module (D-012 s.d. D-015). Setiap `api-contract.md` module baru wajib mengikuti standar yang sama.

## 3. Bahasa dan Penamaan

- Isi dokumen menggunakan **Bahasa Indonesia**. Istilah teknis yang lebih tepat dalam bahasa Inggris boleh dipakai (Serialized, Stock Opname, API, dsb.).
- Nama tabel, kolom, field payload, enum, endpoint, dan identifier teknis ditulis dalam **bahasa Inggris** dan diformat sebagai `code`.
- Nama folder dan file dokumentasi memakai **kebab-case** huruf kecil, kecuali `README.md` dan `PRD.md`.
- Folder module memakai pola `module-<nama>` (contoh: `module-logistik`).
- Folder mockup memakai nama menu dalam kebab-case, sama dengan nama folder halaman di `src/js/modules/<module>/` (contoh: `inventaris`, `stock-opname`).
- Tanggal di dokumen memakai format ISO `YYYY-MM-DD`.

## 4. Decision Log dan Open Question

### 4.1 Lokasi

| Cakupan | Lokasi |
|---|---|
| Platform (berlaku lintas module) | `docs/PRD.md` §16 |
| Module tertentu | `docs/modules/module-<nama>/module-<nama>.md`, bagian Decision Log |
| Perubahan kontrak API | Changelog di `api-contract.md` + entri Decision Log yang terkait |

### 4.2 Format ID

| Jenis | Format | Contoh |
|---|---|---|
| Keputusan | `D-<nomor 3 digit>` (berurutan lintas platform) | `D-017` |
| Open Question platform | `OQ-<nomor 3 digit>` | `OQ-001` |
| Open Question module | `OQ-<KODE MODULE>-<nomor 3 digit>` | `OQ-LOG-001` |

Nomor tidak boleh dipakai ulang, walaupun keputusan atau pertanyaan tersebut dibatalkan.

### 4.3 Kolom wajib Decision Log

| ID | Tanggal | Keputusan | Konteks | Dampak | Status |
|---|---|---|---|---|---|

Nilai **Status**: `Diputuskan`, `Diganti oleh D-xxx`, atau `Dibatalkan`.

- Keputusan lama **tidak dihapus**. Jika diganti, ubah statusnya menjadi `Diganti oleh D-xxx` dan tulis keputusan baru dengan ID baru.
- Rekomendasi AI bukan keputusan. Entri baru hanya dicatat setelah pengguna mengonfirmasi.

### 4.4 Kolom wajib Open Question

| ID | Hal | Dampak / yang terblokir | Status |
|---|---|---|---|

Saat Open Question dijawab, tulis keputusannya sebagai entri Decision Log baru, lalu ubah status Open Question menjadi `Dijawab oleh D-xxx`.

## 5. Alur Pembaruan Dokumentasi

1. **Keputusan baru dikonfirmasi pengguna:** catat di Decision Log yang sesuai cakupannya (§4.1), lalu perbarui bagian dokumen yang terdampak pada sesi yang sama.
2. **Requirement berubah:** perbarui dokumen module, lalu periksa apakah `api-contract.md`, PRD, dan README root ikut terdampak.
3. **Operasi service baru dibuat:** dokumentasikan di `api-contract.md` §Daftar Operasi **sebelum atau bersamaan** dengan implementasi mock service. Mock service tidak boleh berbeda dari kontrak.
4. **Mockup baru diterima:** simpan di `ui/module-<nama>/<menu>/` (root repository) yang sesuai, lalu catat konflik dengan business rules (jika ada) sebagai Open Question.
5. **File atau folder dipindah:** perbarui semua referensi path di dokumen lain pada sesi yang sama.

## 6. Larangan

- Jangan menulis requirement baru hanya di prompt, komentar kode, atau mock data. Requirement harus ada di PRD atau dokumen module.
- Jangan menyalin isi dokumen lain secara utuh; cukup rujuk dokumen dan nomor bagiannya.
- Jangan menulis asumsi sebagai keputusan. Hal yang belum diputuskan ditulis sebagai Open Question (No Assumption Policy, PRD §15).
- Jangan menaruh source code, file build, atau credential di `docs/`.

## 7. Catatan Pemeliharaan Saat Ini

| Hal | Status |
|---|---|
| File `/ui/module-logistik/perawatan/YAPALA Stock Opname Dashboard (1).png` berisi step 1 Buat Stock Opname, tetapi berada di folder `perawatan/`. | Menunggu konfirmasi pengguna sebelum dipindah |
| Folder `/ui/module-logistik/laporan/` masih kosong; mockup Laporan belum ada. | Menunggu mockup |
| `prompts/prompt-pertama-claude.md` masih merujuk path lama `docs/modules/module-logistik.md`. | Menunggu konfirmasi pengguna sebelum diubah |
