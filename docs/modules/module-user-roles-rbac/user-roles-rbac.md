# USER, ROLES & RBAC SPECIFICATION
# YAPALA Digital Platform

| Informasi | Keterangan |
|---|---|
| Dokumen | User, Roles & RBAC Specification |
| Versi | 1.0 – Draft konseptual |
| Status | Belum disetujui; keputusan bisnis masih perlu dikonfirmasi |
| Cakupan | Fondasi platform dan kebutuhan akses Module Logistik |
| Implementasi saat ini | Frontend only; authentication dan authorization produksi belum termasuk scope |

> **Penting — No Assumption Policy:** Dokumen ini memisahkan fakta yang sudah ditetapkan, rancangan teknis, dan usulan yang belum disetujui. Nama role dan matriks akses di bawah adalah kandidat untuk dibahas, bukan keputusan final. Jangan mengimplementasikan permission sebagai aturan bisnis final sebelum pemilik organisasi menyetujuinya.

---

## 1. Tujuan

Dokumen ini menjadi acuan untuk merancang pengelolaan user, role, permission, dan authorization pada YAPALA Digital Platform (YDP). Fondasi RBAC harus dapat digunakan oleh module yang tersedia sekarang maupun module lain yang mungkin ditambahkan kemudian.

Tujuan desain:
- Mengatur siapa yang dapat mengakses platform dan module tertentu.
- Memisahkan identitas user dari role dan permission.
- Mendukung penambahan module tanpa merombak seluruh mekanisme authorization.
- Memastikan pemeriksaan hak akses dilakukan di backend, bukan hanya dengan menyembunyikan elemen UI.
- Menyediakan jejak audit untuk perubahan akses yang penting.

## 2. Istilah dan Konsep

| Istilah | Definisi |
|---|---|
| User | Identitas akun seseorang yang menggunakan YDP. |
| Role | Kumpulan permission yang diberikan kepada user berdasarkan tanggung jawabnya. |
| Permission | Hak untuk melakukan satu tindakan tertentu pada resource/module tertentu. |
| RBAC | Role-Based Access Control; authorization ditentukan melalui role dan permission yang dimiliki user. |
| Authentication | Proses memastikan identitas user yang sedang login. |
| Authorization | Proses memeriksa apakah user boleh melakukan tindakan yang diminta. |
| Scope | Batas data atau organisasi yang boleh diakses user, jika pembatasan tersebut nantinya dibutuhkan. |
| Least privilege | User hanya memperoleh hak minimum yang diperlukan untuk tugasnya. |

Role bukan identitas user. Satu user dapat memiliki satu atau beberapa role hanya jika kebijakan multi-role disetujui. Permission adalah unit pemeriksaan akses; nama menu bukan pengganti permission.

## 3. Status Kebutuhan yang Sudah Diketahui

Hal berikut telah menjadi konteks baseline produk:
- Aktor konseptual yang pernah disebut: Administrator platform, Pengurus organisasi, Pengelola Logistik, dan Anggota/peminjam.
- Implementasi saat ini berfokus pada frontend Dashboard dan Module Logistik.
- Authentication dan authorization produksi belum diimplementasikan pada tahap frontend.
- Backend nantinya wajib memvalidasi authorization. Kontrol frontend hanya untuk pengalaman pengguna dan bukan security boundary.

Hal berikut **belum ditentukan**: siapa yang berwenang membuat akun, metode login, persetujuan akun, jumlah role, penamaan role final, pemberian role, masa aktif akun, multi-role, batasan data per unit/divisi/angkatan, serta matriks permission final.

## 4. Model Konseptual yang Direkomendasikan

Model teknis yang direkomendasikan untuk dipertimbangkan:

```text
User ──< UserRole >── Role ──< RolePermission >── Permission
```

Entitas konseptual:
- `USERS`: identitas dan status akun.
- `ROLES`: definisi role.
- `PERMISSIONS`: daftar permission granular.
- `USER_ROLES`: relasi user dengan role.
- `ROLE_PERMISSIONS`: relasi role dengan permission.
- `ACTIVITY_LOGS`: catatan aktivitas penting, termasuk perubahan akses.

Model relasional di atas mendukung multi-role secara teknis, tetapi **tidak berarti kebijakan multi-role telah disetujui**. Jika organisasi memilih satu role per user, aturan unik dan validasinya harus diterapkan sesuai keputusan tersebut.

