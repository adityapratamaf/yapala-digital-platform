# YAPALA Digital Platform

**Integrated Organization Management System**

| Informasi | Keterangan |
|---|---|
| Nama aplikasi | YAPALA Digital Platform |
| Singkatan | YDP |
| Versi dokumentasi | 1.0 |
| Status | Frontend development – Module Logistik |
| Bahasa utama | Bahasa Indonesia |
| Arsitektur | Modular frontend, API-ready |
| Frontend | Vite, HTML5, Tailwind CSS v4, Vanilla JavaScript |
| Typography | Inter |
| Icon | Lucide Icons |
| Backend rencana | Google Apps Script |
| Database rencana | Google Sheets |
| File storage rencana | Google Drive |

---

## 1. Tentang Aplikasi

YAPALA Digital Platform (YDP) adalah platform digital terintegrasi untuk mendukung pengelolaan operasional, administrasi, sumber daya, dan aktivitas organisasi YAPALA.

Aplikasi dirancang sebagai satu platform dengan beberapa module yang memiliki tanggung jawab dan ruang lingkup masing-masing. Setiap module dapat dikembangkan secara bertahap tanpa mengubah fondasi aplikasi secara keseluruhan.

**Fokus implementasi saat ini hanya Module Logistik.** Module lain dicantumkan sebagai arah pengembangan platform dan tidak boleh dibuat sebelum ada dokumen kebutuhan serta persetujuan implementasi tersendiri.

## 2. Prinsip Bahasa dan Penamaan

- Bahasa utama UI, dokumentasi, pesan validasi, label, dan komunikasi aplikasi adalah Bahasa Indonesia.
- Istilah teknis yang lebih tepat atau lazim digunakan dalam bahasa Inggris boleh dipertahankan, misalnya `Serialized`, `Non-Serialized`, `Stock Opname`, `Dashboard`, `API`, `Status`, dan `Maintenance`.
- Nama tabel, kolom, foreign key, enum/value teknis, variabel, fungsi, endpoint, dan identifier database menggunakan bahasa Inggris.
- Gunakan istilah secara konsisten. Jangan mencampur beberapa istilah untuk konsep yang sama.
- Format tanggal, angka, dan mata uang pada UI mengikuti konteks Indonesia. Contoh mata uang: `Rp`.

## 3. Technology Stack

### 3.1 Frontend

- **Vite** sebagai development server dan build tool.
- **HTML5** untuk struktur halaman.
- **Tailwind CSS v4** sebagai pendekatan styling utama.
- **Vanilla JavaScript ES6+** untuk interaksi, routing ringan, state halaman, dan integrasi service.
- **Inter** sebagai font utama.
- **Lucide Icons** sebagai library ikon.
- **Fetch API** melalui satu lapisan API client untuk komunikasi HTTP ketika backend tersedia.
- **Hash routing** (contoh: `#/logistik/inventaris/detail?id=EQP-001`) agar kompatibel dengan Vite dev server, static hosting, dan Google Apps Script HtmlService (iframe). Lihat keputusan D-004.

Dependency yang disetujui (Fase 0, lihat Decision Log di `docs/PRD.md` §16):

| Package | Kegunaan |
|---|---|
| `vite` | Dev server dan build tool |
| `tailwindcss`, `@tailwindcss/vite` | Tailwind CSS v4 melalui plugin Vite |
| `@fontsource/inter` | Font Inter di-bundle lokal (tidak memakai CDN) |
| `lucide` | Lucide Icons versi vanilla JS, di-bundle lokal |
| `vitest` (dev) | Unit test service, validasi, dan mock |
| `@playwright/test` (dev) | Test navigasi dan pemeriksaan responsive (360 / 768 / 1280 px) |
| `vite-plugin-singlefile` (dev) | Build menjadi satu file `index.html` (JS/CSS/font inline) agar dapat disajikan oleh Google Apps Script HtmlService (D-021) |

