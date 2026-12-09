-- =====================================================================
-- v10 — Daily Operation Commercial (jalankan SETELAH 006; aman dijalankan ulang)
-- 1. Foto bukti bisa lebih dari 1 per data (foto_id = daftar ID dipisah koma)
-- 2. DSO: tanggal laporan tidak boleh di masa depan; toko hanya hari ini / kemarin
-- 3. dco_rows_batch: baca banyak tabel dalam 1 panggilan (aplikasi jauh lebih cepat)
-- 4. Kualitas Data: deteksi laporan yang tanggalnya beda dengan tanggal input + perbaikan (Master)
-- 5. dco_photo_list: daftar foto bukti untuk menu Galeri Bukti
-- =====================================================================
begin;

-- Daftar foto: buang ID yang tidak valid, hilangkan duplikat, maksimal 8 foto
create or replace function dco.clean_photo_list(t text) returns text language sql immutable set search_path = pg_catalog, pg_temp as $$
select coalesce(string_agg(x, ',' order by n), '') from (
  select x, min(n) as n from (select btrim(x) as x, n from unnest(string_to_array(coalesce(t, ''), ',')) with ordinality as u(x, n)) a
   where dco.valid_photo(x) group by x order by min(n) limit 12) b $$;

-- Foto masih dipakai? (foto_id kini bisa berisi beberapa ID)
create or replace function dco.photo_referenced(p text) returns boolean language sql stable set search_path = pg_catalog, pg_temp as $$
select exists(select 1 from dco.masalah where strpos(foto_id, p) > 0) or exists(select 1 from dco.tugas where strpos(foto_id, p) > 0)
    or exists(select 1 from dco.ceklis where strpos(foto_id, p) > 0) or exists(select 1 from dco.visit_issue where strpos(foto_id, p) > 0)
    or exists(select 1 from dco.dso where strpos(jawaban, p) > 0) or exists(select 1 from dco.visit where strpos(foto, p) > 0) $$;

create or replace function public.dco_ping() returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
select jsonb_build_object('version', 'v10', 'now_ms', floor(extract(epoch from now()) * 1000)::bigint, 'today', dco.today(), 'now', dco.now_s(),
  'stores', (select count(*) from dco.toko), 'users', (select count(*) from dco.users)) $$;
create or replace function public.dco_save(p_token text, p_type text, p_rows jsonb, p_mode text default 'upsert') returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare me jsonb := dco.auth(p_token); t text := upper(coalesce(p_type, '')); tbl text := dco.tbl(p_type);
  is_mgr boolean := (me->>'is_mgr')::boolean; is_master boolean := (me->>'is_master')::boolean;
  pk text := 'id'; cols text[]; store_edit text[] := '{}'; r jsonb; cur jsonb; nw jsonb; k text; idv text;
  td text := dco.today(); nows text := dco.now_s(); outp jsonb := '[]'::jsonb; mode text := lower(coalesce(p_mode, 'upsert'));
