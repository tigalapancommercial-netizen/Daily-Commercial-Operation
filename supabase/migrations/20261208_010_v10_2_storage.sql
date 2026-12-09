-- =====================================================================
-- v10.3 — Hapus di aplikasi = file foto ikut terhapus di Supabase Storage + Pembersih Storage (versi cepat)
-- Jalankan SETELAH 006, 008, 009. Aman dijalankan ulang (tidak menghapus data).
-- v10.3: daftar foto terpakai disimpan di tabel dco.photo_ref (diperbarui otomatis oleh trigger), sehingga cek
--        "foto masih dipakai?", hitung pemakaian storage, dan pembersihan selesai dalam milidetik — tidak lagi
--        memindai semua tabel (di v10.2 bisa melewati batas waktu Supabase: "Proses terlalu lama").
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
select coalesce(array_agg(distinct m[1]), '{}') from regexp_matches(coalesce(t, ''), '(\d{4}-\d{2}/[0-9a-f]{32}_[A-Za-z0-9]{4,16}\.(?:jpg|jpeg|png|webp|pdf|xlsx|xls|csv|docx|doc|pptx|txt))(?![A-Za-z0-9])', 'g') m $$;
-- Seluruh kolom baris (termasuk foto_after dll. dari versi lama)
create or replace function dco.photo_paths(r jsonb) returns text[] language sql immutable set search_path = pg_catalog, pg_temp as $$
select dco.photo_paths_text(r::text) $$;

-- Tabel yang dipindai untuk mencari referensi foto (semua tabel skema dco kecuali tabel teknis)
create or replace function dco.photo_ref_tables() returns setof text language sql stable set search_path = pg_catalog, pg_temp as $$
select c.relname::text from pg_class c join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'dco' and c.relkind in ('r', 'p')
   and c.relname not in ('photo_trash', 'photo_gc', 'photo_keep', 'photo_ref', 'photo_receipts', 'upload_tickets', 'sessions', 'backups',
                         'campaign_photo_cleanup', 'campaign_purge_log')
 order by 1 $$;

-- Indeks foto terpakai: nama path + jumlah baris yang memakainya (dipelihara trigger di semua tabel data)
create table if not exists dco.photo_ref (name text primary key, cnt int not null default 0);
alter table dco.photo_ref enable row level security;
revoke all on dco.photo_ref from public, anon, authenticated;
drop function if exists dco.photo_refs_sql(boolean);
drop function if exists dco.photo_refs_sql();

-- Dari daftar kandidat, mana yang masih dipakai (data aktif atau file backup arsip)?
create or replace function dco.photo_refs(cands text[]) returns text[] language sql stable set search_path = pg_catalog, pg_temp as $$
select coalesce(array_agg(distinct z.name), '{}') from (
  select r.name from dco.photo_ref r where r.name = any(coalesce(cands, '{}')) and r.cnt > 0
  union all select k.name from dco.photo_keep k where k.name = any(coalesce(cands, '{}'))) z $$;

create or replace function dco.photo_referenced(p text) returns boolean language sql stable set search_path = pg_catalog, pg_temp as $$
select exists(select 1 from dco.photo_ref r where r.name = p and r.cnt > 0) or exists(select 1 from dco.photo_keep k where k.name = p) $$;

-- Izinkan aplikasi menghapus file yang sudah tidak dipakai (izin berlaku 15 menit)
create or replace function dco.grant_trash(paths text[]) returns text[] language plpgsql set search_path = pg_catalog, pg_temp as $$
declare c text[]; r text[]; outp text[];
begin
  delete from dco.photo_trash where expires_at < now();
  select coalesce(array_agg(distinct p), '{}') into c from unnest(coalesce(paths, '{}')) p
   where p ~ '^\d{4}-\d{2}/[0-9a-f]{32}_[A-Za-z0-9]{4,16}\.(jpg|jpeg|png|webp|pdf|xlsx|xls|csv|docx|doc|pptx|txt)$';
  if cardinality(c) = 0 then return '{}'; end if;
  r := dco.photo_refs(c);
  select coalesce(array_agg(p), '{}') into outp from unnest(c) p where not (p = any(r));
  insert into dco.photo_trash(name, expires_at) select p, now() + interval '15 minutes' from unnest(outp) p
    on conflict (name) do update set expires_at = excluded.expires_at;
  return outp;
end $$;

-- Trigger: perbarui indeks foto; foto yang tidak lagi dipakai baris itu masuk antrean pembersihan
create or replace function dco.trg_photo_gc() returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare o text[] := '{}'; n text[] := '{}'; gone text[]; added text[];
begin
  if tg_op in ('UPDATE', 'DELETE') then o := dco.photo_paths_text(to_jsonb(old)::text); end if;
  if tg_op in ('INSERT', 'UPDATE') then n := dco.photo_paths_text(to_jsonb(new)::text); end if;
  if cardinality(o) = 0 and cardinality(n) = 0 then return null; end if;
  select coalesce(array_agg(x), '{}') into added from unnest(n) x where not (x = any(o));
  select coalesce(array_agg(x), '{}') into gone from unnest(o) x where not (x = any(n));
  if cardinality(added) > 0 then
    insert into dco.photo_ref(name, cnt) select x, 1 from unnest(added) x on conflict (name) do update set cnt = dco.photo_ref.cnt + 1;
  end if;
  if cardinality(gone) > 0 then
    update dco.photo_ref set cnt = cnt - 1 where name = any(gone);
    delete from dco.photo_ref where name = any(gone) and cnt <= 0;
    insert into dco.photo_gc(name) select x from unnest(gone) x on conflict (name) do nothing;
  end if;
  return null;
