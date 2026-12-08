# Panduan Pemasangan v10.3 (Supabase + GitHub Pages)

Target: `https://tigalapancommercial-netizen.github.io/Daily-Commercial-Operation/`

## A. Supabase (± 5 menit)
1. Buka project Supabase → **SQL Editor** → **New query**.
2. Salin seluruh isi `supabase/migrations/20261112_006_dco_parity.sql` → **Run**. Harus selesai tanpa error
   (pesan NOTICE "already exists, skipping" normal bila dijalankan ulang — file ini aman dijalankan berkali-kali).
3. Cek pemasangan: jalankan `select public.dco_ping();` → harus muncul `"stores": 12`, `"users": 14`.
4. **Update v10:** salin isi `supabase/migrations/20261208_008_v10.sql` → **Run**. Cek: `select public.dco_ping();` → `"version": "v10"`.
   (Wajib untuk multi-foto, Galeri Bukti, dan Kualitas Data. Aman dijalankan ulang.)
   **Update v10.1:** salin isi `supabase/migrations/20261208_009_v10_1_backup.sql` → **Run**. Cek: `select public.dco_ping();` → `"version": "v10.1"`.
   (Batas waktu proses Backup/Arsip/Hapus dinaikkan ke 60 detik + index tanggal. Aman dijalankan ulang.)
   **Update v10.2 / v10.3:** salin isi `supabase/migrations/20261208_010_v10_2_storage.sql` (versi terbaru) → **Run**. Cek: `select public.dco_ping();` → `"version": "v10.2", "photo_index": true`.
   Sudah pernah menjalankan 010 versi v10.2? Jalankan ulang file 010 yang baru (memperbaiki "Proses terlalu lama" di panel Storage).
   (Hapus data = foto ikut terhapus di Storage + panel Pembersih Storage. Aman dijalankan ulang.)
   ⚠️ Di repo lama mungkin ada file migrasi versi lain (mis. `20261112_008_multiphoto.sql`, `20261113_010_…` s/d `018`). **Jangan dijalankan**;
   yang dipakai hanya 006, 008 (`20261208_008_v10`), 009 (`20261208_009_v10_1_backup`), 010 (`20261208_010_v10_2_storage`).
5. **Impor data lama** (Rekap Masalah 33 baris, Daily Routine, Checklist): buka file
   `JANGAN_UPLOAD_KE_GITHUB/20261112_007_import_data.sql` dari paket ZIP → salin → **Run**.
   Hasil akhir menampilkan jumlah baris per tabel (masalah 33, rutin 1, ceklis 1). Aman dijalankan ulang (tidak menggandakan).
6. Tidak perlu mengatur Supabase Auth / Site URL / Redirect URL — v9 memakai login username + PIN seperti Apps Script.
7. Pastikan **Project Settings → Data API → Exposed schemas** memuat `public` (bawaan Supabase).

> Migrasi v8 (`supabase/legacy_v8/`) tidak diperlukan. Bila sudah pernah dijalankan, biarkan saja — v9 memakai schema
> terpisah (`dco`), bucket terpisah (`dco-foto`) dan fungsi berawalan `dco_`, jadi tidak bentrok.

## B. GitHub Pages
1. Unggah isi folder `Daily-Commercial-Operation/` dari ZIP ke **root** repository (timpa file lama; hapus folder `src/` lama
   dulu agar file v8 `src/data.js`, `src/constants.js`, `src/styles.css` tidak tertinggal — tidak berbahaya, hanya tidak terpakai).
2. **Settings → Secrets and variables → Actions → New repository secret**:
   - `VITE_SUPABASE_URL` = Project URL (contoh `https://xxxx.supabase.co`)
   - `VITE_SUPABASE_PUBLISHABLE_KEY` = Publishable key (`sb_publishable_…`) atau anon key
   - (opsional) `VITE_GOOGLE_API_KEY` — hanya bila tombol "Sinkron Google Sheet Rekap Masalah" dipakai dan sheet sumber tidak dibagikan publik via link.