### 4.1 Prinsip desain

1. **Deny by default:** akses ditolak jika permission tidak diberikan secara eksplisit.
2. **Least privilege:** jangan memberi akses luas hanya demi memudahkan penggunaan.
3. **Backend enforcement:** setiap endpoint/action sensitif wajib memeriksa permission.
4. **Separation of duties:** tindakan pembuat dan penyetuju dapat dipisahkan jika proses bisnis memerlukannya; kebutuhan ini belum diputuskan.
5. **Auditability:** perubahan role/permission dan tindakan sensitif perlu dapat ditelusuri.
6. **Module-aware:** permission menggunakan namespace module agar module baru dapat menambahkan permission sendiri.
7. **No implicit privilege:** role bernama Administrator tidak otomatis boleh melakukan semua hal kecuali cakupannya didefinisikan dan disetujui.

## 5. Kandidat Role untuk Didiskusikan

Tabel berikut adalah **opsi awal**, bukan daftar role final.

| Kandidat role | Gambaran tanggung jawab | Status |
|---|---|---|
| Platform Administrator | Mengelola konfigurasi platform dan akses lintas module. | Usulan; cakupan kewenangan perlu disetujui. |
| Organization Administrator / Pengurus | Mengelola kebutuhan administrasi organisasi sesuai mandat. | Usulan; batas kewenangan belum ditentukan. |
| Logistics Manager / Koordinator Logistik | Mengelola dan/atau meninjau proses Logistik. | Usulan; approval authority belum ditentukan. |
| Logistics Staff / Petugas Logistik | Menjalankan pencatatan operasional Logistik. | Usulan; tindakan yang diizinkan belum ditentukan. |
| Member / Anggota | Mengakses fungsi anggota, termasuk kemungkinan pengajuan peminjaman. | Usulan; hak akses anggota belum dikonfirmasi. |
| Auditor / Read-only Reviewer | Melihat data dan riwayat untuk kebutuhan pemeriksaan. | Usulan; kebutuhan dan cakupan belum dikonfirmasi. |

Jangan langsung membuat keenam role ini di sistem produksi. Organisasi perlu mengonfirmasi role mana yang benar-benar dibutuhkan, apakah beberapa kandidat digabung, dan apakah ada role lain.

## 6. Permission Naming Convention

Gunakan pola konsisten:

```text
<module>.<resource>.<action>
```

Contoh identifier teknis untuk dibahas:

| Permission | Arti |
|---|---|
| `platform.users.view` | Melihat daftar/detail user. |
| `platform.users.create` | Membuat user. |
| `platform.users.update` | Mengubah data user. |
| `platform.users.deactivate` | Menonaktifkan user. |
| `platform.roles.view` | Melihat role. |
| `platform.roles.manage` | Mengelola definisi role. |
| `platform.permissions.assign` | Memberikan/mencabut permission melalui role. |
| `logistics.equipment.view` | Melihat data peralatan. |
| `logistics.equipment.create` | Membuat data peralatan. |
| `logistics.equipment.update` | Mengubah data peralatan. |
| `logistics.equipment.archive` | Mengarsipkan data peralatan. |
| `logistics.loans.view` | Melihat data peminjaman. |
| `logistics.loans.create` | Membuat pengajuan/transaksi peminjaman. |
| `logistics.loans.update` | Mengubah data peminjaman sesuai aturan status. |
| `logistics.loans.return` | Memproses pengembalian. |
| `logistics.stock-opname.view` | Melihat sesi stock opname. |
| `logistics.stock-opname.create` | Membuat sesi stock opname. |
| `logistics.stock-opname.count` | Menginput hasil penghitungan. |
| `logistics.stock-opname.review` | Meninjau hasil dan selisih. |
| `logistics.stock-opname.approve` | Menyetujui stock opname. |
| `logistics.maintenance.view` | Melihat data perawatan. |
| `logistics.maintenance.create` | Membuat catatan/jadwal perawatan. |
| `logistics.maintenance.update` | Mengubah data perawatan. |
| `logistics.reports.view` | Melihat laporan Logistik. |
| `logistics.reports.export` | Mengekspor laporan. |

