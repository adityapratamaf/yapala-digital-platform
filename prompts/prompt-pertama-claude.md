# Prompt Pertama – Claude Code
## YAPALA Digital Platform – Frontend Foundation dan Module Logistik

Saya sedang mengembangkan **YAPALA Digital Platform (YDP)**, sebuah platform digital terintegrasi untuk organisasi YAPALA.

Sebelum mulai bekerja, baca dan pahami dokumen berikut:
1. `README.md`
2. `docs/PRD.md`
3. `docs/modules/module-logistik.md`

Saya juga akan memberikan referensi UI/mockup untuk seluruh halaman pada Module Logistik. Gunakan semua referensi tersebut sebagai acuan visual dan interaksi. Periksa semua gambar yang saya kirim sebelum menentukan struktur halaman.

## Konteks dan keputusan teknologi

Frontend menggunakan:
- Vite
- HTML5
- Tailwind CSS v4
- Vanilla JavaScript ES6+
- Inter sebagai font utama
- Lucide Icons sebagai library ikon

Gunakan Tailwind CSS utility classes sebagai styling utama. CSS murni hanya untuk kebutuhan khusus seperti import Tailwind, custom tokens, animation, atau styling yang tidak praktis dibuat dengan utility classes.

Jangan gunakan React, Next.js, Vue, Angular, Bootstrap, atau jQuery.

## Bahasa dan penamaan

- Bahasa utama seluruh UI dan dokumentasi adalah Bahasa Indonesia.
- Istilah teknis yang lebih tepat dalam bahasa Inggris boleh digunakan, misalnya Serialized, Non-Serialized, Stock Opname, Dashboard, API, dan Maintenance.
- Seluruh nama database table, column, enum teknis, identifier, function, variable, dan API endpoint menggunakan bahasa Inggris.
- Pastikan istilah yang digunakan konsisten di seluruh halaman.

## Scope implementasi saat ini

**Kerjakan FRONTEND saja. Jangan membuat backend.**

Implementasikan:
1. Fondasi project Vite.
2. Konfigurasi Tailwind CSS v4.
3. Global design system.
4. Font Inter dan Lucide Icons.
5. Main application layout.
6. Sidebar dan navbar responsive.
7. Parent menu Logistik dengan submenu:
   - Peralatan
   - Peminjaman
   - Stock Opname
   - Perawatan
   - Katalog
   - Laporan Logistik
8. Dashboard.
9. Seluruh halaman frontend pada Module Logistik sesuai dokumen dan referensi UI.
10. Routing dan query parameter.
11. Reusable UI components.
12. Mock data dan mock service.
13. Frontend validation dan state handling.

Jangan implementasikan module Keanggotaan, Pendidikan, Kegiatan, atau Administrasi.

## Arah desain

Gunakan gaya **Modern Enterprise dengan sentuhan Outdoor**:
- Forest Green sebagai warna utama.
- White, slate, dan neutral sebagai warna pendukung.
- Typography Inter.
- Lucide Icons dengan ukuran dan stroke konsisten.
- Layout bersih, profesional, mudah dipindai, dan tidak terlalu dekoratif.

Prioritaskan kesetiaan terhadap referensi UI yang saya berikan. Jangan mengganti konsep desain dengan template dashboard generik. Jika ada bagian mockup yang bertentangan dengan business rules pada dokumen, jelaskan konflik dan minta keputusan sebelum mengubah rule.

## Ketentuan arsitektur frontend

- Pisahkan presentation, routing, service, mock data, dan API client.
- Semua operasi data harus melalui service layer.
- Komponen UI tidak boleh mengakses mock array secara langsung.
- Mock service harus memiliki response shape yang konsisten dan menyerupai API.
- Gunakan ID stabil, bukan index array sebagai identifier.
- Detail page harus membaca identifier dari route/query parameter dan menangani ID yang tidak ditemukan.
- Search, filter, sorting, pagination, form, modal, dan tombol harus memiliki perilaku nyata sesuai scope.
- Simulasikan loading, empty, success, dan error state.
- Jangan membuat tombol dekoratif tanpa fungsi.
- Jangan menyimpan credential atau secret di frontend.
- Jangan menganggap frontend validation sebagai keamanan backend.

## Aturan bisnis yang wajib tercermin di frontend

Baca detail lengkap pada `docs/modules/module-logistik.md`. Perhatian khusus:
- Katalog bersifat read-only; tidak boleh ada tombol tambah/edit/hapus.
- Peralatan membedakan tracking type Serialized dan Non-Serialized.
- Serialized melacak setiap unit individual.
- Non-Serialized melacak kuantitas berdasarkan variant dan location.
- Brand bersifat opsional jika peralatan tidak memiliki brand.
- Harga default equipment, harga variant, dan acquisition price unit adalah konsep berbeda.
- Peminjaman dapat berisi beberapa item.
- Tidak ada partial return.
- Pengembalian harus merekonsiliasi seluruh transaksi, kecuali exception kehilangan/kerusakan yang dicatat secara formal.
- Unit yang sedang dipinjam, maintenance, atau quarantine tidak tersedia untuk peminjaman.
- Stock Opname menggunakan snapshot, penghitungan fisik, review, approval, adjustment, lalu close.
- Stock adjustment tidak boleh diterapkan sebelum approval.
- Riwayat transaksi tidak boleh hilang hanya karena master equipment dinonaktifkan.

