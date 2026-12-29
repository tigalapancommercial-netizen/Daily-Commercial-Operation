-- v10.7: Daily Routine punya tanggal berakhir. Jalankan setelah 013. Aman dijalankan ulang, tidak mengubah data yang ada.
alter table dco.rutin add column if not exists akhir text not null default '';
notify pgrst, 'reload schema';
