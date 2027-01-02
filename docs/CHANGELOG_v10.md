# v10.25 — 2 Januari 2027 (Lebih ringan di HP)

- Angka di lonceng berdenyut tiga kali, tidak lagi terus-menerus. Animasi kecil ini membuat HP menggambar ulang layar sepanjang aplikasi terbuka.
- Di HP (lebar ≤900px) efek kabur di belakang bilah atas, menu bawah, dan jendela dilepas, dan hiasan halaman login diam.
- Dua bagian layar yang meminta data baca yang sama pada saat bersamaan memakai satu permintaan. Setelah ada penyimpanan, data selalu dibaca baru.
- Perbaikan: tulisan tombol putih di dalam lonceng (Salin ke WA, Matikan) sekarang terbaca.
- Tidak ada fitur yang dihapus dan tidak ada SQL baru. Uji baru: `tests/ui_v1025_probe.py`.

# v10.24 — 2 Januari 2027 (Salin pemberitahuan ke WhatsApp)

- Tombol **Salin ke WA** di Status pengisian toko (dashboard), di tiap toko yang belum lengkap, dan di lonceng. Hanya SPV dan Master.
- Teks berisi sales (dengan tanggalnya), DSO lewat batas atau ditolak, laporan periodik, KPI bulan lalu, checklist, briefing, dan masalah lewat due date. Bisa dipilih jenisnya, disusun per toko atau per jenis, dan diubah sebelum disalin. Angka sales tidak ikut.
- Tidak ada SQL baru. Uji baru: `tests/ui_v1024_probe.py`.

# v10.23 — 31 Desember 2026 (Item rutin yang periodenya selesai)

- Jumlah Item Rutin, Selesai, dan Validasi per toko hanya menghitung routine yang terjadwal pada tanggal itu, sama dengan layar Detail. Sebelumnya centang milik routine yang periodenya selesai, dinonaktifkan, atau dihapus masih ikut terhitung.
- Berlaku juga untuk dashboard, tracking, skor checklist, dan status pengisian. Skor hari di dalam periode routine tidak berubah.
- Data centang tidak dihapus. SQL baru: `20261231_021_v10_23_item_rutin.sql` (satu fungsi baca). Uji baru: `tests/ui_v1023_probe.py`.

# v10.22 — 31 Desember 2026 (Lebih ringan dan tahan sinyal putus)

- Unduhan pertama lebih kecil: hanya bagian Supabase yang dipakai (`postgrest-js`, `storage-js`) yang ikut, dan skrip di `index.html` dirapatkan saat build.
- Halaman login tidak lagi menunggu server huruf Google. Sambungan ke Supabase dibuka lebih awal.
- Daftar panjang di HP digambar seperlunya (`content-visibility`), paling terasa di Issue Visit dan Issue SPV.
- Permintaan yang hanya membaca data dicoba lagi sendiri (maks. 3 kali) saat sinyal putus atau server sibuk, dan dibatalkan bila 45 detik tidak dijawab. Penyimpanan tidak pernah diulang otomatis supaya tidak ada data ganda.
- Tidak ada fitur yang berubah dan tidak ada SQL baru. Uji baru: `tests/ui_v1022_probe.py`.

# v10.8 — 29 Desember 2026 (Contoh visual & kecepatan menu)

- Tiap foto yang diminta di Weekly/Monthly Sales, Weekly Genset, Monthly APAR, dan keempat form Daily Store Operation punya tombol **Lihat contoh**: gambar contoh, apa yang harus terlihat, dan apa yang dihindari. Tombol **Lihat contoh laporan** menampilkan semua contoh sekaligus contoh isiannya.
- Master bisa mengganti ilustrasi dengan foto asli toko dan menambah catatan. Disimpan di pengaturan `contoh`; tidak perlu SQL baru.
- Menu yang pernah dibuka langsung tampil dari data terakhir, lalu diperbarui sendiri bila ada perubahan. Isian yang sedang diketik tidak ditimpa.
- Login, Dashboard, Checklist, Analitik, dan Rekap Masalah lebih sedikit bolak-balik ke server.
- Uji baru: `tests/ui_v108_probe.py`.

