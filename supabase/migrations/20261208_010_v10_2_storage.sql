-- =====================================================================
-- v10.2 — Hapus di aplikasi = file foto ikut terhapus di Supabase Storage + Pembersih Storage
-- Jalankan SETELAH 006, 008, 009. Aman dijalankan ulang (tidak menghapus data).
--
-- 1. Trigger "photo_gc" di tabel data: setiap baris dihapus / fotonya diganti / fotonya di-✕,
--    path foto lama masuk antrean dco.photo_gc. Aplikasi lalu menghapus filenya lewat Storage API.
--    (Juga menangkap penghapusan dari SQL Editor / arsip.)
-- 2. Pengecekan "foto masih dipakai?" memindai SEMUA tabel skema dco (termasuk tabel versi lama),
--    jadi foto yang masih dipakai di mana pun tidak ikut terhapus.
-- 3. dco.photo_keep: foto milik file backup arsip (agar link foto di file backup tetap bisa dibuka).
--    Menghapus file backup = foto-fotonya ikut dibersihkan.
-- 4. dco_storage_usage / dco_storage_orphans: pemakaian storage per bucket & pembersihan foto yatim
--    (foto yang tidak dipakai data apa pun: upload batal, foto diganti, sisa versi lama).
-- 5. Bucket lama "store-evidence" (aplikasi versi sebelum v9) bisa dikosongkan oleh Master.
-- =====================================================================
begin;

create table if not exists dco.photo_gc (name text primary key, queued_at timestamptz not null default now());
create table if not exists dco.photo_keep (name text not null, backup_id bigint not null references dco.backups(id) on delete cascade, primary key (name, backup_id));
create index if not exists photo_keep_name on dco.photo_keep(name);
alter table dco.backups add column if not exists foto_terdaftar boolean not null default false;
alter table dco.photo_gc enable row level security;
alter table dco.photo_keep enable row level security;
revoke all on dco.photo_gc, dco.photo_keep from public, anon, authenticated;

-- Ambil semua path foto Storage dari teks apa pun (kolom, JSON, daftar dipisah koma)
create or replace function dco.photo_paths_text(t text) returns text[] language sql immutable set search_path = pg_catalog, pg_temp as $$
select coalesce(array_agg(distinct m[1]), '{}') from regexp_matches(coalesce(t, ''), '(\d{4}-\d{2}/[0-9a-f]{32}_[A-Za-z0-9]{4,16}\.(?:jpg|jpeg|png|webp))', 'g') m $$;
-- Seluruh kolom baris (termasuk foto_after dll. dari versi lama)
create or replace function dco.photo_paths(r jsonb) returns text[] language sql immutable set search_path = pg_catalog, pg_temp as $$
select dco.photo_paths_text(r::text) $$;

-- Tabel yang dipindai untuk mencari referensi foto (semua tabel skema dco kecuali tabel teknis)
create or replace function dco.photo_ref_tables() returns setof text language sql stable set search_path = pg_catalog, pg_temp as $$
select c.relname::text from pg_class c join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'dco' and c.relkind in ('r', 'p')
   and c.relname not in ('photo_trash', 'photo_gc', 'photo_keep', 'photo_receipts', 'upload_tickets', 'sessions', 'backups',
                         'campaign_photo_cleanup', 'campaign_purge_log')
 order by 1 $$;

-- SQL "select name from ..." berisi semua foto yang masih dipakai (dibangun dinamis dari daftar tabel).
-- p_keep = true: foto milik file backup arsip ikut dihitung "dipakai".
drop function if exists dco.photo_refs_sql();
create or replace function dco.photo_refs_sql(p_keep boolean default true) returns text language sql stable set search_path = pg_catalog, pg_temp as $$
select coalesce(string_agg(format('select m[1] as name from dco.%I x, regexp_matches(to_jsonb(x)::text, %L, ''g'') m', t,
         '(\d{4}-\d{2}/[0-9a-f]{32}_[A-Za-z0-9]{4,16}\.(?:jpg|jpeg|png|webp))'), ' union '), 'select null::text as name where false')
       || case when p_keep then ' union select k.name from dco.photo_keep k' else '' end
  from dco.photo_ref_tables() t $$;