Daftar ini adalah contoh vocabulary permission, bukan konfirmasi bahwa seluruh tindakan tersebut harus tersedia. Permission `approve`, `archive`, `deactivate`, dan `manage` harus memiliki definisi perilaku yang jelas sebelum digunakan.

## 7. Matriks Akses Awal — Belum Disetujui

Matriks final belum dapat ditetapkan karena tanggung jawab setiap role belum dikonfirmasi. Gunakan tabel berikut sebagai template keputusan. `TBD` berarti belum diputuskan, bukan otomatis diizinkan.

| Resource / tindakan | Platform Admin | Pengurus | Koordinator Logistik | Petugas Logistik | Anggota | Auditor |
|---|---:|---:|---:|---:|---:|---:|
| Mengelola user | TBD | TBD | TBD | TBD | TBD | TBD |
| Mengelola role & permission | TBD | TBD | TBD | TBD | TBD | TBD |
| Melihat Peralatan | TBD | TBD | TBD | TBD | TBD | TBD |
| Membuat/mengubah Peralatan | TBD | TBD | TBD | TBD | TBD | TBD |
| Melihat Peminjaman | TBD | TBD | TBD | TBD | TBD | TBD |
| Mengajukan Peminjaman | TBD | TBD | TBD | TBD | TBD | TBD |
| Memproses Peminjaman | TBD | TBD | TBD | TBD | TBD | TBD |
| Memproses Pengembalian | TBD | TBD | TBD | TBD | TBD | TBD |
| Membuat Stock Opname | TBD | TBD | TBD | TBD | TBD | TBD |
| Menghitung Stock Opname | TBD | TBD | TBD | TBD | TBD | TBD |
| Review/approval Stock Opname | TBD | TBD | TBD | TBD | TBD | TBD |
| Mengelola Perawatan | TBD | TBD | TBD | TBD | TBD | TBD |
| Melihat Katalog | TBD | TBD | TBD | TBD | TBD | TBD |
| Melihat/Mengekspor Laporan | TBD | TBD | TBD | TBD | TBD | TBD |

**Catatan:** Katalog telah didefinisikan sebagai halaman read-only pada level UI. Siapa yang dapat melihatnya tetap perlu dipastikan. Read-only pada halaman tidak otomatis berarti seluruh user boleh mengaksesnya.

## 8. User Lifecycle — Belum Ditentukan

Siklus berikut hanya kerangka topik yang perlu diputuskan:

1. Pembuatan akun: self-registration, undangan, atau dibuat administrator?
2. Verifikasi identitas: email, nomor telepon, persetujuan pengurus, atau mekanisme lain?
3. Aktivasi akun: otomatis atau menunggu persetujuan?
4. Penetapan role: siapa yang boleh memberi/mencabut role?
5. Perubahan data: data profil apa yang boleh diubah user sendiri?
6. Penonaktifan: siapa yang boleh menonaktifkan akun dan apa dampaknya pada sesi aktif?
7. Penghapusan: apakah akun dihapus permanen atau dinonaktifkan/diarsipkan untuk menjaga audit trail?

Tidak boleh mengimplementasikan alur registrasi, approval akun, atau penghapusan permanen sebelum keputusan tersebut disetujui.

## 9. Authentication dan Session Security

Metode authentication belum dipilih. Pilihan yang perlu dibandingkan:
- Login email dan password yang dikelola aplikasi.
- Google Sign-In / Google Workspace, jika sesuai dengan akun yang digunakan anggota.
- Identity provider/SSO terpisah.

Hal teknis yang harus ditentukan saat memilih metode:
- Kebijakan password dan recovery jika menggunakan password lokal.
- MFA, jika diperlukan.
- Masa berlaku session/token dan mekanisme logout.
- Penanganan akun nonaktif.
- Perlindungan terhadap brute force dan credential abuse.
- Pengelolaan secret dan konfigurasi environment.

Jangan menyimpan password plaintext. Jika aplikasi mengelola credential sendiri, gunakan mekanisme hashing password yang sesuai standar dan library tepercaya. Jangan membuat algoritma hashing sendiri.

## 10. Data Scope dan Ownership

