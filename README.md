# Daily Operation Commercial — Assignment Checklist Store (v10.11, Supabase)

> **v10.17:** dashboard sales untuk akun toko (hanya toko sendiri). Tidak ada migrasi baru.
> **v10.16:** tanggal buka toko, semua brand di tabel brand, batas akses akun toko diperketat. SQL baru `20261229_019_v10_16_toko_buka.sql` (otomatis lewat Actions).
> **v10.15:** status pengisian di dashboard, peringatan, dan notifikasi HP. SQL baru `20261229_018_v10_15_pengingat.sql` (otomatis lewat Actions). Panduan: `docs/NOTIFIKASI_HP.md`.
>
> **v10.14:** ikon dan logo OPR (`public/favicon.svg`, `public/logo-teks.svg`, `public/opr-*.png`). Tidak ada migrasi baru.
>
> **v10.13:** nomor versi tampil di halaman login dan menu; ditekan untuk melihat riwayat dan memeriksa pembaruan. Aplikasi bisa dipasang ke layar utama (manifest + ikon, tanpa service worker). Tiap rilis: naikkan `version` di `package.json` dan tambah baris teratas di `src/riwayat.js`. Tidak ada migrasi baru.
>
> **v10.12:** aplikasi memuat ulang sendiri saat ada versi baru, dan file SQL baru dijalankan otomatis lewat GitHub Actions. Tidak ada migrasi baru. Panduan: `docs/DEPLOY_OTOMATIS.md`.
> **v10.11:** import sales dari laporan kategori, peta kategori ke brand, tambah/ganti nama toko dan brand dari aplikasi. Jalankan migrasi `017`. Panduan: `docs/UPDATE_V10_11_IMPORT_DAN_PENGATURAN.md`.
> **v10.10:** menu **Sales Store**: dashboard, lembar tiap toko sesuai TEMPLATE HARIAN TOKO, target harian, KPI per toko dan per SPV. Jalankan migrasi `015` lalu `016`. Panduan: `docs/UPDATE_V10_10_SALES_STORE.md`.
> **v10.8:** contoh visual di tiap laporan dan menu tampil seketika. Tidak ada SQL baru setelah 014.
> **v10.7:** Daily Routine punya tanggal berakhir dan nonaktif otomatis. Jalankan `supabase/migrations/20261229_014_v10_7_routine.sql`.
> **v10.6.1:** foto langsung dilepas dari Supabase setelah salinannya di Drive cocok, penyalinan lebih cepat, data aktif 30 hari.
> **v10.6:** pembersihan data & foto otomatis, backup tiap jam ke Google Drive, kompres foto adaptif, menu sendiri untuk Weekly Sales, Monthly Sales,
> Weekly Genset, Monthly APAR, dan tampilan yang lebih ringan. Jalankan `supabase/migrations/20261223_013_v10_6_ringan.sql`.
> Lihat [docs/UPDATE_V10_6_RINGAN_BACKUP.md](docs/UPDATE_V10_6_RINGAN_BACKUP.md).

> **v10.5:** menu baru **Laporan Periodik** — Weekly Sales & Monthly Sales (+ **Reason Pencapaian**), **Weekly Genset**, **Monthly APAR**,
> matriks kepatuhan 12 toko, rekap reason, riwayat & validasi. Jalankan `supabase/migrations/20261215_012_v10_5_laporan_periodik.sql`.
> Lihat [docs/UPDATE_V10_5_LAPORAN_PERIODIK.md](docs/UPDATE_V10_5_LAPORAN_PERIODIK.md).

> **v10.3:** panel Storage & hapus data jauh lebih cepat (indeks foto `dco.photo_ref`). Jalankan ulang `20261208_010_v10_2_storage.sql`.
>
> **v10.2:** hapus data = foto ikut terhapus di Storage + panel Pembersih Storage, filter **Week** di semua halaman, sidebar tidak tertutup.
> Jalankan `supabase/migrations/20261208_010_v10_2_storage.sql`.
>
> **v10.1:** Backup/Arsip/Hapus diperbaiki (arsip sebagian, konfirmasi di aplikasi, batas waktu 60 dtk), deploy GitHub Pages 2 job,
> pembersih cache versi lama di HP. Jalankan `supabase/migrations/20261208_009_v10_1_backup.sql`.
>
> **Baru di v10:** tanggal otomatis berganti, foto Kamera + Galeri (multi-foto, WebP ringan), bukti checklist langsung terlihat,
> menu **Analitik & Indikator**, **Galeri Bukti Foto**, **Kualitas Data**, tampilan baru. Lihat [docs/CHANGELOG_v10.md](docs/CHANGELOG_v10.md).

Aplikasi ini adalah **pindahan 1:1** dari Apps Script v6/v7 (`Code.gs` + `Index.html`) ke **Supabase + GitHub Pages**.
Tampilan, menu, alur, rumus scorecard, SLA, notifikasi, role, dan pesan error **sama persis** dengan versi Apps Script,
karena UI referensi dipakai apa adanya (CSS/markup/script tidak diubah) dan seluruh fungsi server `Code.gs` dipindahkan
fungsi-per-fungsi ke JavaScript + fungsi database Supabase.

| Bagian | Apps Script v6/v7 | v9 (repo ini) |
|---|---|---|
| Tampilan | `Index.html` | `index.html` = `legacy/Index.reference.html` + patch (lihat `scripts/build_index.py`); v9.1: menu per role, login baru, lihat `docs/PARITAS_APPS_SCRIPT.md` |
| Server | `Code.gs` (`api(action,p,token)`) | `src/server/*.js` (port fungsi-per-fungsi) + RPC `dco_*` di Postgres |
| Database | Tab spreadsheet | Schema `dco` (tabel = tab, kolom = kolom) |
| Foto | Folder Drive | Supabase Storage bucket `dco-foto` (foto dikompres di HP seperti sebelumnya) |
| Backup | Google Sheet di Drive | File Excel `.xlsx` disimpan di Supabase + langsung terunduh |
| Login | username + PIN (PIN teks biasa di sheet) | username + PIN (**hash bcrypt**), sesi token 30 hari, kunci 10 menit setelah 5x salah |