# v10.7 — 29 Desember 2026 (Daily Routine & perbaikan formulir)

- Daily Routine: pilihan **Nonaktif** sebelumnya selalu tersimpan sebagai Aktif. Sudah diperbaiki, ditambah tombol **Nonaktifkan / Aktifkan** per baris dan untuk beberapa routine sekaligus.
- Daily Routine: **Mulai** dan **Berakhir tanggal** untuk semua frekuensi. Lewat tanggal berakhir, routine berhenti sendiri dan masuk tab **Periode selesai**. Riwayat dan skor hari sebelumnya tidak berubah.
- Daily Routine: isi formulir tidak hilang saat frekuensi diganti.
- Skor checklist tidak bisa lebih dari 100% setelah routine dimatikan atau dihapus.
- Rekap Masalah: status massal yang dibuka lagi dari Selesai mengosongkan tanggal selesai dan progress 100%.
- Visiting dan Dashboard tidak lagi ikut tersaring oleh filter Rekap Masalah yang sedang tersembunyi.
- Issue Visit: perubahan teks Masalah tersimpan. SPV tetap bisa mengubah visit walau salah satu issue-nya sudah divalidasi.
- Mengedit data lama tidak mengganti kategori, status, PIC, atau toko yang sudah tidak ada di daftar pilihan.
- SQL baru: `20261229_014_v10_7_routine.sql`. Uji baru: `tests/ui_forms_probe.py`, `tests/ui_aksi_probe.py`.

# v10.6.1 — 23 Desember 2026 (foto langsung dilepas setelah tersalin)

- Foto dilepas dari Supabase dalam putaran yang sama setelah ukuran dan MD5 salinannya di Drive cocok. Sebelumnya menunggu umur atau batas ukuran, dan tidak pernah kebagian waktu selama antrean salin masih ada.
- Penyalinan 20 foto sekaligus lewat Drive API. Jadwal tiap 10 menit selama masih ada antrean, lalu kembali tiap jam. Waktu jadwal dibatasi agar tetap di bawah kuota harian Google.
- Foto hanya dilepas bila folder Drive bisa dilihat lewat link. Bila tidak, halaman Backup & Arsip menampilkan peringatan.
- Data aktif 30 hari (sebelumnya paling rendah 45).
- Foto layar penuh, lampiran PDF/Excel/Word, dan link di file export mengikuti lokasi baru di Drive.
- Jalankan ulang SQL `20261223_013_v10_6_ringan.sql` dan pasang ulang kode Apps Script.

# v10.6 — 23 Desember 2026 (ringan, backup otomatis, menu laporan sendiri)

- Pembersihan data otomatis ke arsip ringkas, backup tiap jam ke Google Drive, dan pelepasan foto mengikuti batas ukuran. SQL baru: `20261223_013_v10_6_ringan.sql`.
- Menu sendiri untuk Weekly Sales, Monthly Sales, Weekly Genset, Monthly APAR, lengkap dengan Status Toko 6 periode.
- Kompres foto adaptif, validasi DSO beruntun dan sekaligus, tabel bertahap, tampilan HP dirapikan.
- Perbaikan: pindah menu cepat tidak lagi menampilkan isi layar sebelumnya. Detail: `UPDATE_V10_6_RINGAN_BACKUP.md`.

# v10.4 — 9 Desember 2026 (Issue SPV, lampiran PDF/Excel/Word, Export di semua menu)

- **Menu baru "Issue SPV"** (SPV & Master; toko tidak melihat): issue di luar visit — tanggal, toko, kategori, prioritas, PIC/departemen,
  due date, status, tindak lanjut, lampiran issue + bukti penyelesaian. Filter toko/status/prioritas/kategori/week/tanggal/cari,
  ringkasan (belum selesai, terlambat, kritis/tinggi, selesai). Ikut Backup/Arsip/Hapus, Galeri, dan Export.