3. **Settings → Pages → Source: GitHub Actions**.
4. **Actions → Deploy … → Run workflow** (atau push ke `main`). Workflow punya 2 job: **build** lalu **deploy**. Tunggu keduanya hijau, buka URL target.
5. Di folder `.github/workflows/` cukup ada **satu** file: `deploy.yml`. Hapus workflow Pages lain (mis. `static.yml`, `pages.yml`) agar tidak saling bentrok.
6. File `public/dco-sw.js` dan `public/dco-v26-ui-hotfix.js` **jangan dihapus**: keduanya versi "penonaktif" yang membersihkan cache
   versi lama di HP. Tanpa file itu HP yang pernah membuka versi lama bisa terus menampilkan tampilan lama.

## C. Login pertama & keamanan akun
1. Login `master` PIN `1234` → klik **Ganti PIN** (kiri bawah).
2. Pengaturan → **User**: ganti PIN `spv` dan ke-12 akun toko (`tk-btp`, `mamu-btp`, `mamu-palopo`, `tk-palu`, `mamu-tamalate`,
   `tk-manado`, `tk-samarinda`, `mamu-kendari`, `tk-polman`, `tk-bone`, `mamu-gowa`, `tk-toraja`). Saat PIN direset, sesi lama user tsb otomatis keluar.
3. Akun terkunci 10 menit setelah 5x PIN salah.

## D. Peralihan dari Apps Script (cutover)
Data di spreadsheet terus bertambah selama Apps Script masih dipakai. Saat hari peralihan:
1. Minta semua toko berhenti input di Apps Script.
2. Di spreadsheet DASHBOARD ASSIGNMENT: **File → Download → CSV** untuk tab MASALAH, TUGAS, RUTIN, CEKLIS, DSO, VISIT,
   VISIT_ISSUE, JADWAL, CONFIG (dan TOKO / FORM_DEF / VISIT_DEF bila diubah). Simpan semuanya di satu folder.
3. `python3 scripts/import_sheets.py folder_csv/ --overwrite` → hasilnya `supabase/data_import/20261112_007_import_data.sql` → jalankan di SQL Editor.
   (`--overwrite` = nilai spreadsheet menimpa baris dengan ID sama.)
4. Foto lama tersimpan di Google Drive dan tetap tampil (ID Drive dikenali aplikasi) selama file Drive dibagikan "siapa saja yang punya link".
5. Setelah toko memakai v9, Apps Script boleh dinonaktifkan (Deploy → Manage deployments → Archive).
6. Setelah peralihan selesai, matikan berbagi "siapa saja yang memiliki link" pada spreadsheet lama (DASHBOARD ASSIGNMENT & REKAP GLOBAL)
   karena repository GitHub Pages bersifat publik. Konsekuensinya tombol "Sinkron Google Sheet Rekap Masalah" tidak lagi dipakai (data sudah dipindah).

## E. Jika ada masalah
| Gejala | Penyebab / solusi |
|---|---|
| "Konfigurasi Supabase belum diisi" di halaman login | Secrets GitHub belum diisi / nama salah → isi lalu jalankan ulang workflow |
| "Database belum terpasang: jalankan file …006…" | SQL 006 belum dijalankan di project yang sama dengan URL di Secrets |
| "Gagal mengunggah foto" | Pastikan bagian STORAGE di SQL 006 berjalan (bucket `dco-foto` + 3 policy) |
| Halaman putih / 404 asset | Base path `vite.config.js` harus `/Daily-Commercial-Operation/` (sudah diatur di workflow) |
| Tombol Sinkron Rekap Masalah gagal | Sheet sumber harus "Siapa saja yang memiliki link: Viewer", atau isi `VITE_GOOGLE_API_KEY` |
| Backup sangat besar gagal | Pilih rentang tanggal lebih pendek (batas file 25 MB) |
| Backup / Hapus berhenti dengan "Proses terlalu lama…" | Jalankan SQL 009 (batas waktu 60 detik), atau perkecil rentang tanggal |
| Arsip menolak karena masih ada masalah open | v10.1: data open otomatis **tetap aktif**, hanya yang Selesai/Dibatalkan yang diarsipkan |
| Hapus menolak "Ketik HAPUS PERMANEN" | Ketik dua kata `HAPUS PERMANEN` (huruf besar/kecil bebas) di kolom konfirmasi |
| Actions gagal: `No artifacts named "github-pages"` | Pakai `deploy.yml` v10.1 (job build & deploy terpisah) lalu **Re-run all jobs** |
| Situs sudah diperbarui tetapi HP masih tampilan lama | Tutup tab lalu buka lagi (2x). Pastikan `public/dco-sw.js` v10.1 ikut terunggah |
| Banner "Database Supabase belum versi terbaru" | Jalankan file SQL yang disebut di banner (008 / 009 / 010) |
| Panel Storage: "Proses terlalu lama dan dihentikan server" | Jalankan ulang SQL 010 versi v10.3 (indeks foto), lalu Hitung ulang |
| Storage Supabase tidak berkurang setelah menghapus | Jalankan SQL 010, lalu Pengaturan › Backup & Arsip › **Bersihkan storage sekarang**. Angka di dashboard Supabase diperbarui berkala (bisa beberapa jam) |
| Database size tidak turun setelah menghapus | Normal: PostgreSQL memakai ulang ruang itu. Hapus file backup lama (Daftar backup ✕) untuk mengurangi |
| Build Actions: `WARN workflow …` | `.github/workflows/deploy.yml` di repo masih versi lama → ganti lewat editor GitHub (lihat bagian I) |

