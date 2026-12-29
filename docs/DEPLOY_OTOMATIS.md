# Deploy otomatis dan muat ulang otomatis (v10.12)

Setelah disiapkan sekali, setiap perubahan yang masuk ke branch `main` berjalan sendiri: kode diperiksa, file SQL baru dijalankan ke Supabase, aplikasi diterbitkan, lalu HP dan laptop yang sedang membuka aplikasi memuat versi baru.

## Siapkan sekali: 2 secret di GitHub
1. Buka Supabase **project aplikasi Daily Operation** > tombol **Connect** > pilih **Session pooler** (port 5432). Salin alamatnya apa adanya, `[YOUR-PASSWORD]` tidak perlu diganti.
2. Buka repo di GitHub > **Settings** > **Secrets and variables** > **Actions** > **New repository secret**. Tambahkan:

| Nama | Isi |
| --- | --- |
| `SUPABASE_DB_URL` | alamat Session pooler dari langkah 1 |
| `SUPABASE_DB_PASSWORD` | password database project itu |

Password database tidak bisa dilihat lagi di Supabase. Bila lupa, buat baru lewat **Reset database password** di jendela Connect. Aplikasi toko tidak terpengaruh karena tidak memakai password ini, tetapi alat lain yang tersambung langsung ke database perlu diperbarui.

Secret `VITE_SUPABASE_URL` dan `VITE_SUPABASE_PUBLISHABLE_KEY` yang sudah ada tetap dipakai. Jangan menulis password di file repo, chat, atau secret berawalan `VITE_`.

Tanpa kedua secret ini aplikasi tetap terbit seperti biasa, hanya SQL yang tidak dijalankan otomatis.

## Pengaman migrasi
- Hanya file mulai `20261229_015` yang dijalankan. File lama di `supabase/migrations` tidak pernah disentuh.
- File yang sudah pernah dijalankan lewat SQL Editor dikenali, dicatat, dan tidak diulang.
- Bila alamat database milik project lain, proses berhenti.
- Bila SQL gagal, aplikasi versi baru tidak diterbitkan dan versi yang sedang dipakai tetap jalan. Errornya terlihat di tab **Actions**.
- File yang menghapus tabel atau kolom ditahan, kecuali diberi baris `-- izinkan-hapus`.
- Perubahan database selalu lewat file baru dengan nama `TAHUNBULANTANGGAL_NOMOR_nama.sql`, misalnya `20270105_018_nama.sql`. Jangan mengubah file yang sudah dijalankan.

**Jangan nyalakan "Deploy to production" di integrasi GitHub bawaan Supabase** untuk repo ini. Fitur itu menjalankan semua file di `supabase/migrations`, termasuk milik aplikasi versi lama.

File data (nama berisi `jangan_ke_github`) tetap dijalankan manual di SQL Editor. Bila file seperti itu masuk ke repo, pemeriksaan otomatis gagal dan memberi tahu nama filenya.

## Muat ulang otomatis
- Aplikasi memeriksa versi baru setiap 5 menit, saat dibuka kembali, dan saat internet kembali.
- Aplikasi memuat ulang sendiri bila layar tidak disentuh 20 detik, lalu kembali ke menu semula tanpa login ulang.
- Bila ada form terbuka, isian belum disimpan, foto sedang dipilih, atau sales belum terkirim, aplikasi hanya menampilkan pemberitahuan dengan tombol **Muat ulang**.
- Pembaruan yang hanya mengubah SQL atau dokumen tidak membuat aplikasi memuat ulang.
- Untuk pemasangan v10.12 yang pertama, setiap perangkat masih perlu dimuat ulang manual satu kali.