Belum diketahui apakah akses data perlu dibatasi berdasarkan divisi, angkatan, kelompok, kepengurusan, atau unit organisasi. Karena itu:
- Jangan menambahkan `division_id`, `generation_id`, atau scope lain tanpa kebutuhan yang dikonfirmasi.
- Jangan menganggap semua user dengan role sama boleh melihat seluruh data.
- Jika pembatasan scope dibutuhkan, definisikan relasi, aturan inheritance, dan pemeriksaan backend secara eksplisit.
- Uji akses lintas scope untuk mencegah IDOR (Insecure Direct Object Reference).

## 11. Frontend Requirements (Tahap Sekarang)

Karena tahap sekarang frontend only:
- Gunakan mock user dan mock role hanya untuk kebutuhan demonstrasi UI jika memang diperlukan.
- Tandai data/role simulasi sebagai mock; jangan menyajikannya seolah-olah authorization produksi sudah aktif.
- Komponen UI boleh menyesuaikan tampilan berdasarkan mock permission, tetapi ini bukan kontrol keamanan.
- Jangan membangun halaman administrasi user/role yang belum ada dalam UI reference atau belum disetujui.
- Jika halaman perlu menampilkan kondisi tanpa akses, gunakan state `Access denied`/`Tidak memiliki akses` hanya setelah perilaku UI tersebut disepakati.
- Pisahkan pemeriksaan tampilan melalui service/helper agar integrasi backend kelak tidak mengharuskan perubahan besar pada komponen.

## 12. Backend Authorization Requirements (Tahap Berikutnya)

Saat backend dikerjakan, minimal perlu:
- Memvalidasi identitas pada setiap request yang membutuhkan login.
- Memeriksa permission pada setiap endpoint/action yang dilindungi.
- Memvalidasi kepemilikan dan data scope di sisi server.
- Menolak akses secara default jika permission tidak ditemukan atau tidak dapat diverifikasi.
- Tidak mempercayai `role`, `user_id`, atau permission yang dikirim dari client sebagai bukti otorisasi.
- Mencatat perubahan role/permission dan tindakan administratif penting ke audit log.
- Menguji positive dan negative authorization cases.

Contoh pola pemeriksaan konseptual:

```text
Request
  -> Authenticate user
  -> Load effective permissions
  -> Check required permission
  -> Check resource ownership / data scope (if applicable)
  -> Execute operation
  -> Record audit event (when required)
```

## 13. Audit dan Riwayat Perubahan Akses

Peristiwa yang perlu dipertimbangkan untuk dicatat:
- User dibuat, diubah, dinonaktifkan, atau diaktifkan kembali.
- Role diberikan atau dicabut dari user.
- Permission role ditambah atau dicabut.
- Perubahan konfigurasi authorization.
- Percobaan akses yang ditolak untuk operasi sensitif, jika diperlukan.

Detail audit yang direkomendasikan untuk ditinjau: actor, target, action, timestamp, before/after value yang aman, dan reason jika kebijakan mewajibkannya. Retention period dan siapa yang dapat melihat audit log belum ditentukan.

## 14. Test Cases Minimum

Setelah matriks akses disetujui, siapkan pengujian untuk:
- User tanpa login mengakses endpoint yang dilindungi.
- User login tanpa permission melakukan tindakan terlarang.
- User dengan permission yang tepat melakukan tindakan yang diizinkan.
- User nonaktif menggunakan session lama.
- User mencoba mengakses resource milik scope lain (jika scope diterapkan).
- User mencoba mengubah role/permission tanpa hak.
- Perubahan role berlaku sesuai kebijakan session/cache yang ditentukan.
- UI menyembunyikan/menonaktifkan kontrol sesuai permission, sementara backend tetap menolak request ilegal.

## 15. Pertanyaan Keputusan yang Wajib Dijawab

Pertanyaan berikut harus dijawab oleh pemilik organisasi sebelum RBAC final dan backend authorization dibuat.

