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
- Memudahkan pencatatan dan pemantauan aset serta peralatan.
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
├── Peralatan
├── Peminjaman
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
- Breadcrumb harus menggambarkan hierarki, misalnya `Logistik / Peralatan / Detail Peralatan`.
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
- Warna brand: Forest Green (sidebar, identitas) (D-001).
- Warna aksi: Orange (tombol primer, menu/tab/step aktif) mengikuti mockup (D-001).
- Warna pendukung: white, slate, dan neutral.
- Bahasa UI: Bahasa Indonesia; istilah domain seperti Serialized dan Non-Serialized tetap dalam bahasa Inggris.

### 6.3 Layout
Desktop:
- Sidebar navigasi.
- Topbar.
- Breadcrumb.
- Main content.

Mobile/tablet:
- Sidebar menjadi drawer atau pola navigasi responsif.
- Kontrol dan form mudah disentuh.
- Tabel memiliki strategi tampilan mobile yang jelas.
- Modal menyesuaikan viewport.

### 6.4 Komponen bersama
Button, input, select, textarea, date picker, badge status, card, table, pagination, modal/drawer, dropdown, breadcrumb, toast, loading indicator, empty state, confirmation dialog, dan error state.

## 7. Kebutuhan Fungsional Tingkat Produk

### 7.1 Dashboard
Menampilkan ringkasan operasional Logistik seperti:
- jumlah peralatan;
- jumlah unit/stok tersedia;
- jumlah transaksi peminjaman aktif;
- item dalam perawatan atau karantina;
- aktivitas terbaru;
- ringkasan kondisi inventaris.

Angka dashboard harus berasal dari mock service pada tahap frontend, bukan angka hardcoded yang tidak terkait data contoh.

### 7.2 Module Logistik
Rincian requirement, business rules, validasi, constraint, status, dan API behavior berada di `docs/modules/module-logistik.md`. Dokumen tersebut menjadi acuan utama implementasi Logistik.

Menu Logistik:
1. Peralatan.
2. Peminjaman.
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
11. Business rules pada `module-logistik.md` tercermin dalam UI behavior.
12. Tidak ada backend atau integrasi database yang dibuat pada fase frontend.
13. Tidak ada fitur module masa depan yang diimplementasikan.

## 13. Pengelolaan Dokumen Module

Setiap module memiliki dokumen terpisah, misalnya:
- `docs/modules/module-logistik.md`
- `docs/modules/module-keanggotaan.md` (dibuat saat akan dikerjakan)
- `docs/modules/module-pendidikan.md` (dibuat saat akan dikerjakan)

Setiap dokumen harus memuat kebutuhan menu/submenu, use case, business rules, validasi frontend dan backend, data requirements, database constraints, API behavior, status transition, error handling, audit, dan acceptance criteria.

Dokumen module tidak boleh dianggap selesai hanya dengan daftar halaman UI. Business rules dan constraint harus eksplisit.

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

Keputusan global yang berlaku untuk seluruh platform. Keputusan khusus Module Logistik dicatat di `docs/modules/module-logistik.md` §16.

| ID | Tanggal | Keputusan | Konteks | Dampak | Status |
|---|---|---|---|---|---|
| D-001 | 2026-12-29 | Warna mengikuti mockup: **Forest Green = brand** (sidebar, identitas), **Orange = aksi** (tombol primer, menu/submenu aktif, tab aktif, pagination aktif, step aktif). | Mockup memakai orange sebagai aksi, sementara dokumen awal menyebut Forest Green sebagai warna utama. | Design tokens: `brand` (forest green) dan `primary` (orange). | Diputuskan |
| D-002 | 2026-12-29 | Sidebar: Dashboard + Logistik (6 submenu, submenu ke-6 = `Laporan`). Keanggotaan, Pendidikan, Kegiatan, dan Administrasi tampil **disabled dengan badge "Segera"**, tanpa route. Menu top-level `Laporan` dan `Pengaturan` dari mockup **tidak ditampilkan**. | Mockup menampilkan module masa depan sejajar, `Laporan` sebagai menu top-level (bukan submenu Logistik), dan ada menu Pengaturan. | Layout sidebar, routing. | Diputuskan |
| D-003 | 2026-12-29 | Fitur tambahan di mockup **diimplementasikan**: notifikasi (bell), pengingat, Export, Import, Cetak dokumen, Duplikasi, aksi massal (checkbox), toggle tampilan list/grid. Detail perilaku tiap fitur (format export, isi cetakan, sumber notifikasi, dsb.) **tetap diputuskan per fitur** saat menu terkait dikerjakan. | Mockup memuat fitur yang belum ada di dokumen. | Lihat `module-logistik.md` §16 untuk daftar sub-keputusan yang masih terbuka. | Diputuskan (detail per fitur: OPEN QUESTION) |
| D-004 | 2026-12-29 | **Hash routing**, contoh `#/logistik/peralatan/detail?id=EQP-001`. | Aplikasi akan di-host via Google Apps Script HtmlService (iframe). | Router SPA berbasis `location.hash`, query parameter di dalam hash. | Diputuskan |
| D-005 | 2026-12-29 | Inter (`@fontsource/inter`) dan Lucide (`lucide`) dipasang via **npm dan di-bundle lokal**, bukan dari CDN. | Hosting di Apps Script; versi harus terkunci. | `package.json`. | Diputuskan |
| D-006 | 2026-12-29 | Testing: **Vitest** (unit test service/validasi/mock) dan **Playwright** (navigasi dan screenshot responsive 360/768/1280 px). | Kebutuhan uji responsive dan regresi. | devDependencies; folder test. | Diputuskan |
| D-007 | 2026-12-29 | Aset visual memakai **placeholder** (logo teks + ikon gunung SVG, foto diganti ikon/ilustrasi netral) sampai aset asli disediakan di `public/images/`. | Logo dan foto belum ada di repo. | Komponen gambar harus mudah diganti. | Diputuskan |
| D-008 | 2026-12-29 | Navbar menampilkan **user simulasi** dari mock service (nama + role). Dropdown hanya info profil; **tidak ada login/logout palsu**. | Auth belum ada pada tahap frontend. | Mock service `currentUser`; bukan kontrol keamanan. | Diputuskan |
