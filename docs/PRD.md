# PRODUCT REQUIREMENTS DOCUMENT (PRD)
# YAPALA Digital Platform

| Informasi | Keterangan |
|---|---|
| Versi | 1.0 |
| Status | Baseline product requirements |
| Bahasa | Bahasa Indonesia dengan istilah teknis yang diperlukan |
| Scope implementasi sekarang | Frontend Module Logistik |
| Backend | Tahap berikutnya, setelah frontend disetujui |

---

## 1. Ringkasan Produk

YAPALA Digital Platform (YDP) merupakan platform digital terintegrasi untuk membantu pengelolaan organisasi YAPALA. Platform menaungi beberapa module organisasi dalam satu aplikasi dengan navigasi, design system, dan fondasi teknis bersama.

Pengembangan dilakukan bertahap. Untuk tahap saat ini, hanya **Dashboard dan Module Logistik** yang menjadi scope implementasi frontend. Module Keanggotaan, Pendidikan, Kegiatan, dan Administrasi merupakan rencana pengembangan berikutnya dan belum boleh diimplementasikan.

## 2. Visi dan Tujuan

### Visi
Menjadi platform digital terpusat untuk pengelolaan operasional dan administrasi organisasi YAPALA.

### Tujuan
- Menata proses organisasi melalui sistem yang konsisten.
- Memudahkan pencatatan dan pemantauan aset serta inventaris.
- Membuat proses peminjaman, pengembalian, stock opname, dan perawatan lebih tertib.
- Menyediakan fondasi yang siap dikembangkan menjadi beberapa module.
- Mengurangi ketergantungan UI terhadap implementasi backend tertentu.

## 3. Pengguna dan Aktor

Aktor konseptual:
- Administrator platform.
- Pengurus organisasi.
- Pengelola Logistik.
- Anggota/peminjam.

Pada tahap frontend, aktor dapat disimulasikan untuk kebutuhan tampilan bila diperlukan. Authentication dan authorization sebenarnya belum diimplementasikan. Backend wajib menegakkan autentikasi, otorisasi, dan pemeriksaan hak akses; menyembunyikan tombol di frontend bukan kontrol keamanan.

## 4. Scope Produk

### 4.1 Scope sekarang

- Shared application layout.
- Dashboard ringkasan.
- Parent menu Logistik dan seluruh submenu.
- Frontend semua halaman Module Logistik.
- Mock data dan mock service.
- Responsive design.
- Routing dan parameter handling.
- Frontend validation serta UI state.

### 4.2 Di luar scope sekarang

- Backend Google Apps Script.
- Persistence Google Sheets.
- Upload dan pengelolaan file Google Drive yang sesungguhnya.
- Authentication/authorization produksi.
- Module Keanggotaan.
- Module Pendidikan.
- Module Kegiatan.
- Module Administrasi.
- Integrasi eksternal yang belum ditentukan.

### 4.3 Urutan tahap

1. Frontend foundation.
2. Frontend Dashboard dan Logistik dengan mock service.
3. Review dan persetujuan UI/UX.
4. Backend Module Logistik.
5. Integrasi frontend-backend dan pengujian end-to-end.
6. Dokumen dan implementasi module berikutnya satu per satu.

## 5. Struktur Navigasi

```text
Dashboard

Logistik
├── Inventaris
├── Transaksi        (Peminjaman & Penggunaan; dulu "Peminjaman", D-036)
├── Stock Opname
├── Perawatan
├── Katalog
└── Laporan

Keanggotaan       (rencana – disabled, badge "Segera")
Pendidikan        (rencana – disabled, badge "Segera")
Kegiatan          (rencana – disabled, badge "Segera")
Administrasi      (rencana – disabled, badge "Segera")
```

Aturan:
- `Logistik` adalah parent menu.
- Enam item di bawahnya adalah submenu yang masing-masing memiliki halaman sendiri.
- Parent menu dapat expand/collapse.
- Saat submenu aktif, parent menu tetap expanded dan memiliki active state.
- Breadcrumb harus menggambarkan hierarki, misalnya `Logistik / Inventaris / Detail Inventaris`.
- Jangan membuat semua submenu sebagai tab dalam satu halaman.
- Jangan membuat menu module masa depan seolah-olah sudah berfungsi. Menu tersebut tampil disabled dengan badge "Segera" dan tidak dapat diklik (D-002).
- Menu top-level `Laporan` dan `Pengaturan` dari mockup tidak ditampilkan (D-002).

## 6. Kebutuhan Desain dan Pengalaman Pengguna