Dependency di luar daftar ini tetap memerlukan persetujuan.

Tidak menggunakan React, Next.js, Vue, Angular, Bootstrap, atau jQuery pada tahap ini, kecuali ada keputusan arsitektur baru yang disetujui.

### 3.2 CSS Policy

Tailwind CSS utility classes adalah pendekatan styling utama. CSS biasa tetap diperbolehkan secara terbatas untuk:
- import Tailwind dan konfigurasi theme;
- design tokens atau custom properties yang memang diperlukan;
- custom animation atau komponen kompleks yang tidak praktis ditulis dengan utility classes;
- third-party library overrides dan kebutuhan khusus browser.

Jangan membuat stylesheet per halaman yang menduplikasi utility styling. Hindari inline style untuk styling rutin.

### 3.3 Backend dan Infrastruktur (Tahap Berikutnya)

Rencana awal:
- Google Apps Script sebagai backend/API layer;
- Google Sheets sebagai penyimpanan data;
- Google Drive sebagai penyimpanan foto dan dokumen.

Backend belum menjadi scope implementasi saat ini. Frontend harus dirancang agar dapat menggunakan mock data sekarang dan dihubungkan ke backend melalui service layer di kemudian hari.

### 3.4 Kompatibilitas Deploy ke Google Apps Script

Frontend adalah HTML, CSS, dan JavaScript vanilla. Vite dan Tailwind hanya dipakai saat development/build; hasil build berupa file statis tanpa framework runtime.

Syarat agar hasil build dapat di-deploy ke Google Apps Script HtmlService:

| # | Kendala GAS | Penanganan | Keputusan |
|---|---|---|---|
| 1 | HtmlService hanya menyajikan file HTML; tidak dapat menyajikan file `.js`, `.css`, font, atau gambar terpisah. | `npm run build` menghasilkan **satu file `dist/index.html`** dengan seluruh JS, CSS, dan font di-inline (`vite-plugin-singlefile`). | D-021 |
| 2 | Tag `<meta name="viewport">` di file HTML diabaikan oleh HtmlService. | `doGet()` di backend wajib memanggil `.addMetaTag('viewport', 'width=device-width, initial-scale=1')`. | Syarat tahap backend |
| 3 | Web app berjalan di dalam iframe; perubahan hash tidak tercermin di address bar browser. | Router memakai **location adapter** terpisah. Lokal memakai `window.location.hash`; di GAS dapat disambungkan ke `google.script.history` / `google.script.url` tanpa menulis ulang router. | D-022 |
| 4 | Ukuran file HTML sebaiknya kecil. | Hanya weight font Inter yang dipakai yang di-bundle; foto inventaris asli diambil dari Google Drive, bukan di-bundle. Placeholder memakai SVG. | D-007, PRD §8 |
| 5 | `google.script.run` tidak tersedia di Vite dev server lokal. | Lokal memakai mock adapter; build untuk GAS memakai adapter API. Pemilihan adapter melalui konfigurasi. | OQ-001 |

Pengujian: build single-file dan contoh `Code.gs` minimal (`doGet` + viewport meta) disiapkan di **akhir Fase 1**, lalu dideploy manual oleh pengguna ke Apps Script untuk memastikan layout, navigasi, dan responsive berjalan sebelum halaman bisnis dibuat (D-023).

## 4. Arsitektur dan Prinsip Pengembangan

Gunakan pendekatan **modular application architecture** dengan pemisahan tanggung jawab:

1. **Presentation layer** – halaman, layout, dan komponen UI.
2. **Routing layer** – navigasi, route, query parameter, dan identifier halaman.
3. **Service layer** – kontrak operasi data yang dipanggil oleh UI.
4. **Mock data layer** – implementasi data simulasi untuk pengembangan frontend.
5. **API client layer** – adapter komunikasi backend yang akan diaktifkan saat integrasi.
6. **Backend layer (future)** – validasi, otorisasi, business rules, dan persistence.