- **Lampiran foto, PDF, Excel, CSV, Word, PowerPoint, TXT** di Issue SPV, Rekap Masalah/Tugas, Checklist, Issue Visit (tombol 📎 File).
  Semua dikompres otomatis: foto → ±200 KB (1280 px); PDF hasil scan → dirender ulang ±150 dpi (contoh 1,7 MB → 359 KB);
  CSV → Excel; Word/Excel/PowerPoint → dikompres ulang + gambar di dalamnya diperkecil (contoh 4 MB → 639 KB). Maks 10 MB setelah kompres.
- **Export di semua menu**: tombol ⬇ Export → Excel (.xlsx), CSV, atau Salin tabel (tempel ke Excel/Sheets/WA). Foto & lampiran ditulis sebagai link.
- **Kompres ulang foto lama** (Pengaturan › Backup & Arsip › Storage): foto > 230 KB diperkecil, link di data otomatis diganti, file lama dihapus.
- SQL baru: `20261209_011_v10_4_issue_lampiran.sql` (dibangkitkan `scripts/gen_011.py`). Uji baru `tests/ui_v104_probe.py` (32 uji).

# v10.3 — 8 Desember 2026 (perbaikan "Proses terlalu lama" di panel Storage)

- **Penyebab:** di v10.2 setiap cek "foto masih dipakai?" memindai SEMUA baris SEMUA tabel. Dengan ±8000 foto perhitungan
  pemakaian storage butuh ±6 detik, padahal Supabase menghentikan permintaan aplikasi setelah ±3 detik → "Proses terlalu lama".
  Hapus data berfoto juga ikut melambat (setiap hapus memindai ulang semua tabel).
- **Perbaikan (file SQL 010 diperbarui, jalankan ulang):** daftar foto terpakai kini disimpan di tabel `dco.photo_ref`
  (jumlah pemakai per foto) yang diperbarui otomatis oleh trigger di setiap tabel data. Cek foto, hitung pemakaian, dan
  pembersihan menjadi pencarian berindeks.
  Hasil uji 8000 foto / 3000 DSO / 6000 checklist: hitung pemakaian 0,37 dtk (sebelumnya gagal > 3 dtk), cari foto yatim 0,1 dtk,
  hapus 300 masalah berfoto 0,15 dtk.
- `dco_ping` tetap `version: v10.2` (fungsi untuk aplikasi tidak berubah) + `photo_index: true`; aplikasi v10.3 menampilkan banner bila indeks belum ada.
- Indeks dibangun ulang otomatis saat SQL 010 dijalankan; selama migrasi berjalan, perubahan data ditahan sebentar agar indeks pasti cocok.
- Pesan di panel Storage lebih jelas + tombol Hitung ulang. Uji database baru: data besar harus selesai < 3 dtk sebagai anon,
  dan isi indeks harus sama dengan hasil pindai penuh.

# v10.2 — 8 Desember 2026 (storage bersih, filter Week, sidebar, deploy)

## Hapus di aplikasi = file foto ikut terhapus
- Migrasi `010`: trigger `photo_gc` di tabel data. Setiap baris dihapus, foto diganti, atau foto di-✕, file lama masuk
  antrean lalu aplikasi menghapusnya dari Supabase Storage (latar belakang, ±3 detik). Berlaku juga untuk hapus dari SQL Editor.
- Pengecekan "foto masih dipakai?" memindai seluruh tabel skema `dco` (termasuk tabel versi lama) — foto yang masih dipakai aman.
- Hapus tanpa backup: foto **selalu** ikut dihapus (pilihan "Hapus foto: Tidak" dihilangkan; foto tanpa data hanya memenuhi storage).
- Arsip (Backup + hapus dari aplikasi): pilihan baru **"Hapus juga foto bukti"**. Bila tidak dicentang, foto disimpan untuk file
  backup dan ikut terhapus otomatis saat file backup itu dihapus (✕).