### 6.1 Design direction
Modern Enterprise dengan sentuhan Outdoor.

### 6.2 Standar visual
- Font utama: Inter.
- Styling utama: Tailwind CSS v4.
- Icon: Lucide Icons.
- Warna brand dan aksi: **Orange** – logo, tombol primer, menu/tab/step aktif (D-049, menggantikan D-001).
- Sidebar berlatar putih (D-049). Forest Green tetap tersedia sebagai token pendukung.
- Warna pendukung: white, slate, dan neutral.
- Bahasa UI: Bahasa Indonesia; istilah domain seperti Serialized dan Non-Serialized tetap dalam bahasa Inggris.

### 6.3 Layout
Desktop:
- Sidebar navigasi.
- Topbar.
- Breadcrumb.
- Main content.

Mobile/tablet:
- Sidebar menjadi drawer overlay di bawah 1024 px (D-010).
- Kontrol dan form mudah disentuh.
- Tabel daftar menjadi kartu di bawah 768 px; tablet tetap tabel dengan scroll horizontal di dalam container (D-009).
- Panel filter menjadi tombol "Filter" yang membuka drawer/bottom sheet di bawah 1024 px (D-011).
- Modal menyesuaikan viewport.

### 6.4 Komponen bersama
Button, input, select, textarea, date picker, badge status, card, table, pagination, modal/drawer, dropdown, breadcrumb, toast, loading indicator, empty state, confirmation dialog, dan error state.

## 7. Kebutuhan Fungsional Tingkat Produk

### 7.1 Dashboard
Menampilkan ringkasan operasional Logistik seperti:
- jumlah inventaris;
- jumlah unit/stok tersedia;
- jumlah transaksi peminjaman aktif;
- item dalam perawatan atau karantina;
- aktivitas terbaru;
- ringkasan kondisi inventaris.

Angka dashboard harus berasal dari mock service pada tahap frontend, bukan angka hardcoded yang tidak terkait data contoh.

### 7.2 Module Logistik
Rincian requirement, business rules, validasi, constraint, status, dan API behavior berada di `docs/modules/module-logistik/module-logistik.md`. Kontrak data FE ↔ BE berada di `docs/modules/module-logistik/api-contract.md`. Kedua dokumen tersebut menjadi acuan utama implementasi Logistik.

Menu Logistik:
1. Inventaris.
2. Transaksi (Peminjaman & Penggunaan, D-036).
3. Stock Opname.
4. Perawatan.
5. Katalog.
6. Laporan.

## 8. Prinsip Data dan Database

- Nama tabel dan kolom database wajib menggunakan bahasa Inggris.
- Gunakan identifier stabil seperti UUID atau ID string yang tidak bergantung pada posisi baris spreadsheet.
- Relasi dan constraint harus didokumentasikan sebelum backend dibuat.
- Data master dipisahkan dari transaksi.
- Catatan transaksi penting tidak boleh hilang hanya karena data master dinonaktifkan.
- Foto dan dokumen disimpan di Google Drive pada tahap backend; database menyimpan file ID dan metadata.
- Mock data mengikuti bentuk entity dan response yang direncanakan.

Rancangan database final harus ditinjau saat tahap backend. Dokumen ini tidak menganggap skema database sebagai implementasi final.

## 9. API dan Service Contract

UI harus berkomunikasi dengan service layer, bukan langsung dengan mock data atau Google Sheets.

Pola response konseptual:

```json
{
  "success": true,
  "message": "Data berhasil diambil.",
  "data": {},
  "meta": null
}
```

Pola error konseptual:

```json
{
  "success": false,
  "message": "Data tidak ditemukan.",
  "data": null,
  "meta": null
}
```

Standar yang sudah diputuskan (detail lengkap di `docs/modules/<module>/api-contract.md`):
- naming payload snake_case (D-012);
- request list: `page`, `page_size`, `search`, `sort_by`, `sort_order`, `filters` (D-013);
- `meta` pagination: `page`, `page_size`, `total_items`, `total_pages`; error memiliki `code` dan `errors` per field (D-014);
- tanggal ISO 8601, angka sebagai number (D-015).

Kebutuhan:
- service menyediakan operasi sesuai kebutuhan menu;
- request mendukung identifier, filter, search, sort, dan pagination;
- service memiliki penanganan error konsisten;
- mock service dapat diganti API adapter tanpa mengubah komponen UI;
- kontrak endpoint final ditetapkan pada tahap backend.

## 10. Kebutuhan Non-Fungsional

### Responsiveness
Mendukung mobile mulai 360 px, tablet, dan desktop. Tidak boleh terjadi horizontal overflow pada keseluruhan halaman.