Ketentuan:
- UI tidak boleh mengakses mock data atau backend secara langsung.
- Semua operasi data melalui service.
- Komponen UI tidak boleh memuat business rules yang seharusnya menjadi tanggung jawab service/backend.
- Frontend validation membantu pengalaman pengguna, tetapi bukan pengganti validasi backend.
- Jangan menanam credential, secret, atau akses privat di frontend.
- Gunakan identifier stabil, bukan nomor baris spreadsheet sebagai ID.
- Semua perubahan data penting nantinya harus divalidasi dan dicatat di backend.

## 5. Struktur Navigasi Platform

Struktur navigasi platform disiapkan untuk pertumbuhan, tetapi hanya module Logistik yang dikerjakan saat ini.

```text
YAPALA DIGITAL PLATFORM
├── Dashboard
├── Logistik
│   ├── Inventaris
│   ├── Transaksi           [Peminjaman & Penggunaan; dulu "Peminjaman", D-036]
│   ├── Stock Opname
│   ├── Perawatan
│   ├── Katalog
│   └── Laporan
├── Keanggotaan             [future; tampil disabled, badge "Segera"]
├── Pendidikan              [future; tampil disabled, badge "Segera"]
├── Kegiatan                [future; tampil disabled, badge "Segera"]
└── Administrasi            [future; tampil disabled, badge "Segera"]
```

Aturan navigasi:
- `Logistik` adalah **parent menu** dan memiliki enam submenu seperti daftar di atas.
- Parent menu dapat diperluas/diciutkan.
- Saat salah satu submenu aktif, parent `Logistik` tetap ditandai aktif/expanded.
- Setiap submenu memiliki halaman, state, dan route sendiri.
- Dashboard platform merupakan halaman ringkasan, bukan pengganti halaman module.
- Menu module masa depan (Keanggotaan, Pendidikan, Kegiatan, Administrasi) **ditampilkan disabled dengan badge "Segera"**, tidak dapat diklik, dan tidak memiliki route/halaman (keputusan D-002).
- Menu top-level `Laporan` dan `Pengaturan` yang ada di mockup **tidak ditampilkan**. `Laporan` berada sebagai submenu ke-6 di bawah Logistik (keputusan D-002).
- Halaman demo komponen `#/dev/components` hanya tersedia saat `npm run dev`. Halaman ini tidak tampil di sidebar dan tidak ikut di build produksi (keputusan D-027).

## 6. Struktur Repository

Aturan utama (keputusan D-017, D-018, D-020):
- **Seluruh source code aplikasi berada di `src/`**, termasuk `index.html` dan `public/`. Folder `src/` saat ini masih kosong karena belum ada kode yang diimplementasikan.
- **Seluruh dokumentasi tertulis berada di `docs/`**, termasuk PRD, dokumen module, kontrak API, dan prompt. Aturan penulisan dokumentasi ada di `docs/README.md`.
- **Mockup UI berada di `ui/`** di root repository, dikelompokkan per module dan menu.
- Selain itu, root repository hanya berisi file konfigurasi tooling dan `README.md`. `package.json` dan `vite.config.js` wajib di root karena dibaca langsung oleh npm dan Vite.