-- Dari daftar kandidat, mana yang masih dipakai?
create or replace function dco.photo_refs(cands text[]) returns text[] language plpgsql stable set search_path = pg_catalog, pg_temp as $$
declare outp text[];
begin
  if coalesce(cardinality(cands), 0) = 0 then return '{}'; end if;
  execute 'select coalesce(array_agg(distinct r.name), ''{}'') from (' || dco.photo_refs_sql() || ') r where r.name = any($1)' into outp using cands;
  return outp;
end $$;

create or replace function dco.photo_referenced(p text) returns boolean language sql stable set search_path = pg_catalog, pg_temp as $$
select p = any(dco.photo_refs(array[p])) $$;

-- Izinkan aplikasi menghapus file yang sudah tidak dipakai (izin berlaku 15 menit)
create or replace function dco.grant_trash(paths text[]) returns text[] language plpgsql set search_path = pg_catalog, pg_temp as $$
declare c text[]; r text[]; outp text[];
begin
  delete from dco.photo_trash where expires_at < now();
  select coalesce(array_agg(distinct p), '{}') into c from unnest(coalesce(paths, '{}')) p
   where p ~ '^\d{4}-\d{2}/[0-9a-f]{32}_[A-Za-z0-9]{4,16}\.(jpg|jpeg|png|webp)$';
  if cardinality(c) = 0 then return '{}'; end if;
  r := dco.photo_refs(c);
  select coalesce(array_agg(p), '{}') into outp from unnest(c) p where not (p = any(r));
  insert into dco.photo_trash(name, expires_at) select p, now() + interval '15 minutes' from unnest(outp) p
    on conflict (name) do update set expires_at = excluded.expires_at;
  return outp;
end $$;

-- Trigger: foto lama (baris dihapus / foto diganti / foto di-✕) masuk antrean pembersihan
create or replace function dco.trg_photo_gc() returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare o text[]; n text[] := '{}';
begin
  o := dco.photo_paths_text(to_jsonb(old)::text);
  if cardinality(o) = 0 then return null; end if;
  if tg_op = 'UPDATE' then n := dco.photo_paths_text(to_jsonb(new)::text); end if;
  insert into dco.photo_gc(name) select x from unnest(o) x where not (x = any(n)) on conflict (name) do nothing;
  return null;
end $$;
do $$ declare t text; begin
  foreach t in array array['masalah', 'tugas', 'ceklis', 'dso', 'visit', 'visit_issue', 'rutin', 'jadwal'] loop
    if to_regclass('dco.' || t) is not null then
      execute format('drop trigger if exists photo_gc on dco.%I', t);
      execute format('create trigger photo_gc after update or delete on dco.%I for each row execute function dco.trg_photo_gc()', t);
    end if;
  end loop; end $$;

-- Proses antrean: kembalikan path yang boleh dihapus aplikasi (semua pengguna login boleh memicu)
create or replace function public.dco_photo_gc(p_token text, p_limit int default 300) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare me jsonb := dco.auth(p_token); c text[]; outp text[];
begin
  with d as (delete from dco.photo_gc where name in (select g.name from dco.photo_gc g order by g.queued_at
              limit greatest(1, least(coalesce(p_limit, 300), 1000)) for update skip locked) returning name)
  select coalesce(array_agg(name), '{}') into c from d;
  outp := dco.grant_trash(c);
  return jsonb_build_object('photos', to_jsonb(outp), 'remaining', (select count(*) from dco.photo_gc));
end $$;