### Usability
Navigasi konsisten, label jelas, form memiliki validasi dan pesan kesalahan yang dapat dipahami.

### Performance
Hindari render dan pemanggilan data berulang yang tidak perlu. Gunakan pagination untuk daftar data.

### Maintainability
Kode modular, service terpisah dari UI, komponen reusable, dan tidak ada duplikasi business logic.

### Security
Tidak ada credential di frontend. Validasi dan authorization wajib ditegakkan di backend. Frontend validation hanya untuk usability.

## 11. Tahapan dan Prioritas

| Prioritas | Deliverable |
|---|---|
| P0 | Vite project dan Tailwind CSS v4 |
| P0 | Global design system, Inter, Lucide |
| P0 | Main layout, sidebar, navbar, breadcrumb |
| P0 | Routing dan query parameter |
| P0 | Dashboard dengan mock service |
| P0 | Seluruh halaman frontend Logistik |
| P0 | Responsive states dan interaksi UI |
| P1 | Review visual dan functional QA |
| P1 | Backend Module Logistik |
| P1 | Integrasi API dan end-to-end testing |
| P2 | Module organisasi berikutnya, masing-masing dengan dokumen PRD/module sendiri |

## 12. Acceptance Criteria Frontend

Frontend tahap pertama dapat diterima apabila:
1. Project dapat dijalankan secara lokal dengan Vite.
2. Tailwind CSS v4 berfungsi melalui konfigurasi build yang benar.
3. Font Inter dan Lucide Icons diterapkan konsisten.
4. Dashboard dan seluruh submenu Logistik dapat dinavigasi.
5. Struktur parent/submenu Logistik bekerja sesuai aturan.
6. Halaman menggunakan mock service.
7. Parameter URL dapat dibaca untuk halaman detail.
8. Form dan interaksi memiliki validasi serta state yang sesuai.
9. Loading, empty, error, dan success state tersedia jika relevan.
10. Tampilan responsif pada mobile, tablet, dan desktop.
11. Business rules pada `module-logistik.md` tercermin dalam UI behavior, dan service mengikuti `api-contract.md`.
12. Tidak ada backend atau integrasi database yang dibuat pada fase frontend.
13. Tidak ada fitur module masa depan yang diimplementasikan.

## 13. Pengelolaan Dokumen Module

Setiap module memiliki folder tersendiri berisi dokumen requirement dan kontrak data (D-016), misalnya:
- `docs/modules/module-logistik/module-logistik.md` dan `docs/modules/module-logistik/api-contract.md`
- `docs/modules/module-keanggotaan/` (dibuat saat akan dikerjakan)
- `docs/modules/module-pendidikan/` (dibuat saat akan dikerjakan)

Setiap dokumen harus memuat kebutuhan menu/submenu, use case, business rules, validasi frontend dan backend, data requirements, database constraints, API behavior, status transition, error handling, audit, dan acceptance criteria.

Dokumen module tidak boleh dianggap selesai hanya dengan daftar halaman UI. Business rules dan constraint harus eksplisit.

Aturan penulisan, penamaan, dan pemeliharaan seluruh dokumentasi ada di `docs/README.md` (D-018). Mockup UI berada di `ui/<module>/` di root repository dan prompt kerja AI di `docs/prompts/` (D-020).

## 14. Instruksi untuk AI Coding Agent

- Baca README, PRD, dan dokumen module sebelum bekerja.
- Gunakan seluruh referensi UI yang diberikan pengguna sebagai acuan visual.
- Implementasikan hanya scope yang diminta.
- Saat ini kerjakan frontend Dashboard dan Module Logistik saja.
- Jangan membuat backend sebelum frontend disetujui.
- Jangan membuat module lain.
- Jangan mengubah business rules tanpa persetujuan.
- Jika ada konflik antara mockup dan dokumen rules, identifikasi konflik sebelum memutuskan.
- Laporkan asumsi, file yang dibuat/diubah, test yang dilakukan, dan pekerjaan tersisa.

## 15. Aturan Pengambilan Keputusan dan Requirement yang Belum Jelas

### 15.1 No Assumption Policy

AI coding agent, developer, dan pihak yang menyusun requirement tidak boleh membuat asumsi sendiri terhadap hal yang belum ditentukan.

Hal ini mencakup, tetapi tidak terbatas pada:
- kebutuhan dan scope fitur;
- alur kerja dan status;
- business rules;
- aktor, role, dan permission;
- field, tipe data, relasi, dan database constraints;
- validasi frontend maupun backend;
- desain UI/UX dan perilaku komponen;
- notifikasi, approval, denda, dan integrasi;
- teknologi, library, dan keputusan arsitektur.