```text
yapala-digital-platform/
├── README.md                    # gambaran umum project (dokumen ini)
├── package.json                 # dependency & npm scripts
├── vite.config.js               # Vite: root = 'src', build output = dist/ (single-file)
├── playwright.config.js         # Playwright terhadap dev server (D-006)
├── playwright.build.config.js   # Playwright terhadap hasil build (bentuk yang di-upload ke GAS)
├── vite.gas.config.js           # bundle logika backend → dist/gas/Server.js (D-061)
├── .clasp.json                  # (lokal, di-.gitignore) Script ID project Apps Script untuk clasp
├── .gitignore
│
├── docs/                        # SELURUH DOKUMENTASI (lihat docs/README.md)
│   ├── README.md                # aturan dokumentasi
│   ├── PRD.md                   # product requirements & decision log platform
│   ├── deploy-gas.md            # panduan uji deploy ke Google Apps Script
│   ├── modules/
│   │   └── module-logistik/
│   │       ├── module-logistik.md   # requirement, business rules, decision log module
│   │       └── api-contract.md      # kontrak data FE ↔ BE
│   └── prompts/                 # prompt kerja untuk AI coding agent
│
├── ui/                          # REFERENSI MOCKUP per module (D-020)
│   └── module-logistik/
│       ├── inventaris/
│       ├── peminjaman/
│       ├── stock-opname/
│       ├── perawatan/
│       ├── katalog/
│       └── laporan/
│
├── src/                         # SELURUH SOURCE CODE APLIKASI
│   ├── index.html               # entry point Vite
│   ├── gas/                     # BACKEND Google Apps Script (D-061) – tidak di-bundle ke frontend
│   │   ├── Code.js              # doGet() + api() (pintu google.script.run)
│   │   ├── Setup.js             # setupYdp(): buat Spreadsheet, sheet, data contoh
│   │   ├── Insight.js           # AI Insight harian: buatInsightYdp(), trigger 06.00 (Gemini, key di Script Properties)
│   │   ├── appsscript.json      # zona waktu, runtime V8, akses web app
│   │   ├── server/index.js      # pemetaan tabel ↔ sheet; memakai logika bisnis mocks/logistik (satu sumber)
│   │   └── build-gas.mjs        # menyusun dist/gas/ untuk clasp push (tidak dikirim ke GAS)
│   ├── public/                  # (belum dibuat) lihat catatan OQ-003 di bawah
│   ├── styles/
│   │   └── main.css             # import Tailwind, design tokens, animation
│   └── js/
│       ├── app.js               # bootstrap: shell, router, render halaman
│       ├── router.js            # hash router (D-004) di atas location adapter
│       ├── routes.js            # tabel route + breadcrumb; route dev hanya saat development
│       ├── config/
│       │   ├── app.config.js    # pemilihan adapter (mock/api), konstanta
│       │   └── navigation.js    # struktur menu sidebar (D-002)
│       ├── core/
│       │   ├── api-client.js    # pintu tunggal service → adapter
│       │   ├── response.js      # envelope {success, code, message, data, meta, errors}
│       │   ├── location.js      # location adapter hash / memory (D-022)
│       │   ├── query.js         # parse/serialize query di dalam hash
│       │   ├── icons.js         # registry Lucide (tree-shaken)
│       │   ├── dom.js           # escapeHtml, event delegation, focus trap
│       │   ├── csv.js           # buat & unduh CSV (export, D-043)
│       │   ├── event-bus.js
│       │   └── utils.js         # format tanggal/angka/Rupiah Indonesia, helper
│       ├── components/          # komponen UI reusable (button, form, table, modal, chart SVG, …)
│       ├── layouts/             # app shell: sidebar, topbar, breadcrumb, brand
│       ├── services/            # kontrak operasi data
│       │   ├── api.js           # instance api client + pemilihan adapter
│       │   ├── platform/        # lintas module (mis. current_user)
│       │   ├── dev/             # khusus halaman demo (development)
│       │   └── logistik/        # inventaris.*, master-data, katalog, transaksi.*, perawatan.*, stock-opname.*, report.service
│       ├── mocks/               # mock adapter & dataset
│       │   ├── mock-adapter.js
│       │   ├── index.js         # kumpulan handler mock + konteks user simulasi
│       │   ├── platform/
│       │   ├── dev/
│       │   └── logistik/        # *.data (seed), inventaris/transaksi/perawatan/stock-opname/report.mock (simulasi backend, dipakai GAS)
│       └── modules/             # halaman per module/menu
│           ├── shared/          # template halaman bersama
│           ├── system/          # 404
│           ├── dev/             # demo komponen (development saja, D-027)
│           ├── dashboard/       # kartu, chart Statistik Peralatan, perlu perhatian, aktivitas terbaru
│           └── logistik/
│               ├── inventaris/   # list, create (wizard), detail, edit, stock-in & ditemukan-kembali dialog, helper UI
│               ├── transaksi/    # list, create (wizard), detail, pengembalian, edit/batal/cetak surat
│               ├── stock-opname/ # list, form buat/edit (wizard), detail (hitung, review, penyesuaian, finalisasi), cetak berita acara
│               ├── perawatan/    # list, form tambah/edit (wizard), detail, selesaikan, mulai/batal/cetak laporan
│               ├── katalog/
│               └── laporan/      # tab Inventaris/Transaksi/Stock Opname/Perawatan: chart, tabel, CSV, PDF
│
└── tests/                       # test otomatis (D-006)
    ├── unit/                    # Vitest: router, api client, mock, utils, komponen
    └── e2e/                     # Playwright: navigasi, responsive, demo komponen
```

