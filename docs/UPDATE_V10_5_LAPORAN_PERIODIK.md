# Pembaruan v10.5 — Menu Laporan Periodik (Sales + Reason Pencapaian, Genset, APAR)

## Kenapa menu Genset, APAR & Reason Pencapaian sebelumnya tidak ada?
Repository berisi **dua cabang versi yang tercampur**:

| Bagian | Isi repo sebelum perbaikan | Akibat |
|---|---|---|
| `index.html` (tampilan) | versi **v10.4** — tidak pernah memuat menu laporan periodik | menu tidak muncul sama sekali |
| `src/server/index.js` (dispatcher) | v10.4 — tidak mengenal aksi `periodList/periodSubmit/...` | walau ada tampilan, server menjawab "Aksi tidak dikenal" |
| `src/server/period.js` | ada, tapi **tidak pernah di-import** | kode server laporan tidak terpakai |
| `src/index.js`, `src/v18_frontend.js` | dispatcher & UI versi v17–v19 di folder yang salah | tidak dimuat aplikasi |
| `supabase/migrations/2026111x_*.sql` | 16 file SQL cabang lain (v13–v28) | berisiko menimpa fungsi database v10.4 bila dijalankan |

## Yang diperbaiki / ditambahkan
1. **Menu baru "Laporan Periodik"** (Store, SPV, Master) dengan 4 tab:
   - **📝 Isi Laporan** — 4 jenis laporan:
     - **Weekly Sales** & **Monthly Sales**: target, aktual, *achievement % otomatis*, status pencapaian, transaksi, traffic,
       **Reason Pencapaian** (wajib) + faktor utama, issue operasional, follow-up, action plan, foto laporan.
     - **Weekly Genset**: Ada / Tidak ada genset; 8 poin pemeriksaan (fisik, oli, BBM, pendingin, aki/starter, kabel/panel/ATS,
       area aman, uji running) — status OK / Perlu Perbaikan, catatan, **foto wajib per poin**; hour meter.
     - **Monthly APAR**: 6 poin (tekanan, segel, pin, karat, posisi, akses), tanggal kedaluwarsa (peringatan otomatis
       bila lewat / ≤30 hari), jumlah unit, lokasi, foto wajib.
   - **✅ Kepatuhan Toko** — matriks 12 toko × 4 laporan untuk minggu/bulan acuan (Selesai / Menunggu / Perlu revisi / Belum / Terlewat).
   - **🎯 Reason Pencapaian** — rekap sales semua toko per minggu/bulan: target, aktual, achievement, reason, issue, action plan,
     rata-rata achievement, jumlah toko tercapai, faktor utama terbanyak.
   - **🗂 Riwayat & Validasi** — filter jenis/toko/status/tanggal/kata kunci, detail + foto, **Approve / Reject (wajib catatan) /
     Batal validasi (Master)**, export Excel/CSV seluruh riwayat.
2. **Dashboard SPV/Master**: kartu "Laporan Periodik — periode berjalan". **Badge merah** di menu: Store = laporan belum dikirim /
   perlu revisi, SPV/Master = laporan menunggu validasi.
3. **Keamanan data**: Store hanya bisa melihat & mengirim untuk tokonya (dikunci di database); laporan yang sudah di-approve terkunci
   (hanya Master yang bisa membuka). Kirim ulang = memperbarui laporan periode yang sama + tercatat di audit.
4. **Foto laporan periodik terlindungi**: masuk indeks foto v10.3 sehingga *Pembersih Storage* tidak menghapusnya.
5. File versi lain dipindahkan ke arsip: `supabase/arsip_v13_v28_JANGAN_DIJALANKAN/` dan `legacy/arsip_v16_v28/`.

## Langkah pemasangan (urut)
1. **Backup** database Supabase (Pengaturan → Backup di aplikasi, atau dari dashboard Supabase).
2. Supabase → **SQL Editor** → jalankan isi file `supabase/migrations/20261215_012_v10_5_laporan_periodik.sql` → *Run*.
   (Aman dijalankan ulang; tidak menghapus data. Bila tabel `period_reports` dari paket lama sudah ada, datanya tetap dipakai.)
3. Upload perubahan ke GitHub **sesuai struktur folder** (bukan file ZIP-nya):
   - ganti: `index.html`, `scripts/build_index.py`, `scripts/check.mjs`, `src/server/index.js`, `src/server/period.js`, `package.json`, `tests/run_db_tests.sh`, `tests/run_e2e.sh`
   - baru: `ui/v10_periodik.js`, `ui/v10_periodik.css`, `supabase/migrations/20261215_012_v10_5_laporan_periodik.sql`, `tests/sql/95_periodik.sql`, `tests/v10_5_periodik_smoke.py`, `tests/e2e_periodik.py`, `docs/UPDATE_V10_5_LAPORAN_PERIODIK.md`
   - **hapus dari repo** (sudah dipindah ke arsip): `src/index.js`, `src/v18_frontend.js`, `src/drafts.js`, `src/v18_styles.css`,
     dan 16 file `supabase/migrations/2026111*_*.sql` (daftar di `supabase/arsip_v13_v28_JANGAN_DIJALANKAN/`).
     Cara termudah: hapus isi repo lama lalu unggah seluruh isi ZIP ini (tanpa `node_modules`).
4. GitHub → **Actions** → pastikan workflow deploy hijau → buka aplikasi, tekan *refresh* (atau tutup-buka tab).
5. Uji: login akun toko → menu **Laporan** → isi Weekly Sales (dengan Reason), Weekly Genset, Monthly APAR.
   Login Master/SPV → **Laporan Periodik → Kepatuhan / Reason Pencapaian / Riwayat & Validasi** → Approve.

## Hasil pengujian (lokal, data uji — bukan produksi)
- Migrasi SQL 006→011→**012 v10.5** dijalankan 2× (idempotent) + 11 uji fungsi database (isolasi toko, validasi wajib,
  foto tidak valid ditolak, approve mengunci, batal validasi Master, matriks kepatuhan, foto terlindungi dari pembersihan).
- Kompatibel dengan database yang sudah pernah menjalankan file lama `20261113_012_periodic_reports.sql`.
- Uji browser 3 role (Store HP 390px, SPV & Master desktop): 20 skenario, 0 error JavaScript.
- Penjelajah semua menu × 3 role: 0 error JavaScript.
- Uji end-to-end penuh (build Vite asli + PostgreSQL + Storage tiruan): login, unggah foto, kirim 3 laporan, dashboard, rekap reason,
  approve, laporan terkunci — semua lulus. `npm run build` & `node scripts/check.mjs` lulus.
- Catatan: uji lama `tests/v10_ui_smoke.py` dan `tests/v11_compact_smoke.py` sudah gagal juga pada kode asli (ditulis untuk tampilan cabang lain), tidak terkait perubahan ini.