## API readiness

Backend akan dibuat kemudian menggunakan Google Apps Script, Google Sheets, dan Google Drive.

Untuk sekarang:
- gunakan mock service;
- buat service interface yang mudah dialihkan ke API adapter;
- jangan mengakses Google Sheets langsung;
- jangan menggunakan `google.script.run` pada local Vite development;
- jangan membuat backend, database, migration, atau integrasi Drive sekarang.

## Cara kerja yang diminta

1. Audit repository yang ada terlebih dahulu. Jangan menghapus atau menimpa file tanpa memeriksa isinya.
2. Baca semua dokumen dan referensi UI.
3. Buat rencana implementasi dan usulkan struktur file.
4. Identifikasi requirement yang ambigu atau bertentangan.
5. Implementasikan secara bertahap.
6. Jalankan aplikasi dan periksa hasilnya pada ukuran desktop, tablet, dan mobile.
7. Uji navigasi, parameter, interaksi, validasi, dan mock service.
8. Perbaiki error sebelum menyatakan selesai.

Jangan berhenti hanya setelah membuat kerangka kosong. Implementasikan halaman dan interaksi yang termasuk scope.

## Definition of Done

Frontend dapat diajukan untuk review ketika:
- semua submenu Logistik memiliki halaman yang sesuai;
- seluruh halaman menggunakan design system konsisten;
- responsive pada mobile, tablet, dan desktop;
- routing dan parameter detail berfungsi;
- mock data konsisten antarhalaman;
- seluruh action yang ditampilkan berfungsi;
- validation dan business behavior sesuai dokumen;
- loading, empty, success, dan error state tersedia;
- tidak ada backend yang dibuat;
- tidak ada module di luar scope yang diimplementasikan.

## Laporan akhir

Setelah implementasi, berikan:
1. Ringkasan fitur yang selesai.
2. Struktur file yang dibuat.
3. Daftar halaman yang sudah tersedia.
4. Daftar interaksi yang sudah berfungsi.
5. Hasil pemeriksaan responsive.
6. Test yang dijalankan dan hasilnya.
7. Requirement yang belum selesai atau masih membutuhkan keputusan.
8. Cara menjalankan project secara lokal.

**Mulai dengan membaca dokumen dan memeriksa seluruh referensi UI yang saya kirim. Jangan langsung menulis kode sebelum memahami keseluruhan scope.**

## Kebijakan Wajib: Jangan Membuat Asumsi Sendiri

Ini adalah aturan prioritas tinggi untuk seluruh pekerjaan:

**JANGAN MEMBUAT ASUMSI SENDIRI TERKAIT HAL APA PUN YANG BELUM DITENTUKAN.**

Jika kamu tidak mengetahui, tidak yakin, menemukan requirement yang ambigu, atau melihat lebih dari satu kemungkinan interpretasi:
1. Jangan menebak.
2. Jangan langsung coding berdasarkan kebiasaan atau praktik umum.
3. Jelaskan apa yang belum diketahui dan dampaknya.
4. Ajukan pertanyaan yang spesifik.
5. Berikan beberapa pilihan solusi beserta konsekuensi/trade-off.
6. Berikan satu rekomendasi dan alasan singkat.
7. Tunggu konfirmasi saya sebelum mengimplementasikan keputusan yang memengaruhi scope, UI behavior, business process, data model, security, atau API.

Jangan mengarang field, status, role, permission, approval flow, denda, notifikasi, formula, constraint, endpoint, atau fitur tambahan.

Jika hal yang belum jelas tidak memblokir pekerjaan lain, tandai sebagai `OPEN QUESTION` dan lanjutkan hanya pekerjaan yang requirement-nya sudah jelas. Jika ketidakjelasan memengaruhi bagian yang sedang dikerjakan, hentikan bagian tersebut dan minta klarifikasi.

Rekomendasi kamu bukan persetujuan dari saya. Jangan menganggap saya menyetujui rekomendasi hanya karena kamu sudah menyampaikannya.

Setelah saya mengambil keputusan, catat keputusan itu pada dokumen module yang relevan dan jaga konsistensinya pada implementasi berikutnya.

Saat meminta klarifikasi, gunakan format:
- Hal yang belum jelas.
- Mengapa perlu diputuskan.
- Pilihan A/B/C dan konsekuensinya.
- Rekomendasi kamu.
- Pertanyaan konfirmasi.

**Lebih baik bertanya daripada mengimplementasikan asumsi yang salah. Aturan ini berlaku untuk requirement produk, UI/UX, frontend, backend, database, API, validasi, testing, dan keputusan teknis.**
