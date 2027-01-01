# Panduan Deploy ke Google Apps Script
# 

| Informasi | Keterangan |
|---|---|
| Versi | 2 – spike backend (D-061) |
| Cara kirim kode | `clasp` (CLI resmi Google) – `npm run gas:push` |
| Transport FE ↔ BE | `google.script.run` → fungsi `api(operation, payloadJson)` (OQ-001 → D-061) |
| Database | Google Sheets, dibuat otomatis oleh `setupYdp()` |
| Akses | Hanya pemilik (`Execute as: Me`, `Who has access: Only myself`) – login/role belum dibuat |
| Prasyarat | Node.js, akun Google pemilik, project sudah `npm install` |

> Panduan versi 1 (uji deploy Fase 1 dengan copy-paste manual) digantikan panduan ini.

---

## 1. Persiapan sekali saja

1. **Aktifkan Apps Script API** untuk akunmu: buka <https://script.google.com/home/usersettings> → *Google Apps Script API* → **On**.
2. **Login clasp** dari folder project:
   ```bash
   npx clasp login
   ```
   Browser akan terbuka; login dengan akun Google pemilik dan izinkan. Kredensial disimpan di folder home komputer (bukan di repo).
3. **Hubungkan ke project Apps Script.** Pilih salah satu:
   - **Memakai project uji Fase 1 (URL web app tetap sama):** buka project di <https://script.google.com> → ⚙ *Project Settings* → salin **Script ID**, lalu buat file `.clasp.json` di root repo:
     ```json
     { "scriptId": "PASTE_SCRIPT_ID_DI_SINI", "rootDir": "dist/gas" }
     ```
   - **Project baru:**
     ```bash
     npm run gas:build
     npx clasp create --type webapp --title "YDP Logistik" --rootDir dist/gas
     ```
   `.clasp.json` sudah masuk `.gitignore` (berisi Script ID milikmu).

> ⚠️ `clasp push` **mengganti seluruh file** di project Apps Script dengan isi `dist/gas/`. File lama dari uji Fase 1 (`Code.gs`, `index.html`) akan tertimpa – ini memang diharapkan.

## 2. Kirim kode

```bash
npm run gas:push
```

Perintah ini: build frontend single-file → bundle backend (`Server.js`) → susun `dist/gas/` → `clasp push`.

Isi `dist/gas/`:

| File | Asal | Fungsi |
|---|---|---|
| `index.html` | `dist/index.html` | Frontend (D-021) |
| `Server.js` | bundle `src/gas/server/index.js` | Logika bisnis (sama dengan mock) + pemetaan sheet |
| `Code.js` | `src/gas/Code.js` | `doGet()` dan `api()` |
| `Setup.js` | `src/gas/Setup.js` | `setupYdp()` |
| `appsscript.json` | `src/gas/appsscript.json` | Zona waktu, runtime V8, akses web app |

## 3. Siapkan database (sekali)

