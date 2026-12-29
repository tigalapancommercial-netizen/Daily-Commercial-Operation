# Pembaruan v10.10: menu Sales Store

Menggantikan menu "Sales & KPI" dari paket v10.9. Paket ini sudah memuat isi v10.9, jadi v10.9 tidak perlu dipasang terpisah.

## Cara pasang
1. Buka project Supabase **aplikasi Daily Operation** > SQL Editor > New query. Tempel seluruh isi `JALANKAN_DI_SUPABASE_jangan_ke_github.sql`, lalu Run. File ini dikirim terpisah dan memuat target, jadi **jangan diunggah ke GitHub**.
   - Aman walau SQL sebelumnya sudah atau gagal dijalankan.
   - Hasil yang benar: `total_target_2027` sama dengan angka di pesan pengantar dan `total_bobot` = 100.
   - Bila muncul "Project Supabase ini bukan project aplikasi Daily Operation", pindah ke project yang benar.
2. Unggah isi ZIP ke repo dengan struktur folder yang sama (timpa file lama), commit ke `main`, tunggu GitHub Actions selesai.
3. Buka aplikasi, muat ulang, coba dengan satu akun toko.
4. Pastikan tidak ada akun yang masih memakai PIN awal `1234`.

Kerjakan langkah 1 sebelum langkah 2.

Memasang tanpa file rahasia di atas: jalankan `supabase/migrations/20261229_015_v10_9_sales_kpi.sql`, lalu `20261229_016_v10_10_sales_store.sql`, kemudian isi target lewat tab Target. Bila 015 dijalankan ulang, jalankan lagi 016 sesudahnya.

## Isi menu
| Halaman | Isi | Store | SPV | Master |
|---|---|---|---|---|
| Dashboard | sales vs target, grafik harian, brand, SPV, toko, KPI | ringkasan tokonya | semua toko | semua toko |
| Per Toko | lembar tiap toko: per hari atau tabel sebulan | isi tokonya | isi / koreksi | isi / koreksi |
| Isi Semua Toko | satu tanggal, semua toko | tidak ada | isi / koreksi | isi / koreksi |
| KPI Toko | realisasi dan skor | isi tokonya | semua toko | semua toko |
| Target | per brand, AoV, transaksi, pola hari | tidak ada | tidak ada | isi |
| Pengaturan | SPV tiap toko, daftar KPI | tidak ada | tidak ada | isi |

Filter dashboard: periode (sebulan, rentang tanggal, tahun berjalan), SPV, toko, brand, dan kondisi (di bawah target, sudah capai, belum isi).

## Mengisi data
- Kolom sama dengan TEMPLATE HARIAN TOKO. Di "Tabel sebulan", salin baris dari Excel atau Google Sheets mulai kolom TIGALAPAN, klik kotak TIGALAPAN pada tanggalnya, lalu tempel. Kolom rumus dilewati otomatis.
- Tidak ada tombol simpan. Isian tampil saat itu juga dan dikirim di belakang. Bila sinyal putus, isian disimpan di HP dan terkirim saat aplikasi terhubung lagi.

## Cara hitung
- Target sehari = target sebulan x bobot hari / jumlah bobot hari di bulan itu. Jumlah sebulan selalu sama dengan target bulan.
- "Target s.d. hari ini" memasukkan hari ini setelah sales hari ini diisi; sebelumnya dihitung sampai kemarin.
- SCR = transaksi / (traffic store + traffic CS). ATV = sales / transaksi. UPT = qty / transaksi.
- Skor KPI = rata-rata berbobot pencapaian, paling tinggi 120% per KPI. Sales dan transaksi bulan berjalan dibandingkan dengan target s.d. hari ini.
- KPI SPV: sales dan transaksi dijumlah; AoV memakai toko lama saja; rasio biaya ditimbang sales; CSL dan akurasi stok dirata-rata.
- Store bisa mengisi bulan berjalan, dan bulan lalu sampai tanggal 7.

## Catatan
- Data menu ini belum ikut Backup Excel / Google Drive di Pengaturan. Gunakan tombol Export di menu ini.
- Toko baru yang sudah punya target akan tersambung otomatis setelah didaftarkan dengan nama yang sama persis.