> **OPEN QUESTION (OQ-003) – lokasi aset gambar.** File di `src/public/` disalin apa adanya oleh Vite dan **tidak ikut di-inline** ke `dist/index.html`. Karena itu file tersebut tidak dapat disajikan oleh GAS (D-021). Aset yang di-*import* dari JS/CSS ikut di-inline. Lokasi aset asli (logo, ilustrasi) perlu diputuskan sebelum aset tersedia. Sementara ini placeholder berupa SVG inline di `layouts/brand.js` (D-007).

Aturan struktur kode:
- Setiap module memiliki folder sendiri yang sejajar di `services/`, `mocks/`, dan `modules/` (contoh: `services/logistik/`, `mocks/logistik/`, `modules/logistik/`). Module baru mengikuti pola yang sama.
- Halaman (`modules/`) hanya memanggil `services/`. `mocks/` hanya dipanggil oleh service melalui adapter, tidak pernah oleh halaman atau komponen.
- Komponen yang dipakai lebih dari satu module ditaruh di `components/`. Komponen khusus satu menu ditaruh di folder menu tersebut.
- Hasil build (`dist/`) dan `node_modules/` tidak di-commit.
- Jangan memaksakan satu file untuk setiap komponen jika hal itu membuat proyek lebih rumit. Pertahankan pemisahan berdasarkan tanggung jawab dan module.
- Perubahan struktur folder di atas memerlukan persetujuan dan harus dicatat di Decision Log.

## 7. UI/UX Standards

- Arah visual: **Modern Enterprise dengan sentuhan Outdoor**.
- Warna (keputusan D-049, menggantikan D-001):
  - **Orange** = warna brand dan aksi: logo, tombol primer, menu/submenu aktif (pill orange), tab aktif, pagination aktif, progress step aktif.
  - **Sidebar berlatar putih** dengan logo orange "YAPALA / Digital Platform", mengikuti referensi desain sidebar terbaru.
  - Forest Green tetap tersedia sebagai token pendukung (mis. avatar), bukan lagi warna identitas sidebar.
  - Neutral white/slate untuk permukaan dan teks; hijau/orange/merah/biru semantik untuk badge status sesuai mockup.
- Aset visual (logo YAPALA, foto inventaris, ilustrasi gunung) memakai **placeholder** sampai aset asli tersedia di `src/public/images/` (keputusan D-007).
- Referensi mockup berada di `ui/<module>/<menu>/` (D-020).
- Navbar menampilkan **user simulasi** dari mock service (nama + role). Dropdown hanya berisi info profil; tidak ada login/logout palsu. Role simulasi bukan kontrol keamanan (keputusan D-008).
- Font: Inter.
- Ikon: Lucide Icons, gunakan gaya dan ukuran konsisten.
- Layout desktop: sidebar, topbar, breadcrumb, dan main content.
- Layout tablet/mobile: sidebar menjadi drawer atau navigasi yang sesuai ukuran layar.
- Tabel harus tetap dapat digunakan pada layar kecil melalui responsive strategy yang tepat.
- Form, modal, dropdown, toast, pagination, badge status, dan empty/loading/error state harus konsisten.
- Hindari tampilan generik yang hanya berupa kumpulan card. Prioritaskan hierarki informasi dan alur kerja.
- Jangan menggunakan emoji sebagai pengganti ikon UI.

