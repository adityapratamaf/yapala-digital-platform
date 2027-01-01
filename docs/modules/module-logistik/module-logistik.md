# MODULE REQUIREMENTS – LOGISTIK
# YAPALA Digital Platform

| Informasi | Keterangan |
|---|---|
| Module | Logistik |
| Versi | 1.0 |
| Status | Baseline requirement |
| Tahap sekarang | Frontend only |
| Backend | Dikerjakan setelah frontend disetujui |
| Parent menu | Logistik |

Dokumen ini menjadi sumber acuan bisnis untuk implementasi Module Logistik. Bahasa UI dan dokumentasi menggunakan Bahasa Indonesia dengan istilah teknis domain yang diperlukan. Nama tabel, kolom, enum teknis, dan identifier database menggunakan bahasa Inggris.

---

# 1. Tujuan dan Ruang Lingkup

Module Logistik digunakan untuk mengelola master inventaris, inventaris aktual, peminjaman, pengembalian, stock opname, perawatan, katalog, dan laporan.

Menu dan submenu:
```text
Logistik
├── Inventaris                     (per varian, D-028)
│   ├── Daftar Inventaris
│   ├── Tambah Inventaris
│   ├── Detail Inventaris
│   ├── Edit Inventaris
│   └── Riwayat Inventaris          (tab di Detail)
├── Transaksi                     (dulu "Peminjaman", D-036)
│   ├── Daftar Transaksi          [Semua | Peminjaman | Penggunaan]
│   ├── Buat Transaksi
│   ├── Detail Transaksi
│   └── Pengembalian
├── Stock Opname
│   ├── Daftar Sesi
│   ├── Buat Sesi
│   ├── Detail / Penghitungan
│   ├── Review Selisih
│   └── Persetujuan dan Penutupan
├── Perawatan
│   ├── Daftar Perawatan
│   ├── Buat Jadwal / Catatan
│   ├── Detail Perawatan
│   └── Riwayat Perawatan
├── Katalog
│   ├── Daftar Katalog
│   └── Detail Katalog
└── Laporan 
    ├── Laporan Inventaris
    ├── Laporan Peminjaman
    ├── Laporan Stock Opname
    └── Laporan Perawatan
```

Nama submenu detail dapat disesuaikan agar mengikuti mockup final, tetapi keenam menu utama dan tanggung jawabnya tidak boleh berubah tanpa persetujuan.

Perubahan yang sudah disetujui: submenu **Peminjaman** diganti nama menjadi **Transaksi**. Menu ini mencakup dua jenis transaksi, **Peminjaman** dan **Penggunaan** (pemakaian internal organisasi), dengan filter jenis di halaman daftar (D-036). Jumlah submenu tetap enam.

# 2. Konsep Domain dan Data

## 2.1 Perbedaan Katalog dan Inventaris

- **Katalog** adalah referensi/master data definisi inventaris. Halaman Katalog bersifat read-only.
- **Inventaris** adalah pengelolaan data inventaris aktual dan unit/stok yang dimiliki organisasi.
- Granularitas (D-028): **Katalog menampilkan per equipment** (mis. Webbing, kode `WEB`, 3 varian). **Inventaris menampilkan per varian** (mis. `WEB-0001` Webbing Orange 1 m). Daftar, Detail, dan Edit Inventaris bekerja pada level varian.
- Tidak boleh ada tombol tambah/edit/hapus di halaman Katalog.
- Perubahan definisi master dilakukan melalui pengelolaan Inventaris atau master-data administration yang disetujui, bukan dari halaman katalog read-only.

## 2.2 Tracking Type

Setiap equipment menggunakan salah satu tracking type:

### Serialized
Setiap unit dicatat secara individual dan memiliki identitas unik, misalnya carabiner.

Ketentuan:
- Setiap unit memiliki inventory/asset code unik.
- Serial number dapat bersifat opsional jika unit tidak memiliki serial number pabrikan.
- Kondisi, lokasi, status ketersediaan, dan riwayat perawatan dapat ditelusuri per unit.
- Peminjaman dan pengembalian harus menunjuk unit yang tepat.
- Satu unit tidak boleh dipinjam pada dua transaksi aktif secara bersamaan.

### Non-Serialized
Stok dikelola berdasarkan equipment variant dan lokasi, misalnya webbing berdasarkan warna atau panjang.

Ketentuan:
- Kuantitas disimpan berdasarkan variant dan location.
- Transaksi mencatat kuantitas, bukan identitas setiap unit.
- Tidak dibuat unit identifier individual untuk setiap barang.
- Stok tidak boleh menjadi negatif.
- Perubahan stok harus memiliki sumber transaksi yang dapat ditelusuri.

## 2.3 Variant dan Brand

- Equipment dapat memiliki satu atau beberapa variant.
- Atribut variant dapat meliputi color, length, size, model, specification, atau atribut relevan lainnya.
- Brand boleh kosong/null untuk inventaris yang tidak memiliki brand.
- **Brand berada di level variant** (D-031): satu equipment (mis. Carabiner) dapat memiliki varian dengan merk berbeda. Kolom `brand_id` berpindah dari `EQUIPMENT` ke `EQUIPMENT_VARIANTS`.
- Unit of measure harus dipilih dari master unit.
- Variant yang sudah digunakan dalam transaksi tidak boleh dihapus secara fisik; gunakan inactive/archived policy.

## 2.4 Price Rules

- `EQUIPMENT.default_unit_price`: harga referensi default pada level equipment.
- `EQUIPMENT_VARIANTS.unit_price`: harga referensi khusus variant, opsional; jika kosong dapat menggunakan default equipment.
- `EQUIPMENT_UNITS.acquisition_price`: harga perolehan aktual unit Serialized.
- Data pengadaan (D-063): **Tahun Pengadaan** dan **Sumber Pendanaan** dicatat per penerimaan stok (Stok Awal / Tambah Stok/Unit), bukan per katalog atau varian. Lihat §3.5.
- Harga referensi tidak boleh dianggap sebagai bukti harga perolehan historis.
- Nilai harga harus >= 0 dan menggunakan tipe numerik/decimal pada backend.

# 3. Menu Inventaris

## 3.1 Tujuan
Mengelola master equipment dan inventaris aktual.

## 3.2 Daftar Inventaris
Satu baris = satu **varian** (D-028). Menampilkan:
- kode varian dan nama equipment;
- kategori;
- brand varian bila tersedia, dan atribut/spesifikasi varian;
- tracking type;
- ringkasan ketersediaan `tersedia / total` (D-035);
- status aktif (Aktif/Nonaktif) (D-035);
- aksi detail/edit dan menu "…" (D-044).

Kartu statistik (D-046), dihitung dari data varian aktif sesuai filter:
- Total = jumlah seluruh unit/stok;
- Tersedia, Peminjaman, dan Perawatan + Karantina, masing-masing dengan persentase terhadap Total;
- badge "+N item" tidak ditampilkan sampai definisi periodenya diputuskan.

Fitur UI:
- search;
- filter kategori, brand, tracking type, status aktif, dan kelompok ketersediaan (varian yang memiliki stok/unit pada kelompok tersebut, D-035);
- filter **Tahun Pengadaan** (satu tahun, pilihan diambil dari data) dan **Sumber Pendanaan** (boleh lebih dari satu): varian yang **pernah menerima stok** dari tahun/sumber tersebut (D-063). Query: `year`, `funding`;
- sorting;
- pagination;
- navigasi ke detail;
- tombol tambah inventaris;
- export CSV sesuai search/filter aktif (D-043), termasuk kolom Tahun Pengadaan dan Sumber Pendanaan (seluruh nilai dari penerimaan stok varian, dipisah koma, D-063); import ditunda (OQ-LOG-005);
- tampilan list/grid, aksi massal Nonaktifkan/Aktifkan/Export terpilih (D-044).

Frontend validation:
- pencarian tidak boleh merusak state halaman;
- filter dapat digabungkan;
- pagination kembali ke halaman pertama ketika filter utama berubah;
- empty state ditampilkan bila hasil tidak ditemukan.

Backend rules:
- daftar hanya menampilkan data yang dapat diakses pengguna;
- query harus mendukung pagination/filter;
- data inactive tidak boleh dianggap tersedia untuk transaksi baru.

## 3.3 Tambah/Edit Inventaris

Alur Tambah (D-029), wizard 3 langkah:
1. **Informasi Inventaris**: data equipment (kategori, nama, kode katalog, deskripsi, tipe tracking, satuan, harga default). Untuk menambah varian ke equipment yang sudah ada, pilih Kode Katalog yang sudah ada.
2. **Varian & Stok**: satu atau lebih varian. Setiap varian berisi atribut, merk, harga varian, dan stok awal:
   - Non-Serialized: kuantitas per lokasi;
   - Serialized: daftar unit (serial number opsional, lokasi, tanggal dan harga perolehan).
   - **Tahun Pengadaan** (default tahun berjalan) dan **Sumber Pendanaan** per varian – wajib bila varian memiliki stok/unit awal (D-063).
3. **Konfirmasi**: cek kembali, lalu simpan.

Penomoran (D-062, menggantikan aturan kode katalog manual di D-030):
- Setiap **kategori memiliki kode 3 huruf**: Climbing `CLB`, Safety `SFT`, Camping `CMP`, Pencahayaan `LGT`, Pendakian `HKG`, Masak `CKG`.
- **Kode Katalog dibuat sistem** dari kode kategori: `<KODE KATEGORI>-<3 digit urut per kategori>`, mis. `CLB-001` (Webbing), `CLB-002` (Carabiner). Di form Tambah, kode tampil otomatis (read-only) sesuai kategori yang dipilih; nomor final ditetapkan backend saat disimpan. Kode katalog yang dikirim client diabaikan.
- Kode Varian dibuat sistem dengan pola `<KODE KATALOG>-<4 digit>`, mis. `CLB-001-0001`.
- Kode unit Serialized (`inventory_code`) dibuat sistem dengan pola `<KODE VARIAN>-<2 digit>`, mis. `CLB-002-0001-01`.
- Kode katalog, varian, dan unit **terkunci setelah dibuat**.

Edit (per varian):
- Atribut varian dapat diubah.
- **Kategori terkunci setelah dibuat** (D-062) karena kode katalog diturunkan dari kode kategori. Bila salah kategori: buat inventaris baru dan nonaktifkan yang lama.
- Field level equipment lain (nama, deskripsi, satuan, harga default) dapat diubah, dengan peringatan bahwa perubahan berlaku untuk seluruh varian equipment tersebut (D-040).
- Tipe tracking **selalu terkunci** setelah dibuat, karena stok awal langsung tercatat saat Tambah (D-038).
- Stok **tidak dapat diedit**; tab Stok & Lokasi bersifat read-only (D-032).
- Tidak ada tombol Hapus. Yang tersedia adalah **Nonaktifkan / Aktifkan Kembali** (D-037).

Field konseptual:
- name (wajib);
- category_id (wajib);
- brand_id (opsional; di level varian, D-031);
- unit_id (wajib);
- tracking_type (wajib: SERIALIZED atau NON_SERIALIZED);
- description (opsional);
- default_unit_price (opsional, >= 0);
- variants;
- status aktif/nonaktif.

Variant dapat memiliki:
- variant_name atau label;
- color;
- length;
- size;
- model;
- specification;
- unit_price (opsional, >= 0);
- status.

Validation:
- nama wajib dan tidak boleh hanya whitespace;
- category dan unit harus valid serta aktif;
- brand boleh null;
- tracking_type harus salah satu nilai yang diizinkan;
- nilai harga tidak boleh negatif;
- variant harus sesuai struktur equipment;
- cegah duplikasi master berdasarkan aturan uniqueness yang ditetapkan backend (misalnya nama/kategori/atribut variant), jangan mengandalkan pemeriksaan frontend saja.

