# Pembaruan v10.6: ringan, backup otomatis, menu laporan sendiri

## Dari v10.6 ke v10.6.1
1. Supabase > **SQL Editor**: jalankan ulang seluruh isi `supabase/migrations/20261223_013_v10_6_ringan.sql`.
2. Upload file paket ke repository GitHub, tunggu **Actions** hijau, lalu muat ulang aplikasi.
3. Folder Drive: akses umum **Siapa saja yang memiliki link: Pelihat**. Tanpa ini foto tidak dilepas, karena aplikasi tidak bisa menampilkannya.
4. **Pengaturan > Backup & Arsip > Buat kode baru > Salin kode**. Buka proyek backup yang sudah ada di script.google.com, ganti seluruh isi `Code.gs`, tambahkan layanan **Drive API** (tanda + di samping Layanan), simpan, lalu jalankan **setup**.

## Cara pasang (baru)
1. Di aplikasi yang sekarang: **Pengaturan > Backup & Arsip > Backup sekarang** (salinan sebelum pembaruan).
2. Supabase > **SQL Editor** > jalankan isi `supabase/migrations/20261223_013_v10_6_ringan.sql`. File ini memerlukan 012 (v10.5) dan aman dijalankan ulang.
3. Ganti isi repository GitHub dengan isi paket ini, tunggu proses deploy di tab **Actions** sampai hijau, lalu muat ulang aplikasi.
   File SQL `supabase/migrations/2026111x_*` selain `20261112_006` berasal dari cabang lama. Jangan dijalankan.
4. Google Drive: ubah akses umum folder backup menjadi **Pelihat (Viewer)**. Jangan biarkan **Editor**, karena siapa pun yang punya link bisa menghapus backup.
5. Di aplikasi: **Pengaturan > Backup & Arsip**, tempel link folder, tekan **Aktifkan**, lalu **Salin kode**.
6. Buka script.google.com dengan akun Google **pemilik folder**, tempel kodenya, tambahkan layanan **Drive API**, pilih fungsi **setup**, tekan **Jalankan**, dan izinkan akses. Setelah itu jalan sendiri tiap jam.

## Yang berjalan otomatis
| Apa | Kapan | Aturan aman |
|---|---|---|
| Checklist, DSO, Masalah, dan Tugas dari bulan lama dipindah ke arsip ringkas di database | Bulan yang sudah lewat lebih dari 30 hari | Masalah yang masih open dan laporan yang menunggu validasi tidak ikut. Skor dan riwayat tetap terbaca lewat filter tanggal. Bisa **Kembalikan** (aktif 3 hari). |
| Arsip bulanan per toko (CSV) disalin ke Drive | Tiap jam | File dibaca ulang dan dicocokkan sebelum dianggap berhasil. |
| Salinan harian data aktif ke Drive | Sekali sehari, disimpan 14 hari | PIN pengguna tidak ikut disalin. |
| Foto bukti disalin ke Drive | Tiap 10 menit selama ada antrean, selain itu tiap jam | Ukuran dan MD5 salinan dicocokkan. |
| Foto dilepas dari Supabase | Langsung setelah salinannya cocok | Hanya foto yang salinannya di Drive sudah cocok. Aplikasi membukanya dari Drive. Foto yang masih dipakai file backup manual tidak dilepas. |
| Foto yang tidak dipakai data mana pun dihapus | Umur di atas 7 hari | Aturan sama dengan tombol **Bersihkan storage sekarang**. |

Umur data aktif (paling rendah 30 hari) dan cara melepas foto bisa diubah di **Pengaturan > Backup & Arsip**. Tanpa skrip Drive, data tetap dirapikan otomatis, tetapi foto tidak dilepas dari Supabase.

## Perubahan tampilan
- Menu sendiri untuk **Weekly Sales, Monthly Sales, Weekly Genset, Monthly APAR**: Isi Laporan, Status Toko (toko x 6 periode), Reason Pencapaian (sales), Riwayat & Validasi. **Semua Laporan** merangkum keempatnya.
- DSO: saringan status, **Periksa & validasi satu per satu**, dan **Approve terpilih**.
- HP: filter diringkas, tabel menjadi kartu, tombol **Menu** berisi semua menu, Ganti PIN, dan Keluar.
- Foto dikompres dengan kualitas yang dipilih per foto, lebar tetap 1280 px.

## Pengujian
`bash tests/run_db_tests.sh`, `node tests/drive_gs_test.mjs`, `bash tests/run_e2e.sh`, `python3 tests/ui_v106_probe.py`, `python3 tests/click_crawler.py`.
