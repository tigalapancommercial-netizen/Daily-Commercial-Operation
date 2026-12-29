# Pembaruan v10.9: menu Sales & KPI

Menu baru **Sales & KPI** menyatukan sales harian, target toko, dan KPI toko dengan laporan yang sudah ada.

| Tab | Store | SPV | Master |
|---|---|---|---|
| Sales Harian (sales, transaksi, traffic, qty, catatan) | isi tokonya | isi / koreksi semua toko | isi / koreksi semua toko |
| KPI Toko (realisasi + skor) | isi tokonya | semua toko | semua toko |
| Ringkasan (pencapaian, proyeksi, AoV, konversi, skor) | tokonya | semua toko | semua toko |
| Target setahun (bisa tempel dari Excel) | lihat hasilnya saja | lihat hasilnya saja | isi |
| Daftar KPI (bobot, satuan, target umum, siapa yang mengisi) | tidak ada | tidak ada | isi |

## Cara pasang
1. Supabase → SQL Editor → jalankan `supabase/migrations/20261229_015_v10_9_sales_kpi.sql` (setelah 014). Data lama tidak berubah.
2. (Opsional) jalankan file `ISI_AWAL_TARGET_KPI_2027_jangan_ke_github.sql` yang dikirim terpisah. **Jangan diunggah ke GitHub.**
3. Unggah isi ZIP ke repo dengan struktur folder yang sama (timpa file lama), commit ke `main`, tunggu GitHub Actions selesai.
4. Buka aplikasi, muat ulang, lalu coba dengan satu akun toko.
5. Pengaturan → User: pastikan tidak ada akun yang masih memakai PIN awal `1234`. Pembatasan per toko hanya berguna bila PIN tiap toko berbeda.

Urutan 1 lalu 3 penting: bila aplikasi terpasang lebih dulu, menu ini menampilkan petunjuk menjalankan SQL, menu lain tetap berjalan.

## Aturan
- Batas per toko diperiksa di database. Nama toko yang dikirim akun STORE diabaikan dan diganti toko miliknya.
- Store bisa mengisi bulan berjalan, dan bulan lalu sampai tanggal 7. Setelah itu hanya SPV / Master.
- Skor KPI = rata-rata berbobot pencapaian tiap KPI, paling tinggi 120% per KPI. KPI "makin kecil makin baik" dihitung target ÷ realisasi. KPI yang belum punya target atau realisasi tidak ikut dihitung.
- AoV, Transaction Count, dan Sales dihitung otomatis dari sales harian.
- Weekly Sales dan Monthly Sales yang belum dikirim terisi otomatis dari sales harian, tetap bisa diubah.

## Kenapa ringan
- Isian tampil dan dicatat di HP saat itu juga, lalu dikirim di belakang secara bergabung. Tidak ada tombol simpan dan tidak ada layar tunggu.
- Sinyal putus atau aplikasi ditutup: isian tetap ada di HP itu dan terkirim saat aplikasi dibuka lagi dengan akun yang sama.
- Satu bulan data diambil dalam satu panggilan. Pindah tab, toko, atau tanggal tidak memanggil server.

## Catatan
- Data menu ini belum ikut Backup Excel / Google Drive di Pengaturan. Gunakan tombol Export di menu ini.