Constraint:
- equipment yang sudah direferensikan transaksi tidak boleh dihapus secara hard delete;
- gunakan status inactive untuk menghentikan penggunaan baru;
- perubahan tracking_type setelah ada stok/transaksi tidak diperbolehkan tanpa proses migrasi yang disetujui;
- variant yang memiliki histori tidak boleh dihapus secara fisik.

## 3.4 Detail Inventaris
Menampilkan informasi master, variant, stok/ketersediaan, lokasi, unit Serialized bila relevan, dan riwayat transaksi/perawatan.

Ketentuan Fase 2:
- Ringkasan stok per kelompok ketersediaan (D-034).
- Stok Non-Serialized ditampilkan per lokasi (D-033).
- Aksi **Tambah Stok/Unit** (D-032) mencatat transaksi penerimaan dengan tanggal, **Tahun Pengadaan**, **Sumber Pendanaan** (D-063), dan **keterangan teks wajib** (D-047).
- Tabel unit Serialized menampilkan kolom Tahun Pengadaan dan Sumber Pendanaan; Riwayat Stok menampilkan "Pengadaan: 2025 · Sekolah" (D-063).
- Tab riwayat (D-041):
  - **Riwayat Perubahan** (data master) dan **riwayat stok** (Stok Awal, Tambah Stok) sudah berfungsi.
  - Tab Transaksi, Stock Opname, dan Perawatan menampilkan empty state sampai menu terkait selesai. Perpindahan status akibat transaksi (D-056) diimplementasikan di Fase 4.
- Tombol **Ubah Lokasi** tidak tersedia; alur mutasi lokasi masih OPEN QUESTION (OQ-LOG-003).
- Foto dan lampiran hanya **di-preview di UI** dan belum dikirim lewat service (D-045, OQ-002).
- Tombol **Duplikasi** membuka form Tambah berisi data equipment dan atribut varian yang sama. Kode, stok, unit, dan riwayat tidak ikut disalin (D-044).

Parameter:
- detail page menerima identifier stabil varian, misalnya `?id=VAR-0001`;
- identifier harus divalidasi;
- jika tidak ditemukan, tampilkan not-found state, bukan detail dummy yang salah.

## 3.5 Inventaris Aktual

Kelompok ketersediaan stok/unit (D-034):

| Label UI | Nilai teknis (usulan) | Arti |
|---|---|---|
| Tersedia | `AVAILABLE` | Siap dipakai/dipinjam |
| Penggunaan | `IN_USE` | Dipakai internal organisasi melalui transaksi jenis Penggunaan (D-036) |
| Peminjaman | `BORROWED` | Keluar melalui transaksi jenis Peminjaman (label diganti dari "Dipinjam", D-055) |
| Perawatan | `MAINTENANCE` | Sedang dalam perawatan |
| Karantina | `QUARANTINE` | Tidak layak pakai (disposition `UNFIT_QUARANTINE`) |

- Hanya stok/unit **Tersedia** yang dapat dipakai untuk transaksi baru.
- Perpindahan kelompok mengikuti transaksi (D-056): keluar lewat Peminjaman → Peminjaman, lewat Penggunaan → Penggunaan; setelah pengembalian → Tersedia; rusak saat kembali → Perawatan/Karantina; hilang → keluar dari stok lewat pencatatan resmi.
- "Nonaktif" bukan kelompok stok, melainkan status master varian.
- Kondisi unit (*condition*) belum ditampilkan; daftar nilainya diputuskan di Fase 5 (OQ-LOG-002).

Perubahan stok (D-032):
- stok/unit awal tercatat sebagai transaksi **Stok Awal** saat Tambah Inventaris;
- penambahan berikutnya melalui aksi **Tambah Stok/Unit** di Detail;
- selain itu, stok hanya berubah lewat Transaksi, Perawatan, atau adjustment Stock Opname.

Data pengadaan (D-063):
- Setiap penerimaan (Stok Awal dan Tambah Stok/Unit) mencatat **Tahun Pengadaan** dan **Sumber Pendanaan**; keduanya **wajib** bila ada stok/unit yang diterima. Tahun: 4 digit, tidak melebihi tahun berjalan, default tahun berjalan.
- Serialized: disimpan pada **setiap unit** (`EQUIPMENT_UNITS.procurement_year`, `funding_source_id`) dan pada transaksi penerimaan.
- Non-Serialized: disimpan pada **transaksi penerimaan** (`STOCK_TRANSACTIONS.procurement_year`, `funding_source_id`); saldo stok per lokasi tidak dipecah per sumber dana.
- Sumber Pendanaan adalah **master data** (`FUNDING_SOURCES`): Anggota, Sekolah, Alumni, Iuran Bersama, Sumbangan. Hanya sumber aktif yang dapat dipilih. Pengelolaan (tambah/ubah) master belum dibuat; saat ini lewat data/sheet.

### Serialized unit
Data konseptual:
- inventory_code;
- serial_number (nullable);
- equipment_id;
- variant_id (nullable jika model mengizinkan);
- location_id;
- acquisition_date;
- acquisition_price;
- procurement_year, funding_source_id (D-063);
- condition;
- availability/status.

Constraint:
- inventory_code unik;
- satu unit hanya memiliki satu status/lokasi aktual pada satu waktu;
- unit yang sedang dipinjam, maintenance, atau quarantine tidak boleh dipinjam lagi;
- status perubahan dilakukan melalui transaksi yang sah dan tercatat.

### Non-Serialized stock
Kuantitas dikelola per variant dan location.

Constraint:
- kombinasi variant + location harus unik pada saldo aktif;
- quantity tidak boleh negatif;
- perubahan quantity harus tercatat pada stock transaction/ledger;
- saldo tidak boleh diedit bebas tanpa alasan dan proses yang berwenang.

# 4. Menu Transaksi (Peminjaman & Penggunaan)

> Submenu ini dulu bernama "Peminjaman" (D-036). Aturan pada bagian 4 berlaku untuk **kedua jenis transaksi**:
> - **Peminjaman**: barang keluar untuk dipinjam; stok masuk kelompok "Peminjaman".
> - **Penggunaan**: barang dipakai internal organisasi; stok masuk kelompok "Penggunaan".
>
> Jenis transaksi dipilih eksplisit di form. Aturannya sama dengan Peminjaman: multi-item, unit Serialized dipilih per unit, tanggal rencana kembali wajib, tanpa partial return, dan exception kehilangan/kerusakan dicatat resmi. Field, status, dan tampilan detailnya diputuskan di Fase 4 (OQ-LOG-004 → dijawab, lihat §4.0 dan D-064 s.d. D-075).

## 4.1 Tujuan
Mencatat pengeluaran inventaris untuk dipinjam atau dipakai internal, serta pengembalian transaksi.

### 4.0 Keputusan Fase 4 (2026-12-31, D-064 s.d. D-076) – ringkasan

Bagian 4.2–4.4 di bawah adalah baseline konseptual. Bila berbeda, **keputusan berikut yang berlaku**:

- **Jenis**: satu form dengan pilihan *Peminjaman* / *Penggunaan* (D-067). Nomor dibuat sistem: `LN-YYYY-NNN` (Peminjaman) dan `US-YYYY-NNN` (Penggunaan), urut per jenis per tahun (D-070).
- **Wizard 3 langkah** mengikuti mockup: (1) Data Transaksi, (2) Pilih Inventaris, (3) Konfirmasi.
- **Peminjam**: nama teks bebas + Tipe Peminjam (Anggota / Kelompok / Organisasi) (D-065). **Kegiatan / Keperluan**: teks bebas; Lokasi Kegiatan opsional (D-066). **Penanggung Jawab** (nama + no. kontak) opsional (D-075).
- **Item**: hanya varian **aktif** dengan stok **Tersedia**. Serialized → **centang unit** yang keluar (D-068). Non-Serialized → **pilih lokasi asal** + jumlah ≤ stok Tersedia di lokasi itu (D-069).
- **Tanpa approval** (D-071): simpan = stok langsung pindah ke kelompok Peminjaman/Penggunaan (D-056). Status: **Berjalan** (label "Dipinjam"/"Digunakan") → **Selesai**, atau **Dibatalkan**. **Terlambat** = berjalan dan hari ini > jatuh tempo (status turunan).
- **Batal**: selama belum dikembalikan, dengan alasan wajib → stok kembali Tersedia ke lokasi asal. **Edit** hanya data info (catatan, jatuh tempo, kegiatan, penanggung jawab), tidak mengubah item.
- **Tanggal**: Tanggal Transaksi & Jatuh Tempo berupa tanggal (tanpa jam); jatuh tempo ≥ tanggal transaksi; tanpa batas durasi & tanpa denda; waktu pencatatan disimpan otomatis (D-073).
- **Pengembalian** (D-064, D-072): **tanpa parsial**, satu sesi untuk seluruh item. Per item kondisi **Baik** → Tersedia (lokasi asal, D-074), **Rusak** → pilih **Perawatan** atau **Karantina**, **Hilang** → keluar dari stok (unit ditandai hilang / saldo berkurang). Non-Serialized boleh dipecah per kondisi, total wajib = jumlah keluar. Rusak/Hilang wajib keterangan; tanpa pengesahan pihak lain. Timeline Detail: Dibuat → Selesai (tahap "Sebagian Kembali" di mockup **dihapus**).
- **Daftar**: tab Semua / Berjalan / Terlambat / Selesai / Dibatalkan yang **sinkron** dengan filter Status (D-077), filter jenis, tipe peminjam, rentang tanggal, pencarian nomor/peminjam/kegiatan, 4 kartu statistik (Total, Berjalan, Selesai, Terlambat + persentase) **tanpa badge "+N bulan ini"** (D-075), Export CSV.
- **Detail**: info, daftar item (kode unit/lokasi, status pengembalian per item), ringkasan, Penanggung Jawab, Riwayat (dibuat / diubah / dibatalkan / dikembalikan), aksi **Kembalikan**, **Edit**, **Batalkan**, **Cetak Surat** (template A4 sederhana, print browser, D-075). **Lampiran ditunda** (OQ-002).
- **Inventaris terhubung**: tab Riwayat Transaksi di Detail Inventaris & Detail Katalog terisi; ringkasan stok mengikuti D-056.
- **Status implementasi (2026-12-31)**: halaman Daftar, Tambah (wizard), Detail, Pengembalian, dialog Edit/Batal, dan Cetak Surat dibuat; logika di `mocks/logistik/transaksi.mock.js` (dipakai mock & backend GAS); sheet `TRANSACTIONS`, `TRANSACTION_LINES`, `TRANSACTION_HISTORY`. Data contoh berisi **6 transaksi** (`mocks/logistik/transaksi.data.js`, dibuat lewat logika yang sama): 2 selesai (1 dengan barang rusak → Perawatan), 1 dibatalkan, 1 terlambat, 2 berjalan (termasuk Penggunaan); tanpa barang hilang sehingga total stok contoh tetap. Tampilan grid (toggle list/grid di mockup) belum dibuat. Mockup Pengembalian belum ada – halaman dibuat mengikuti design system.

## 4.2 Daftar Peminjaman
Menampilkan:
- loan number;
- peminjam;
- tanggal pinjam;
- rencana tanggal kembali;
- jumlah item;
- status;
- aksi detail dan pengembalian.

Filter:
- status;
- rentang tanggal;
- peminjam;
- pencarian loan number.

Status konseptual:
- DRAFT;
- PENDING/REQUESTED (jika alur persetujuan digunakan);
- APPROVED;
- BORROWED;
- RETURNED;
- CANCELLED;
- OVERDUE (dapat menjadi derived state berdasarkan tanggal jatuh tempo dan status aktif).

Status final dan kebutuhan approval perlu dikonfirmasi pada desain proses sebelum backend. Jangan mengarang approval workflow bila tidak ada di mockup/keputusan pengguna.

## 4.3 Buat Peminjaman
Satu transaksi dapat memiliki beberapa item equipment.