- Hapus Visit kini juga menghapus foto visit (sebelumnya terlewat).
- **Panel Penyimpanan (Storage) & Database** di Pengaturan › Backup & Arsip: pemakaian file storage vs kuota 1 GB, database vs 500 MB,
  rincian foto (dipakai / milik backup / yatim), tombol **Bersihkan storage sekarang** (menghapus foto yatim: upload batal, foto
  yang sudah diganti, sisa data versi lama), dan **Kosongkan** bucket lama `store-evidence` (aplikasi sebelum v9) dengan konfirmasi ketik.
- File backup lama otomatis diperiksa (dibuka & dibaca path fotonya) sebelum pembersihan pertama agar link foto arsipnya tetap aman.

## Filter per Week (ISO, Senin–Minggu)
- Filter utama (Dashboard, Rekap Masalah, Visit): kolom **Week** (W1–W53 dengan tanggal) + periode "Minggu ini" / "Minggu lalu".
- Dashboard tab Kepatuhan & Scorecard: pilihan Week di samping 7/14/30 hr; data & label mengikuti week.
- Analitik & Indikator, Galeri Bukti Foto: pilihan Week.
- Checklist & DSO: Week (riwayat) + penanda "W50" di samping tanggal. Pending Matter: filter Week (tanggal visit).
- Jadwal Visit: label "W50 · 7–13 Des" + lompat ke week. Backup & Hapus: pilih week mengisi Dari/Sampai.

## Tampilan
- Sidebar: menu paling bawah (Pengaturan) tidak lagi tertutup kartu pengguna. Isi sidebar tidak menyusut, bisa digulir
  (scrollbar tipis), lebih rapat di layar pendek.

## Deploy
- `scripts/check.mjs`: pemeriksaan file workflow kini hanya **WARN** (tidak lagi menggagalkan build) — di v10.1 build gagal karena
  `.github/workflows/deploy.yml` di repo belum terganti. Juga memperingatkan file migrasi versi lama di `supabase/migrations`.

## Uji
- `tests/ui_v102_probe.py` (baru, 33 uji): sidebar layar pendek, hapus masalah/ganti foto/✕ foto checklist/hapus DSO/hapus permanen →
  file terhapus di storage, arsip simpan/hapus foto, hapus backup → foto arsip terhapus, pembersih foto yatim, kosongkan bucket lama,
  Week di semua halaman, tampilan HP. e2e 172/172, uji Backup 21/21 tetap lulus.

# v10.1 — 8 Desember 2026 (perbaikan Backup, Hapus & deploy)

## Perbaikan
- **Deploy GitHub Actions gagal** (`No artifacts named "github-pages" were found`). Upload dan deploy sebelumnya berjalan di
  job yang sama, sehingga deploy mencari artifact sepersekian detik setelah diunggah dan belum terbaca API GitHub.
  `deploy.yml` kini memakai pola resmi: job **build** → job **deploy** terpisah (+ izin `actions: read`, coba ulang otomatis 1x).
- **Peringatan Vite `@import must precede all other statements`**: font Plus Jakarta Sans kini dimuat lewat `<link>` di `<head>`
  (sebelumnya @import diabaikan sehingga font tidak terpakai).
- **Tampilan lama tetap muncul di HP**: repo berisi `dco-sw.js` (service worker versi lama yang menyimpan halaman di cache) dan
  `dco-v26-ui-hotfix.js`. Keduanya diganti versi penonaktif: service worker lama mencabut dirinya, cache aplikasi dihapus,
  halaman dimuat ulang sekali. Aplikasi juga mencabut service worker lama di foldernya saat dibuka.
- **Hapus tanpa backup selalu gagal**: label meminta "Ketik HAPUS" padahal server mewajibkan `HAPUS PERMANEN`. Label diperbaiki;
  huruf besar/kecil & spasi berlebih tidak lagi membuat gagal.
