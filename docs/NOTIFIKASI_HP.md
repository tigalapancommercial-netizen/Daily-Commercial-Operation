# Notifikasi HP (v10.15)

Pengingat dikirim sekitar jam **10.00** dan **20.00 WITA**, hanya ke akun yang menyalakannya dan hanya bila ada yang belum diisi. Toko menerima daftar isian tokonya. SPV dan Master menerima ringkasan semua toko. Angka sales tidak ditulis di notifikasi.

## Yang ditagih
| Isian | Kapan dianggap belum diisi |
| --- | --- |
| Sales harian | semua tanggal bulan ini yang masih kosong sampai kemarin, dan bulan lalu sampai tanggal 7 (hari tutup diisi 0) |
| DSO | lewat batas jam tiap form di Pengaturan, atau ditolak SPV |
| Laporan mingguan | Sabtu dan Minggu |
| Laporan bulanan | 3 hari terakhir bulan |
| KPI toko bulan lalu | tanggal 1 sampai 7 |
| Checklist dan briefing | mulai 19.30 WITA |

## Cara kerja
- `.github/workflows/pengingat.yml` menjalankan `scripts/pengingat.mjs`. Secret yang dipakai sama dengan migrasi otomatis (`docs/DEPLOY_OTOMATIS.md`).
- Kunci pengirim dibuat otomatis saat deploy dan disimpan di database. Jangan menghapus isi `dco.push_kunci`: semua HP harus menyalakan notifikasi lagi.
- Jadwal GitHub pernah terlambat 7 jam (29 Desember 2026), jadi dicoba dua kali tiap jam. Yang datang paling cepat 2,5 jam sebelum 09.45 atau 19.45 WITA menunggu sampai waktunya, dan pengiriman masih boleh sampai 13.00 atau 23.00. Satu orang tetap menerima paling banyak satu notifikasi per jadwal.
- GitHub mematikan jadwal di repo publik yang tidak berubah selama 60 hari. Nyalakan lagi di tab **Actions** > **Pengingat isian** > **Enable workflow**. Master melihat waktu pengiriman terakhir di menu lonceng.
- `public/opr-notif.js` hanya menampilkan notifikasi dan tidak boleh menyimpan halaman.

## Toko yang belum buka (v10.16)
Master mengisi **Tanggal buka** di Sales Store > Pengaturan. Sebelum tanggal itu, toko tidak masuk peringatan, lonceng, notifikasi HP, dan kepatuhan. Kosong berarti toko sudah buka.