Data konseptual:
- borrower;
- loan_date;
- expected_return_date;
- notes;
- loan items;
- quantity untuk Non-Serialized;
- pilihan unit individual untuk Serialized.

Validation:
- peminjam wajib dipilih;
- minimal satu item;
- tanggal rencana kembali tidak boleh lebih awal dari tanggal pinjam;
- quantity harus bilangan positif;
- quantity yang diminta tidak boleh melebihi stok tersedia;
- unit Serialized harus tersedia dan tidak sedang dipinjam/maintenance/quarantine;
- equipment/variant harus aktif;
- item yang sama tidak boleh terduplikasi secara tidak sengaja; jika digabung, quantity harus dijumlahkan dan divalidasi.

Backend constraints:
- ketersediaan harus dicek ulang saat commit untuk mencegah race condition;
- stok tidak boleh menjadi negatif;
- satu Serialized unit tidak boleh memiliki lebih dari satu loan aktif;
- seluruh item dalam satu transaksi harus berhasil diproses secara konsisten atau transaksi dibatalkan (atomic business operation sejauh kemampuan backend memungkinkan).

## 4.4 Pengembalian – Tidak Ada Pengembalian Parsial

Aturan yang telah diputuskan:
- tidak ada partial return;
- satu loan memiliki maksimal satu transaksi pengembalian normal;
- status tetap BORROWED sampai proses pengembalian seluruh transaksi diselesaikan;
- semua item dalam loan diproses dalam satu sesi pengembalian;
- kuantitas yang dikembalikan harus sesuai kuantitas yang dipinjam, kecuali ada exception resmi untuk kehilangan/kerusakan.

Validation:
- loan harus dalam status BORROWED/eligible untuk dikembalikan;
- tidak boleh membuat return kedua untuk loan yang sudah selesai dikembalikan;
- setiap loan detail hanya direkonsiliasi satu kali;
- Serialized unit harus cocok dengan unit yang dipinjam;
- Non-Serialized quantity harus direkonsiliasi penuh;
- condition_on_return wajib dipilih sesuai kebijakan kondisi;
- catatan dan bukti dapat diwajibkan jika ditemukan kehilangan/kerusakan.

Exception flow:
- item hilang atau rusak tidak boleh diam-diam dianggap sebagai pengembalian normal;
- catat discrepancy, kondisi, alasan, penanggung jawab/reviewer, dan tindak lanjut;
- exception harus diselesaikan atau disetujui sesuai policy sebelum loan dinyatakan selesai;
- kehilangan dapat memicu penyesuaian stok dan audit trail;
- item rusak dapat dialihkan ke maintenance/quarantine.

Database constraints yang direncanakan:
- `LOAN_RETURNS.loan_id` UNIQUE;
- `LOAN_RETURN_DETAILS.loan_detail_id` UNIQUE;
- validasi kuantitas lintas record ditegakkan di backend/service karena tidak semua aturan dapat dijamin dengan UNIQUE/FK sederhana.

# 5. Menu Stock Opname

## 5.1 Tujuan
Membandingkan stok sistem dengan hasil penghitungan fisik dan menghasilkan penyesuaian yang disetujui.

### 5.0 Keputusan Fase 6 (2026-12-31, D-098 s.d. D-113) – ringkasan

Bagian 5.2–5.3 di bawah adalah baseline konseptual. Bila berbeda, **keputusan berikut yang berlaku**:

- **Status** (D-098): **Draf → Penghitungan → Review → Selesai**, atau **Batal** sebelum selesai (mengikuti mockup). Tanpa approval terpisah: **Finalisasi** = menyetujui hasil dan mengunci opname.
- **Syarat Mulai Hitung** (D-099): semua barang di daftar opname harus sudah terkumpul – tidak ada yang sedang dipinjam/digunakan dan tidak dipegang perawatan Berjalan. Bila belum, Mulai ditolak dan sistem menunjukkan transaksi/perawatan penghalangnya. Draf boleh dibuat kapan saja.
- **Barang terkunci** (D-100): selama Penghitungan/Review, semua barang di opname tidak bisa dipinjam/digunakan/dirawat sampai Finalisasi atau Batal (termasuk yang hasilnya sudah cocok).
- **Simpan Sementara & selisih** (D-101): hasil hitung bisa disimpan sementara. Barang selisih yang masih dicari/dibawa orang → opname tetap terbuka dengan catatan; ketemu → hasil hitung diubah sehingga cocok; tidak ketemu → Penyesuaian Stok. Finalisasi hanya bila semua selisih kurang sudah diputuskan.
- **Penyesuaian Stok** (D-102): tombol di Detail Stock Opname per barang yang selisih kurang, keterangan wajib. Non-Serialized → stok berkurang sejumlah selisih; Serialized → unit yang tidak ditemukan ditandai **Hilang**. Tercatat di Riwayat Stok.
- **Fisik lebih dari sistem** (D-103): hanya dicatat; stok tidak diubah dari opname. Kelebihan ditambahkan manual lewat Tambah Stok/Inventaris.
- **Ditemukan Kembali** (D-104): tombol di Detail Inventaris untuk mengembalikan unit/jumlah Hilang ke Tersedia + keterangan, tercatat di Riwayat Stok.
- **Penyelenggara** (D-105): teks bebas, wajib.
- **Fitur** (D-106): nomor **SO-YYYY-NNN**; tab = filter Status + 4 kartu (Total, Selesai, Berjalan, Draf); Export CSV; Cetak Berita Acara (A4); Edit & Batal; tab Riwayat Stock Opname di Detail Inventaris & Katalog; Lampiran ditunda (OQ-002); ±4 data contoh.
- **Beberapa lokasi** (D-107): satu opname boleh mencakup beberapa/semua lokasi; dihitung per barang per lokasi. "Semua Peralatan di Lokasi" = semua barang di lokasi terpilih.
- **Cara hitung** (D-108): Non-Serialized satu angka total per barang per lokasi (Tersedia + Perawatan + Karantina); Penyesuaian mengurangi Tersedia dulu, lalu Karantina, lalu Perawatan. Serialized per unit.
- **Penghitungan vs Review** (D-109): Penghitungan = isi hasil (Simpan Sementara); "Selesai Hitung" → Review bila semua barang terisi. Review = selisih terlihat, hasil masih bisa diubah, Penyesuaian Stok aktif, lalu Finalisasi.
- **Tab daftar** (D-110): Semua · Draf · Penghitungan · Review · Selesai · Batal (sinkron filter Status). Kartu "Berjalan" = Penghitungan + Review.
- **Batal** (D-111): hanya bila belum ada Penyesuaian Stok.
- **Penyesuaian tetap** (D-112): tidak bisa dibatalkan; barang yang ketemu belakangan lewat Ditemukan Kembali.
- **Ditemukan Kembali** (D-113): berlaku untuk semua barang Hilang (dari Penyesuaian Opname maupun Pengembalian transaksi). Non-Serialized maksimal sisa hilang di lokasi tsb.
- Kontrak API: `api-contract.md` §5.5.

## 5.2 Alur
1. Membuat sesi.
2. Memilih lokasi dan ruang lingkup equipment.
3. Membuat snapshot saldo sistem.
4. Melakukan penghitungan fisik.
5. Mengisi hasil hitung dan catatan kondisi.
6. Meninjau selisih.
7. Persetujuan.
8. Menerapkan stock adjustment.
9. Menutup sesi.

## 5.3 Validation dan Constraints
- sesi harus memiliki nomor unik;
- lokasi dan ruang lingkup wajib ditentukan;
- snapshot sistem disimpan dan tidak berubah setelah sesi dimulai;
- penghitungan Serialized dilakukan per unit/inventory code;
- penghitungan Non-Serialized dilakukan berdasarkan variant dan quantity;
- physical quantity tidak boleh negatif;
- selisih dihitung dari physical quantity dikurangi system snapshot;
- adjustment tidak boleh diterapkan sebelum review/approval;
- sesi yang sudah closed tidak dapat diedit;
- adjustment harus menghasilkan stock transaction/ledger record;
- sesi yang sama tidak boleh menerapkan adjustment lebih dari satu kali;
- selisih wajib memiliki catatan bila diwajibkan oleh policy.

Status konseptual:
- DRAFT;
- IN_PROGRESS;
- REVIEW;
- PENDING_APPROVAL;
- APPROVED;
- REJECTED;
- ADJUSTED;
- CLOSED.

Transisi status harus dikontrol backend. Frontend hanya menampilkan aksi yang sesuai status dan hak akses.

# 6. Menu Perawatan

## 6.1 Tujuan
Mencatat inspeksi, perawatan, perbaikan, dan keputusan kelayakan inventaris.

### 6.0 Keputusan Fase 5 (2026-12-31, D-080 s.d. D-097) – ringkasan

Bagian 6.2–6.4 di bawah adalah baseline konseptual. Bila berbeda, **keputusan berikut yang berlaku**:

- **Barang yang bisa dirawat** (D-080): stok/unit **Tersedia, Perawatan, atau Karantina**; yang sedang keluar (Peminjaman/Penggunaan) tidak bisa. Saat perawatan **Berjalan**, stok/unit Tersedia yang dipilih pindah ke kelompok **Perawatan** (tidak bisa dipinjam); yang sudah di Perawatan/Karantina tetap di kelompoknya sampai selesai.
- **Status** (D-081): **Terjadwal → Berjalan → Selesai**, atau **Batal** sebelum selesai. "Pemeriksaan" bukan status terpisah. **Perlu Tindakan** = indikator turunan (lihat D-081).
- **Hasil pemeriksaan** (D-082) diisi saat **menyelesaikan** (halaman "Selesaikan Perawatan", pola seperti Pengembalian). Wizard Tambah = rencana (info + barang + rencana tindakan).
- **Hasil per barang** (D-083): **Layak Digunakan** → Tersedia; **Perlu Perbaikan** → tetap Perawatan; **Tidak Layak** → Karantina; **Dihapuskan** (rusak permanen) → keluar dari stok, tercatat di Riwayat Stok, wajib keterangan.
- **Kondisi barang** (D-084, menjawab OQ-LOG-002): tidak ada daftar kondisi terpisah. "Kondisi Terakhir" = hasil perawatan terakhir barang (atau "Belum diperiksa").
- **Non-Serialized** (D-085): pilih varian + lokasi + jumlah; saat selesai jumlah dipecah per hasil (total wajib sama). Serialized: per unit.
- **Pelaksana & Penanggung Jawab** (D-086): teks bebas (wajib), Kontak opsional.
- **Daftar tetap** (D-087): Jenis (Pemeriksaan Rutin, Pembersihan, Perbaikan, Penggantian Komponen, Perawatan Berkala); Tindakan per barang (Tidak Ada Tindakan, Pembersihan, Perbaikan, Penggantian Komponen, Pelumasan + keterangan); Prioritas (Rendah, Normal, Tinggi). Nomor **PR-YYYY-NNN**.
- **Jadwal** (D-088): Target Selesai & Rekomendasi Perawatan Berikutnya (opsional, tanggal) disimpan & ditampilkan; tombol "Jadwalkan perawatan berikutnya"; **tanpa notifikasi** bel/email.
- **Pilih barang** (D-089): "Pilih Peralatan Tertentu" dan pintasan **"Berdasarkan Kategori"** (hasilnya tetap bisa diubah).
- **Fitur** (D-090): Export CSV, Cetak Laporan (A4, print browser), **biaya perawatan** (opsional, Rp, per perawatan), pintasan **"Buat Perawatan"** dari Detail Inventaris & Detail Transaksi (barang kembali rusak). Edit/Batal seperti Transaksi. **Lampiran ditunda** (OQ-002).
- **Tindak lanjut "Perlu Perbaikan"** (D-091): dianggap sudah ditindaklanjuti bila barang tsb. masuk perawatan baru (dibuat setelahnya) yang tidak Batal.
- **Status awal saat Tambah** (D-092): Terjadwal atau Berjalan. Berjalan → stok langsung pindah. Terjadwal → tombol **Mulai** di detail.
- **Daftar** (D-093): tab = checkbox filter Status (Semua · Terjadwal · Berjalan · Selesai · Perlu Tindakan · Batal), pola D-077; 4 kartu: Total, Selesai, Terjadwal, Perlu Tindakan (tanpa "+N bulan ini").
- **Dihapuskan** (D-094): Riwayat Stok type "Dihapuskan" (jumlah negatif); unit Serialized tetap tampil di daftar unit berlabel "Dihapuskan", tidak dihitung di stok (seperti Hilang).
- **Biaya** (D-095): satu angka total per perawatan, opsional, Rp ≥ 0; dapat diisi saat Tambah, Edit, atau Selesaikan.
- **Data contoh** (D-096): ±5 perawatan berbagai status, memakai varian yang tidak mengganggu tes.
- Kontrak API: `api-contract.md` §5.4; detail kontrak yang disetujui: D-097.