## Isi folder
- `index.html` — UI referensi + jembatan `google.script.run` → Supabase.
- `src/` — `main.js` (pemasang), `db.js` (Supabase RPC & Storage), `xlsx.js` (file backup), `server/` (port Code.gs).
- `supabase/migrations/20261112_006_dco_parity.sql` — SQL dasar (tabel, fungsi aman, storage, data awal).
- `supabase/migrations/20261208_008_v10.sql` — update v10 (multi-foto, batch baca, Kualitas Data, Galeri). Jalankan setelah 006.
- `supabase/migrations/20261208_009_v10_1_backup.sql` — v10.1: batas waktu 60 dtk untuk backup/arsip/hapus + index tanggal. Jalankan setelah 008.
- `supabase/migrations/20261208_010_v10_2_storage.sql` — v10.2: hapus data = foto ikut terhapus, pembersih storage. Jalankan setelah 009.
- `supabase/migrations/20261209_011_v10_4_issue_lampiran.sql` — v10.4: Issue SPV + lampiran. Jalankan setelah 010.
- `supabase/migrations/20261215_012_v10_5_laporan_periodik.sql` — v10.5: Laporan Periodik (Sales + Reason Pencapaian, Genset, APAR). Jalankan setelah 011.
- `supabase/migrations/20261223_013_v10_6_ringan.sql` — v10.6: arsip ringkas, pembersihan otomatis, backup Drive. Jalankan setelah 012.
- `supabase/migrations/20261229_014_v10_7_routine.sql` — v10.7: tanggal berakhir Daily Routine. Jalankan setelah 013.
- `supabase/migrations/20261229_015_v10_9_sales_kpi.sql` — v10.9: Sales & KPI. Jalankan setelah 014.
- `supabase/migrations/20261229_016_v10_10_sales_store.sql` — v10.10: Sales Store. Jalankan setelah 015.
- `supabase/migrations/20261229_017_v10_11_import_sales.sql` — v10.11: import sales, peta brand, pengaturan toko. Jalankan setelah 016.
- `apps-script/Code.gs` — skrip backup Google Drive. Salin dari aplikasi (Pengaturan → Backup & Arsip), karena kunci rahasianya diisi di sana.
- `supabase/arsip_v13_v28_JANGAN_DIJALANKAN/` — SQL cabang versi lain, **jangan dijalankan**.
- `ui/` — lapisan v10 (`v10_core.js`, `v10_pages.js`, `v10_backup.js`, `v10_week.js`, `v10_lampiran.js`, `v10_issue.js`, `v10_periodik.js`, `v10.css`, `v10_periodik.css`, `v10_6.js`, `v10_6_laporan.js`, `v10_6.css`) yang digabung ke `index.html` oleh `scripts/build_index.py`.
- `supabase/legacy_v8/` — migrasi v8 lama (arsip; tidak dipakai aplikasi v9).
- `scripts/import_sheets.py` — membuat SQL impor data dari spreadsheet lama (CSV/JSON).
- `tests/` — uji database, uji end-to-end (172 skenario) dan penjelajah klik semua menu (`click_crawler.py`).
- `docs/` — panduan pemasangan, peta paritas, catatan reminder email.

## Mulai cepat
1. Supabase → SQL Editor → jalankan `supabase/migrations/20261112_006_dco_parity.sql`, lalu `20261208_008_v10.sql`, lalu `20261208_009_v10_1_backup.sql`, lalu `20261208_010_v10_2_storage.sql`, lalu `20261209_011_v10_4_issue_lampiran.sql`, lalu `20261215_012_v10_5_laporan_periodik.sql`.
2. (Data lama) jalankan file `20261112_007_import_data.sql` yang dikirim terpisah (**jangan diunggah ke GitHub**).
3. GitHub → Settings → Secrets → Actions: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`.
4. Push ke `main` → workflow GitHub Pages membangun & menerbitkan.
5. Login `master` / `1234` → **segera Ganti PIN**, lalu ganti PIN semua user di Pengaturan → User.

Langkah lengkap: [docs/INSTALL_SUPABASE_GITHUB.md](docs/INSTALL_SUPABASE_GITHUB.md).

## Pengembangan lokal
```bash
npm install
cp .env.example .env.local   # isi URL + publishable key
npm run dev
npm run check                # pemeriksaan statis
npm run test:db              # uji migrasi SQL (butuh PostgreSQL lokal)
npm run test:e2e             # uji end-to-end (butuh PostgreSQL + Chrome + Playwright)
```

## Keamanan
- Hanya **publishable/anon key** di frontend. Jangan pernah memasukkan `service_role`, secret key, atau password database ke variabel `VITE_*` atau file repo. Password database untuk migrasi otomatis hanya disimpan sebagai secret GitHub Actions `SUPABASE_DB_PASSWORD`.
- Tabel schema `dco` tidak bisa diakses langsung dari API; semua akses lewat fungsi `dco_*` yang memeriksa sesi dan role di server
  (STORE hanya tokonya & kolom yang diizinkan, data tervalidasi terkunci, SLA dihitung jam server WITA).
- PIN disimpan sebagai hash bcrypt; PIN tidak pernah dikirim balik ke aplikasi / export.