end $$;

-- Pasang trigger di semua tabel data (termasuk tabel versi lama) lalu isi ulang indeks dari data yang ada.
-- CREATE TRIGGER mengunci tabel dari perubahan sampai migrasi selesai, jadi indeks pasti sama dengan data.
do $$ declare t text; begin
  foreach t in array array['masalah', 'tugas', 'ceklis', 'dso', 'visit', 'visit_issue', 'rutin', 'jadwal'] loop
    if to_regclass('dco.' || t) is not null then execute format('drop trigger if exists photo_gc on dco.%I', t); end if;
  end loop;
  for t in select dco.photo_ref_tables() loop
    execute format('drop trigger if exists photo_ref on dco.%I', t);
    execute format('create trigger photo_ref after insert or update or delete on dco.%I for each row execute function dco.trg_photo_gc()', t);
  end loop;
end $$;

create or replace function dco.photo_ref_rebuild() returns int language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare t text; n int;
begin
  delete from dco.photo_ref;
  for t in select dco.photo_ref_tables() loop
    execute format('insert into dco.photo_ref(name, cnt) select p, count(*) from (select distinct x.ctid, m[1] as p from dco.%I x, '
      || 'regexp_matches(to_jsonb(x)::text, %L, ''g'') m) z group by p on conflict (name) do update set cnt = dco.photo_ref.cnt + excluded.cnt',
      t, '(\d{4}-\d{2}/[0-9a-f]{32}_[A-Za-z0-9]{4,16}\.(?:jpg|jpeg|png|webp|pdf|xlsx|xls|csv|docx|doc|pptx|txt))(?![A-Za-z0-9])');
  end loop;
  select count(*) into n from dco.photo_ref;
  return n;
end $$;
select dco.photo_ref_rebuild();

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
  with o as (select s.name, coalesce((s.metadata->>'size')::bigint, 0) as sz, s.created_at,
                    s.name ~ '^\d{4}-\d{2}/[0-9a-f]{32}_[A-Za-z0-9]{4,16}\.(jpg|jpeg|png|webp|pdf|xlsx|xls|csv|docx|doc|pptx|txt)$' as ours
               from storage.objects s where s.bucket_id = 'dco-foto'),
       x as (select o.*, r.name is not null as used, k.name is not null as kept from o
               left join dco.photo_ref r on r.name = o.name and r.cnt > 0
               left join (select distinct pk.name from dco.photo_keep pk) k on k.name = o.name)
  select jsonb_build_object(
      'files', count(*), 'bytes', coalesce(sum(sz), 0),
      'used_files', count(*) filter (where used), 'used_bytes', coalesce(sum(sz) filter (where used), 0),
      'kept_files', count(*) filter (where kept and not used), 'kept_bytes', coalesce(sum(sz) filter (where kept and not used), 0),
      'orphan_files', count(*) filter (where ours and not used and not kept and created_at < now() - interval '1 hour'),
      'orphan_bytes', coalesce(sum(sz) filter (where ours and not used and not kept and created_at < now() - interval '1 hour'), 0),
      'recent_files', count(*) filter (where ours and not used and not kept and created_at >= now() - interval '1 hour'),
      'other_files', count(*) filter (where not ours)) into foto from x;
  select jsonb_build_object('count', count(*), 'bytes', coalesce(sum(octet_length(isi)), 0),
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
    with c as (select o.name as oname, coalesce((o.metadata->>'size')::bigint, 0) as osz from storage.objects o
                where o.bucket_id = 'dco-foto' and o.created_at < now() - make_interval(mins => greatest(0, coalesce(p_min_age, 60)))
                  and o.name ~ '^\d{4}-\d{2}/[0-9a-f]{32}_[A-Za-z0-9]{4,16}\.(jpg|jpeg|png|webp|pdf|xlsx|xls|csv|docx|doc|pptx|txt)$'
                  and not exists (select 1 from dco.photo_ref r where r.name = o.name and r.cnt > 0)
                  and not exists (select 1 from dco.photo_keep k where k.name = o.name)),
         pick as (select c.oname, c.osz from c order by c.oname limit lim)
    select coalesce((select array_agg(pick.oname) from pick), '{}'), coalesce((select sum(pick.osz) from pick), 0), (select count(*) from c) - (select count(*) from pick)
      into names, sz, rest;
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
   where p ~ '^\d{4}-\d{2}/[0-9a-f]{32}_[A-Za-z0-9]{4,16}\.(jpg|jpeg|png|webp|pdf|xlsx|xls|csv|docx|doc|pptx|txt)$' on conflict do nothing;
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
select jsonb_build_object('version', 'v10.2', 'photo_index', true, 'now_ms', floor(extract(epoch from now()) * 1000)::bigint, 'today', dco.today(), 'now', dco.now_s(),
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