## 6.2 Data konseptual
- maintenance_number;
- maintenance_type;
- priority;
- scheduled_date;
- started_at;
- completed_at;
- location;
- responsible_user;
- description;
- equipment/variant/unit yang diperiksa;
- condition_before;
- inspection_result;
- action_taken;
- condition_after;
- disposition;
- notes;
- attachments.

## 6.3 Disposition
Nilai bisnis:
- FIT_FOR_USE (Layak Digunakan);
- NEEDS_REPAIR (Perlu Perbaikan);
- UNFIT_QUARANTINE (Tidak Layak / Karantina).

## 6.4 Rules dan Constraints
- Serialized maintenance menunjuk unit individual.
- Non-Serialized maintenance menunjuk variant dan quantity bila relevan.
- equipment yang sedang maintenance/quarantine tidak tersedia untuk peminjaman.
- status kembali tersedia hanya setelah pemeriksaan/penyelesaian yang berwenang.
- condition_before dicatat sebelum tindakan.
- condition_after dan disposition dicatat saat inspeksi/penyelesaian sesuai alur.
- completed maintenance tidak boleh diubah tanpa mekanisme koreksi/audit.
- attachment disimpan di Drive pada tahap backend; metadata disimpan di database.
- riwayat perawatan tidak boleh dihapus jika sudah menjadi histori aset.

Status konseptual:
- SCHEDULED;
- IN_PROGRESS;
- COMPLETED;
- CANCELLED.

# 7. Menu Katalog

## 7.1 Tujuan
Menyediakan referensi read-only mengenai definisi equipment, kategori, brand, unit, dan variant.

## 7.2 UI Behavior
- daftar katalog;
- pencarian dan filter;
- detail katalog;
- tampilan spesifikasi dan variant;
- tautan menuju detail inventaris terkait jika relevan.

## 7.3 Constraint
- read-only;
- tidak ada tombol create, edit, atau delete;
- tidak ada perubahan stok dari katalog;
- katalog menampilkan master data, bukan menggantikan inventory record;
- data inactive dapat ditampilkan dengan penanda yang jelas jika diperlukan.
- Katalog menampilkan **seluruh riwayat inventaris** setiap equipment (transaksi peminjaman/penggunaan, stok, stock opname, perawatan, perubahan), digabung dari semua varian (D-059).
- Rincian tampilan dan perilaku Fase 3: lihat D-059 di §16.

# 8. Menu Laporan

### 8.0 Keputusan Fase 7 (2027-01-01, D-115 s.d. D-125) – ringkasan

Belum ada mockup Laporan/Dashboard; tampilan mengikuti pola halaman yang sudah ada dan contoh chart dari pengguna. Bila berbeda dengan baseline di bawah, **keputusan berikut yang berlaku**:

- **Cakupan** (D-115): Dashboard + Laporan; keduanya memakai data yang sama (service laporan).
- **Dashboard** (D-116, **ditunda** – D-131: halaman kembali placeholder "sedang dikembangkan"): 4 kartu (Total Stok, Tersedia, Sedang Keluar, Perawatan + Karantina); chart "Statistik Peralatan" (tren total stok, contoh pengguna); donut status stok; daftar Perlu Perhatian (transaksi terlambat, perawatan perlu tindakan, opname berjalan); Aktivitas Terbaru (10 terakhir).
- **Laporan** (D-117): satu halaman, tab Inventaris · Transaksi · Stock Opname · Perawatan. Tiap tab: filter, kartu ringkasan, 2–3 chart, tabel data, Download CSV & PDF.
- **Chart per tab** (D-118): Inventaris – tren total stok (garis), stok per status (donut), stok per kategori (batang). Transaksi – jumlah per bulan Peminjaman vs Penggunaan (batang), status (donut), 5 barang paling sering keluar (batang). Stock Opname – hasil per opname sesuai/kurang/lebih (batang), status (donut). Perawatan – jumlah per bulan (batang), hasil (donut), biaya per bulan (garis).
- **Periode** (D-119): 6 Bulan Terakhir (default), 12 Bulan Terakhir, Tahun Ini, Tahun Lalu, Pilih Tanggal; chart tren per bulan.
- **Filter** (D-120): Periode + Lokasi + Kategori di semua tab; berlaku untuk kartu, chart, tabel, CSV, dan PDF.
- **PDF** (D-121): print browser A4 ("Simpan sebagai PDF"), tanpa library; isi lengkap: kop, judul, filter, ringkasan, chart, tabel data; tanpa tanda tangan.
- **CSV** (D-122): data tabel tab tsb. sesuai filter; format sama dengan export lain (";" + BOM).
- **Chart** (D-123): dibuat sendiri (SVG, tanpa library); garis, batang, donut.
- **Interaksi chart** (D-124): hover/tap menampilkan angka & bulan; tanpa animasi berlebihan.
- Kontrak API: `api-contract.md` §5.6; detail kontrak yang disetujui: D-125.
- **AI Insight** (D-126 s.d. D-129): kartu kiri atas tiap tab Laporan; ringkasan harian Gemini (6 bulan terakhir, semua lokasi) dibuat job GAS ±06.00; data tanpa nama orang; gagal/kuota habis → nonaktif; lokal selalu nonaktif.

Laporan yang disediakan:
- laporan inventaris;
- laporan peminjaman/pengembalian;
- laporan stock opname;
- laporan perawatan.

Filter konseptual:
- rentang tanggal;
- lokasi;
- kategori;
- equipment;
- status;
- peminjam atau penanggung jawab bila relevan.

Rules:
- total dan ringkasan harus dihitung dari dataset/service, bukan angka UI yang ditulis manual;
- filter harus tercermin pada seluruh hasil dan ringkasan;
- empty state jika tidak ada data;
- export hanya diimplementasikan jika diminta/termasuk desain final;
- data laporan mengikuti hak akses pengguna.

# 9. Cross-Module Business Rules dalam Logistik

1. Item yang inactive tidak dapat digunakan pada transaksi baru.
2. Unit atau stok yang sedang dipinjam tidak dapat dipinjam kembali.
3. Unit yang sedang maintenance atau quarantine tidak tersedia untuk peminjaman.
4. Perubahan kuantitas stok harus memiliki sumber transaksi.
5. Stock opname hanya menghasilkan adjustment setelah approval.
6. Pengembalian tidak mendukung partial return.
7. Data transaksi historis harus tetap dapat dibaca walaupun master equipment dinonaktifkan.
8. Semua identifier harus stabil dan tidak berdasarkan row index spreadsheet.
9. File disimpan di Google Drive pada tahap backend; database hanya menyimpan metadata dan Drive file ID.
10. Backend wajib mengulang validasi kritis, walaupun frontend telah memvalidasi.

# 10. Frontend Rules vs Backend Rules

## 10.1 Frontend responsibilities
- menampilkan form, tabel, detail, status, dan navigasi;
- validasi required field, format, angka, dan tanggal untuk usability;
- mencegah submit ganda pada UI;
- menampilkan loading, success, empty, dan error state;
- menampilkan/menyembunyikan aksi sesuai status dan role simulasi;
- membawa identifier melalui route/query parameter;
- mengirim payload melalui service layer;
- mengonfirmasi tindakan destruktif atau perubahan status penting.

Frontend tidak berwenang menentukan kebenaran stok atau otorisasi final.

## 10.2 Backend responsibilities (fase berikutnya)
- autentikasi dan authorization;
- validasi ulang semua input;
- memeriksa stok dan ketersediaan terbaru;
- mencegah double booking dan race condition;
- menegakkan uniqueness dan referential integrity;
- mengontrol status transition;
- mengelola stock ledger dan adjustment;
- memproses return dan exception;
- menyimpan audit trail;
- mengelola file Drive dan metadata;
- memastikan operasi transaksi konsisten;
- mengembalikan error code/message yang konsisten.

# 11. Data Model Awal (Nama Database dalam Bahasa Inggris)

Daftar entity konseptual untuk dibahas dan difinalisasi pada tahap backend:

### Master
- `CATEGORIES`
- `BRANDS`
- `UNITS`
- `EQUIPMENT`
- `EQUIPMENT_VARIANTS`
- `LOCATIONS`
- `USERS`

### Inventory
- `EQUIPMENT_UNITS`
- `STOCK_BALANCES`
- `STOCK_TRANSACTIONS`

### Loans
- `LOANS`
- `LOAN_DETAILS`
- `LOAN_DETAIL_UNITS`
- `LOAN_RETURNS`
- `LOAN_RETURN_DETAILS`

### Stock Opname
- `STOCK_OPNAMES`
- `STOCK_OPNAME_DETAILS`

### Maintenance and supporting data
- `MAINTENANCE_RECORDS`
- `MAINTENANCE_ITEMS`
- `ATTACHMENTS`
- `ACTIVITY_LOGS`

Catatan:
- `EQUIPMENT` adalah master definisi equipment.
- `EQUIPMENT_VARIANTS` menyimpan variasi.
- `EQUIPMENT_UNITS` menyimpan unit individual untuk Serialized.
- `STOCK_BALANCES` menyimpan kuantitas Non-Serialized per variant/location.
- `STOCK_TRANSACTIONS` menjadi ledger perubahan stok.
- File tidak disimpan sebagai binary di database.

Constraint unik yang sudah menjadi baseline:
- `EQUIPMENT_UNITS.inventory_code` UNIQUE.
- `LOAN_RETURNS.loan_id` UNIQUE.
- `LOAN_RETURN_DETAILS.loan_detail_id` UNIQUE.
- Kombinasi variant/location pada saldo aktif harus unik.
- Constraint lintas record seperti validasi kuantitas return dan ketersediaan unit ditegakkan di backend/service.

Skema final, tipe data, FK, index, dan strategi transaksi harus ditetapkan sebelum implementasi backend. Jangan menganggap daftar ini sebagai migration final.

# 12. Mock Data dan API Contract untuk Frontend

- Buat mock dataset terpisah untuk setiap menu.
- Gunakan ID stabil dan data saling konsisten antarhalaman.
- Detail item harus dapat ditemukan dari ID yang digunakan pada daftar.
- Simulasikan kondisi normal, kosong, invalid, unavailable, overdue, damaged, dan error jika relevan.
- Semua komponen memanggil service, bukan membaca mock array langsung.
- Buat response shape konsisten sesuai standar di `api-contract.md` (folder yang sama): `success`, `code`, `message`, `data`, `meta`, `errors`.
- Request, response, dan payload setiap operasi service Logistik didokumentasikan di `api-contract.md` sebelum/selama menu tersebut dikerjakan.
- Mock service boleh menyimpan perubahan sementara di memory/local development, tetapi jangan menyebutnya persistence produksi.

# 13. Acceptance Criteria

