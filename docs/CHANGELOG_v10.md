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