### 15.2 Prosedur Klarifikasi

Jika requirement tidak jelas, tidak lengkap, atau memiliki beberapa interpretasi, AI wajib:

1. Menjelaskan bagian yang belum jelas.
2. Menjelaskan dampak jika keputusan tersebut berbeda.
3. Mengajukan pertanyaan spesifik kepada pengguna.
4. Menyediakan pilihan yang masuk akal.
5. Menyampaikan pilihan rekomendasi beserta alasan dan trade-off.
6. Menunggu keputusan sebelum mengimplementasikan hal yang terdampak.
7. Memperbarui dokumen requirement setelah keputusan disetujui.

AI tidak boleh memilih sendiri salah satu opsi hanya karena opsi tersebut dianggap sebagai praktik umum.

### 15.3 Pekerjaan yang Tetap Dapat Dilanjutkan

Jika pertanyaan terbuka tidak memblokir pekerjaan lain, AI boleh melanjutkan bagian yang requirement-nya sudah jelas. Bagian yang belum diputuskan harus:
- diberi label `OPEN QUESTION`;
- tidak diimplementasikan sebagai keputusan final;
- tidak dijadikan asumsi tersembunyi pada UI, mock data, service, atau backend.

Jika ketidakjelasan memengaruhi struktur data, alur utama, keamanan, atau keputusan yang sulit dibatalkan, pekerjaan pada bagian tersebut harus ditunda sampai ada konfirmasi.

### 15.4 Rekomendasi Bukan Persetujuan

AI boleh memberikan rekomendasi, tetapi rekomendasi tidak sama dengan persetujuan pengguna. Implementasi keputusan yang berdampak pada requirement harus menunggu konfirmasi, kecuali pengguna secara eksplisit memberikan wewenang untuk memutuskannya.

### 15.5 Decision Log

Keputusan yang sudah dikonfirmasi harus dicatat dalam dokumen yang relevan, minimal mencakup:
- keputusan;
- tanggal keputusan jika diketahui;
- konteks/alasan;
- dampak pada UI, business rules, data, dan API;
- status keputusan.

Jangan mengubah keputusan yang telah disepakati tanpa persetujuan baru.

## 16. Decision Log – Platform

Keputusan global yang berlaku untuk seluruh platform. Keputusan khusus Module Logistik dicatat di `docs/modules/module-logistik/module-logistik.md` §16.