Frontend Logistik:
- enam submenu tersedia di bawah parent Logistik;
- seluruh halaman utama dan halaman detail yang dibutuhkan tersedia;
- navigasi dan breadcrumb benar;
- UI mengikuti mockup yang diberikan pengguna;
- semua aksi yang terlihat memiliki perilaku;
- validation dan state sesuai dokumen;
- data berasal dari mock service;
- Serialized dan Non-Serialized memiliki alur UI yang berbeda sesuai domain;
- return tidak menyediakan partial return;
- katalog read-only;
- stock adjustment tidak dapat dilakukan sebelum review/approval;
- item maintenance/quarantine tidak ditampilkan sebagai tersedia;
- responsive pada mobile, tablet, desktop.

Backend Logistik (dikerjakan kemudian):
- seluruh business rules divalidasi ulang di server;
- constraint dan relasi database ditegakkan;
- operasi stok dan loan konsisten;
- audit trail tersedia;
- file Drive dan metadata terhubung;
- API contract sesuai service frontend;
- test mencakup validasi normal dan exception.

# 14. Hal yang Perlu Dikonfirmasi Sebelum Backend

Jangan membuat asumsi diam-diam. Tandai dan minta keputusan pengguna bila belum ditentukan:
- apakah peminjaman memerlukan approval dan siapa approver-nya;
- apakah ada batas maksimal durasi pinjam;
- aturan denda atau konsekuensi keterlambatan;
- daftar condition/condition grade yang baku;
- aturan khusus barang hilang/rusak dan siapa yang mengesahkan;
- apakah stock opname selalu memerlukan satu atau dua tingkat approval;
- siapa yang boleh membuat dan menutup sesi stock opname;
- apakah satu transaksi maintenance dapat mencakup beberapa unit/variant;
- apakah laporan perlu export PDF/XLSX;
- role dan permission detail.

Jangan menghambat frontend dengan menciptakan workflow yang belum diputuskan. Untuk hal yang belum ditentukan, tampilkan alur dasar yang tidak mengunci kebijakan, dan dokumentasikan sebagai pertanyaan terbuka.

---
**End of Module Logistik Requirements**

# 15. No Assumption Policy untuk Module Logistik

Semua requirement Logistik yang belum dikonfirmasi harus diperlakukan sebagai pertanyaan terbuka, bukan business rule final.

AI tidak boleh mengarang atau menetapkan sendiri:
- alur approval peminjaman;
- role yang boleh mengajukan, menyetujui, menyerahkan, menerima, atau menutup transaksi;
- batas durasi peminjaman;
- denda atau konsekuensi keterlambatan;
- syarat identitas atau data peminjam;
- daftar kondisi/condition grade dan definisinya;
- kebijakan barang hilang, rusak, atau tidak lengkap;
- siapa yang berwenang menyetujui exception pengembalian;
- jumlah tingkat approval stock opname;
- siapa yang boleh menghitung, mereview, menyetujui, dan menutup stock opname;
- aturan toleransi selisih stok;
- frekuensi dan jenis perawatan wajib;
- aturan karantina dan pelepasan inventaris dari karantina;
- format nomor transaksi;
- field wajib yang belum ditetapkan;
- formula ringkasan/dashboard dan laporan;
- aturan penghapusan, arsip, dan retensi data;
- role/permission;
- notifikasi dan integrasi eksternal.

## 15.1 Prosedur Saat Menemukan Requirement yang Belum Jelas

Untuk setiap hal yang belum jelas:
1. Sebutkan menu/submenu dan bagian requirement yang terdampak.
2. Jelaskan keputusan yang perlu dibuat dan dampaknya.
3. Berikan pilihan yang relevan beserta konsekuensi.
4. Berikan satu rekomendasi dan alasannya.
5. Minta konfirmasi pengguna.
6. Jangan mengimplementasikan opsi sebagai aturan final sebelum disetujui.
7. Setelah disetujui, perbarui dokumen ini dan catat dampaknya terhadap frontend, backend, database, dan API.

## 15.2 Penerapan pada Tahap Frontend

Pada tahap frontend saat ini:
- Jangan membuat tombol approval, denda, notifikasi, atau workflow lain jika requirement-nya belum diputuskan.
- Jangan membuat status tambahan hanya karena dianggap umum.
- Jangan menambahkan field form yang belum memiliki dasar kebutuhan.
- Jangan mengarang role pengguna atau hak akses.
- Untuk area yang belum diputuskan, tampilkan hanya bagian UI yang sudah jelas atau tandai sebagai belum ditentukan pada catatan pengembangan.
- Mock data tidak boleh memperkenalkan business rules baru.

## 15.3 Penerapan pada Tahap Backend

Sebelum membuat backend:
- seluruh business rules yang memengaruhi transaksi harus dikonfirmasi;
- status dan transisi status harus disepakati;
- role dan permission harus disepakati;
- field, relasi, unique constraint, dan validasi harus ditinjau;
- exception flow harus ditetapkan;
- aturan konsistensi stok dan transaksi harus jelas.

Jangan membuat database schema, endpoint, atau validasi final berdasarkan asumsi. Jika ada constraint teknis yang perlu dipilih, jelaskan opsi dan rekomendasikan pilihan sebelum implementasi.

## 15.4 Daftar Pertanyaan Terbuka

Pertanyaan terbuka yang sudah teridentifikasi pada baseline dokumen ini:
- Apakah peminjaman memerlukan approval? Siapa approver-nya?
- Apakah ada batas maksimal durasi pinjam?
- Apakah ada denda atau konsekuensi keterlambatan?
- Apa daftar condition/condition grade yang digunakan?
- Bagaimana proses resmi untuk barang hilang/rusak dan siapa yang mengesahkan?
- Apakah stock opname membutuhkan satu atau dua tingkat approval?
- Siapa yang boleh membuat, mereview, menyetujui, dan menutup sesi stock opname?
- Apakah satu transaksi maintenance dapat mencakup beberapa unit/variant?
- Apakah laporan perlu export PDF/XLSX?
- Apa role dan permission detail setiap aktor?

Daftar ini bukan keputusan. AI harus mengklarifikasi hal yang relevan sebelum mengimplementasikannya.

# 16. Decision Log – Module Logistik

Keputusan global (warna, sidebar, routing, dependency, testing, aset, user simulasi) dicatat di `docs/PRD.md` §16 (D-001 s.d. D-008). Bagian ini mencatat dampaknya pada Logistik.

## 16.1 Keputusan Fase 0 (2026-12-29)

| ID | Keputusan | Dampak pada Logistik |
|---|---|---|
| D-002 | Submenu Logistik tetap enam: Inventaris, Peminjaman, Stock Opname, Perawatan, Katalog, **Laporan**. | Submenu `Laporan` ditempatkan di bawah Logistik (di mockup `Laporan` adalah menu top-level). Desain halamannya belum ada (OPEN QUESTION, Fase 7). |
| D-003 | Fitur tambahan dari mockup diimplementasikan. Detail tiap fitur diputuskan saat menu terkait dikerjakan. | Lihat 16.2. |
| D-004 | Hash routing; identifier dibawa lewat query parameter di dalam hash, misalnya `#/logistik/inventaris/detail?id=EQP-001`. | Semua halaman detail membaca `id` dari query hash dan menampilkan not-found state jika tidak ditemukan. |

## 16.2 Sub-keputusan D-003 yang masih OPEN QUESTION

Fitur di bawah ini **akan diimplementasikan**, tetapi perilaku detailnya belum diputuskan dan harus ditanyakan sebelum menu terkait dikerjakan:

| Fitur | Lokasi di mockup | Yang perlu diputuskan |
|---|---|---|
| Notifikasi (bell) | Navbar semua halaman | Sumber notifikasi (jatuh tempo, overdue, jadwal perawatan, dsb.), isi panel, status dibaca/belum. |
| Pengingat (mis. H-1) | Tambah Perawatan, Rekomendasi Perawatan Berikutnya | Opsi nilai pengingat, apakah membuat jadwal perawatan baru otomatis. |
| Export | Daftar Inventaris, Peminjaman, Stock Opname, Perawatan, Katalog; Detail Peminjaman/Stock Opname/Perawatan | Format (CSV/XLSX/PDF), kolom, apakah mengikuti filter aktif. |
| Import | Daftar Inventaris | Format file, template kolom, validasi, perilaku saat ada duplikasi/error. |
| Cetak Surat / Berita Acara / Laporan | Detail Peminjaman, Detail Stock Opname, Detail Perawatan | Isi dan layout dokumen cetak, tanda tangan, kop. |
| Duplikasi | Detail Inventaris | Field yang disalin, apakah stok/unit ikut disalin (seharusnya tidak). |
| Aksi massal (checkbox) | Semua tabel daftar | Aksi apa saja yang tersedia untuk item terpilih. |
| Toggle list/grid | Semua tabel daftar | Isi kartu pada tampilan grid. |
| Menu "..." per baris | Semua tabel daftar | Isi aksi di dalam menu. |

Sampai sub-keputusan di atas dijawab, fitur tersebut tidak boleh diimplementasikan berdasarkan asumsi.

Status per menu: untuk **Inventaris** (Daftar & Detail), Export, Duplikasi, aksi massal, toggle list/grid, dan menu "…" sudah diputuskan di §16.3 (D-043, D-044). Import ditunda (OQ-LOG-005). Untuk menu lain, sub-keputusan di atas masih terbuka.

## 16.3 Keputusan Fase 2 – Inventaris (2026-12-29)

| ID | Keputusan | Dampak |
|---|---|---|
| D-028 | Daftar/Detail/Edit Inventaris bekerja **per varian** (ikut mockup). Katalog menampilkan per equipment. | §2.1, §3.2. Identifier detail = id varian. |
| D-029 | Tambah Inventaris = **equipment + satu atau lebih varian sekaligus** (Informasi Inventaris → Varian & Stok → Konfirmasi). Menambah varian ke equipment yang ada dilakukan dengan memilih Kode Katalog yang sudah ada. | §3.3. Desain step 2 dibuat mengikuti gaya mockup step 1. |
| D-030 | Kode Katalog manual (huruf kapital, unik). Kode Varian `<KATALOG>-<4 digit>` dan kode unit `<VARIAN>-<2 digit>` dibuat otomatis oleh sistem. | §3.3. Backend wajib menjamin keunikan. |
| D-031 | Brand/Merk berada di **level varian** (opsional). | §2.3. `brand_id` pindah ke `EQUIPMENT_VARIANTS`. |
| D-032 | Stok awal dicatat saat Tambah (transaksi **Stok Awal**). Penambahan berikutnya lewat aksi **Tambah Stok/Unit** di Detail. Stok tidak dapat diedit di form Edit; tab Stok & Lokasi read-only. | §3.3, §3.4, §3.5. Menggantikan tampilan "edit stok" di mockup (K5). |
| D-033 | Stok Non-Serialized dapat berada di **beberapa lokasi**. Setiap unit Serialized berada di satu lokasi. | §3.4, §3.5. |
| D-034 | Kelompok ketersediaan: **Tersedia / Penggunaan / Dipinjam / Perawatan / Karantina**. "Rusak" di mockup = Karantina. Nonaktif adalah status master, bukan kelompok stok. | §3.5. Nilai teknis (`AVAILABLE`, `IN_USE`, `BORROWED`, `MAINTENANCE`, `QUARANTINE`) adalah usulan nama enum. |
| D-035 | Daftar menampilkan ringkasan `tersedia / total` dan status **Aktif/Nonaktif**. Filter kelompok = varian yang punya stok/unit di kelompok tersebut. | §3.2 (menggantikan satu badge status per baris di mockup). |
| D-036 | Submenu **Peminjaman → "Transaksi"**, berisi dua jenis: **Peminjaman** dan **Penggunaan** (pemakaian internal organisasi), dengan filter Semua/Peminjaman/Penggunaan. Jenis dipilih eksplisit di form. Aturan Penggunaan = aturan Peminjaman. | §1, §4, navigasi platform (README §5, PRD §5). Detail di Fase 4. |
| D-037 | Tombol "Hapus Data" diganti **Nonaktifkan / Aktifkan Kembali**. Tidak ada operasi delete di Inventaris. | §3.3 (K6). |
| D-038 | Tipe tracking **selalu terkunci** setelah dibuat dan berlaku untuk seluruh varian equipment. | §3.3 (K7). |
| D-039 | Ketiga harga ditampilkan: harga default (equipment), harga varian (opsional; kosong = mengikuti default), harga + tanggal perolehan per unit Serialized. Semua ≥ 0. | §2.4, form Tambah/Tambah Stok, Detail. |
| D-040 | Edit varian boleh mengubah field equipment, dengan peringatan "berlaku untuk n varian". Kode Katalog terkunci setelah dibuat. | §3.3. |
| D-041 | Tab riwayat ada semua. Riwayat Perubahan dan riwayat stok berfungsi; tab Transaksi/Stock Opname/Perawatan menampilkan empty state sampai menu terkait selesai. Tidak ada data riwayat karangan. | §3.4. |
| D-042 | Mock data memakai contoh dari mockup (item, kategori, merk, satuan, lokasi), ditandai sebagai data simulasi. | `src/js/mocks/logistik/`. |
| D-043 | Export Daftar Inventaris = **CSV** berisi semua baris sesuai search/filter aktif. | §3.2. Tanpa dependency baru. |
| D-044 | Dikerjakan di Fase 2: **Duplikasi** (tanpa kode/stok/unit/riwayat), **tampilan grid**, **aksi massal** (Nonaktifkan, Aktifkan, Export terpilih), dan **menu "…"** (Lihat, Edit, Tambah Stok/Unit, Duplikasi, Nonaktifkan/Aktifkan). | §3.2, §3.4. |
| D-045 | Foto/lampiran: input dan **preview lokal saja**, tidak dikirim lewat service sampai OQ-002 diputuskan. Detail memakai placeholder. | §3.4. |
| D-046 | Kartu statistik dihitung **per unit/stok** varian aktif: Total, Tersedia, Dipinjam, Perawatan + Karantina, dengan persentase terhadap Total. Tanpa badge "+N item". | §3.2. |
| D-047 | Tambah Stok/Unit wajib mengisi **tanggal dan keterangan teks**. | §3.4. |