begin
  if t not in ('MASALAH','TUGAS','CEKLIS','RUTIN','JADWAL','VISIT','VISIT_ISSUE','FORM_DEF','VISIT_DEF','CONFIG','TOKO') then
    raise exception 'Tipe tidak diizinkan: %', p_type; end if;
  if t in ('FORM_DEF','VISIT_DEF','CONFIG','TOKO') then perform dco.must_master(me); end if;
  if t in ('RUTIN','JADWAL','VISIT','VISIT_ISSUE') then perform dco.must_mgr(me); end if;
  if t = 'CONFIG' then pk := 'key'; elsif t = 'TOKO' then pk := 'nama'; end if;
  if p_rows is null then p_rows := '[]'::jsonb; elsif jsonb_typeof(p_rows) <> 'array' then p_rows := jsonb_build_array(p_rows); end if;
  if jsonb_array_length(p_rows) > 2000 then raise exception 'Maksimal 2000 baris per simpan'; end if;
  cols := dco.data_cols(tbl);
  store_edit := case t
    when 'MASALAH' then array['tanggal','sesi','pemimpin','peserta','kategori','masalah','akar','solusi','pic','due_date','prioritas','status','progress','tgl_selesai','update','link_bukti','foto_id']
    when 'TUGAS' then array['status','progress','tgl_selesai','catatan','foto_id']
    when 'CEKLIS' then array['status','catatan','foto_id'] else '{}'::text[] end;
  perform pg_advisory_xact_lock(hashtext('dco:' || tbl));
  for r in select value from jsonb_array_elements(p_rows) loop
    if jsonb_typeof(r) <> 'object' then raise exception 'Format data salah'; end if;
    r := (select coalesce(jsonb_object_agg(e.key, to_jsonb(dco.jtext(e.value))), '{}'::jsonb) from jsonb_each(r) e where e.key = any(cols));
    if r ? 'foto_id' and r->>'foto_id' <> '' then r := r || jsonb_build_object('foto_id', dco.clean_photo_list(r->>'foto_id')); end if;
    idv := nullif(btrim(coalesce(r->>pk, '')), '');
    cur := null;
    if idv is not null then
      execute format('select to_jsonb(x) - ''_seq'' - ''_created'' from dco.%I x where %I = $1 for update', tbl, pk) into cur using idv;
    elsif t = 'CEKLIS' then
      select to_jsonb(x) - '_seq' - '_created' into cur from dco.ceklis x
       where x.tanggal = coalesce(r->>'tanggal', '') and x.rutin_id = coalesce(r->>'rutin_id', '')
         and x.toko = case when is_mgr then coalesce(r->>'toko', '') else me->>'toko' end for update;
    end if;
    if mode = 'insert' and cur is not null then raise exception 'Data sudah ada: %', idv; end if;
    if mode = 'update' and cur is null then raise exception 'Data tidak ditemukan: %', coalesce(idv, ''); end if;

    if not is_mgr then
      if cur is not null then
        if cur->>'toko' is distinct from me->>'toko' then raise exception 'Bukan data toko Anda'; end if;
        if cur->>'validasi' = 'Y' then
          if t = 'CEKLIS' then raise exception 'Sudah divalidasi SPV'; else raise exception 'Sudah divalidasi SPV, tidak bisa diubah toko'; end if;
        end if;
        nw := cur;
        foreach k in array store_edit loop
          if r ? k then nw := nw || jsonb_build_object(k, r->k); end if;
        end loop;
      else
        nw := r || jsonb_build_object('toko', me->>'toko', 'validasi', '', 'validasi_oleh', '', 'validasi_tgl', '');
        if t in ('MASALAH','TUGAS') then nw := nw || jsonb_build_object('dibuat_oleh', me->>'nama'); end if;
      end if;
      if t = 'CEKLIS' then
        if coalesce(nw->>'tanggal', '') !~ '^\d{4}-\d{2}-\d{2}$' or nw->>'tanggal' < dco.add_days(td, -1) then
          raise exception 'Checklist hanya bisa diisi untuk hari ini / kemarin'; end if;
        if coalesce(nw->>'rutin_id', '') = '' then raise exception 'Routine tidak dikenal'; end if;
      end if;
    else
      nw := coalesce(cur, '{}'::jsonb) || r;
      if t = 'VISIT' then
        if cur is not null and cur->>'validasi' = 'Approved' and not is_master then raise exception 'Visit sudah diapprove Manager'; end if;
        if not is_master then
          nw := nw || jsonb_build_object('validasi', coalesce(cur->>'validasi', ''), 'validasi_oleh', coalesce(cur->>'validasi_oleh', ''), 'validasi_tgl', coalesce(cur->>'validasi_tgl', ''));
        end if;
      elsif t = 'VISIT_ISSUE' then
        if cur is not null and cur->>'validasi' = 'Y' and not is_master then raise exception 'Issue tervalidasi, hanya Master dapat mengubah'; end if;
      elsif t = 'JADWAL' then
        if cur is not null and cur->>'pic' is distinct from me->>'nama' and not is_master then raise exception 'Hanya pembuat jadwal atau Master yang bisa mengubah'; end if;
      end if;
    end if;

    -- jam centang checklist ditentukan jam server (WITA)
    if t = 'CEKLIS' and r ? 'status' and (cur is null or cur->>'status' is distinct from nw->>'status') then
      nw := nw || jsonb_build_object('jam', case when nw->>'status' = 'Selesai' then dco.hm() else '' end);
    end if;
    -- stempel update oleh server
    if 'update_tgl' = any(cols) then nw := nw || jsonb_build_object('update_tgl', nows); end if;
    if 'update_oleh' = any(cols) then
      nw := nw || jsonb_build_object('update_oleh', case when is_mgr and r->>'update_oleh' in ('SYNC_SOURCE','MIGRASI') then r->>'update_oleh' else me->>'nama' end);
    end if;
    if coalesce(nw->>pk, '') = '' then
      if t in ('CONFIG','TOKO') then raise exception 'Kunci data kosong'; end if;
      nw := nw || jsonb_build_object('id', dco.next_id(t, nw));
    end if;
    perform dco.upsert_row(tbl, pk, nw);
    execute format('select to_jsonb(x) - ''_seq'' - ''_created'' from dco.%I x where %I = $1', tbl, pk) into nw using nw->>pk;
    outp := outp || jsonb_build_array(nw);
  end loop;
  return outp;