| ID | Tanggal | Keputusan | Konteks | Dampak | Status |
|---|---|---|---|---|---|
| D-001 | 2026-12-29 | Warna mengikuti mockup: **Forest Green = brand** (sidebar, identitas), **Orange = aksi** (tombol primer, menu/submenu aktif, tab aktif, pagination aktif, step aktif). | Mockup memakai orange sebagai aksi, sementara dokumen awal menyebut Forest Green sebagai warna utama. | Design tokens: `brand` (forest green) dan `primary` (orange). | Diganti oleh D-049 |
| D-002 | 2026-12-29 | Sidebar: Dashboard + Logistik (6 submenu, submenu ke-6 = `Laporan`). Keanggotaan, Pendidikan, Kegiatan, dan Administrasi tampil **disabled dengan badge "Segera"**, tanpa route. Menu top-level `Laporan` dan `Pengaturan` dari mockup **tidak ditampilkan**. | Mockup menampilkan module masa depan sejajar, `Laporan` sebagai menu top-level (bukan submenu Logistik), dan ada menu Pengaturan. | Layout sidebar, routing. | Diputuskan |
| D-003 | 2026-12-29 | Fitur tambahan di mockup **diimplementasikan**: notifikasi (bell), pengingat, Export, Import, Cetak dokumen, Duplikasi, aksi massal (checkbox), toggle tampilan list/grid. Detail perilaku tiap fitur (format export, isi cetakan, sumber notifikasi, dsb.) **tetap diputuskan per fitur** saat menu terkait dikerjakan. | Mockup memuat fitur yang belum ada di dokumen. | Lihat `module-logistik.md` §16 untuk daftar sub-keputusan yang masih terbuka. | Diputuskan (detail per fitur: OPEN QUESTION) |
| D-004 | 2026-12-29 | **Hash routing**, contoh `#/logistik/inventaris/detail?id=EQP-001`. | Aplikasi akan di-host via Google Apps Script HtmlService (iframe). | Router SPA berbasis `location.hash`, query parameter di dalam hash. | Diputuskan |
| D-005 | 2026-12-29 | Inter (`@fontsource/inter`) dan Lucide (`lucide`) dipasang via **npm dan di-bundle lokal**, bukan dari CDN. | Hosting di Apps Script; versi harus terkunci. | `package.json`. | Diputuskan |
| D-006 | 2026-12-29 | Testing: **Vitest** (unit test service/validasi/mock) dan **Playwright** (navigasi dan screenshot responsive 360/768/1280 px). | Kebutuhan uji responsive dan regresi. | devDependencies; folder test. | Diputuskan |
| D-007 | 2026-12-29 | Aset visual memakai **placeholder** (logo teks + ikon gunung SVG, foto diganti ikon/ilustrasi netral) sampai aset asli disediakan di `src/public/images/` (path diperbarui oleh D-017). | Logo dan foto belum ada di repo. | Komponen gambar harus mudah diganti. | Diputuskan |
| D-008 | 2026-12-29 | Navbar menampilkan **user simulasi** dari mock service (nama + role). Dropdown hanya info profil; **tidak ada login/logout palsu**. | Auth belum ada pada tahap frontend. | Mock service `currentUser`; bukan kontrol keamanan. | Diputuskan |
| D-009 | 2026-12-29 | Tabel daftar **hybrid**: < 768 px jadi kartu per baris; ≥ 768 px tabel (tablet scroll horizontal di dalam container). | Mockup hanya desktop; tabel 7–9 kolom. | Komponen tabel punya mode kartu. | Diputuskan |
| D-010 | 2026-12-29 | Sidebar **fixed di ≥ 1024 px**, **drawer overlay di < 1024 px** (tombol hamburger di navbar). | Mockup hanya desktop. | Layout dan navbar. | Diputuskan |
| D-011 | 2026-12-29 | Panel filter di < 1024 px menjadi **tombol "Filter"** (dengan jumlah filter aktif) yang membuka **drawer/bottom sheet**. | Panel filter kiri ada di semua halaman daftar. | Komponen filter panel. | Diputuskan |
| D-012 | 2026-12-29 | Payload API memakai **snake_case** sama dengan nama kolom database. Variabel JS internal tetap camelCase. | Dokumen module sudah memakai nama kolom snake_case. | Tidak ada mapping nama field di adapter maupun backend. | Diputuskan |
| D-013 | 2026-12-29 | Request list standar: `page`, `page_size`, `search`, `sort_by`, `sort_order` (`asc`/`desc`), `filters` (object). Detail: `id`. | Pagination UI berbasis nomor halaman. | Semua service list. | Diputuskan |
| D-014 | 2026-12-29 | Response: `success`, `code` (saat gagal), `message`, `data`, `meta` (`page`, `page_size`, `total_items`, `total_pages` untuk list), `errors` (array `{field, message}` untuk validasi). Kode error: `VALIDATION_ERROR`, `NOT_FOUND`, `CONFLICT`, `UNAUTHORIZED`, `FORBIDDEN`, `SERVER_ERROR`. | Form perlu menandai field yang salah dari respons backend. | API client, mock service, komponen form. | Diputuskan |
| D-015 | 2026-12-29 | Tanggal di payload **ISO 8601** (`2026-12-29`, `2026-12-29T08:30:00+07:00`); harga/kuantitas berupa **number**. Format Indonesia (`29 Des 2026`, `Rp`) hanya di UI. | Konsistensi parsing, sorting, validasi. | Utility format tanggal/angka di UI. | Diputuskan |
| D-016 | 2026-12-29 | Dokumentasi module **modular per folder**: `docs/modules/module-<nama>/module-<nama>.md` + `api-contract.md`. | Permintaan pengguna. | `module-logistik.md` dipindah ke `docs/modules/module-logistik/`. | Diputuskan |
| D-017 | 2026-12-29 | **Seluruh source code di `src/`**, termasuk `index.html` dan `public/` (Vite `root: 'src'`). Root repo hanya berisi config tooling (`package.json`, `vite.config.js`, `playwright.config.js`) dan `README.md`. Test di `tests/unit` dan `tests/e2e`. | Permintaan pengguna: source code terpusat di `src`. | Struktur README §6; path aset menjadi `src/public/images/`. | Diputuskan |
| D-018 | 2026-12-29 | **`docs/` berisi seluruh dokumentasi tertulis** beserta aturannya di `docs/README.md` (struktur, isi wajib, format Decision Log/Open Question, alur pembaruan). | Permintaan pengguna. | File baru `docs/README.md`. | Diputuskan |
| D-019 | 2026-12-29 | Folder `ui/` (mockup) dan `prompts/` dipindah ke **`docs/ui/`** dan **`docs/prompts/`**. | Semua bahan referensi non-kode di satu tempat. | Path mockup: `docs/ui/module-logistik/<menu>/`. | Diganti oleh D-020 |
| D-020 | 2026-12-29 | **Mockup UI berada di `ui/` di root repository** (`ui/<module>/<menu>/`). `prompts/` tetap di `docs/prompts/`. Folder `src/` dibiarkan kosong sampai implementasi dimulai. | Pengguna memindahkan `ui/` kembali ke root. | Path mockup: `ui/module-logistik/<menu>/`. | Diputuskan |
| D-021 | 2026-12-29 | Build frontend menghasilkan **satu file `dist/index.html`** (JS, CSS, font inline) memakai devDependency **`vite-plugin-singlefile`**. | Google Apps Script HtmlService tidak dapat menyajikan file JS/CSS/font terpisah. | `vite.config.js`, alur deploy. | Diputuskan |
| D-022 | 2026-12-29 | Hash router memakai **location adapter** terpisah: `window.location.hash` saat lokal, dapat diganti `google.script.history` / `google.script.url` saat di GAS. | Web app GAS berjalan di iframe; address bar tidak mengikuti hash. | Desain `router.js` di Fase 1. | Diputuskan |
| D-023 | 2026-12-29 | **Uji deploy ke GAS di akhir Fase 1**: saya siapkan build single-file + contoh `Code.gs` minimal (`doGet` + `addMetaTag('viewport', …)`); pengguna mendeploy manual dan memeriksa layout, navigasi, dan responsive. | Memastikan kompatibilitas sebelum halaman bisnis dibuat. Deploy memerlukan akun Google pengguna. | Deliverable tambahan Fase 1. | Diputuskan. **Hasil 2026-12-29:** build Fase 1 berhasil dideploy pengguna sebagai Web App dan dapat diakses. |
| D-024 | 2026-12-29 | Delete = **soft delete/archive**: request `{ id, updated_at }`; data ditandai `is_archived`, tidak dihapus permanen. Backend menolak dengan `CONFLICT` bila aturan bisnis tidak mengizinkan. Menu yang menyediakan delete ditetapkan per operasi. | Dokumen melarang hard delete untuk data yang direferensikan; histori harus tetap terbaca. | `api-contract.md` §2.4; confirmation dialog di UI. | Diputuskan |
| D-025 | 2026-12-29 | Perubahan status/proses (return, approve, close, complete, dsb.) lewat **operasi aksi khusus** dengan payload sendiri; update biasa tidak boleh mengubah status. | Transisi status dikontrol backend (`module-logistik.md` §5.3, §6.4). | `api-contract.md` §2.5; daftar aksi final per menu. | Diputuskan |
| D-026 | 2026-12-29 | **Optimistic locking**: update, delete, dan aksi wajib mengirim `updated_at`. Jika data di server sudah berubah, backend menolak dengan `CONFLICT`. | Mencegah perubahan tertimpa diam-diam, terutama pada stok. | `api-contract.md` §2.6; mock adapter mensimulasikan. | Diputuskan |
| D-027 | 2026-12-29 | Ada **halaman demo komponen** di route `#/dev/components` yang **hanya tersedia di mode development** (`npm run dev`). Tidak tampil di sidebar dan tidak ikut di build produksi/GAS. | Review visual komponen bersama sebelum dipakai di halaman bisnis. | Deliverable Fase 1; router mendaftarkan route ini hanya saat dev. | Diputuskan |
| D-028 s.d. D-047 | 2026-12-29 | Keputusan Fase 2 (Inventaris) dicatat di `docs/modules/module-logistik/module-logistik.md` §16.3. | – | – | Diputuskan |
| D-036 | 2026-12-29 | Submenu Logistik **"Peminjaman" diganti nama menjadi "Transaksi"**, mencakup jenis Peminjaman dan Penggunaan (pemakaian internal). Jumlah submenu tetap enam. Detail di `module-logistik.md` §16.3. | Kebutuhan mencatat pemakaian internal organisasi. | Navigasi, route `/logistik/transaksi`, dokumen module §4. | Diputuskan |
| D-048 | 2026-12-30 | Submenu Logistik **"Peralatan" diganti nama menjadi "Inventaris"**, dan seluruh istilah "peralatan" di aplikasi, kode, nama file, dan dokumen diganti "inventaris". Nama operasi API dan kolom database (bahasa Inggris) tidak berubah. Detail di `module-logistik.md` §16.5. | Permintaan pengguna. | Route `/logistik/inventaris`, nama file/folder, teks UI semua menu, dokumen. | Diputuskan |
| D-049 | 2026-12-30 | Desain sidebar mengikuti referensi baru dari pengguna: **latar putih**, logo gunung **orange** dengan teks "YAPALA / Digital Platform", menu aktif (top-level & submenu) = **pill orange**, parent Logistik dengan submenu aktif ditandai teks orange, tanpa ilustrasi gunung. **Orange menjadi warna brand**; Forest Green tidak lagi dipakai sebagai identitas sidebar (token tetap tersedia). **Isi menu tidak berubah** (D-002, D-036, D-048). | Referensi desain sidebar terbaru dari pengguna. | `layouts/sidebar.js`, `layouts/brand.js`, logo topbar mobile; menggantikan D-001. | Diputuskan |
| D-050 | 2026-12-30 | Sidebar desktop (≥ 1024 px) dapat **expand/collapse**: collapse = **ikon saja** (lebar ±80 px). Tombol **☰ di topbar** (di < 1024 px tombol yang sama membuka drawer). Saat collapse, ikon **Logistik membuka flyout** berisi 6 submenu; ikon lain diberi tooltip. Status collapse **diingat per browser** (localStorage; bila diblokir, kembali expand). | Permintaan pengguna. | `layouts/app-shell.js`, `layouts/sidebar.js`, `components/dropdown.js` (opsi `placement: 'right'`); melengkapi D-010. | Diputuskan |
| D-051 | 2026-12-30 | **Topbar berlatar putih** seperti sidebar (garis bawah tipis). **Breadcrumb**: ikon rumah (tautan ke Dashboard) › item › item aktif, pemisah chevron "›", item aktif tebal, mengikuti contoh dari pengguna. Isi breadcrumb tetap mengikuti hierarki menu (PRD §5). | Referensi desain dari pengguna. | `layouts/topbar.js`, `components/navigation.js` (breadcrumb). | Diputuskan |
| D-052 | 2026-12-30 | Komponen **select memakai dropdown custom** (panel rounded, bayangan, hover, centang pada pilihan aktif), bukan tampilan dropdown bawaan browser. `<select>` asli tetap ada (tersembunyi) sebagai sumber nilai dan event `change`. Mendukung keyboard (↑ ↓ Home End Enter Spasi Esc Tab, ketik huruf) dan tidak terpotong di tabel/modal. Berlaku untuk semua select, termasuk "per halaman" di pagination. | Permintaan pengguna. | `components/form.js` (`select()`), `components/custom-select.js` (baru), `components/pagination.js`. | Diputuskan |
| D-053 | 2026-12-30 | Warna latar area konten diganti menjadi **abu-abu sangat muda `#fafbfc`** (sebelumnya `#f6f7f8`), tetap berbeda dari putih sidebar/topbar. | Permintaan pengguna: latar terlalu abu-abu. | Token `--color-surface-app` di `main.css`. | Diputuskan |
| D-061 | 2026-12-30 | **Spike backend (opsi B)** sebelum Fase 4, untuk menguji arsitektur GAS lebih awal. Keputusan: (1) transport **`google.script.run`** – FE di-host di project GAS yang sama, satu fungsi `api(operation, payloadJson)` mengembalikan JSON envelope (menjawab OQ-001); (2) akses **hanya pemilik** (`Execute as: Me`, `Only myself`), identitas dari sesi Google, tanpa login app/RBAC; (3) deploy dengan **`clasp`** (`npm run gas:push`, devDependency `@google/clasp`); (4) cakupan **inti baca + tulis** Inventaris & Katalog (master, list/summary/get, katalog, create, update, aktif/nonaktif, tambah stok) – operasi baca lain ikut tersedia karena memakai logika yang sama; (5) kode backend di **`src/gas/`**; (6) Spreadsheet **dibuat otomatis** oleh `setupYdp()` (ID di Script Properties) dan **diisi data contoh** yang sama dengan mock; (7) adapter dipilih **otomatis saat runtime** (GAS bila `google.script.run` ada, selain itu mock); (8) logika bisnis **satu sumber**: `inventaris.mock.js` di-bundle ke `Server.js`, backend memuat sheet → menjalankan handler → menulis ulang sheet yang berubah di bawah `LockService`; (9) zona waktu script `Asia/Jakarta`. Urutan tahap PRD §4.3 disesuaikan: spike dulu, lalu lanjut Fase 4. | Urutan dokumen semula: backend setelah seluruh UI disetujui; diubah atas persetujuan pengguna untuk mengurangi risiko. | `src/gas/*`, `vite.gas.config.js`, `src/js/core/gas-adapter.js`, `services/api.js`, `app.config.js`, `docs/deploy-gas.md`. | Diputuskan. **Hasil 2026-12-31:** `clasp push`, `setupYdp()`, dan deploy berhasil; pengguna mengonfirmasi tambah dan nonaktifkan inventaris tersimpan ke Google Sheets. Catatan: jaringan sempat memblokir `script.googleapis.com` (bukan masalah kode). Uji konflik edit & kecepatan: menunggu hasil. |
| D-079 | 2026-12-31 | **Komponen dasar Tooltip / ikon info** (`components/tooltip.js`): `infoTip({ text })` = ikon "i" berketerangan; `tooltipAttrs(text)` / atribut `data-tooltip` untuk elemen apa pun; `checkbox({ suffix })` untuk menaruh ikon info di label checkbox. Muncul saat hover/fokus (desktop) dan ketuk (layar sentuh); panel `position: fixed` agar tidak terpotong container; Esc/klik di luar menutup; teks juga ada di `aria-label`. Dipasang global lewat `initUiBehaviors`. Contoh di halaman Demo Komponen. Penerapan pertama: filter Status Transaksi – keterangan teks "Berjalan termasuk yang terlambat" dihapus dan diganti ikon info di samping "Berjalan". | Permintaan pengguna: keterangan cukup tampil saat hover, dan dibuat reusable. | `components/tooltip.js`, `behaviors.js`, `form.js` (`checkbox` suffix), `dev/components.page.js`, daftar Transaksi. | Diputuskan |
| D-054 | 2026-12-30 | **Tidak memakai shadow** di seluruh komponen (kartu, tombol, tab, segmented, pill sidebar, dropdown, panel select, modal, drawer, toast). Pemisahan elemen memakai **garis tepi** (`border-slate-200`); elemen mengambang tetap memakai border, modal/drawer memakai backdrop gelap. Token `--shadow-card` dan `--shadow-overlay` diset `none`. | Permintaan pengguna: tampilan lebih flat. | Semua komponen di `components/` dan `layouts/`; `main.css`. | Diputuskan |
| D-130 | 2027-01-01 | **Kaki sidebar**: kartu **"Terakhir Pembaharuan"** berisi satu waktu = perubahan data terakhir dari menu mana pun (operasi `system.last_updated`, dimuat saat aplikasi dibuka & setiap pindah halaman), lalu teks kecil **"YAPERA PECINTA ALAM © 2026"** dan **"Digital Experience in Partnership with Mediaine"** (teks persis dari pengguna). Disembunyikan saat sidebar diciutkan (ikon saja); tampil di drawer HP. | Permintaan pengguna (referensi sidebar aplikasi lain, konsep disesuaikan). | `layouts/sidebar.js`, `app-shell.js`, `app.js`, `services/platform/last-updated.service.js`, `report.mock.js`; api-contract §5.7. | Diputuskan |
| D-131 | 2027-01-01 | **Dashboard kembali ke halaman "sedang dikembangkan"** (placeholder seperti sebelum Fase 7); isi Dashboard D-116 **ditunda**. Operasi `dashboard.summary` tetap ada di backend/kontrak untuk dipakai nanti. | Permintaan pengguna. | `modules/dashboard/dashboard.page.js`, e2e Dashboard dihapus. | Diputuskan |

### Open Question – Platform

| ID | Hal | Status |
|---|---|---|
| OQ-001 | Transport ke Google Apps Script: `fetch` ke Web App URL atau `google.script.run`. Frontend memakai adapter interface yang transport-agnostic, jadi keputusan ini tidak memblokir frontend. | Dijawab oleh D-061 (`google.script.run`) |
| OQ-002 | Cara upload file/lampiran ke GAS/Drive (format payload, batas ukuran, tipe file). Tidak memblokir Fase 1; komponen upload hanya menyiapkan file di sisi UI. | Diputuskan saat Fase 2 (Inventaris) |
| OQ-003 | Lokasi aset gambar asli (logo, ilustrasi). File di `src/public/` tidak ikut di-inline ke build single-file, sehingga tidak dapat disajikan GAS (D-021). Aset yang di-import dari JS/CSS ikut di-inline. Perlu diputuskan apakah aset disimpan di folder yang di-import (mis. `src/assets/`) atau diambil dari Google Drive. Sementara placeholder SVG inline (D-007). | Menunggu keputusan pengguna sebelum aset asli tersedia |