## 16.4 Open Question – Module Logistik

| ID | Hal | Dampak / yang terblokir | Status |
|---|---|---|---|
| OQ-LOG-001 | Pemetaan kegagalan jaringan/timeout di API client (`SERVER_ERROR` atau kode client-side). | Penanganan error di API client. | Terbuka |
| OQ-LOG-002 | Daftar nilai kondisi unit (*condition grade*). | Dijawab D-084: tanpa daftar terpisah; kondisi = hasil perawatan terakhir. | Dijawab |
| OQ-LOG-003 | Alur mutasi/pindah lokasi stok (siapa, kapan, alasan). | Tombol "Ubah Lokasi" tidak ditampilkan. | Terbuka |
| OQ-LOG-004 | Field, status, dan tampilan detail transaksi Penggunaan. | Diputuskan bersama menu Transaksi (Fase 4). | Terbuka |
| OQ-LOG-005 | Import massal inventaris (template, validasi, duplikat, stok awal, unit Serialized). | Tombol Import tidak ditampilkan. | Terbuka |
| OQ-LOG-006 | AI Insight Laporan: penyedia (Gemini tier gratis), cakupan ringkasan (umum/per tab), periode data, jadwal generate harian, data yang boleh dikirim, tampil di Dashboard atau tidak. | Dijawab D-127 s.d. D-129. | Dijawab |

## 16.5 Keputusan Lanjutan (2026-12-30)

