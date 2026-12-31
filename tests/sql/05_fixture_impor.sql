-- Data contoh pengganti file impor 007 (data asli tidak disimpan di repo) agar uji end-to-end bisa dijalankan siapa saja:
-- 33 masalah (14 On Progress, 5 Open, 2 Pending, 12 Selesai), 1 Daily Routine, 1 checklist. Isinya fiktif.
insert into dco.masalah(id, tanggal, toko, sesi, pemimpin, kategori, masalah, solusi, pic, due_date, prioritas, status, progress, tgl_selesai, dibuat_oleh, update_oleh)
select 'MS-' || lpad(i::text, 5, '0'), case when i <= 22 then '2026-11-10' else '2026-11-11' end,
  case when i in (3, 8, 13, 18, 25) then 'MAMU PALOPO' when i in (1, 28) then 'TIGALAPANKAOS BTP' else (array['TIGALAPANKAOS BONE','MAMU BTP','TIGALAPANKAOS PALU','MAMU TAMALATE','MAMU KENDARI','MAMU GOWA'])[1 + i % 6] end,
  'Pagi', 'Leader', 'Operasional', 'Contoh masalah ' || i, 'Contoh solusi ' || i, 'PIC ' || (1 + i % 4), '2026-11-20',
  (array['Kritis','Tinggi','Sedang','Rendah'])[1 + i % 4], s, case when s = 'Selesai' then '100' else '20' end,
  case when s = 'Selesai' then '2026-11-15' else '' end, 'MIGRASI', 'MIGRASI'
from (select i, case when i in (25, 23, 2, 4, 5, 6, 7, 9, 10, 11, 12, 14) then 'Selesai' when i in (3, 15, 16, 17, 19) then 'Open' when i in (20, 21) then 'Pending' else 'On Progress' end s
      from generate_series(1, 33) i) x on conflict do nothing;
insert into dco.rutin(id, judul, deskripsi, kategori, prioritas, frekuensi, toko, aktif, dibuat_oleh)
values ('RT-0001', 'Story WA Focus Selling', 'Posting story WhatsApp produk fokus', 'Marketing & Promo', 'Tinggi', 'Harian', 'SEMUA', 'Y', 'Master') on conflict do nothing;
insert into dco.ceklis(id, tanggal, toko, rutin_id, judul, status, jam)
values ('CK-000002', '2026-11-11', 'MAMU GOWA', 'RT-0001', 'Story WA Focus Selling', 'Selesai', '09:00') on conflict do nothing;
-- Tanggal contoh di atas makin lama makin tua. Tanpa baris ini arsip otomatis memindahkannya ke arsip saat Master masuk, sehingga jumlah yang diharapkan uji tidak lagi cocok.
update dco.auto_state set last_run_at = now(), sisa = false where id = 1;
