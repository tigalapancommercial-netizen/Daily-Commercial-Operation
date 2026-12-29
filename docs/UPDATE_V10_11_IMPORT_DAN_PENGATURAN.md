# Pembaruan v10.11: import sales, peta brand, dan pengaturan toko

Paket ini sudah memuat v10.9 dan v10.10. Bisa dipasang langsung, baik v10.10 sudah terpasang maupun belum.

## Cara pasang
1. Supabase **aplikasi Daily Operation** > SQL Editor > New query. Tempel lalu Run satu per satu, sesuai urutan:
   1. `1_JALANKAN_DULU_jangan_ke_github.sql`: tabel dan fungsi, target dan KPI 2027, target sales 2026. Hasil yang benar: `total_bobot` = 100, `transaksi_2027` = 348000, `siap` = true.
   2. `2_SALES_2026_bagian_1_jangan_ke_github.sql`
   3. `3_SALES_2026_bagian_2_jangan_ke_github.sql`

   Angka hasil yang benar tertulis di baris terakhir tiap file. Isian yang sudah diketik di aplikasi tidak ditimpa, dan semuanya aman dijalankan ulang. Ketiganya memuat data perusahaan, jadi **jangan diunggah ke GitHub**.
2. Unggah isi ZIP ke repo dengan struktur folder yang sama (timpa file lama), commit ke `main`, tunggu GitHub Actions selesai.
3. Buka aplikasi dan muat ulang.

Kerjakan langkah 1 sebelum langkah 2. Tanpa file rahasia: jalankan `supabase/migrations/` nomor 015, 016, lalu 017. Bila 015 atau 016 dijalankan ulang, jalankan lagi 017 sesudahnya.

## Import sales
Sales Store > **Import**, atau tombol "Import Excel" di lembar toko.
- Pakai file Report Category Sales per hari, `.xlsx` atau `.csv`. Beberapa file bisa dipilih sekaligus.
- Toko dan tanggal dibaca dari nama file, misalnya `Report Category Sales - 19-11-2026 - MAMU BTP.xlsx`, dan bisa diubah sebelum disimpan.
- Sales = Net Sales. Qty = Item Sold - Item Refunded. Transaksi diisi manual di layar yang sama.
- Akun toko hanya bisa mengimpor file tokonya sendiri. SPV dan Master bisa semua toko.
- Mengimpor ulang tanggal yang sama mengganti sales, brand, dan qty. Traffic, catatan, dan transaksi yang sudah ada tidak hilang.

## Peta Brand (Master)
- Setiap kategori punya satu brand dan bisa diubah kapan saja. Semua hari yang pernah diimpor ikut dihitung ulang.
- Kategori baru tetap masuk total sales sebagai "Belum dipetakan", dan muncul di lonceng notifikasi serta tab Peta Brand sampai dipetakan.
- Data yang diketik manual atau berasal dari folder 2026 tidak punya rincian kategori, jadi tidak ikut berubah.

## Pengaturan (Master)
- **Tambah toko** beserta SPV, area, dan akun loginnya. Toko 2027 yang sudah punya target muncul sebagai tombol siap pakai.
- **Ganti nama toko**: semua riwayat ikut pindah. Username login tidak berubah.
- **Nonaktifkan / aktifkan** toko tanpa menghapus data.
- **Tambah atau sembunyikan brand**.
- SPV, area, daftar KPI, bobot, dan target tetap bisa diubah seperti sebelumnya.
- User, PIN, form, dan pengaturan laporan lain ada di menu Pengaturan aplikasi.

## Catatan
- Target KPI per toko mengikuti slide Strategic Meeting 2027 halaman 16-18. Transaksi setahun dibagi per bulan mengikuti target sales.
- Data Sales Store belum ikut Backup Excel / Google Drive. Gunakan tombol Export di menu ini.