1. Buka project di editor Apps Script (`npx clasp open-script` atau lewat <https://script.google.com>).
2. Pilih file **Setup.js** → fungsi **`setupYdp`** → **Run**.
3. Izinkan akses (Google Sheets & Drive).
4. Lihat *Execution log*: tercetak URL spreadsheet **"YDP Logistik – Data"**. Spreadsheet berisi sheet:
   `CATEGORIES, BRANDS, UOMS, LOCATIONS, EQUIPMENT, EQUIPMENT_VARIANTS, EQUIPMENT_UNITS, STOCK_BALANCES, STOCK_TRANSACTIONS, CHANGE_LOGS` – terisi data contoh yang sama dengan mock.

`setupYdp()` aman dijalankan ulang: tidak menimpa data yang sudah ada.

### Menambah sheet baru tanpa menghapus data

Bila versi baru menambah **sheet baru** (mis. **Fase 4**: `TRANSACTIONS`, `TRANSACTION_LINES`, `TRANSACTION_HISTORY`; **Fase 5**: `MAINTENANCES`, `MAINTENANCE_LINES`, `MAINTENANCE_HISTORY`; **Fase 6**: `STOCK_OPNAMES`, `STOCK_OPNAME_LINES`, `STOCK_OPNAME_HISTORY`), cukup jalankan **`setupYdp`** lagi setelah `npm run gas:push`. Sheet yang belum ada dibuat (kosong); data lain tidak diubah. Sebelum itu web app menampilkan pesan "Sheet … tidak ditemukan".

Data contoh transaksi (6 transaksi), perawatan (6 perawatan, D-096), dan stock opname (5 opname, D-114) hanya ikut terisi pada spreadsheet baru atau setelah **`resetDataContohYdp`** (menghapus seluruh data).

### Reset data contoh (bila format data contoh berubah)

Bila struktur atau format data contoh berubah (mis. **D-062**: format kode katalog `CLB-001`), jalankan fungsi **`resetDataContohYdp`** (file *Setup.js*) **setelah** `npm run gas:push`.

> ⚠️ Fungsi ini **menghapus seluruh data** di semua sheet YDP lalu mengisi ulang data contoh. Hanya untuk tahap spike/pengembangan – jangan dijalankan bila spreadsheet sudah berisi data asli.

## 4. Deploy web app

- **Project lama (URL tetap):** *Deploy → Manage deployments* → ✏ pada deployment yang ada → *Version: New version* → **Deploy**.
- **Project baru:** *Deploy → New deployment* → *Web app* → Execute as **Me**, Who has access **Only myself** → **Deploy**.

Setiap kali `npm run gas:push`, ulangi langkah ini (New version) agar URL web app memakai kode terbaru. Untuk uji cepat tanpa membuat versi, gunakan URL *Test deployment* (`/dev`).

## 5. Checklist spike

| # | Uji | Yang diharapkan |
|---|---|---|
| 1 | Buka web app | Navbar menampilkan **email Google-mu** (bukan "Pengguna simulasi") |
| 2 | Inventaris | Daftar & kartu statistik tampil dari Google Sheets (15 varian) |
| 3 | Katalog | Daftar, tab Kategori/Merek/Satuan, dan Detail tampil |
| 4 | Tambah Inventaris | Setelah simpan, baris baru muncul di sheet `EQUIPMENT`, `EQUIPMENT_VARIANTS`, `STOCK_BALANCES`/`EQUIPMENT_UNITS`, `STOCK_TRANSACTIONS`, `CHANGE_LOGS` |
| 5 | Edit Inventaris | Perubahan tersimpan di sheet; riwayat perubahan bertambah |
| 6 | Nonaktifkan / Aktifkan | Kolom `is_active` berubah |
| 7 | Tambah Stok | Saldo/unit bertambah, ledger `STOCK_TRANSACTIONS` bertambah |
| 8 | Konflik edit | Buka Edit varian yang sama di 2 tab, simpan di tab pertama, lalu simpan di tab kedua → muncul pesan **data sudah berubah** |
| 9 | Refresh | Data tetap ada setelah reload (bukan lagi memory) |
| 10 | Kecepatan | Catat kira-kira waktu muat daftar & simpan (lihat *Executions* di editor) |
| 11 | Transaksi (Fase 4) | Buat peminjaman → baris baru di `TRANSACTIONS` & `TRANSACTION_LINES`; stok varian pindah ke Peminjaman (`STOCK_BALANCES` / `EQUIPMENT_UNITS`) |
| 12 | Pengembalian | Kembalikan dengan 1 rusak & 1 hilang → transaksi Selesai; stok Perawatan bertambah; ledger `STOCK_TRANSACTIONS` berisi `LOSS` |
| 13 | Perawatan (Fase 5) | Tambah perawatan status Berjalan → baris baru di `MAINTENANCES` & `MAINTENANCE_LINES`; stok Tersedia pindah ke Perawatan |
| 14 | Selesaikan Perawatan | Hasil 1 Layak & 1 Dihapuskan → status Selesai; stok Tersedia bertambah; ledger `STOCK_TRANSACTIONS` berisi `DISPOSAL` |
| 15 | Stock Opname (Fase 6) | Buat opname (Draf) → baris baru di `STOCK_OPNAMES` & `STOCK_OPNAME_LINES`; Mulai Hitung → barang tidak muncul di pilihan Transaksi/Perawatan |
| 16 | Penyesuaian & Finalisasi | Isi hasil kurang 1 → Selesai Hitung → Sesuaikan Stok → Finalisasi: stok berkurang 1, ledger berisi `OPNAME_ADJUSTMENT`; Ditemukan Kembali di Detail Inventaris → ledger `FOUND`, stok kembali |
| 17 | Dashboard & Laporan (Fase 7) | Dashboard menampilkan kartu, chart Statistik Peralatan, Perlu Perhatian, Aktivitas Terbaru; Laporan tiap tab menampilkan chart & tabel; Download CSV terunduh; Download PDF membuka dialog print. Tidak ada sheet baru untuk laporan (read-only); AI Insight memakai sheet `AI_INSIGHTS` |
| 18 | AI Insight | Setelah langkah §7, jalankan `buatInsightYdp` → sheet `AI_INSIGHTS` berisi baris status `OK`; kartu AI Insight di Laporan menampilkan poin & saran. Isi `GEMINI_MODEL` dengan nama salah → baris `FAILED`, kartu nonaktif |

Laporkan nomor yang gagal beserta screenshot / pesan di *Executions* (editor Apps Script → ▶ Executions).

## 6. Catatan perilaku

- Address bar browser tidak mengikuti hash karena web app berjalan di iframe; refresh kembali ke Dashboard (D-022, belum disambungkan).
- `npm run dev` / `preview` tetap memakai **mock** (data di memory). Adapter dipilih otomatis (D-061).
- Setiap request membaca seluruh sheet; operasi tulis dikunci `LockService` dan menulis ulang sheet yang berubah. Cukup untuk spike; perlu dioptimalkan untuk produksi (temuan spike).

## 7. AI Insight Laporan (D-127 s.d. D-129)

Ringkasan AI dibuat server sekali sehari (±06.00 WIB) dan hanya dibaca halaman Laporan. API key **tidak pernah** disimpan di kode, repo, atau frontend.

1. Buat API key gratis di **Google AI Studio** (menu *Get API key*). Jangan menempelkan key di chat, file project, atau commit.
2. Di AI Studio, catat nama model **Flash** gratis yang tersedia (nama model bisa berubah dari Google).
3. Setelah `npm run gas:push`, jalankan **`setupYdp`** sekali agar sheet baru `AI_INSIGHTS` dibuat (data lain tidak diubah).
4. Editor Apps Script → ⚙ *Project Settings* → *Script Properties* → tambahkan:
   - `GEMINI_API_KEY` = key dari langkah 1
   - `GEMINI_MODEL` = nama model dari langkah 2
5. Pilih file **Insight.js** → jalankan **`buatInsightYdp`** sekali. Google akan meminta izin ulang karena ada izin baru di `appsscript.json` (`oauthScopes`: Sheets, *connect to an external service*, *manage triggers*, email) → **Review permissions** → pilih akun → **Allow**. Cek sheet `AI_INSIGHTS`: status `OK` berarti berhasil; `FAILED` berisi alasan di kolom `error`.
6. Jalankan **`pasangTriggerInsightYdp`** sekali → ringkasan dibuat otomatis tiap hari. Untuk mematikan: **`hapusTriggerInsightYdp`**.

Catatan:
- Bila kuota gratis habis / key salah / jawaban AI tidak valid, baris hari itu `FAILED` dan kartu AI Insight **nonaktif** sampai pembuatan berikutnya berhasil.
- Data yang dikirim ke Gemini: angka agregat, kode/nama barang, nomor dokumen – **tanpa nama orang dan nomor HP** (D-128). Pada tier gratis, Google dapat memakai data untuk perbaikan produknya.
- Sheet `AI_INSIGHTS` menyimpan maks. 30 baris terakhir; `resetDataContohYdp` ikut mengosongkannya.