end $$;
create or replace function public.dco_dso_submit(p_token text, p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare me jsonb := dco.auth(p_token); is_mgr boolean := (me->>'is_mgr')::boolean; cfg jsonb := dco.cfg(); frm jsonb;
  tgl text; tk text; jaw jsonb := '{}'::jsonb; e record; kurang text; cur dco.dso; nw jsonb; menit int; bm text[]; bmenit int; sla text;
  td text := dco.today(); nows text := dco.now_s();
begin
  select f into frm from jsonb_array_elements(coalesce(cfg->'dsoForms', '[]')) f where f->>'id' = p->>'form' limit 1;
  if frm is null then raise exception 'Form tidak dikenal'; end if;
  tgl := coalesce(nullif(p->>'tanggal', ''), td);
  if tgl !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'Tanggal tidak valid'; end if;
  if tgl > td then raise exception 'Tanggal laporan tidak boleh melebihi hari ini (%)', td; end if;
  if not is_mgr and tgl < dco.add_days(td, -1) then raise exception 'Laporan DSO toko hanya untuk hari ini atau kemarin'; end if;
  tk := case when is_mgr then coalesce(p->>'toko', '') else me->>'toko' end;
  if tk = '' or tk = 'SEMUA' then raise exception 'Pilih toko'; end if;
  if is_mgr and not exists(select 1 from dco.toko where nama = tk) then raise exception 'Toko tidak tersedia'; end if;
  if jsonb_typeof(p->'jawaban') = 'object' then
    for e in select key, value from jsonb_each(p->'jawaban') loop
      if dco.valid_photo(dco.jtext(e.value)) then jaw := jaw || jsonb_build_object(e.key, dco.jtext(e.value)); end if;
    end loop;
  end if;
  select string_agg(d.label, ', ' order by d._seq) into kurang from dco.form_def d
   where d.form = p->>'form' and d.aktif <> 'N' and d.wajib <> 'N' and coalesce(jaw->>d.id, '') = '';
  if kurang is not null then raise exception 'Foto wajib belum lengkap: %', kurang; end if;
  perform pg_advisory_xact_lock(hashtext('dco:dso'));
  select * into cur from dco.dso where tanggal = tgl and toko = tk and form = p->>'form' for update;
  if found and cur.validasi = 'Approved' and not is_mgr then raise exception 'Laporan sudah di-approve SPV, tidak bisa diubah'; end if;
  menit := extract(hour from now() at time zone 'Asia/Makassar')::int * 60 + extract(minute from now() at time zone 'Asia/Makassar')::int;
  bm := regexp_match(coalesce(frm->>'batas', ''), '^(\d{1,2}):(\d{2})');
  bmenit := case when bm is null then -1 else bm[1]::int * 60 + bm[2]::int end;
  sla := case when tgl = td and menit <= bmenit then 'Tepat Waktu' else 'Terlambat' end;
  nw := jsonb_build_object('id', coalesce(cur.id, dco.next_id('DSO', '{}')), 'tanggal', tgl, 'toko', tk, 'form', p->>'form',
    'waktu_submit', nows, 'oleh', coalesce(nullif(p->>'oleh', ''), me->>'nama'), 'jawaban', jaw::text,
    'keterangan', coalesce(p->>'keterangan', ''), 'sla_submit', sla,
    'validasi', case when cur.validasi = 'Rejected' then '' else coalesce(cur.validasi, '') end,
    'validasi_oleh', case when cur.validasi = 'Rejected' then '' else coalesce(cur.validasi_oleh, '') end,
    'validasi_tgl', case when cur.validasi = 'Rejected' then '' else coalesce(cur.validasi_tgl, '') end,
    'ket_spv', coalesce(cur.ket_spv, ''),
    'sla_validasi', case when cur.validasi = 'Rejected' then '' else coalesce(cur.sla_validasi, '') end,
    'update_tgl', nows, 'update_oleh', me->>'nama');
  perform dco.upsert_row('dso', 'id', nw);
  return nw;
end $$;
-- Baca beberapa tabel sekaligus: p_reqs = [{"key":"a","type":"MASALAH","filter":{...}}, ...] -> {"a":[...], ...}
create or replace function public.dco_rows_batch(p_token text, p_reqs jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare q jsonb; outp jsonb := '{}'::jsonb; n int := 0;
begin
  perform dco.auth(p_token);
  if jsonb_typeof(p_reqs) <> 'array' then raise exception 'Format permintaan salah'; end if;
  for q in select value from jsonb_array_elements(p_reqs) loop
    n := n + 1; if n > 20 then raise exception 'Maksimal 20 permintaan per batch'; end if;
    outp := outp || jsonb_build_object(coalesce(q->>'key', q->>'type'), public.dco_rows(p_token, q->>'type', coalesce(q->'filter', '{}'::jsonb)));
  end loop;
  return outp;
end $$;

-- Kualitas data: laporan yang tanggalnya berbeda dari tanggal input sebenarnya (jam server WITA)
create or replace function public.dco_data_check(p_token text, p_from text, p_to text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare me jsonb := dco.auth(p_token); f text := coalesce(nullif(p_from, ''), '0000-01-01'); t text := coalesce(nullif(p_to, ''), '9999-12-31'); res jsonb;
begin
  perform dco.must_mgr(me);
  select coalesce(jsonb_agg(x order by x->>'input' desc, x->>'type'), '[]') into res from (
    select jsonb_build_object('type', 'DSO', 'id', d.id, 'toko', d.toko, 'tanggal', d.tanggal, 'input', left(d.waktu_submit, 10), 'jam', substr(d.waktu_submit, 12, 5),
           'label', d.form, 'oleh', d.oleh, 'info', 'Laporan ' || d.form || ' dikirim ' || d.waktu_submit || ' tetapi bertanggal ' || d.tanggal,
           'level', case when d.form = 'CLOSING' and left(d.waktu_submit, 10) = dco.add_days(d.tanggal, 1) and substr(d.waktu_submit, 12, 5) < '04:00' then 'info' else 'warn' end) as x
      from dco.dso d
     where d.waktu_submit ~ '^\d{4}-\d{2}-\d{2}' and left(d.waktu_submit, 10) <> d.tanggal
       and (left(d.waktu_submit, 10) between f and t or d.tanggal between f and t)
    union all
    select jsonb_build_object('type', 'MASALAH', 'id', m.id, 'toko', m.toko, 'tanggal', m.tanggal, 'input', to_char(m._created at time zone 'Asia/Makassar', 'YYYY-MM-DD'),
           'jam', to_char(m._created at time zone 'Asia/Makassar', 'HH24:MI'), 'label', left(m.masalah, 80), 'oleh', m.dibuat_oleh,
           'info', 'Diinput ' || to_char(m._created at time zone 'Asia/Makassar', 'YYYY-MM-DD HH24:MI') || ' tetapi tanggal briefing ' || m.tanggal, 'level', 'warn')
      from dco.masalah m
     where m.dibuat_oleh not in ('MIGRASI', 'SYNC_SOURCE') and m.tanggal <> to_char(m._created at time zone 'Asia/Makassar', 'YYYY-MM-DD')
       and (to_char(m._created at time zone 'Asia/Makassar', 'YYYY-MM-DD') between f and t or m.tanggal between f and t)
    union all
    select jsonb_build_object('type', 'CEKLIS', 'id', c.id, 'toko', c.toko, 'tanggal', c.tanggal, 'input', left(c.update_tgl, 10), 'jam', substr(c.update_tgl, 12, 5),
           'label', c.judul, 'oleh', c.update_oleh, 'info', 'Dicentang ' || c.update_tgl || ' untuk tanggal ' || c.tanggal, 'level', 'info')
      from dco.ceklis c
     where c.status = 'Selesai' and c.update_tgl ~ '^\d{4}-\d{2}-\d{2}' and left(c.update_tgl, 10) <> c.tanggal
       and (left(c.update_tgl, 10) between f and t or c.tanggal between f and t)
  ) z;
  return res;
end $$;

-- Perbaiki tanggal laporan = tanggal input sebenarnya (khusus Master). SLA kirim DSO dihitung ulang.
create or replace function public.dco_fix_dates(p_token text, p_type text, p_ids text[]) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare me jsonb := dco.auth(p_token); t text := upper(coalesce(p_type, '')); idv text; d dco.dso; m dco.masalah; c dco.ceklis;
  nt text; frm jsonb; bm text[]; fixed int := 0; skipped jsonb := '[]'::jsonb; cfg jsonb := dco.cfg(); nows text := dco.now_s();
begin
  perform dco.must_master(me);
  if t not in ('DSO','MASALAH','CEKLIS') then raise exception 'Tipe tidak didukung'; end if;
  perform pg_advisory_xact_lock(hashtext('dco:' || dco.tbl(t)));
  foreach idv in array coalesce(p_ids, '{}') loop
    if t = 'DSO' then
      select * into d from dco.dso where id = idv for update; if not found then continue; end if;
      nt := left(d.waktu_submit, 10);
      if nt !~ '^\d{4}-\d{2}-\d{2}$' or nt = d.tanggal then continue; end if;
      if exists(select 1 from dco.dso x where x.tanggal = nt and x.toko = d.toko and x.form = d.form and x.id <> d.id) then
        skipped := skipped || jsonb_build_object('id', idv, 'alasan', 'Sudah ada laporan ' || d.form || ' tanggal ' || nt); continue; end if;
      select f into frm from jsonb_array_elements(coalesce(cfg->'dsoForms', '[]')) f where f->>'id' = d.form limit 1;
      bm := regexp_match(coalesce(frm->>'batas', ''), '^(\d{1,2}):(\d{2})');
      update dco.dso set tanggal = nt,
        sla_submit = case when bm is not null and substr(waktu_submit, 12, 5) <= lpad(bm[1], 2, '0') || ':' || bm[2] then 'Tepat Waktu' else 'Terlambat' end,
        update_tgl = nows, update_oleh = me->>'nama' where id = idv;
    elsif t = 'MASALAH' then
      select * into m from dco.masalah where id = idv for update; if not found then continue; end if;
      nt := to_char(m._created at time zone 'Asia/Makassar', 'YYYY-MM-DD');
      if nt = m.tanggal then continue; end if;
      update dco.masalah set tanggal = nt, update_tgl = nows, update_oleh = me->>'nama' where id = idv;
    else
      select * into c from dco.ceklis where id = idv for update; if not found then continue; end if;
      nt := left(c.update_tgl, 10);
      if nt !~ '^\d{4}-\d{2}-\d{2}$' or nt = c.tanggal then continue; end if;
      if exists(select 1 from dco.ceklis x where x.tanggal = nt and x.toko = c.toko and x.rutin_id = c.rutin_id and x.id <> c.id) then
        skipped := skipped || jsonb_build_object('id', idv, 'alasan', 'Checklist tanggal ' || nt || ' sudah ada'); continue; end if;
      update dco.ceklis set tanggal = nt, update_tgl = nows, update_oleh = me->>'nama' where id = idv;
    end if;
    fixed := fixed + 1;
  end loop;
  return jsonb_build_object('fixed', fixed, 'skipped', skipped);
end $$;

-- Galeri Bukti: semua foto bukti pada rentang tanggal (STORE hanya tokonya)
create or replace function public.dco_photo_list(p_token text, p_from text, p_to text, p_toko text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare me jsonb := dco.auth(p_token); is_mgr boolean := (me->>'is_mgr')::boolean;
  f text := coalesce(nullif(p_from, ''), '0000-01-01'); t text := coalesce(nullif(p_to, ''), '9999-12-31');
  tk text := case when (me->>'is_mgr')::boolean then coalesce(nullif(p_toko, ''), 'SEMUA') else me->>'toko' end; res jsonb;
begin
  select coalesce(jsonb_agg(x order by x->>'tanggal' desc, x->>'toko', x->>'modul'), '[]') into res from (
    select jsonb_build_object('modul', 'Checklist', 'id', c.id, 'toko', c.toko, 'tanggal', c.tanggal, 'judul', c.judul, 'foto', c.foto_id, 'oleh', c.update_oleh, 'jam', c.jam) x
      from dco.ceklis c where c.foto_id <> '' and c.tanggal between f and t and (tk = 'SEMUA' or c.toko = tk)
    union all
    select jsonb_build_object('modul', 'DSO', 'id', d.id, 'toko', d.toko, 'tanggal', d.tanggal, 'judul', d.form, 'foto', d.jawaban, 'oleh', d.oleh, 'jam', substr(d.waktu_submit, 12, 5),
           'validasi', d.validasi, 'sla', d.sla_submit)
      from dco.dso d where d.jawaban not in ('', '{}') and d.tanggal between f and t and (tk = 'SEMUA' or d.toko = tk)
    union all
    select jsonb_build_object('modul', 'Masalah', 'id', m.id, 'toko', m.toko, 'tanggal', m.tanggal, 'judul', left(m.masalah, 120), 'foto', m.foto_id, 'oleh', m.dibuat_oleh, 'status', m.status)
      from dco.masalah m where m.foto_id <> '' and m.tanggal between f and t and (tk = 'SEMUA' or m.toko = tk)
    union all
    select jsonb_build_object('modul', 'Issue Visit', 'id', i.id, 'toko', i.toko, 'tanggal', i.tanggal, 'judul', left(i.issue, 120), 'foto', i.foto_id, 'oleh', i.pic, 'status', i.status)
      from dco.visit_issue i where is_mgr and i.foto_id <> '' and i.tanggal between f and t and (tk = 'SEMUA' or i.toko = tk)
    union all
    select jsonb_build_object('modul', 'Visit', 'id', v.id, 'toko', v.toko, 'tanggal', v.tanggal, 'judul', 'Visit ' || v.final_score || '% ' || v.rating, 'foto', v.foto, 'oleh', v.evaluator)
      from dco.visit v where is_mgr and v.foto not in ('', '{}') and v.tanggal between f and t and (tk = 'SEMUA' or v.toko = tk)
  ) z;
  return res;
end $$;

do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.proname like 'dco\_%' loop
    execute format('revoke all on function %s from public', f.sig);
    execute format('grant execute on function %s to anon, authenticated, service_role', f.sig);
  end loop; end $$;
revoke all on all functions in schema dco from public;
notify pgrst, 'reload schema';
commit;