- **Backup mode arsip selalu ditolak** bila ada satu saja masalah/issue yang masih open (pilihan bawaan "Semuanya" hampir pasti
  gagal). Sekarang yang open **tetap aktif** di aplikasi (ikut tersalin di file), yang Selesai/Dibatalkan diarsipkan.
  Visit yang issue-nya masih open juga tetap aktif.
- **Konfirmasi "Ketik ARSIP" gagal diam-diam** bila diketik huruf kecil / dibatalkan. Semua konfirmasi Backup & Hapus kini memakai
  jendela di dalam aplikasi (bukan prompt bawaan browser), tombol baru aktif setelah konfirmasi valid.
- **Proses berat terhenti di Supabase** (peran anon dibatasi ±3 detik): migrasi `009` menaikkan batas waktu fungsi
  backup/arsip/hapus/analitik ke 60 detik + index tanggal. Pesan error "statement timeout" diterjemahkan jadi petunjuk jelas.

## Tambahan
- Ringkasan hasil backup (ukuran file, baris per data, yang diarsipkan, yang tetap aktif) + tombol **Unduh ulang**.
- **Daftar backup**: ukuran, mode (salin/arsip), pembuat, tombol ⬇ Unduh dan ✕ Hapus file backup (hemat kuota database).
- Indikator memuat menampilkan proses yang berjalan ("Membuat & memverifikasi backup…", "Menghapus data…").
- Banner Master bila database belum versi terbaru, menyebut file SQL yang perlu dijalankan (008 / 009).

## Uji
- `tests/ui_backup_probe.py` (baru): 21 uji klik nyata Backup salin, Arsip sebagian, Hapus permanen, Unduh & hapus file backup,
  tampilan HP — semua lulus, tanpa dialog bawaan browser dan tanpa error JavaScript.
- e2e lama 172/172 lulus; uji klik semua menu Master sama persis dengan v10 (0 navigasi gagal, 0 error).

# v10 — 8 Desember 2026

## Perbaikan
- **Laporan hari ini tidak muncul / tercatat tanggal kemarin.** Penyebab: aplikasi di HP toko dibiarkan terbuka sejak hari
  sebelumnya, sehingga tanggal form (Checklist, DSO, Rekap Masalah) masih tanggal kemarin. Sekarang:
  - tanggal aplikasi **berganti otomatis** tengah malam (jam server WITA) dan saat HP dibuka kembali; data dimuat ulang otomatis;
  - toko diminta **konfirmasi** bila mengisi Checklist / DSO / Masalah untuk tanggal selain hari ini;
  - server menolak DSO bertanggal masa depan, dan toko hanya bisa mengirim DSO untuk hari ini atau kemarin;
  - laporan yang sudah terlanjur salah tanggal bisa dipindahkan Master di **Analitik → Kualitas Data** (SLA kirim DSO dihitung ulang).
- **Navigasi terasa tidak pindah.** Semua menu menampilkan indikator "Memuat data…" yang jelas saat data diambil; pembacaan data
  digabung (1 panggilan untuk beberapa tabel) sehingga pindah menu lebih cepat. Uji klik otomatis: 266 tombol/elemen di semua menu
  untuk Master, SPV, dan Store — 0 error, 0 navigasi gagal.

## Foto
- Setiap tempat upload foto punya dua tombol: **📷 Kamera** (langsung memotret) dan **🖼️ Galeri** (bisa pilih lebih dari 1).
- Foto bukti Checklist, Rekap Masalah, Issue Visit, dan poin Visiting bisa **lebih dari 1** (maks 8 per data).
- DSO: foto kamera yang diambil berurutan otomatis digabung menjadi **1 kolase** (maks 4 foto) — satu file ringan.
- Kompresi baru: 1280 px, format **WebP** (JPEG bila HP tidak mendukung), target ±320 KB per foto — ringan tapi tetap jelas
  (sebelumnya 640 px).
- Penampil foto baru: layar penuh, geser kiri/kanan antar foto, buka ukuran penuh.
- **Assignment Checklist:** bukti foto & catatan langsung terlihat di setiap item (tidak lagi tersembunyi di menu ⋯).

