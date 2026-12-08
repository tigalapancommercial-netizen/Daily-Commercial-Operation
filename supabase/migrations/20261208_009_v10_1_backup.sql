-- =====================================================================
-- v10.1 — Backup & Hapus lebih andal (jalankan SETELAH 006 dan 008; aman dijalankan ulang)
-- 1. Batas waktu proses berat dinaikkan ke 60 detik. Di Supabase peran anon dibatasi ±3 detik,
--    sehingga backup/arsip/hapus data yang besar bisa terhenti ("statement timeout").
--    PostgREST menerapkan "set statement_timeout" milik fungsi per transaksi (hoisted setting).
-- 2. Index tanggal agar pratinjau/backup/hapus per rentang tanggal tetap cepat.
-- 3. dco_ping melaporkan versi v10.1 (banner peringatan di aplikasi hilang setelah file ini dijalankan).
-- =====================================================================
begin;

create index if not exists masalah_tgl on dco.masalah(tanggal);
create index if not exists tugas_tgl on dco.tugas(tanggal);
create index if not exists ceklis_tgl on dco.ceklis(tanggal);
create index if not exists dso_tgl on dco.dso(tanggal);
create index if not exists visit_tgl on dco.visit(tanggal);
create index if not exists visit_issue_tgl on dco.visit_issue(tanggal);
create index if not exists jadwal_tgl on dco.jadwal(tanggal);

create or replace function public.dco_ping() returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
select jsonb_build_object('version', 'v10.1', 'now_ms', floor(extract(epoch from now()) * 1000)::bigint, 'today', dco.today(), 'now', dco.now_s(),
  'stores', (select count(*) from dco.toko), 'users', (select count(*) from dco.users)) $$;

-- Fungsi berat: backup, arsip, hapus, unduh backup, analitik/galeri/kualitas data
do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.proname in ('dco_archive_preview', 'dco_archive_rows', 'dco_archive_delete',
              'dco_backup_save', 'dco_backup_list', 'dco_backup_get', 'dco_backup_delete',
              'dco_rows', 'dco_rows_batch', 'dco_data_check', 'dco_fix_dates', 'dco_photo_list') loop
    execute format('alter function %s set statement_timeout = %L', f.sig, '60s');
  end loop; end $$;

do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.proname like 'dco\_%' loop
    execute format('revoke all on function %s from public', f.sig);
    execute format('grant execute on function %s to anon, authenticated, service_role', f.sig);
  end loop; end $$;
revoke all on all functions in schema dco from public;
notify pgrst, 'reload schema';
commit;
