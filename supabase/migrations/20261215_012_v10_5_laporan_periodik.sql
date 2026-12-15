-- =====================================================================
-- v10.5 — LAPORAN PERIODIK: Weekly Sales, Monthly Sales (Reason Pencapaian), Weekly Genset, Monthly APAR
-- Jalankan SETELAH 006, 008, 009, 010, 011 (v10.4). Aman dijalankan ulang (idempotent).
-- TIDAK menghapus data apa pun. Bila tabel dco.period_reports sudah ada (dari paket v16/v17 lama),
-- tabel & datanya dipakai apa adanya; hanya fungsi yang diperbarui.
--
-- Perbedaan dengan file lama 20261113_012_periodic_reports.sql (JANGAN dijalankan lagi):
--  * Foto bukti mengikuti format v10 (beberapa foto per poin, dipisah koma) + lampiran v10.4.
--  * Foto laporan periodik masuk indeks dco.photo_ref, sehingga Pembersih Storage TIDAK menghapusnya.
--  * Validasi: Approve / Reject (wajib catatan) / Batal validasi (kembali ke Pending).
--  * Genset: status tiap poin pemeriksaan wajib diisi, poin "Perlu Perbaikan" wajib catatan.
-- =====================================================================
begin;

create table if not exists dco.period_reports (
  id uuid primary key default gen_random_uuid(),
  report_type text not null check (report_type in ('WEEKLY_SALES','WEEKLY_GENSET','MONTHLY_SALES','MONTHLY_APAR')),
  toko text not null,
  period_key text not null,
  period_start date not null,
  period_end date not null,
  report_date date not null,
  payload jsonb not null default '{}'::jsonb,
  evidence jsonb not null default '{}'::jsonb,
  status text not null default 'Submitted' check (status in ('Submitted','Approved','Rejected')),
  validation_status text not null default 'Pending' check (validation_status in ('Pending','Approved','Rejected')),
  validation_note text not null default '',
  submitted_by text not null,
  submitted_at timestamptz not null default now(),
  validated_by text not null default '',
  validated_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (report_type, toko, period_start)
);
create index if not exists dco_period_report_index on dco.period_reports(report_type, period_start desc, toko);
create index if not exists dco_period_report_pending on dco.period_reports(validation_status, updated_at desc);
create table if not exists dco.period_report_audit (
  id bigint generated always as identity primary key,
  report_id uuid not null references dco.period_reports(id) on delete restrict,
  actor text not null,
  event text not null,
  previous_data jsonb,
  next_data jsonb not null,
  recorded_at timestamptz not null default now()
);
create index if not exists period_audit_by_report on dco.period_report_audit(report_id, recorded_at desc);
alter table dco.period_reports enable row level security;
alter table dco.period_report_audit enable row level security;
revoke all on dco.period_reports, dco.period_report_audit from public, anon, authenticated;
revoke all on sequence dco.period_report_audit_id_seq from public, anon, authenticated;

