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