| ID | Pertanyaan | Opsi yang perlu dipilih | Rekomendasi awal (bukan keputusan) |
|---|---|---|---|
| RBAC-01 | Siapa saja kategori user YDP? | Hanya pengurus dan anggota; atau termasuk alumni/pembina/pihak lain. | Mulai dari kategori yang benar-benar akan menggunakan sistem pada fase Logistik. |
| RBAC-02 | Role apa yang dibutuhkan? | Gunakan kandidat pada Bagian 5; gabungkan; atau definisikan role lain. | Validasi berdasarkan tanggung jawab nyata, bukan jabatan yang sekadar mirip. |
| RBAC-03 | Apakah satu user boleh memiliki lebih dari satu role? | Satu role; multi-role. | Multi-role fleksibel, tetapi perlu aturan konflik dan pencabutan yang jelas. |
| RBAC-04 | Siapa yang membuat akun? | Admin; undangan; registrasi mandiri; sinkronisasi sumber lain. | Undangan/admin-created lebih mudah dikendalikan untuk sistem organisasi tertutup, jika sesuai proses YAPALA. |
| RBAC-05 | Siapa yang menetapkan role? | Platform Admin; Pengurus; delegasi tertentu. | Batasi kepada pihak yang ditunjuk resmi dan audit setiap perubahan. |
| RBAC-06 | Metode login apa? | Email/password; Google Sign-In; SSO/provider lain. | Pilih berdasarkan akun yang benar-benar dimiliki dan digunakan anggota. |
| RBAC-07 | Apakah perlu approval akun? | Tidak; approval pengurus; approval admin; lainnya. | Jangan menambahkan approval jika proses organisasi tidak membutuhkannya. |
| RBAC-08 | Apakah akses data dibatasi berdasarkan unit/angkatan/divisi? | Tidak; ya, berdasarkan satu atau beberapa scope. | Terapkan hanya jika ada kebutuhan kerahasiaan atau tanggung jawab data yang jelas. |
| RBAC-09 | Siapa yang boleh menyetujui stock opname? | Koordinator; Pengurus; petugas berbeda; belum perlu approval. | Jika approval diwajibkan, pertimbangkan pemisahan pencatat dan penyetuju. |
| RBAC-10 | Siapa yang boleh memproses peminjaman/pengembalian? | Petugas; koordinator; anggota mandiri; kombinasi. | Sesuaikan dengan alur operasional yang benar-benar berjalan. |
| RBAC-11 | Apakah anggota dapat melihat inventaris dan laporan? | Tidak; katalog saja; data tertentu; seluruh data. | Berikan akses minimum yang mendukung kebutuhan anggota. |
| RBAC-12 | Siapa yang dapat melihat audit log? | Platform Admin; Pengurus; Auditor; kombinasi. | Batasi karena audit dapat memuat aktivitas administratif. |
| RBAC-13 | Bagaimana akun yang tidak aktif? | Nonaktif; arsip; hapus permanen. | Nonaktif/arsip biasanya lebih menjaga keterlacakan transaksi historis. |
| RBAC-14 | Apakah role bersifat global atau per module? | Global; module-specific; kombinasi. | Role dapat dikelola terpusat, dengan permission granular per module. |

Rekomendasi pada tabel adalah bahan diskusi. Tidak satu pun dianggap disetujui sampai dikonfirmasi.

## 16. Decision Log

Catat keputusan yang telah disetujui pada tabel ini. Jangan mengubah status `Open` menjadi `Approved` berdasarkan rekomendasi AI atau asumsi implementer.

| ID | Keputusan | Status | Disetujui oleh | Tanggal | Catatan |
|---|---|---|---|---|---|
| RBAC-01 s.d. RBAC-14 | Lihat pertanyaan pada Bagian 15 | Open | — | — | Menunggu konfirmasi organisasi. |

## 17. Instruksi untuk AI Coding Agent

- Baca `README.md`, `docs/PRD.md`, `docs/modules/module-logistik.md`, dan dokumen ini sebelum mengubah struktur user/role/permission.
- Jangan menganggap kandidat role, contoh permission, atau rekomendasi sebagai requirement final.
- Jangan membuat halaman CRUD user/role, login, registrasi, approval akun, atau permission matrix produksi tanpa persetujuan eksplisit.
- Jangan mengarang nama jabatan, status akun, workflow, scope organisasi, atau hak akses.
- Jika kebutuhan belum jelas, jelaskan konteks yang belum diketahui, berikan pilihan beserta trade-off dan rekomendasi, lalu minta konfirmasi.
- Jika pekerjaan frontend lain tidak bergantung pada keputusan RBAC, lanjutkan pekerjaan yang sudah jelas dan catat pertanyaan RBAC sebagai `OPEN QUESTION`.