-- ---------- Bantuan ----------
-- Daftar foto dari satu nilai bukti: "a,b,c" (format v10), array JSON ["a","b"], atau teks array JSON.
create or replace function dco.period_photo_items(v jsonb) returns text[] language plpgsql immutable
set search_path = pg_catalog, pg_temp as $$
declare raw text; arr jsonb; outp text[] := '{}'; x text; y text;
begin
  if v is null or jsonb_typeof(v) = 'null' then return outp; end if;
  if jsonb_typeof(v) = 'array' then arr := v;
  elsif jsonb_typeof(v) = 'string' then
    raw := btrim(v #>> '{}');
    if left(raw, 1) = '[' then begin arr := raw::jsonb; exception when others then arr := null; end; end if;
    if arr is null then
      foreach x in array string_to_array(raw, ',') loop
        y := btrim(x); if y <> '' and not (y = any(outp)) then outp := outp || y; end if;
      end loop;
      return outp;
    end if;
  else return array['<tidak valid>']; end if;
  if jsonb_typeof(arr) <> 'array' then return array['<tidak valid>']; end if;
  for x in select btrim(e #>> '{}') from jsonb_array_elements(arr) e loop
    if coalesce(x, '') <> '' and not (x = any(outp)) then outp := outp || x; end if;
  end loop;
  return outp;
end $$;

-- Rapikan + periksa semua bukti foto. Hasil: objek {kunci: "path1,path2"}; error bila ada foto tidak valid.
create or replace function dco.period_clean_evidence(p jsonb) returns jsonb language plpgsql immutable
set search_path = pg_catalog, pg_temp as $$
declare e record; items text[]; x text; outp jsonb := '{}'::jsonb; n int := 0;
begin
  if p is null then return outp; end if;
  if jsonb_typeof(p) <> 'object' then raise exception 'Daftar bukti foto tidak valid'; end if;
  for e in select key, value from jsonb_each(p) loop
    if e.key !~ '^[a-z_]{2,40}$' then raise exception 'Nama bukti foto tidak valid: %', e.key; end if;
    items := dco.period_photo_items(e.value);
    if cardinality(items) = 0 then continue; end if;
    if cardinality(items) > 10 then raise exception 'Maksimal 10 foto untuk bukti %', e.key; end if;
    foreach x in array items loop
      if not dco.valid_photo(x) then
        raise exception 'Bukti foto % tidak valid atau belum selesai diunggah. Unggah ulang fotonya.', e.key;
      end if;
    end loop;
    n := n + 1; if n > 30 then raise exception 'Terlalu banyak kelompok bukti foto'; end if;
    outp := outp || jsonb_build_object(e.key, array_to_string(items, ','));
  end loop;
  return outp;
end $$;

-- ---------- Daftar laporan (STORE hanya tokonya, dibatasi di database) ----------
create or replace function public.dco_period_list(
 p_token text, p_type text default null, p_store text default null,
 p_from date default null, p_to date default null,
 p_limit integer default 100, p_offset integer default 0
) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $fn$
declare
 me jsonb := dco.auth(p_token); mgr boolean := (me->>'is_mgr')::boolean;
 n integer := least(200, greatest(1, coalesce(p_limit, 100)));
 offs integer := greatest(0, coalesce(p_offset, 0));
 total_count bigint; result_rows jsonb;
begin
 if p_type is not null and p_type <> '' and p_type not in ('WEEKLY_SALES','WEEKLY_GENSET','MONTHLY_SALES','MONTHLY_APAR') then
   raise exception 'Jenis laporan tidak dikenal'; end if;
 if p_type = '' then p_type := null; end if;
 select count(*) into total_count from dco.period_reports r
 where (p_type is null or r.report_type = p_type)
   and (case when mgr then (p_store is null or p_store in ('', 'SEMUA') or r.toko = p_store) else r.toko = me->>'toko' end)
   and (p_from is null or r.period_start >= p_from)
   and (p_to is null or r.period_start <= p_to);
 select coalesce(jsonb_agg(to_jsonb(t) order by t.period_start desc, t.toko, t.report_type), '[]'::jsonb)
 into result_rows from (
   select r.* from dco.period_reports r
   where (p_type is null or r.report_type = p_type)
     and (case when mgr then (p_store is null or p_store in ('', 'SEMUA') or r.toko = p_store) else r.toko = me->>'toko' end)
     and (p_from is null or r.period_start >= p_from)
     and (p_to is null or r.period_start <= p_to)
   order by r.period_start desc, r.toko, r.report_type, r.id
   limit n offset offs
 ) t;
 return jsonb_build_object('rows', result_rows, 'total', total_count, 'offset', offs, 'limit', n, 'hasMore', (offs + n) < total_count);
end $fn$;

-- ---------- Kirim / kirim ulang (1 laporan per toko per minggu/bulan) ----------
create or replace function public.dco_period_submit(
 p_token text, p_type text, p_store text, p_report_date date,
 p_payload jsonb default '{}'::jsonb, p_evidence jsonb default '{}'::jsonb
) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $fn$
declare
 me jsonb := dco.auth(p_token); mgr boolean := (me->>'is_mgr')::boolean;
 is_master boolean := (me->>'is_master')::boolean;
 today date := (now() at time zone 'Asia/Makassar')::date;
 store_name text; start_date date; end_date date; pkey text; ev jsonb;
 cur dco.period_reports%rowtype; updated dco.period_reports%rowtype; old_doc jsonb; found_row boolean;
 genset text[] := array['physical','oil','fuel','cooling','starter','cables','safety','running'];
 apar text[] := array['pressure','seal','pin','rust','placement','access'];
 k text; st text;
begin
 if coalesce(p_type, '') not in ('WEEKLY_SALES','WEEKLY_GENSET','MONTHLY_SALES','MONTHLY_APAR') then
   raise exception 'Jenis laporan tidak dikenali'; end if;
 if p_report_date is null or p_report_date > today + 1 or p_report_date < date '2020-01-01' then
   raise exception 'Tanggal periode tidak valid'; end if;
 store_name := case when mgr then btrim(coalesce(p_store, '')) else me->>'toko' end;
 if coalesce(store_name, '') in ('', 'SEMUA') or not exists(select 1 from dco.toko where nama = store_name and aktif <> 'N') then
   raise exception 'Pilih toko yang aktif'; end if;
 if jsonb_typeof(p_payload) is distinct from 'object' then raise exception 'Isi laporan tidak valid'; end if;
 if length(p_payload::text) > 100000 then raise exception 'Isi laporan terlalu besar'; end if;
 if length(coalesce(p_evidence, '{}'::jsonb)::text) > 20000 then raise exception 'Daftar foto terlalu besar'; end if;
 ev := dco.period_clean_evidence(coalesce(p_evidence, '{}'::jsonb));

 if p_type in ('WEEKLY_SALES','MONTHLY_SALES') then
   if btrim(coalesce(p_payload->>'achievement', '')) = '' then raise exception 'Isi Achievement Sales (%%)'; end if;
   if length(btrim(coalesce(p_payload->>'reason', ''))) < 5 then raise exception 'Isi Reason Pencapaian (alasan tercapai / tidak tercapai)'; end if;
   if btrim(coalesce(p_payload->>'issues', '')) = '' then raise exception 'Isi issue operasional (boleh NIHIL)'; end if;
   if btrim(coalesce(p_payload->>'followup', '')) = '' then raise exception 'Isi follow-up issue sebelumnya (boleh NIHIL)'; end if;
 elsif p_type = 'WEEKLY_GENSET' then
   if coalesce(p_payload->>'has_genset', '') not in ('Ada Genset','Tidak ada Genset') then
     raise exception 'Pilih apakah toko memiliki genset'; end if;
   if p_payload->>'has_genset' = 'Ada Genset' then
     foreach k in array genset loop
       st := coalesce(p_payload->>(k || '_status'), '');
       if st not in ('OK','Perlu Perbaikan') then raise exception 'Status pemeriksaan genset "%" belum dipilih', k; end if;
       if st = 'Perlu Perbaikan' and btrim(coalesce(p_payload->>(k || '_note'), '')) = '' then
         raise exception 'Isi catatan untuk poin genset "%" yang perlu perbaikan', k; end if;
       if coalesce(ev->>k, '') = '' then raise exception 'Foto pemeriksaan genset "%" belum diunggah', k; end if;
     end loop;
   end if;
 elsif p_type = 'MONTHLY_APAR' then
   foreach k in array apar loop
     if coalesce(p_payload->>k, '') not in ('1','0') then raise exception 'Pemeriksaan APAR "%" belum diisi', k; end if;
   end loop;
   if coalesce(p_payload->>'expired_date', '') !~ '^\d{4}-\d{2}-\d{2}$' then
     raise exception 'Tanggal kedaluwarsa APAR tidak valid'; end if;
   if coalesce(ev->>'attachment', '') = '' then raise exception 'Foto bukti APAR wajib diunggah'; end if;
 end if;

 if left(p_type, 6) = 'WEEKLY' then
   start_date := date_trunc('week', p_report_date::timestamp)::date;
   end_date := start_date + 6;
   pkey := to_char(start_date, 'IYYY-"W"IW');
 else
   start_date := date_trunc('month', p_report_date::timestamp)::date;
   end_date := (start_date + interval '1 month' - interval '1 day')::date;
   pkey := to_char(start_date, 'YYYY-MM');
 end if;
 if start_date > today then raise exception 'Periode ini belum dimulai'; end if;

 perform pg_advisory_xact_lock(hashtext('dco:period:' || p_type || ':' || store_name || ':' || start_date::text));
 select * into cur from dco.period_reports r
  where r.report_type = p_type and r.toko = store_name and r.period_start = start_date for update;
 found_row := found;
 if found_row and cur.validation_status = 'Approved' and not is_master then
   raise exception 'Laporan periode ini sudah di-approve dan dikunci. Minta Master membatalkan validasi bila perlu revisi.'; end if;
 old_doc := case when found_row then to_jsonb(cur) else null end;
 if found_row then
   update dco.period_reports r set report_date = p_report_date, payload = p_payload, evidence = ev,
       status = 'Submitted', validation_status = 'Pending', validation_note = '', validated_by = '', validated_at = null,
       submitted_by = me->>'username', submitted_at = now(), updated_at = now()
     where r.id = cur.id returning * into updated;
 else
   insert into dco.period_reports(report_type, toko, period_key, period_start, period_end, report_date, payload, evidence,
       status, validation_status, submitted_by)
   values (p_type, store_name, pkey, start_date, end_date, p_report_date, p_payload, ev, 'Submitted', 'Pending', me->>'username')
   returning * into updated;
 end if;
 insert into dco.period_report_audit(report_id, actor, event, previous_data, next_data)
 values (updated.id, me->>'username', case when old_doc is null then 'SUBMIT' else 'RESUBMIT' end, old_doc, to_jsonb(updated));
 return to_jsonb(updated);
end $fn$;

-- ---------- Validasi: Approved / Rejected / Pending (= batal validasi) ----------
create or replace function public.dco_period_validate(p_token text, p_id uuid, p_action text, p_note text default '')
returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $fn$
declare me jsonb := dco.auth(p_token); cur dco.period_reports%rowtype; upd dco.period_reports%rowtype;
begin
 perform dco.must_mgr(me);
 if p_action not in ('Approved','Rejected','Pending') then raise exception 'Status validasi tidak dikenal'; end if;
 if p_action = 'Rejected' and btrim(coalesce(p_note, '')) = '' then raise exception 'Isi alasan / catatan revisi untuk Reject'; end if;
 select * into cur from dco.period_reports where id = p_id for update;
 if not found then raise exception 'Laporan tidak ditemukan'; end if;
 if cur.validation_status = 'Approved' and not (me->>'is_master')::boolean then
   raise exception 'Validasi yang telah disahkan hanya dapat diubah Master'; end if;
 if p_action = 'Pending' then
   update dco.period_reports set validation_status = 'Pending', status = 'Submitted',
     validation_note = left(coalesce(p_note, ''), 2000), validated_by = '', validated_at = null, updated_at = now()
   where id = p_id returning * into upd;
 else
   update dco.period_reports set validation_status = p_action, status = p_action,
     validation_note = left(coalesce(p_note, ''), 2000), validated_by = me->>'username', validated_at = now(), updated_at = now()
   where id = p_id returning * into upd;
 end if;
 insert into dco.period_report_audit(report_id, actor, event, previous_data, next_data)
 values (upd.id, me->>'username', case when p_action = 'Pending' then 'UNVALIDATE' else upper(p_action) end, to_jsonb(cur), to_jsonb(upd));
 return to_jsonb(upd);
end $fn$;

-- ---------- Matriks kepatuhan periode berjalan (semua toko aktif; STORE hanya tokonya) ----------
create or replace function public.dco_period_summary(p_token text, p_date date default null)
returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $fn$
declare me jsonb := dco.auth(p_token); w date; m date; refdate date; today date := (now() at time zone 'Asia/Makassar')::date;
 out_rows jsonb;
begin
 refdate := coalesce(p_date, today);
 w := date_trunc('week', refdate::timestamp)::date;
 m := date_trunc('month', refdate::timestamp)::date;
 select coalesce(jsonb_agg(jsonb_build_object(
    'toko', q.nama, 'type', types.kind,
    'periodKey', case when types.freq = 'WEEKLY' then to_char(w, 'IYYY-"W"IW') else to_char(m, 'YYYY-MM') end,
    'periodStart', case when types.freq = 'WEEKLY' then w else m end,
    'periodEnd', case when types.freq = 'WEEKLY' then w + 6 else (m + interval '1 month' - interval '1 day')::date end,
    'status', case when r.id is null then
       case when (case when types.freq = 'WEEKLY' then w + 6 else (m + interval '1 month' - interval '1 day')::date end) < today
            then 'Terlewat' else 'Belum Submit' end
       when r.validation_status = 'Approved' then 'Selesai'
       when r.validation_status = 'Rejected' then 'Perlu Revisi'
       else 'Menunggu Validasi' end,
    'id', r.id, 'submittedAt', r.submitted_at, 'submittedBy', r.submitted_by, 'validatedAt', r.validated_at,
    'validationStatus', r.validation_status,
    'achievement', case when types.kind like '%SALES' then r.payload->>'achievement' else null end
   ) order by q.nama, types.kind), '[]'::jsonb) into out_rows
 from dco.toko q
 cross join (values ('WEEKLY_SALES','WEEKLY'),('WEEKLY_GENSET','WEEKLY'),('MONTHLY_SALES','MONTHLY'),('MONTHLY_APAR','MONTHLY')) as types(kind, freq)
 left join dco.period_reports r on r.toko = q.nama and r.report_type = types.kind
    and r.period_start = case when types.freq = 'WEEKLY' then w else m end
 where q.aktif <> 'N' and ((me->>'is_mgr')::boolean or q.nama = me->>'toko');
 return jsonb_build_object('date', refdate, 'weekStart', w, 'monthStart', m, 'items', out_rows);
end $fn$;

revoke all on function public.dco_period_list(text,text,text,date,date,integer,integer) from public;
revoke all on function public.dco_period_submit(text,text,text,date,jsonb,jsonb) from public;
revoke all on function public.dco_period_validate(text,uuid,text,text) from public;
revoke all on function public.dco_period_summary(text,date) from public;
grant execute on function public.dco_period_list(text,text,text,date,date,integer,integer) to anon, authenticated, service_role;
grant execute on function public.dco_period_submit(text,text,text,date,jsonb,jsonb) to anon, authenticated, service_role;
grant execute on function public.dco_period_validate(text,uuid,text,text) to anon, authenticated, service_role;
grant execute on function public.dco_period_summary(text,date) to anon, authenticated, service_role;

-- ---------- Foto laporan periodik masuk indeks foto (v10.3) agar tidak dianggap "yatim" ----------
do $$
declare t text; n int;
begin
  if to_regprocedure('dco.trg_photo_gc()') is null or to_regclass('dco.photo_ref') is null then
    raise notice 'Migrasi 010 (indeks foto) belum dijalankan: lewati pemasangan trigger foto';
    return;
  end if;
  foreach t in array array['period_reports', 'period_report_audit'] loop
    execute format('drop trigger if exists photo_ref on dco.%I', t);
    execute format('create trigger photo_ref after insert or update or delete on dco.%I for each row execute function dco.trg_photo_gc()', t);
  end loop;
  -- Bangun ulang indeks agar foto laporan lama (bila ada) ikut terhitung. Data tidak berubah.
  if to_regprocedure('dco.photo_ref_rebuild()') is not null then
    select dco.photo_ref_rebuild() into n;
  end if;
end $$;

commit;