## F. Memperbaiki laporan yang terlanjur salah tanggal (v10)
1. Login Master → **Analitik & Indikator** → tab **🩺 Kualitas Data**.
2. Daftar berisi laporan yang tanggalnya berbeda dari tanggal input sebenarnya (45 hari terakhir). Tanda ⚠️ = perlu dicek,
   "wajar" = misalnya Closing dikirim lewat tengah malam.
3. Centang (atau **Pilih semua ⚠️**) → **📅 Pindahkan terpilih ke tanggal input**. SLA kirim DSO dihitung ulang otomatis.

## G. Backup, Arsip & Hapus (v10.1)
Menu **Pengaturan → Backup & Arsip** (khusus Master).
- **Backup sekarang – Simpan saja**: membuat file Excel (.xlsx) berisi data pada rentang tanggal; data di aplikasi tidak berubah.
  File tersimpan di Supabase (Daftar backup) dan langsung terunduh.
- **Backup sekarang – Hapus dari aplikasi (arsipkan)**: file dibuat & diverifikasi dulu, baru data dihapus dari aplikasi.
  Masalah/tugas/issue yang masih **open** dan visit yang issue-nya masih open **tetap aktif** (ikut tersalin di file).
  Tanpa tanggal (semua waktu) diminta mengetik `ARSIP`.
- **Hapus tanpa backup**: ketik `HAPUS PERMANEN`, tekan Hapus, centang pernyataan di jendela konfirmasi. Tidak bisa dipulihkan.
- **Daftar backup**: ⬇ Unduh file lama kapan saja, ✕ untuk menghapus file backup yang sudah tidak diperlukan (menghemat kuota database).

## H. Storage bersih (v10.2)
- Menghapus data di aplikasi (masalah, tugas, checklist, DSO, visit, hapus permanen) otomatis menghapus file foto buktinya.
  Mengganti / meng-✕ foto juga menghapus file lama.
- **Pengaturan › Backup & Arsip › Penyimpanan (Storage) & Database**: lihat pemakaian, lalu **Bersihkan storage sekarang** untuk
  menghapus foto yatim (tidak dipakai data apa pun). Foto milik file backup arsip tidak disentuh sampai file backup-nya dihapus.
- Bucket `store-evidence` = foto aplikasi versi lama (sebelum v9). Bila masih ada, tombol **Kosongkan** muncul (ketik `HAPUS BUCKET LAMA`).
  Unduh dulu dari dashboard Supabase bila filenya masih diperlukan.

## I. Mengganti file workflow di GitHub (folder `.github` sering tidak ikut terunggah)
Upload lewat browser sering melewatkan folder yang diawali titik (`.github`). Ganti isinya langsung di GitHub:
1. Buka repo → folder `.github` → `workflows` → `deploy.yml` → ikon **pensil (Edit)**.
2. Hapus semua isinya (Ctrl+A, Delete), tempel isi `deploy.yml` dari paket ZIP (`Daily-Commercial-Operation/.github/workflows/deploy.yml`).
3. **Commit changes**. Actions otomatis berjalan: job **build** lalu **deploy** — tunggu keduanya hijau.
