-- =====================================================================
-- v10.16 — TANGGAL BUKA TOKO dan batas akses toko. Jalankan setelah 018. Aman dijalankan ulang. Tidak mengubah data yang ada.
--  * dco.toko.buka: sebelum tanggal ini toko tidak ditagih (peringatan, lonceng, notifikasi HP, kepatuhan). Kosong = sudah buka.
--  * Akun toko tanpa nama toko yang jelas tidak bisa membaca data siapa pun; akun toko baru wajib memilih toko.
--  * Akun toko hanya menerima tokonya sendiri dari daftar toko.
-- =====================================================================
begin;

alter table dco.toko add column if not exists buka text not null default '';
do $c$ begin
  if not exists (select 1 from pg_constraint where conname = 'toko_buka_format' and conrelid = 'dco.toko'::regclass) then
    alter table dco.toko add constraint toko_buka_format check (buka = '' or buka ~ '^20\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$');
  end if;
end $c$;

CREATE OR REPLACE FUNCTION dco.auth(p_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
declare s dco.sessions; u dco.users; h text;
begin
  if coalesce(p_token, '') = '' then raise exception 'Sesi habis, silakan login ulang'; end if;
  h := encode(sha256(convert_to(p_token, 'UTF8')), 'hex');
  select * into s from dco.sessions where token_hash = h;
  if not found or s.expires_at < now() then raise exception 'Sesi tidak valid, silakan login ulang'; end if;
  select * into u from dco.users where username = s.username;
  if not found then raise exception 'Sesi tidak valid, silakan login ulang'; end if;
  if s.last_seen < now() - interval '1 hour' then
    update dco.sessions set last_seen = now(), expires_at = now() + interval '30 days' where token_hash = h;
  end if;
  return jsonb_build_object('username', u.username, 'role', u.role,
    'toko', case when u.role = 'STORE' then coalesce(nullif(nullif(btrim(u.toko), ''), 'SEMUA'), '-') else 'SEMUA' end,
    'nama', coalesce(nullif(u.nama, ''), u.username), 'email', u.email,
    'is_master', u.role = 'MASTER', 'is_mgr', u.role in ('MASTER','SPV'));
end $function$;

CREATE OR REPLACE FUNCTION public.dco_rows(p_token text, p_type text, p_filter jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
 SET statement_timeout TO '60s'
AS $function$
declare me jsonb := dco.auth(p_token); t text := upper(coalesce(p_type, '')); tbl text := dco.tbl(p_type);
  is_mgr boolean := (me->>'is_mgr')::boolean; is_master boolean := (me->>'is_master')::boolean;
  f jsonb := coalesce(p_filter, '{}'::jsonb); w text := 'true'; cols text[]; sel text := 'to_jsonb(x) - ''_seq'' - ''_created'''; res jsonb;
  ids text[]; src text; mulai text; akhir text; tk text; pick text;
begin
  if tbl is null then raise exception 'Tipe data tidak dikenal: %', p_type; end if;
  if t = 'USERS' then
    if is_master then
      return (select coalesce(jsonb_agg(jsonb_build_object('username', username, 'role', role, 'toko', toko, 'nama', nama, 'email', email) order by _seq), '[]') from dco.users);
    end if;
    return (select coalesce(jsonb_agg(jsonb_build_object('username', username, 'role', role, 'toko', 'SEMUA', 'nama', nama, 'email', '') order by _seq), '[]')
              from dco.users where role in ('SPV','MASTER'));
  end if;
  if t = 'CONFIG' then return (select coalesce(jsonb_agg(jsonb_build_object('key', key, 'value', value) order by key), '[]') from dco.config); end if;
  if t = 'TOKO' then return (select coalesce(jsonb_agg(jsonb_build_object('nama', nama, 'area', area, 'aktif', aktif, 'buka', buka) order by _seq), '[]') from dco.toko where is_mgr or nama = me->>'toko'); end if;
  if t in ('VISIT_ISSUE','ISSUE') then perform dco.must_mgr(me); end if;
  cols := dco.data_cols(tbl);
  if jsonb_typeof(f->'cols') = 'array' then
    select string_agg(format('%L, x.%I', c, c), ', ') into pick from unnest(cols) c
     where c = 'id' or c in (select jsonb_array_elements_text(f->'cols'));
    if pick is not null then sel := 'jsonb_build_object(' || pick || ')'; end if;
  end if;
  if not is_mgr then
    if t = 'RUTIN' then w := w || ' and (x.toko = ''SEMUA'' or x.toko = '''' or $1 = any(string_to_array(x.toko, ''|'')))';
    elsif 'toko' = any(cols) then w := w || ' and x.toko = $1'; end if;
    if t = 'VISIT' then sel := 'jsonb_build_object(''id'',x.id,''tanggal'',x.tanggal,''toko'',x.toko,''final_score'',x.final_score,''rating'',x.rating,''validasi'',x.validasi)'; end if;
  elsif coalesce(f->>'toko', '') not in ('', 'SEMUA') and 'toko' = any(cols) then w := w || ' and x.toko = $4';
  end if;
  if 'tanggal' = any(cols) then
    if coalesce(f->>'from', '') <> '' then w := w || ' and x.tanggal >= $2'; end if;
    if coalesce(f->>'to', '') <> '' then w := w || ' and x.tanggal <= $3'; end if;
    if coalesce(f->>'tanggal', '') <> '' then w := w || ' and x.tanggal = $5'; end if;
    if coalesce(f->>'openFrom', '') <> '' and 'status' = any(cols) then
      w := w || ' and (x.status not in (''Selesai'',''Dibatalkan'') or x.tanggal >= $7'
        || case when 'tgl_selesai' = any(cols) then ' or x.tgl_selesai >= $7)' else ')' end; end if;
  end if;
  if coalesce(f->>'visitId', '') <> '' and 'visit_id' = any(cols) then w := w || ' and x.visit_id = $8'; end if;
  if coalesce((f->>'belumTuntas')::boolean, false) and 'status' = any(cols) and 'validasi' = any(cols) then
    w := w || ' and x.status <> ''Dibatalkan'' and (x.status <> ''Selesai'' or x.validasi <> ''Y'')'; end if;
  if jsonb_typeof(f->'ids') = 'array' then
    select array_agg(v) into ids from jsonb_array_elements_text(f->'ids') v;
    w := w || ' and x.id = any($6)';
  end if;
  if coalesce((f->>'pending')::boolean, false) and 'validasi' = any(cols) then w := w || ' and x.validasi = '''''; end if;

  src := format('dco.%I', tbl);
  if t in ('CEKLIS','DSO','MASALAH','TUGAS') then
    mulai := coalesce(nullif(f->>'tanggal', ''), nullif(f->>'from', ''), case when f->>'openFrom' ~ '^\d{4}-\d{2}-\d{2}$' then dco.add_days(f->>'openFrom', -90) end, '');
    akhir := coalesce(nullif(f->>'tanggal', ''), nullif(f->>'to', ''), '');
    tk := case when is_mgr then coalesce(f->>'toko', '') else me->>'toko' end;
    if (mulai <> '' or akhir <> '' or coalesce((f->>'arsip')::boolean, false))
       and exists (select 1 from dco.arsip a where a.jenis = t and a.n > 0 and (mulai = '' or a.bulan >= left(mulai, 7)) and (akhir = '' or a.bulan <= left(akhir, 7))) then
      src := format('(select l.*, false as _arsip from dco.%1$I l union all select p.*, true from dco.arsip_baris(%2$L, %3$L, %4$L, %5$L) b cross join lateral jsonb_populate_record(null::dco.%1$I, b) p)',
                    tbl, t, mulai, akhir, tk);
      sel := '(' || sel || ') - ''_arsip'' || case when x._arsip then ''{"arsip":true}''::jsonb else ''{}''::jsonb end';
    end if;
  end if;
  execute format('select coalesce(jsonb_agg(%s order by x._seq), ''[]''::jsonb) from %s x where %s', sel, src, w)
    into res using me->>'toko', f->>'from', f->>'to', f->>'toko', f->>'tanggal', coalesce(ids, '{}'), f->>'openFrom', f->>'visitId';
  return res;
end $function$;

CREATE OR REPLACE FUNCTION public.dco_user_save(p_token text, p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
declare me jsonb := dco.auth(p_token); un text := lower(btrim(coalesce(p->>'username', ''))); rl text; tk text; cur dco.users; pin text := coalesce(dco.jtext(p->'pin'), '');
begin
  perform dco.must_master(me);
  if un = '' then raise exception 'Username wajib'; end if;
  rl := case when p->>'role' in ('MASTER','SPV') then p->>'role' else 'STORE' end;
  tk := case when rl = 'STORE' then coalesce(p->>'toko', '') else 'SEMUA' end;
  if rl = 'STORE' and not exists (select 1 from dco.toko x where x.nama = tk) then raise exception 'Pilih toko untuk akun ini'; end if;
  select * into cur from dco.users where lower(username) = un for update;
  if found then
    if cur.role = 'MASTER' and rl <> 'MASTER' and (select count(*) from dco.users where role = 'MASTER') <= 1 then
      raise exception 'Minimal harus ada satu akun Master'; end if;
    update dco.users set role = rl, toko = tk, nama = coalesce(nullif(p->>'nama', ''), un), email = coalesce(p->>'email', ''),
      pin_hash = case when pin <> '' then extensions.crypt(pin, extensions.gen_salt('bf', 8)) else pin_hash end,
      failed_count = case when pin <> '' then 0 else failed_count end, locked_until = case when pin <> '' then null else locked_until end
     where username = cur.username;
    if pin <> '' then   -- PIN direset Master: sesi lama user tsb (selain sesi ini) dicabut
      delete from dco.sessions where username = cur.username and token_hash <> encode(sha256(convert_to(p_token, 'UTF8')), 'hex');
    end if;
    return jsonb_build_object('ok', true, 'mode', 'update');
  end if;
  if pin = '' then raise exception 'PIN wajib untuk user baru'; end if;
  insert into dco.users(username, pin_hash, role, toko, nama, email)
  values (un, extensions.crypt(pin, extensions.gen_salt('bf', 8)), rl, tk, coalesce(nullif(p->>'nama', ''), un), coalesce(p->>'email', ''));
  return jsonb_build_object('ok', true, 'mode', 'baru');
end $function$;

CREATE OR REPLACE FUNCTION public.dco_period_summary(p_token text, p_date date DEFAULT NULL::date)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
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
 where q.aktif <> 'N' and (q.buka = '' or q.buka::date <= case when types.freq = 'WEEKLY' then w + 6 else (m + interval '1 month' - interval '1 day')::date end) and ((me->>'is_mgr')::boolean or q.nama = me->>'toko');
 return jsonb_build_object('date', refdate, 'weekStart', w, 'monthStart', m, 'items', out_rows);
end $function$;

CREATE OR REPLACE FUNCTION dco.isian(p_toko text DEFAULT NULL::text, p_kini timestamp with time zone DEFAULT now())
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
declare
  lokal timestamp := p_kini at time zone 'Asia/Makassar'; v_hari date := lokal::date; v_jam text := to_char(lokal, 'HH24:MI'); td text := to_char(lokal, 'YYYY-MM-DD');
  bln text := to_char(lokal, 'YYYY-MM'); blalu text := to_char(v_hari - interval '1 month', 'YYYY-MM');
  forms jsonb := dco.cfg()->'dsoForms'; w date := date_trunc('week', v_hari)::date; m date := date_trunc('month', v_hari)::date; r jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object(
    'toko', t.nama, 'buka', t.buka, 'belum', t.buka > td,
    -- sales: 7 hari terakhir yang sudah selesai (hari ini belum ditagih)
    'sales', jsonb_build_object(
      'kosong', (select coalesce(jsonb_agg(to_char(g, 'YYYY-MM-DD') order by g), '[]') from generate_series(v_hari - 7, v_hari - 1, interval '1 day') g
        where g::date >= coalesce(nullif(t.buka, '')::date, (t._created at time zone 'Asia/Makassar')::date)
          and not exists (select 1 from dco.sales_harian s where s.toko = t.nama and s.tanggal = g::date and s.sales is not null)),
      'kemarin', (select s.sales from dco.sales_harian s where s.toko = t.nama and s.tanggal = v_hari - 1),
      'bulan', (select sum(s.sales) from dco.sales_harian s where s.toko = t.nama and s.tanggal >= m and s.tanggal <= v_hari),
      'target', (select g.target from dco.sales_target g where g.toko = t.nama and g.bulan = bln)),
    'ceklis', (select jsonb_build_object('total', (select count(*) from dco.rutin x where dco.rutin_berlaku(x, v_hari, t.nama))
          + count(*) filter (where not exists (select 1 from dco.rutin x where x.id = c.rutin_id and dco.rutin_berlaku(x, v_hari, t.nama))), 'isi', count(*))
        from dco.ceklis c where c.toko = t.nama and c.tanggal = td and c.status = 'Selesai'),
    'dso', (select coalesce(jsonb_agg(jsonb_build_object('id', f->>'id', 'nama', f->>'nama', 'isi', d.id is not null, 'tolak', coalesce(d.validasi = 'Rejected', false),
          'telat', d.id is null and v_jam > lpad(f->>'batas', 5, '0')) order by o), '[]')
        from jsonb_array_elements(forms) with ordinality as q(f, o) left join dco.dso d on d.toko = t.nama and d.tanggal = td and d.form = f->>'id'),
    'briefing', exists (select 1 from dco.masalah x where x.toko = t.nama and x.tanggal = td),
    -- laporan periodik ditagih menjelang akhir periode: Sabtu-Minggu, atau 3 hari terakhir bulan
    'periodik', (select jsonb_agg(jsonb_build_object('jenis', k.jenis, 'isi', p.id is not null, 'tolak', coalesce(p.validation_status = 'Rejected', false),
          'tagih', p.id is null and case when k.mingguan then extract(isodow from v_hari) >= 6 else v_hari >= (m + interval '1 month' - interval '3 days')::date end) order by k.o)
        from (values (1, 'WEEKLY_SALES', true), (2, 'MONTHLY_SALES', false), (3, 'WEEKLY_GENSET', true), (4, 'MONTHLY_APAR', false)) k(o, jenis, mingguan)
        left join dco.period_reports p on p.toko = t.nama and p.report_type = k.jenis and p.period_start = case when k.mingguan then w else m end),
    -- KPI bulan lalu: sampai tanggal 7, sebelum terkunci
    'kpi', case when extract(day from v_hari) <= 7 and left(t.buka, 7) <= blalu then (select jsonb_build_object('bulan', blalu, 'total', count(*), 'kurang', count(*) filter (where n.aktual is null))
        from dco.kpi_def d left join dco.kpi_nilai n on n.kpi_id = d.id and n.toko = t.nama and n.bulan = blalu
        where d.aktif = 'Y' and d.sumber = 'manual' and d.pengisi = 'STORE') end
    ) order by t._seq), '[]') into r
  from dco.toko t where t.aktif <> 'N' and (p_toko is null or t.nama = p_toko);
  return jsonb_build_object('hari', td, 'jam', v_jam, 'toko', r);
end $function$;

-- Tanggal buka toko (Master). Kosong = sudah buka.
create or replace function public.dco_toko_buka(p_token text, p_toko text, p_buka text) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $fn$
declare me jsonb := dco.auth(p_token); b text := btrim(coalesce(p_buka, ''));
begin
  perform dco.must_master(me);
  if b <> '' then
    if b !~ '^20\d{2}-\d{2}-\d{2}$' then raise exception 'Tanggal buka tidak valid'; end if;
    begin perform b::date; exception when others then raise exception 'Tanggal buka tidak valid'; end;
  end if;
  update dco.toko x set buka = b where x.nama = p_toko;
  if not found then raise exception 'Toko tidak ditemukan'; end if;
  return jsonb_build_object('ok', true, 'toko', p_toko, 'buka', b);
end $fn$;
revoke all on function public.dco_toko_buka(text, text, text) from public;
grant execute on function public.dco_toko_buka(text, text, text) to anon, authenticated, service_role;

commit;
notify pgrst, 'reload schema';
