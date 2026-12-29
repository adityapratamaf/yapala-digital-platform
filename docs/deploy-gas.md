# Panduan Uji Deploy ke Google Apps Script
# YAPALA Digital Platform

| Informasi | Keterangan |
|---|---|
| Tujuan | Memastikan hasil build frontend dapat disajikan oleh Google Apps Script HtmlService (D-023) |
| Cakupan | Uji kompatibilitas layout, navigasi, dan responsive. **Bukan** backend; tidak ada Google Sheets/Drive. |
| Data | Aplikasi tetap memakai mock adapter (data simulasi di memory). |
| Prasyarat | Akun Google milik pengguna; project sudah di-build (`npm run build`) |

---

## 1. Build file tunggal

```bash
npm install
npm run build
```

Hasilnya satu file: `dist/index.html`, berisi seluruh JS, CSS, dan font Inter secara inline (D-021). Halaman demo komponen tidak ikut ter-build (D-027).

## 2. Buat project Apps Script

1. Buka <https://script.google.com> lalu pilih **New project**.
2. Beri nama project, misalnya `YDP Frontend Test`.
3. Ganti isi file `Code.gs` dengan kode di §3.
4. Tambah file HTML baru: **+ → HTML**, beri nama `index`. Apps Script akan menyimpannya sebagai `index.html`.
5. Hapus seluruh isi default `index.html`, lalu **paste seluruh isi `dist/index.html`**.
6. Klik **Save**.

## 3. Code.gs minimal

```javascript
/**
 * Uji deploy frontend YDP (D-023). Hanya menyajikan halaman; tidak ada backend.
 * createHtmlOutputFromFile dipakai (bukan template) agar isi bundle tidak dievaluasi
 * sebagai scriptlet Apps Script.
 */
function doGet() {
  return HtmlService.createHtmlOutputFromFile('index')
    .setTitle('YAPALA Digital Platform')
    // Wajib: HtmlService mengabaikan <meta name="viewport"> di file HTML (README §3.4).
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT);
}
```

## 4. Deploy sebagai Web App

1. Klik **Deploy → New deployment**.
2. Pada **Select type**, pilih **Web app**.
3. Isi **Execute as** dan **Who has access** sesuai kebutuhan uji. Untuk uji pribadi cukup **Only myself**.
4. Klik **Deploy**, berikan izin bila diminta, lalu buka **Web app URL**.

## 5. Checklist pemeriksaan

Periksa di browser desktop **dan** di HP:

| # | Pemeriksaan | Hasil yang diharapkan |
|---|---|---|
| 1 | Halaman terbuka | Dashboard tampil dengan sidebar hijau dan font Inter |
| 2 | Ikon | Semua ikon Lucide tampil (tidak kosong) |
| 3 | Navigasi | Klik setiap submenu Logistik; judul halaman dan breadcrumb berubah |
| 4 | Expand/collapse | Parent Logistik bisa dibuka-tutup |
| 5 | Menu "Segera" | Keanggotaan, Pendidikan, Kegiatan, Administrasi tampil disabled |
| 6 | User simulasi | Nama dan role tampil di kanan atas; dropdown terbuka |
| 7 | Mobile (HP) | Tampilan tidak mengecil (viewport benar), sidebar menjadi drawer via tombol menu |
| 8 | Tidak ada scroll horizontal | Halaman tidak bisa digeser ke samping |
| 9 | Console browser | Tidak ada error merah (Developer Tools → Console) |

Catatan perilaku yang **diharapkan** di GAS:
- Address bar browser **tidak** mengikuti perubahan hash karena web app berjalan di iframe. Akibatnya refresh halaman kembali ke Dashboard. Ini akan ditangani lewat location adapter (D-022) pada tahap backend.
- Data hanya simulasi dan kembali ke kondisi awal setelah reload.

## 6. Melaporkan hasil

Laporkan nomor checklist yang gagal beserta screenshot dan pesan error di console, bila ada.