## 8. Responsive Requirements

Target minimal:
- Mobile: mulai dari lebar 360 px.
- Tablet: sekitar 768 px.
- Desktop: 1024 px ke atas.

Ketentuan:
- Tidak boleh ada horizontal overflow pada keseluruhan halaman.
- Tabel boleh memiliki horizontal scrolling pada container tabel jika kolom memang tidak dapat diringkas.
- Tombol dan kontrol harus nyaman disentuh.
- Sidebar harus dapat dibuka dan ditutup pada mobile.
- Modal dan form harus menyesuaikan viewport.
- Uji halaman pada ukuran mobile, tablet, dan desktop.

Pola responsive yang sudah diputuskan (Decision Log `docs/PRD.md` §16):

| Elemen | < 768 px (mobile) | 768–1023 px (tablet) | ≥ 1024 px (desktop) | Keputusan |
|---|---|---|---|---|
| Sidebar | Drawer overlay via tombol ☰ | Drawer overlay via tombol ☰ | Fixed; tombol ☰ meng-collapse menjadi ikon saja (Logistik → flyout submenu), status diingat per browser | D-010, D-050 |
| Tabel daftar | Kartu per baris (info utama, status, aksi) | Tabel, scroll horizontal di dalam container | Tabel penuh | D-009 |
| Panel filter | Tombol "Filter" (dengan jumlah filter aktif) membuka drawer/bottom sheet | Sama seperti mobile | Panel kiri seperti mockup | D-011 |

Breakpoint mengikuti default Tailwind: `md` = 768 px, `lg` = 1024 px.

## 9. Data dan API Readiness

Selama frontend development:
- Gunakan mock data terpisah dari UI.
- Mock service harus meniru bentuk response API yang direncanakan.
- Simulasikan loading, empty, success, dan error state.
- Gunakan ID string yang stabil untuk seluruh data contoh.
- Operasi create/update/delete boleh disimulasikan melalui mock service dan tidak boleh diklaim sebagai persistence permanen.

Ketika backend tersedia:
- Ganti implementasi mock dengan API adapter.
- Pertahankan kontrak service agar UI tidak perlu ditulis ulang.
- Gunakan query parameters untuk pencarian, filter, sorting, dan pagination sesuai kontrak API.
- Gunakan route/query parameter untuk membawa identifier antarhalaman.
- Tangani HTTP error, validasi server, dan session/authentication melalui satu lapisan terpusat.

**Kontrak data** antara frontend dan backend ditulis per module di `docs/modules/<module>/api-contract.md` (untuk Logistik: `docs/modules/module-logistik/api-contract.md`). Standar umum yang berlaku:
- payload memakai **snake_case** sama dengan nama kolom database (D-012);
- list memakai `page`, `page_size`, `search`, `sort_by`, `sort_order`, `filters` (D-013);
- response `{ success, code?, message, data, meta, errors? }` dengan pagination di `meta` dan error validasi per field di `errors` (D-014);
- tanggal ISO 8601, harga/kuantitas berupa number; format Indonesia hanya di UI (D-015);
- create `{ ...field }`, update `{ id, updated_at, ...field }`, delete = soft delete `{ id, updated_at }` (D-024);
- perubahan status/proses lewat operasi aksi khusus, misalnya `loan.return` (D-025);
- update, delete, dan aksi ditolak dengan `CONFLICT` bila `updated_at` sudah berubah di server (D-026).

Frontend dikerjakan lebih dulu dengan mock service yang mengikuti kontrak ini. Saat backend siap, cukup ganti adapter mock dengan adapter API, tanpa mengubah UI.