| ID | Keputusan | Dampak |
|---|---|---|
| D-048 | Submenu **"Peralatan" diganti nama menjadi "Inventaris"**, dan seluruh istilah "peralatan" di aplikasi diganti "inventaris" (termasuk teks menu lain, mis. "Katalog Inventaris", "Perawatan Inventaris"). | Route `/logistik/peralatan` → `/logistik/inventaris`; folder/file `modules/logistik/peralatan/*` → `modules/logistik/inventaris/*`; `peralatan.service`, `.validation`, `.mock`, `.data` → `inventaris.*`; nav key `logistik.inventaris`; nama file export `inventaris-YYYY-MM-DD.csv`; folder mockup `ui/module-logistik/inventaris/`; dokumen diperbarui. Nama operasi API (`equipment_variant.*`, `equipment.*`) dan nama tabel/kolom berbahasa Inggris **tidak berubah**. Tidak diubah: `docs/prompts/` (prompt asli pengguna) dan `docs/modules/module-user-roles-rbac/` (diabaikan atas permintaan pengguna). |
| D-055 | Label kelompok ketersediaan **"Dipinjam" diganti "Peminjaman"**. Kelompok menjadi: Tersedia / Penggunaan / Peminjaman / Perawatan / Karantina. Nilai teknis tetap `BORROWED`. Mengganti label pada D-034 dan D-046. | Filter Ketersediaan, ringkasan Status & Stok, donut, badge unit, kartu statistik, kolom export CSV (§3.2, §3.5). |
| D-056 | **Status ketersediaan Inventaris mengikuti transaksi.** Barang keluar lewat transaksi **Peminjaman** → kelompok **Peminjaman** (`BORROWED`); lewat **Penggunaan** → **Penggunaan** (`IN_USE`). Setelah **pengembalian** (dari Peminjaman maupun Penggunaan) → kembali **Tersedia**. Barang yang **rusak** saat dikembalikan → **Perawatan** atau **Karantina** (dipilih saat pengembalian), tidak langsung Tersedia. Barang **hilang** → keluar dari stok melalui pencatatan kehilangan resmi. | §3.5, §4, §4.4. **Diimplementasikan di Fase 4** bersama menu Transaksi & Pengembalian; detail form pengembalian dan pencatatan kehilangan dirancang di sana. |
| D-057 | ~~**Simulasi transaksi sekarang**~~ – **DIBATALKAN (2026-12-30)**: pengguna memilih *catat sekarang, buat di Fase 4*. Simulasi dicabut; stok kembali seluruhnya Tersedia dan tab Riwayat Transaksi kembali empty state (D-041 berlaku lagi). Isi semula: mock data berisi 4 contoh transaksi dari mockup Peminjaman (`LN-2026-042` s.d. `LN-2026-047`; 3 berjalan, 1 sudah kembali dengan 1 unit rusak → Perawatan) sehingga status Inventaris dan tab **Riwayat Transaksi** di Detail sudah terisi. Struktur data minimal dan **bukan final**; format nomor `LN-YYYY-NNN` mengikuti mockup dan masih OPEN QUESTION. Mengganti sebagian D-041 untuk tab Riwayat Transaksi. | `src/js/mocks/logistik/transaksi.data.js`, operasi `loan.list` (api-contract §5.3, Draft). |
| D-058 | **Konfirmasi sementara 8 pilihan implementasi Fase 2** (pengguna: "oke semua sementara"): (1) stok awal saat Tambah boleh kosong (stok 0), bila diisi jumlah > 0; (2) Kode Katalog hanya huruf A–Z; (3) Panjang dan Ukuran sebagai dua field teks; (4) Warna opsional; (5) tanggal Tambah Stok tidak boleh melewati hari ini (di form); (6) CSV memakai pemisah `;` + BOM UTF-8; (7) daftar default diurutkan kode varian A–Z, varian aktif & nonaktif tampil; (8) tab tambahan "Stok & Lokasi" di Detail. **Status: sementara – dapat ditinjau ulang.** | §3.2, §3.3, §3.4; `inventaris.validation.js`, form Tambah/Edit, `core/csv.js`. |
| D-059 | **Fase 3 – Katalog read-only.** Arahan pengguna: tidak ada tambah/edit apa pun; dapat melihat seluruh riwayat inventaris; tampilan mengikuti design system saat ini, konten boleh mengikuti mockup. Detail yang diputuskan AI atas wewenang tersebut: (a) tanpa tombol tambah/edit/hapus, menu "…", dan aksi massal – aksi per baris hanya Lihat Detail; (b) tab Kategori / Merek / Satuan berupa daftar baca dengan jumlah katalog & varian, plus tautan "Lihat katalog" (kategori → filter, merek → pencarian); (c) status katalog = Aktif bila ≥ 1 varian aktif, Nonaktif bila semua varian nonaktif; (d) kartu statistik: Total Katalog, Total Kategori, Total Varian, Serialized / Non-Serialized (jumlah equipment), tanpa badge "+N bulan ini"; (e) export CSV sesuai filter dan toggle list/grid; (f) Detail Katalog: info equipment, ringkasan stok gabungan, tab Varian (tautan ke Detail Inventaris), Riwayat Transaksi, Riwayat Stok, Riwayat Stock Opname, Riwayat Perawatan, Riwayat Perubahan – riwayat digabung dari semua varian; Transaksi/Opname/Perawatan berupa empty state sampai menunya dibuat; (g) urutan default nama A–Z; satuan mengikuti data Inventaris. | §7; `modules/logistik/katalog/*`, `katalog.service.js`, operasi `catalog.*` (api-contract §5.2). |
| D-060 | **Kartu nilai inventaris di Katalog**: baris kedua berisi 3 kartu – **Total Nilai Inventaris**, **Nilai Inventaris Aktif**, **Nilai Inventaris Nonaktif**. Nilai = **harga referensi** (harga varian, atau harga default bila kosong) **× total stok/unit**, dijumlahkan per varian; aktif/nonaktif mengikuti status varian; mengikuti search/filter. Diberi label **estimasi** karena harga referensi bukan harga perolehan (§2.4). Varian tanpa harga dihitung Rp 0 dan jumlahnya ditampilkan ("n varian belum memiliki harga"). Judul halaman "Katalog Inventaris" diganti **"Katalog"**. | §7; `catalog.summary` (field `value_total`, `value_active`, `value_inactive`, `unpriced_variant_count`, `active_variant_count`, `inactive_variant_count`). |
| D-062 | **Kode kategori & kode katalog otomatis.** Kategori diberi kode 3 huruf (Climbing `CLB`, Safety `SFT`, Camping `CMP`, Pencahayaan `LGT`, Pendakian `HKG`, Masak `CKG`). Kode katalog **dibuat sistem**: `<KODE KATEGORI>-<3 digit urut>` (mis. `CLB-001`), varian `CLB-001-0001`, unit `CLB-002-0001-01`. Field Kode Katalog di form Tambah menjadi read-only dan terisi otomatis sesuai kategori. **Kategori dikunci setelah inventaris dibuat** (Edit). Data contoh (mock & Google Sheets) diganti ke format baru. Menggantikan aturan kode katalog manual pada D-030 dan izin ubah kategori pada D-040. Istilah: **Kategori** = kelompok (Climbing), **Katalog** = definisi satu jenis barang (Webbing). | §3.3; `inventaris.data.js`, `inventaris.mock.js` (`nextCatalogCode`, tolak ubah kategori), form Tambah/Edit, tab Kategori di Katalog (kolom Kode), sheet `CATEGORIES` (kolom `code`), `resetDataContohYdp()`. |
| D-063 | **Tahun Pengadaan & Sumber Pendanaan.** Dicatat **per penerimaan stok** (Stok Awal di Tambah Inventaris – per varian – dan Tambah Stok/Unit); Serialized disimpan per unit, Non-Serialized per transaksi penerimaan. **Wajib** bila ada stok/unit yang diterima; tahun 4 digit ≤ tahun berjalan, default tahun berjalan. Sumber Pendanaan = **master data** baru (Anggota, Sekolah, Alumni, Iuran Bersama, Sumbangan; dapat ditambah nanti). Ditampilkan di **Detail Inventaris** (tabel unit, Riwayat Stok), **filter daftar Inventaris** (Tahun: satu pilihan; Sumber: banyak; arti = varian yang pernah menerima stok dari tahun/sumber tsb.), **Export CSV**, dan tab **Sumber Pendanaan** di Katalog (daftar baca + jumlah katalog/varian + tautan ke Inventaris). Data contoh diberi tahun & sumber. | §2.4, §3.2, §3.3, §3.4, §3.5; `inventaris.data.js` (`fundingSources`, `seedProcurement`), `inventaris.mock.js`, `inventaris.validation.js` (`validateProcurement`), form Tambah, dialog Tambah Stok/Unit, Detail, daftar Inventaris, Katalog; operasi `funding_source.list`, `procurement_year.list`, `catalog.master_summary` type `funding`; sheet `FUNDING_SOURCES` + kolom baru di `EQUIPMENT_UNITS`, `STOCK_TRANSACTIONS`; `resetDataContohYdp()`. |
| D-064 | **Tanpa pengembalian parsial** tetap berlaku (§4.4). Tahap "Sebagian Kembali" / "Pengembalian Sebagian" pada mockup Detail Peminjaman **dihapus**; timeline: Dibuat → Selesai (atau Dibatalkan). | §4.0, §4.4; Detail Transaksi. |
| D-065 | **Peminjam = teks bebas + Tipe Peminjam** (Anggota / Kelompok / Organisasi, daftar tetap) karena modul Keanggotaan belum ada. Kelak dapat diganti pilihan anggota. | §4.0; form langkah 1, daftar, filter. |
| D-066 | **Kegiatan / Keperluan = teks bebas** (wajib), **Lokasi Kegiatan** opsional, karena modul Kegiatan belum ada. Filter "Kegiatan" di mockup diganti pencarian teks. | §4.0; form, daftar (search). |
| D-067 | **Penggunaan memakai form yang sama** dengan Peminjaman, dengan pilihan **Jenis Transaksi**. Keduanya punya jatuh tempo & pengembalian; bedanya kelompok stok (D-056) dan label. Daftar punya filter jenis. | §4.0; menu Transaksi. |
| D-068 | **Serialized: unit dipilih manual** (centang unit Tersedia beserta kode & lokasi); jumlah = banyaknya unit dicentang. | §4.0; langkah 2. |
| D-069 | **Non-Serialized: pilih lokasi asal per item**; jumlah ≤ stok Tersedia di lokasi itu. Satu varian boleh diambil dari beberapa lokasi (baris terpisah). | §4.0; langkah 2. |
| D-070 | **Nomor transaksi** dibuat sistem: Peminjaman `LN-YYYY-NNN`, Penggunaan `US-YYYY-NNN`; urutan 3 digit per jenis, reset tiap tahun; terkunci; di form tampil perkiraan. Arti: **LN = Loan** (pinjaman), **US = Usage** (pemakaian); dikonfirmasi tetap LN/US, tidak diganti singkatan Indonesia (2026-12-31). | §4.0; mock & backend. |
| D-071 | **Tanpa approval.** Simpan = langsung berjalan, stok langsung berpindah. **Dapat Dibatalkan** (alasan wajib) selama belum dikembalikan → stok kembali Tersedia. **Edit** hanya data info (catatan, jatuh tempo, kegiatan/lokasi kegiatan, penanggung jawab), bukan item. Status: Berjalan / Selesai / Dibatalkan; Terlambat = turunan. | §4.0, §4.2. |
| D-072 | **Kondisi pengembalian: Baik / Rusak / Hilang.** Baik → Tersedia; Rusak → pilih Perawatan atau Karantina; Hilang → keluar dari stok. Non-Serialized boleh dipecah per kondisi (total = jumlah keluar). Rusak/Hilang wajib keterangan. **Tanpa pengesahan** pihak lain (dapat ditambah setelah ada role/login). | §4.0, §4.4, D-056. |
| D-073 | **Tanggal tanpa jam**, jatuh tempo ≥ tanggal transaksi, **tanpa batas durasi & tanpa denda**. Terlambat = berjalan dan hari ini > jatuh tempo. Waktu pencatatan disimpan otomatis. | §4.0. |
| D-074 | Barang yang kembali (Baik) **kembali ke lokasi asal**. Mutasi lokasi tetap OQ-LOG-003. | §4.0. |
| D-075 | **Fitur tambahan Fase 4**: Penanggung Jawab (opsional), Export CSV daftar, **Cetak Surat** (template A4 sederhana: kop YAPALA, nomor, peminjam, kegiatan, tabel barang, tanggal, tanda tangan Peminjam & Petugas Logistik; via print browser; dapat disesuaikan bila ada contoh resmi). **Lampiran ditunda** (OQ-002). Kartu statistik: Total, Berjalan, Selesai, Terlambat + persentase, **tanpa badge "+N bulan ini"**. | §4.0; daftar & Detail Transaksi. |
| D-076 | **Detail kontrak Transaksi disetujui** (api-contract §5.3 v1.1): (1) Nama Peminjam, Kegiatan, Lokasi Kegiatan maks 100 karakter, catatan & alasan batal maks 250; (2) Edit & Batal hanya saat status Berjalan; yang dapat diedit: kegiatan, lokasi kegiatan, jatuh tempo, catatan, penanggung jawab; (3) tanggal pengembalian wajib, ≥ tanggal transaksi, ≤ hari ini; (4) unit Serialized hilang tetap tampil di daftar unit sebagai "Hilang" tetapi tidak dihitung di stok; stok Non-Serialized hilang dikurangi; keduanya tercatat di Riwayat Stok (type `LOSS`); (5) kartu statistik mengikuti search/filter kecuali filter status & terlambat; (6) no. kontak Penanggung Jawab hanya angka, spasi, `+`, `-`. Label tab/kartu "Berjalan", satu varian Non-Serialized boleh dari beberapa lokasi, dan Kegiatan wajib juga disetujui. | §4.0; api-contract §5.3. |
| D-077 | **Status daftar Transaksi diluruskan**: tab dan filter Status berisi status yang **sama** dan **sinkron** – Berjalan · Terlambat · Selesai · Dibatalkan (tab ditambah "Semua"). Klik tab = mencentang satu status di filter; centang lebih dari satu = tidak ada tab aktif. Berjalan mencakup yang terlambat; Terlambat = berjalan & lewat jatuh tempo. Query URL `status=…` (menggantikan `tab=…`). Mengganti ringkasan Daftar di §4.0. | §4.0; daftar Transaksi; api-contract §5.3 v1.2 (`status` menerima `OVERDUE`). |
| D-078 | **Label status "Dibatalkan" diganti "Batal"** di seluruh tampilan status Transaksi (tab, filter Status, badge daftar/detail, timeline, status per item, export CSV). Nilai teknis tetap `CANCELLED`. Teks aksi ("Batalkan Transaksi") dan kalimat riwayat tidak berubah. | §4.0; `transaksi-ui.js`, daftar & detail Transaksi. |
| D-080 | **Cakupan barang Perawatan**: stok/unit Tersedia, Perawatan, atau Karantina (bukan yang sedang Peminjaman/Penggunaan). Saat Berjalan, stok/unit Tersedia yang dipilih pindah ke Perawatan; yang sudah di Perawatan/Karantina tetap. | §6.0; stok (D-056). |
| D-081 | **Status Perawatan**: Terjadwal → Berjalan → Selesai, atau Batal sebelum selesai. Tahap "Pemeriksaan" di mockup tidak menjadi status. **Perlu Tindakan** = indikator turunan: Terjadwal yang tanggalnya sudah lewat namun belum dimulai, atau Selesai dengan hasil "Perlu Perbaikan" yang belum ditindaklanjuti. | §6.0, §6.4. |
| D-082 | **Hasil pemeriksaan diisi saat menyelesaikan** (halaman Selesaikan Perawatan). Wizard Tambah berisi rencana; bila dikerjakan hari itu, user dapat langsung lanjut menyelesaikan. Langkah 3 mockup ("Detail & Rencana") menjadi rencana tindakan. | §6.0. |
| D-083 | **Hasil per barang**: Layak Digunakan → Tersedia; Perlu Perbaikan → tetap Perawatan; Tidak Layak → Karantina; **Dihapuskan** (rusak permanen) → keluar dari stok, tercatat di Riwayat Stok, keterangan wajib. Menambah nilai pada §6.3. | §6.0, §6.3. |
| D-084 | **Tanpa daftar kondisi terpisah** (menjawab OQ-LOG-002): "Kondisi Terakhir" = hasil perawatan terakhir barang, atau "Belum diperiksa". | §3.5, §6.0. |
| D-085 | **Non-Serialized**: varian + lokasi + jumlah; hasil dipecah per jumlah (total = jumlah dirawat). Serialized per unit. | §6.0, §6.4. |
| D-086 | **Pelaksana & Penanggung Jawab = teks bebas** (wajib), Kontak opsional – modul Keanggotaan belum ada. | §6.0. |
| D-087 | **Daftar tetap** Jenis Perawatan (5), Tindakan per barang (5 + keterangan), Prioritas (Rendah/Normal/Tinggi); nomor **PR-YYYY-NNN** dibuat sistem. Dapat dijadikan master data nanti. | §6.0. |
| D-088 | **Jadwal tanpa notifikasi**: Target Selesai & Rekomendasi Perawatan Berikutnya (opsional) disimpan dan ditampilkan; tombol "Jadwalkan perawatan berikutnya" membuat perawatan Terjadwal baru. Pengingat H-1 & notifikasi bel tidak dibuat. | §6.0. |
| D-089 | **Pilih barang**: manual + pintasan "Berdasarkan Kategori" (memasukkan semua varian aktif kategori itu yang dapat dirawat; tetap dapat diubah). | §6.0. |
| D-090 | **Fitur Fase 5**: Export CSV daftar, Cetak Laporan (A4 sederhana), biaya perawatan opsional (Rp, per perawatan), pintasan "Buat Perawatan" dari Detail Inventaris & Detail Transaksi. Edit info & barang saat Terjadwal; saat Berjalan hanya info; Batal (alasan wajib) mengembalikan stok ke kelompok semula; Selesai terkunci. Lampiran ditunda (OQ-002). | §6.0. |
| D-091 | **Tindak lanjut "Perlu Perbaikan"** (melengkapi D-081): hasil Perlu Perbaikan dianggap sudah ditindaklanjuti bila unit (Serialized) / varian + lokasi (Non-Serialized) yang sama masuk perawatan lain yang dibuat setelah perawatan itu selesai dan tidak Batal. | §6.0; api-contract §5.4. |
| D-092 | **Status awal di form Tambah**: Terjadwal atau Berjalan (field Status mockup). Berjalan → stok langsung pindah (D-080), tanggal tidak boleh di masa depan. Terjadwal → aksi **Mulai** di detail; ketersediaan dicek ulang saat Mulai. | §6.0; api-contract §5.4. |
| D-093 | **Tab & filter Status sinkron** (pola D-077): Semua · Terjadwal · Berjalan · Selesai · Perlu Tindakan · Batal. **4 kartu statistik**: Total, Selesai, Terjadwal, Perlu Tindakan – tanpa badge "+N bulan ini". | §6.0. |
| D-094 | **Dihapuskan**: ledger stok type `DISPOSAL` ("Dihapuskan", jumlah negatif, nomor perawatan). Unit Serialized `availability = DISPOSED`: tetap tampil di daftar unit berlabel "Dihapuskan", tidak dihitung di stok (seperti LOST). | §6.0; api-contract §5.1, §5.4. |
| D-095 | **Biaya perawatan**: satu angka total per perawatan, opsional, bilangan bulat Rp ≥ 0; dapat diisi saat Tambah, Edit, atau Selesaikan. | §6.0. |
| D-096 | **Data contoh Perawatan**: ±5 perawatan dengan berbagai status (Terjadwal, Berjalan, Selesai, Perlu Tindakan, Batal), memakai varian yang tidak mengganggu tes yang ada; tersedia lewat reset data contoh GAS seperti Transaksi. | §6.0. |
| D-097 | **Detail kontrak Perawatan disetujui** (api-contract §5.4 v1.3): (1) Non-Serialized dipilih per varian + lokasi + **kelompok asal** (Tersedia/Perawatan/Karantina) + jumlah; (2) perawatan Terjadwal **tidak memesan stok** – dicek ulang saat Mulai; barang yang dipegang perawatan Berjalan terkunci dari perawatan Berjalan lain; (3) Mulai boleh lebih awal dari jadwal (tanggal mulai = hari ini); (4) varian nonaktif tetap boleh dirawat, tidak ikut pintasan kategori; (5) tindakan & hasil dicatat per hasil (Non-Serialized) / per unit (Serialized), rencana tindakan per barang opsional; (6) keterangan wajib hanya untuk Dihapuskan; (7) "Lokasi" mockup = **lokasi pelaksanaan** (teks bebas), lokasi barang tidak berubah; (8) perawatan dari pintasan Detail Transaksi menyimpan tautan transaksi asal. | §6.0; api-contract §5.4. |
| D-098 | **Status Stock Opname**: Draf → Penghitungan → Review → Selesai, atau Batal sebelum selesai (mengikuti mockup; menggantikan status konseptual §5.3). Tanpa tingkat approval terpisah – aksi **Finalisasi** menyetujui hasil dan mengunci opname. | §5.0. |
| D-099 | **Syarat Mulai Hitung**: semua barang di daftar opname harus sudah terkumpul – tidak sedang dipinjam/digunakan (transaksi berjalan) dan tidak dipegang perawatan Berjalan. Bila belum, Mulai ditolak dengan daftar transaksi/perawatan penghalang. Draf boleh dibuat kapan saja. | §5.0. |
| D-100 | **Barang terkunci** selama Penghitungan/Review: semua barang di opname tidak bisa dipinjam/digunakan/dirawat sampai Finalisasi atau Batal, termasuk yang hasilnya sudah cocok. | §5.0. |
| D-101 | **Simpan Sementara & penyelesaian selisih**: hasil hitung dapat disimpan sementara. Barang selisih yang masih dicari/dibawa orang → opname tetap terbuka dengan catatan; ketemu → hasil hitung diubah hingga cocok; tidak ketemu → Penyesuaian Stok (D-102). Finalisasi hanya bila semua selisih kurang sudah diputuskan. | §5.0. |
| D-102 | **Penyesuaian Stok**: tombol di Detail Stock Opname per barang yang selisih kurang, keterangan wajib. Non-Serialized → stok berkurang sejumlah selisih; Serialized → unit tidak ditemukan ditandai Hilang (`LOST`). Tercatat di Riwayat Stok. | §5.0. |
| D-103 | **Fisik lebih dari sistem**: hanya dicatat sebagai selisih lebih, stok tidak diubah dari opname, tidak menghalangi Finalisasi. Kelebihan ditambahkan manual lewat Tambah Stok/Inventaris. | §5.0. |
| D-104 | **Ditemukan Kembali**: tombol di Detail Inventaris untuk mengembalikan unit Hilang (Serialized) atau jumlah (Non-Serialized) ke Tersedia dengan keterangan, tercatat di Riwayat Stok. | §5.0. |
| D-105 | **Penyelenggara Stock Opname**: teks bebas, wajib (seperti D-086). | §5.0. |
| D-106 | **Fitur Fase 6**: nomor SO-YYYY-NNN; tab = filter Status (pola D-077) + 4 kartu Total, Selesai, Berjalan, Draf; Export CSV; Cetak Berita Acara (A4, print browser); Edit & Batal; tab Riwayat Stock Opname di Detail Inventaris & Katalog; Lampiran ditunda (OQ-002); ±4 data contoh. | §5.0. |
| D-107 | **Stock Opname beberapa lokasi**: satu opname boleh mencakup beberapa/semua lokasi (bukan satu lokasi seperti mockup); line = varian × lokasi. "Semua Peralatan di Lokasi" = semua barang di lokasi terpilih. | §5.0; api-contract §5.5. |
| D-108 | **Cara hitung**: Non-Serialized satu angka total per varian per lokasi (Tersedia + Perawatan + Karantina); Penyesuaian Stok mengurangi Tersedia → Karantina → Perawatan. Serialized per unit (ditemukan / tidak). | §5.0; api-contract §5.5. |
| D-109 | **Penghitungan vs Review**: Penghitungan = isi hasil hitung + Simpan Sementara; "Selesai Hitung" pindah ke Review bila semua barang terisi. Review = selisih terlihat, hasil masih bisa diubah, Penyesuaian Stok aktif, lalu Finalisasi. | §5.0; api-contract §5.5. |
| D-110 | **Tab Daftar Stock Opname** = filter Status: Semua · Draf · Penghitungan · Review · Selesai · Batal (pola D-077). Kartu "Berjalan" = Penghitungan + Review. | §5.0. |
| D-111 | **Batal Stock Opname** hanya bila belum ada Penyesuaian Stok; setelah ada penyesuaian opname harus diselesaikan lewat Finalisasi. | §5.0; api-contract §5.5. |
| D-112 | **Penyesuaian Stok tidak dapat dibatalkan/diubah**; barang yang ketemu belakangan dikembalikan lewat Ditemukan Kembali (D-104). | §5.0; api-contract §5.5. |
| D-113 | **Ditemukan Kembali** berlaku untuk semua barang Hilang (Penyesuaian Opname maupun Hilang saat Pengembalian). Serialized: unit berlabel Hilang; Non-Serialized: maksimal sisa hilang di lokasi tsb. | §5.0; api-contract §5.5. |
| D-115 | **Cakupan Fase 7**: Dashboard + Laporan, memakai data/service yang sama. | §8.0. |
| D-116 | **Isi Dashboard**: 4 kartu (Total Stok, Tersedia, Sedang Keluar, Perawatan + Karantina), chart "Statistik Peralatan" (tren total stok, contoh pengguna), donut status stok, daftar Perlu Perhatian (transaksi terlambat, perawatan perlu tindakan, opname berjalan), Aktivitas Terbaru (10 terakhir). | §8.0; PRD §7.1. |
| D-117 | **Halaman Laporan**: satu halaman dengan tab Inventaris · Transaksi · Stock Opname · Perawatan; tiap tab berisi filter, kartu ringkasan, 2–3 chart, tabel data, Download CSV & PDF. Menjawab open question D-002 (desain Laporan). | §8.0. |
| D-118 | **Chart per tab**: Inventaris (tren total stok, donut status, batang per kategori); Transaksi (batang per bulan Peminjaman vs Penggunaan, donut status, 5 barang paling sering keluar); Stock Opname (batang hasil per opname sesuai/kurang/lebih, donut status); Perawatan (batang per bulan, donut hasil, garis biaya per bulan). | §8.0. |
| D-119 | **Periode laporan**: 6 Bulan Terakhir (default), 12 Bulan Terakhir, Tahun Ini, Tahun Lalu, Pilih Tanggal; chart tren dikelompokkan per bulan. | §8.0. |
| D-120 | **Filter laporan**: Periode + Lokasi + Kategori di semua tab, berlaku untuk kartu, chart, tabel, CSV, dan PDF. Tanpa filter status. | §8.0. |
| D-121 | **PDF laporan**: print browser A4 (Simpan sebagai PDF), tanpa library; isi lengkap (kop, judul, filter, ringkasan, chart, tabel data), tanpa tanda tangan. | §8.0. |
| D-122 | **CSV laporan**: data tabel tab aktif sesuai filter; format sama dengan export lain (pemisah ";" + BOM UTF-8). | §8.0. |
| D-123 | **Chart dibuat sendiri (SVG)**, tanpa library: garis, batang, donut; warna mengikuti tema aplikasi. | §8.0. |
| D-124 | **Interaksi chart**: hover/tap menampilkan angka & label (bulan); tanpa animasi berlebihan. | §8.0. |
| D-125 | **Detail kontrak Laporan & Dashboard disetujui** (api-contract §5.6 v1.5): (1) tab Inventaris – kartu & donut = kondisi stok saat ini, periode hanya untuk chart tren; (2) tanggal acuan periode: Transaksi = tanggal transaksi, Perawatan = tanggal perawatan, Stock Opname = awal periode (sama dengan filter daftar); (3) filter lokasi/kategori Transaksi/Perawatan/Opname = memuat ≥ 1 barang dari lokasi/kategori tsb.; (4) "Sedang Keluar" = dipinjam + digunakan; (5) 5 barang paling sering keluar = total unit keluar dalam periode, tanpa transaksi Batal; (6) kartu & chart Inventaris hanya varian aktif, tabel memuat aktif & nonaktif; (7) dropdown periode Dashboard: 6 Bulan Terakhir, 12 Bulan Terakhir, Tahun Ini (tanpa pilih tanggal); rentang laporan maks 24 bulan; (8) Aktivitas Terbaru dari semua menu, tiap baris menuju detailnya. | §8.0; api-contract §5.6. |
| D-126 | **Kartu AI Insight** di setiap tab Laporan, posisi kiri atas grid chart (chart lain bergeser, tinggi kartu sebaris sama). Saat ini selalu tampil **nonaktif** tanpa isi contoh; tidak ikut CSV/PDF. Rencana backend (Gemini tier gratis via GAS, generate harian, fallback nonaktif) masih dibahas (OQ-LOG-006). | §8.0. |
| D-127 | **AI Insight – cara kerja**: ringkasan **per tab** (Inventaris, Transaksi, Stock Opname, Perawatan) dibuat dalam **satu panggilan AI per hari**, tiap hari ±06.00 WIB lewat trigger GAS, dari data **6 bulan terakhir, semua lokasi** (tidak ikut filter halaman; kartu menuliskan periode & waktu dibuat). Tanpa tombol buat ulang di halaman; admin dapat menjalankan `buatInsightYdp()` dari editor. Tampil di Laporan saja. Penyedia: Gemini API tier gratis; **API key & nama model di Script Properties** (`GEMINI_API_KEY`, `GEMINI_MODEL`), tidak di kode/frontend. Kuota habis / gagal → kartu **nonaktif** (fallback). | §8.0; api-contract §5.6. |
| D-128 | **AI Insight – isi & data**: tiap tab 3–4 poin satu kalimat berisi angka + 1 saran tindakan, berlabel "Dibuat oleh AI" dan ajakan memeriksa angka. Data yang dikirim ke AI: angka agregat, kode/nama barang, nomor dokumen (transaksi/PR/SO); **tanpa nama peminjam, penanggung jawab, penyelenggara, pelaksana, atau nomor HP**. | §8.0; api-contract §5.6. |
| D-129 | **AI Insight – mode lokal**: `npm run dev` (mock) tidak memanggil AI; kartu nonaktif "Hanya tersedia di web app". | §8.0. |
| D-114 | **Detail kontrak Stock Opname disetujui** (api-contract §5.5 v1.4): (1) Mulai Hitung boleh lebih awal dari periode (tanggal mulai = hari ini); (2) stok sistem di-snapshot saat Mulai Hitung, saat Draf ditampilkan live; (3) Tambah Stok & Ditemukan Kembali ikut dikunci untuk barang yang sedang di-opname; (4) barang yang sedang dipinjam/dirawat boleh dipilih saat Draf (dengan peringatan), baru menghalangi saat Mulai; (5) varian nonaktif yang masih punya stok ikut dihitung; (6) satu varian di satu lokasi hanya boleh di satu opname Penghitungan/Review; (7) catatan per barang opsional, keterangan wajib hanya saat Penyesuaian Stok & Batal; (8) "Semua Peralatan di Lokasi" mengambil barang saat opname dibuat (bisa diubah lewat Edit selama Draf); (9) filter daftar Periode, Status, Lokasi – Penyelenggara lewat pencarian; (10) kolom Tanggal Mulai = awal periode, Tanggal Selesai = tanggal Finalisasi; (11) data contoh 5 opname (Selesai cocok, Selesai ada lebih, Review ada kurang, Draf, Batal) tanpa mengubah total stok 156. | §5.0; api-contract §5.5. |
