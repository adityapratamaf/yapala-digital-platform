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
- **Hash routing** (contoh: `#/logistik/peralatan/detail?id=EQP-001`) agar kompatibel dengan Vite dev server, static hosting, dan Google Apps Script HtmlService (iframe). Lihat keputusan D-004.

Dependency yang disetujui (Fase 0, lihat Decision Log di `docs/PRD.md` §16):

| Package | Kegunaan |
|---|---|
| `vite` | Dev server dan build tool |
| `tailwindcss`, `@tailwindcss/vite` | Tailwind CSS v4 melalui plugin Vite |
| `@fontsource/inter` | Font Inter di-bundle lokal (tidak memakai CDN) |
| `lucide` | Lucide Icons versi vanilla JS, di-bundle lokal |
| `vitest` (dev) | Unit test service, validasi, dan mock |
| `@playwright/test` (dev) | Test navigasi dan pemeriksaan responsive (360 / 768 / 1280 px) |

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
│   ├── Peralatan
│   ├── Peminjaman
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

## 6. Struktur Repository yang Disarankan

```text
yapala-digital-platform/
├── index.html
├── package.json
├── vite.config.js
├── README.md
├── docs/
│   ├── PRD.md
│   └── modules/
│       └── module-logistik.md
├── prompts/
│   └── prompt-pertama-claude.md
├── public/
│   ├── images/
│   └── favicon/
└── src/
    ├── styles/
    │   └── main.css
    ├── js/
    │   ├── app.js
    │   ├── router.js
    │   ├── config/
    │   │   └── app.config.js
    │   ├── core/
    │   │   ├── api-client.js
    │   │   ├── event-bus.js
    │   │   └── utils.js
    │   ├── components/
    │   ├── layouts/
    │   ├── services/
    │   │   └── logistik/
    │   ├── mocks/
    │   │   └── logistik/
    │   └── modules/
    │       ├── dashboard/
    │       └── logistik/
    │           ├── peralatan/
    │           ├── peminjaman/
    │           ├── stock-opname/
    │           ├── perawatan/
    │           ├── katalog/
    │           └── laporan/
    └── ...
```

Struktur dapat disesuaikan berdasarkan kebutuhan Vite dan implementasi aktual. Jangan memaksakan satu file untuk setiap komponen jika hal itu membuat proyek lebih rumit. Pertahankan pemisahan berdasarkan tanggung jawab dan module.

## 7. UI/UX Standards

- Arah visual: **Modern Enterprise dengan sentuhan Outdoor**.
- Warna (keputusan D-001, mengikuti mockup):
  - **Forest Green** = warna brand/identitas: sidebar, latar brand, ilustrasi.
  - **Orange** = warna aksi: tombol primer, menu/submenu aktif, tab aktif, pagination aktif, progress step aktif.
  - Neutral white/slate untuk permukaan dan teks; hijau/orange/merah/biru semantik untuk badge status sesuai mockup.
- Aset visual (logo YAPALA, foto peralatan, ilustrasi gunung) memakai **placeholder** sampai aset asli tersedia di `public/images/` (keputusan D-007).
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

## 10. Dokumentasi Per Module

Setiap module harus memiliki dokumen tersendiri di `docs/modules/`.

Dokumen module minimal berisi:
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
1. Review README, PRD, dan `module-logistik.md`.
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