## 10. Dokumentasi Per Module

Aturan lengkap penulisan dan pemeliharaan dokumentasi ada di **`docs/README.md`** (D-018). Ringkasannya:

Setiap module memiliki **folder tersendiri** di `docs/modules/` (D-016):

```text
docs/modules/
└── module-<nama>/
    ├── module-<nama>.md   # requirement, business rules, decision log module
    └── api-contract.md    # kontrak data FE ↔ BE module tersebut
```

Dokumen requirement module minimal berisi:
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
11. Backend/API behavior.
12. Error handling.
13. Audit trail dan attachment rules.
14. Acceptance criteria dan test scenarios.

Dokumen module lain dibuat hanya saat module tersebut akan mulai dikerjakan. Jangan mengarang requirement module masa depan.

## 11. Development Workflow

Urutan saat ini:
1. Review README, PRD, `docs/modules/module-logistik/module-logistik.md`, dan `docs/modules/module-logistik/api-contract.md`.
2. Review seluruh referensi UI/mockup Logistik yang diberikan pengguna.
3. Buat project Vite dan konfigurasi Tailwind CSS v4.
4. Bangun design system dan shared components.
5. Bangun main layout dan routing.
6. Implementasikan seluruh halaman frontend Logistik dengan mock service.
7. Pastikan responsive behavior dan interaksi.
8. Lakukan review konsistensi semua halaman.
9. Minta persetujuan pengguna atas frontend.
10. Setelah disetujui, mulai backend Module Logistik berdasarkan dokumen module.
11. Integrasikan frontend ke backend tanpa mengubah UI secara tidak perlu.

## 12. Definition of Done – Frontend Logistik

Frontend dianggap siap untuk review apabila:
- Seluruh submenu Logistik memiliki halaman yang dapat dibuka.
- Seluruh halaman mengikuti design system yang sama.
- Navigasi parent/submenu bekerja.
- Route dan parameter identifier dapat dibaca.
- Data halaman berasal dari mock service.
- Search, filter, pagination, form, modal, dan action yang ditampilkan memiliki perilaku yang berfungsi sesuai scope.
- Ada loading, empty, error, dan success state yang relevan.
- Validasi frontend sesuai dokumen module.
- Responsive pada mobile, tablet, dan desktop.
- Tidak ada tombol atau link yang sekadar dekorasi tanpa perilaku.
- Tidak ada integrasi backend/database yang dibuat sebelum tahap backend dimulai.
- Tidak ada fitur module lain yang dibuat tanpa persetujuan.

## 13. Instruksi Umum untuk AI Coding Agent

Sebelum mengubah kode:
- Baca README.md, docs/PRD.md, dan dokumen module yang relevan.
- Periksa struktur dan kode yang sudah ada sebelum membuat atau mengganti file.
- Gunakan referensi UI yang diberikan pengguna sebagai sumber visual utama.
- Jika referensi UI bertentangan dengan business rules, jangan mengabaikan rules; jelaskan konflik dan minta keputusan.
- Jangan mengubah scope, nama menu, istilah, atau business rules tanpa persetujuan.
- Jangan membuat backend pada tahap frontend.
- Jangan mengimplementasikan module masa depan.
- Jangan menambahkan dependency tanpa alasan dan persetujuan yang jelas.
- Setelah setiap tahap, laporkan file yang dibuat/diubah, fitur yang selesai, dan hal yang masih belum selesai.

## 14. No Assumption Policy – Aturan Wajib AI Coding Agent

AI coding agent **dilarang membuat asumsi sendiri** mengenai kebutuhan, perilaku aplikasi, proses bisnis, data, desain, hak akses, validasi, constraint, integrasi, maupun keputusan teknis yang belum ditetapkan.

Aturan ini berlaku untuk semua pekerjaan, bukan hanya business rules.

Jika informasi tidak tersedia, ambigu, saling bertentangan, atau memiliki lebih dari satu kemungkinan interpretasi:

1. **Jangan menebak dan jangan langsung mengimplementasikan.**
2. Jelaskan bagian yang belum diketahui dan mengapa keputusan tersebut diperlukan.
3. Ajukan pertanyaan yang spesifik dan mudah dijawab.
4. Berikan beberapa pilihan yang masuk akal beserta konsekuensi atau trade-off masing-masing.
5. Berikan satu pilihan rekomendasi, sertakan alasan singkatnya.
6. Tunggu konfirmasi pengguna sebelum menerapkan keputusan yang memengaruhi scope, alur, data, keamanan, atau business rules.
7. Setelah keputusan diberikan, catat keputusan tersebut pada dokumen yang relevan agar konsisten pada pekerjaan berikutnya.

Ketentuan tambahan:
- Jangan menganggap pola umum industri otomatis berlaku untuk YAPALA.
- Jangan menambahkan fitur, field, status, role, approval, notifikasi, denda, integrasi, atau aturan baru tanpa dasar requirement atau persetujuan.
- Jangan mengarang data, nilai default, enum, formula, endpoint, database column, relasi, atau constraint.
- Jangan menyembunyikan ketidakpastian dengan implementasi sementara yang tampak final.
- Jangan mengubah requirement yang sudah disetujui tanpa meminta persetujuan.
- Jika ada keputusan yang tidak memblokir pekerjaan lain, tandai sebagai `OPEN QUESTION` dan lanjutkan hanya bagian yang sudah jelas.
- Jika keputusan yang belum jelas memengaruhi implementasi saat ini, hentikan bagian tersebut dan minta klarifikasi.
- Jika pengguna meminta rekomendasi, berikan pilihan dan rekomendasi secara eksplisit; rekomendasi bukan persetujuan untuk langsung mengimplementasikan.
- Jika pengguna secara eksplisit memberi wewenang untuk menentukan detail tertentu, batasi keputusan pada ruang lingkup wewenang tersebut dan dokumentasikan keputusan yang dibuat.

Format klarifikasi yang dianjurkan:

| Bagian | Isi |
|---|---|
| Hal yang belum jelas | Pertanyaan atau requirement yang ambigu |
| Mengapa perlu diputuskan | Dampak terhadap UI, proses, data, atau backend |
| Pilihan | Opsi A, B, C beserta konsekuensinya |
| Rekomendasi | Opsi yang disarankan dan alasan |
| Status | Menunggu keputusan pengguna / Diputuskan |

**Prinsip utama: lebih baik bertanya sebelum coding daripada membangun fitur berdasarkan asumsi yang salah.**

## 15. Menjalankan Project Secara Lokal

Prasyarat: Node.js dan npm.

| Perintah | Kegunaan |
|---|---|
| `npm install` | Pasang dependency |
| `npm run dev` | Dev server di <http://127.0.0.1:5173> (hash routing, mis. `#/logistik/inventaris`) |
| `npm run build` | Build menjadi satu file `dist/index.html` untuk GAS (D-021) |
| `npm run preview` | Sajikan hasil build di <http://127.0.0.1:4173> |
| `npm test` | Unit test (Vitest) |
| `npx playwright install chromium` | Unduh browser untuk test e2e (sekali saja) |
| `npm run test:e2e` | Test e2e + screenshot responsive 360/768/1280 px terhadap dev server |
| `npm run test:e2e:build` | Test e2e terhadap hasil build single-file |
| `npm run gas:build` | Build frontend + bundle backend → `dist/gas/` (siap untuk Apps Script) |
| `npm run gas:push` | `gas:build` lalu kirim ke project Apps Script dengan clasp (lihat `docs/deploy-gas.md`) |

Halaman demo komponen: <http://127.0.0.1:5173/#/dev/components> (hanya `npm run dev`, D-027).

Screenshot hasil test e2e tersimpan di `test-results/`. Panduan uji deploy ke Google Apps Script ada di `docs/deploy-gas.md`.