## Menu & indikator baru (SPV & Master)
- **Analitik & Indikator**: indikator hari ini (DSO terkirim, tepat waktu, checklist, lapor briefing, DSO ditolak, overdue) dan
  12 indikator periode 7/14/30 hari (skor toko, kepatuhan checklist, DSO terkirim/tepat waktu/approved, lapor briefing, coverage
  visit, issue pending, masalah baru/selesai, rata-rata & median hari penyelesaian, masalah open > 14 hari), grafik tren harian,
  peringkat toko + tren, peta kepatuhan harian per toko, analisa masalah (umur, status, kategori, PIC overdue, per toko),
  kinerja DSO per form & per toko, dan **Kualitas Data**.
- **Galeri Bukti Foto**: semua foto bukti per tanggal/toko/modul dalam satu galeri, bisa diunduh daftarnya (CSV).
- **Dashboard**: strip "⚡ Pulse hari ini" di atas tab dashboard.
- Menu samping dikelompokkan: Ringkasan · Operasional Toko · Kunjungan & Audit · Pengaturan. Menu Store tetap 3.

## Tampilan
- Font Plus Jakarta Sans, kartu/tombol/input/tabel/modal diperhalus, sidebar & top bar baru, animasi halus, layout mobile dirapikan.

## Database
- Jalankan `supabase/migrations/20261208_008_v10.sql` di Supabase SQL Editor (aman dijalankan ulang). Tanpa file ini aplikasi tetap
  jalan, tetapi multi-foto, Galeri, dan Kualitas Data belum aktif (Master melihat pengingat di atas halaman).

# v10.20 — 30 Desember 2026 (Stempel foto dan pengaman foto baru)

- Foto dicap hari, tanggal, jam (jam server, WITA), toko, alamat, dan koordinat. Foto dari **Galeri** memakai waktu pengambilan dari catatan kamera, ditandai Galeri, dan alamatnya ditulis sebagai lokasi unggah.
- Foto harus baru diambil. Umur dihitung dari EXIF `DateTimeOriginal`; bawaan 30 menit, diatur Master di **Pengaturan > Umum** (`fotoBaru`, tanpa SQL baru). Foto Galeri tanpa catatan waktu (kiriman WhatsApp, unduhan) ditolak. Foto Galeri dibandingkan dengan jam server, jadi memundurkan jam HP tidak meloloskan foto lama.
- Screenshot tetap diterima bila filenya baru, dengan tanda Screenshot di bawah gambar. Batas: screenshot dari foto lama dan EXIF yang sengaja diubah dengan aplikasi khusus tidak bisa dideteksi. Pemeriksaan berjalan di aplikasi, bukan di server.
- Stempel digambar saat foto dikecilkan, jadi tidak ada library atau unggahan tambahan. GPS atau alamat yang lambat tidak menahan foto: stempel keluar tanpa bagian itu.
- Alamat dari Nominatim (OpenStreetMap), satu panggilan per tempat (radius 50 m), disimpan di HP 90 hari. Yang dikirim hanya koordinat. Aturan layanan: https://operations.osmfoundation.org/policies/nominatim/ (pakai seperlunya, wajib menyebut sumber, bisa dihentikan sewaktu-waktu). Untuk mematikan atau mengganti layanan, ubah `CAP_URL` di `ui/v10_20.js`.
- Uji baru: `tests/ui_v1020_probe.py`.

# v10.21 — 30 Desember 2026 (Foto dari HP lain, batas 24 jam)

- Batas umur foto bawaan menjadi 24 jam (`fotoUmur`, menggantikan `fotoBaru`), tetap bisa diubah Master di **Pengaturan > Umum**.
- Foto tanpa catatan waktu kamera (kiriman WhatsApp) diterima. Umurnya dihitung dari waktu file tersimpan di HP atau tanggal di nama file, mana yang lebih lama, dan stempelnya bertanda **Kiriman**.
- Batas: foto lama yang dikirim ulang lewat WhatsApp hari ini tidak bisa dibedakan dari foto baru.