-- Pemakaian storage & database (khusus Master). Sekalian membersihkan sesi/tiket kedaluwarsa.
create or replace function public.dco_storage_usage(p_token text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare me jsonb := dco.auth(p_token); res jsonb; foto jsonb; bk jsonb;
begin
  perform dco.must_master(me);
  delete from dco.sessions where expires_at < now();
  delete from dco.upload_tickets where expires_at < now() - interval '1 day';
  delete from dco.photo_trash where expires_at < now();
  execute 'with live as (select distinct name from (' || dco.photo_refs_sql(false) || ') r where name is not null),
    o as (select name, coalesce((metadata->>''size'')::bigint, 0) as sz, created_at,
                 name ~ ''^\d{4}-\d{2}/[0-9a-f]{32}_[A-Za-z0-9]{4,16}\.(jpg|jpeg|png|webp)$'' as ours,
                 exists(select 1 from live where live.name = objects.name) as used,
                 exists(select 1 from dco.photo_keep k where k.name = objects.name) as kept
            from storage.objects where bucket_id = ''dco-foto'')
    select jsonb_build_object(
      ''files'', count(*), ''bytes'', coalesce(sum(sz), 0),
      ''used_files'', count(*) filter (where used), ''used_bytes'', coalesce(sum(sz) filter (where used), 0),
      ''kept_files'', count(*) filter (where kept and not used), ''kept_bytes'', coalesce(sum(sz) filter (where kept and not used), 0),
      ''orphan_files'', count(*) filter (where ours and not used and not kept and created_at < now() - interval ''1 hour''),
      ''orphan_bytes'', coalesce(sum(sz) filter (where ours and not used and not kept and created_at < now() - interval ''1 hour''), 0),
      ''recent_files'', count(*) filter (where ours and not used and not kept and created_at >= now() - interval ''1 hour''),
      ''other_files'', count(*) filter (where not ours)) from o' into foto;
  select jsonb_build_object('count', count(*), 'bytes', coalesce(sum(length(isi)), 0),
           'perlu_daftar', coalesce(jsonb_agg(id order by id) filter (where not foto_terdaftar), '[]'::jsonb)) into bk from dco.backups;
  select jsonb_build_object(
    'buckets', coalesce((select jsonb_agg(jsonb_build_object('bucket', bucket_id, 'files', n, 'bytes', b) order by b desc)
                 from (select bucket_id, count(*) n, coalesce(sum((metadata->>'size')::bigint), 0) b from storage.objects group by bucket_id) z), '[]'::jsonb),
    'foto', foto, 'backups', bk,
    'gc_queue', (select count(*) from dco.photo_gc),
    'db_bytes', pg_database_size(current_database()),
    'tables', coalesce((select jsonb_agg(jsonb_build_object('table', relname, 'bytes', sz) order by sz desc) from (
                select c.relname::text as relname, pg_total_relation_size(c.oid) sz from pg_class c join pg_namespace n on n.oid = c.relnamespace
                 where n.nspname = 'dco' and c.relkind = 'r' order by sz desc limit 8) t), '[]'::jsonb)) into res;
  return res;
end $$;

-- Ambil sekumpulan foto yatim (tidak dipakai data apa pun, bukan milik backup arsip, umur > p_min_age menit)
-- dan beri izin hapus 15 menit. p_bucket 'store-evidence' = bucket versi lama (wajib p_confirm 'HAPUS BUCKET LAMA').
create or replace function public.dco_storage_orphans(p_token text, p_bucket text default 'dco-foto', p_limit int default 200,
  p_min_age int default 60, p_confirm text default '') returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare me jsonb := dco.auth(p_token); lim int := greatest(1, least(coalesce(p_limit, 200), 1000)); names text[]; sz bigint; rest bigint;
begin
  perform dco.must_master(me);
  delete from dco.photo_trash where expires_at < now();
  if coalesce(p_bucket, 'dco-foto') = 'dco-foto' then
    execute 'with refs as (' || dco.photo_refs_sql() || '),
      c as (select o.name, coalesce((o.metadata->>''size'')::bigint, 0) sz from storage.objects o
             where o.bucket_id = ''dco-foto'' and o.created_at < now() - make_interval(mins => $1)
               and o.name ~ ''^\d{4}-\d{2}/[0-9a-f]{32}_[A-Za-z0-9]{4,16}\.(jpg|jpeg|png|webp)$''
               and not exists (select 1 from refs r where r.name = o.name)),
      pick as (select * from c order by name limit $2)
      select coalesce(array_agg(name), ''{}''), coalesce(sum(sz), 0), (select count(*) from c) - count(*) from pick'
      into names, sz, rest using greatest(0, coalesce(p_min_age, 60)), lim;
    insert into dco.photo_trash(name, expires_at) select n, now() + interval '15 minutes' from unnest(names) n
      on conflict (name) do update set expires_at = excluded.expires_at;
  elsif p_bucket = 'store-evidence' then
    if coalesce(p_confirm, '') <> 'HAPUS BUCKET LAMA' then raise exception 'Ketik HAPUS BUCKET LAMA untuk konfirmasi'; end if;
    select coalesce(array_agg(name), '{}'), coalesce(sum(s), 0) into names, sz from (
      select o.name, coalesce((o.metadata->>'size')::bigint, 0) s from storage.objects o where o.bucket_id = 'store-evidence' order by o.name limit lim) z;
    select count(*) - cardinality(names) into rest from storage.objects where bucket_id = 'store-evidence';
    insert into dco.photo_trash(name, expires_at) select 'store-evidence::' || n, now() + interval '15 minutes' from unnest(names) n
      on conflict (name) do update set expires_at = excluded.expires_at;
  else
    raise exception 'Bucket % tidak dikelola aplikasi ini', p_bucket;
  end if;
  return jsonb_build_object('bucket', coalesce(p_bucket, 'dco-foto'), 'names', to_jsonb(names), 'bytes', sz, 'remaining', greatest(0, rest));
end $$;

-- Daftarkan foto milik file backup arsip (agar tidak ikut dibersihkan). p_photos kosong = backup tanpa foto yang perlu disimpan.
create or replace function public.dco_backup_keep(p_token text, p_id bigint, p_photos text[]) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare me jsonb := dco.auth(p_token); n int;
begin
  perform dco.must_master(me);
  if not exists (select 1 from dco.backups where id = p_id) then raise exception 'Backup tidak ditemukan'; end if;
  insert into dco.photo_keep(name, backup_id) select distinct p, p_id from unnest(coalesce(p_photos, '{}')) p
   where p ~ '^\d{4}-\d{2}/[0-9a-f]{32}_[A-Za-z0-9]{4,16}\.(jpg|jpeg|png|webp)$' on conflict do nothing;
  get diagnostics n = row_count;
  update dco.backups set foto_terdaftar = true where id = p_id;
  return jsonb_build_object('id', p_id, 'kept', n);
end $$;

-- Hapus file backup: foto miliknya (yang tidak dipakai data aktif) masuk antrean pembersihan
create or replace function public.dco_backup_delete(p_token text, p_id bigint) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare me jsonb := dco.auth(p_token); n int;
begin
  perform dco.must_master(me);
  insert into dco.photo_gc(name) select k.name from dco.photo_keep k where k.backup_id = p_id on conflict (name) do nothing;
  delete from dco.backups where id = p_id;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'Backup tidak ditemukan'; end if;
  return jsonb_build_object('ok', true);
end $$;

-- Izin baca/hapus file bucket lama hanya untuk file yang sudah diizinkan Master (15 menit)
drop policy if exists dco_legacy_select on storage.objects;
create policy dco_legacy_select on storage.objects for select to anon, authenticated
  using (bucket_id = 'store-evidence' and public.dco_trash_ok('store-evidence::' || name));
drop policy if exists dco_legacy_delete on storage.objects;
create policy dco_legacy_delete on storage.objects for delete to anon, authenticated
  using (bucket_id = 'store-evidence' and public.dco_trash_ok('store-evidence::' || name));

create or replace function public.dco_ping() returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
select jsonb_build_object('version', 'v10.2', 'now_ms', floor(extract(epoch from now()) * 1000)::bigint, 'today', dco.today(), 'now', dco.now_s(),
  'stores', (select count(*) from dco.toko), 'users', (select count(*) from dco.users)) $$;

do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.proname in ('dco_archive_preview', 'dco_archive_rows', 'dco_archive_delete',
              'dco_backup_save', 'dco_backup_list', 'dco_backup_get', 'dco_backup_delete', 'dco_backup_keep', 'dco_delete', 'dco_dso_patch',
              'dco_rows', 'dco_rows_batch', 'dco_data_check', 'dco_fix_dates', 'dco_photo_list', 'dco_photo_gc', 'dco_storage_usage', 'dco_storage_orphans') loop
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
