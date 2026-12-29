-- =====================================================================
-- v10.15 — STATUS PENGISIAN & NOTIFIKASI HP. Jalankan setelah 017. Aman dijalankan ulang. Tidak mengubah data yang ada.
--  * dco.isian()      : status pengisian tiap toko (sales, checklist, DSO, briefing, laporan periodik, KPI). Dipakai aplikasi dan pengirim notifikasi.
--  * dco.push_*       : HP yang menyalakan notifikasi. Tertutup untuk publik; kunci rahasia hanya dibaca scripts/pengingat.mjs.
--  * STORE hanya melihat tokonya sendiri. SPV dan MASTER melihat semua toko.
-- =====================================================================
begin;

create table if not exists dco.push_kunci (id int primary key default 1 check (id = 1), publik text not null, rahasia text not null, dibuat timestamptz not null default now());
create table if not exists dco.push_langganan (
  endpoint text primary key, username text not null references dco.users(username) on update cascade on delete cascade,
  p256dh text not null, auth text not null, alat text not null default '', dibuat timestamptz not null default now());
create index if not exists push_langganan_user on dco.push_langganan(username);
-- Satu orang paling banyak satu pengingat per jadwal per hari
create table if not exists dco.push_log (tanggal date not null, jadwal text not null, username text not null, waktu timestamptz not null default now(), primary key (tanggal, jadwal, username));
create table if not exists dco.push_jalan (id int primary key default 1 check (id = 1), waktu timestamptz not null default now(), jadwal text not null default '', terkirim int not null default 0, gagal int not null default 0);
alter table dco.push_kunci enable row level security;
alter table dco.push_langganan enable row level security;
alter table dco.push_log enable row level security;
alter table dco.push_jalan enable row level security;
revoke all on dco.push_kunci, dco.push_langganan, dco.push_log, dco.push_jalan from public, anon, authenticated;

-- Sama dengan rutinBerlaku_ di src/server/core.js
create or replace function dco.rutin_berlaku(r dco.rutin, tgl date, p_toko text) returns boolean language plpgsql immutable set search_path = pg_catalog, pg_temp as $$
declare t text := to_char(tgl, 'YYYY-MM-DD'); h text[]; n int;
begin
  if r.akhir <> '' then if t > r.akhir then return false; end if; elsif upper(r.aktif) = 'N' then return false; end if;
  if coalesce(nullif(r.toko, ''), 'SEMUA') <> 'SEMUA' and not (p_toko = any(string_to_array(r.toko, '|'))) then return false; end if;
  if r.mulai <> '' and t < r.mulai then return false; end if;
  select array_agg(btrim(x)) into h from unnest(string_to_array(r.hari, ',')) x;
  case r.frekuensi
    when 'Mingguan' then return coalesce(extract(dow from tgl)::int::text = any(h), false);
    when 'Bulanan' then return coalesce(extract(day from tgl)::int::text = any(h), false);
    when 'Tahunan' then return coalesce(to_char(tgl, 'DD-MM') = any(h), false);
    when 'Periodik' then
      n := coalesce(nullif(substring(r."interval" from '^\s*(\d{1,6})')::int, 0), 1);
      return r.mulai = '' or r.mulai !~ '^\d{4}-\d{2}-\d{2}$' or (tgl - r.mulai::date) % n = 0;
    else return true;
  end case;
end $$;

-- p_toko null = semua toko aktif
create or replace function dco.isian(p_toko text default null, p_kini timestamptz default now()) returns jsonb language plpgsql stable set search_path = pg_catalog, pg_temp as $fn$
declare
  lokal timestamp := p_kini at time zone 'Asia/Makassar'; v_hari date := lokal::date; v_jam text := to_char(lokal, 'HH24:MI'); td text := to_char(lokal, 'YYYY-MM-DD');
  bln text := to_char(lokal, 'YYYY-MM'); blalu text := to_char(v_hari - interval '1 month', 'YYYY-MM');
  forms jsonb := dco.cfg()->'dsoForms'; w date := date_trunc('week', v_hari)::date; m date := date_trunc('month', v_hari)::date; r jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object(
    'toko', t.nama,
    -- sales: 7 hari terakhir yang sudah selesai (hari ini belum ditagih)
    'sales', jsonb_build_object(
      'kosong', (select coalesce(jsonb_agg(to_char(g, 'YYYY-MM-DD') order by g), '[]') from generate_series(v_hari - 7, v_hari - 1, interval '1 day') g
        where g::date >= (t._created at time zone 'Asia/Makassar')::date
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
    'kpi', case when extract(day from v_hari) <= 7 then (select jsonb_build_object('bulan', blalu, 'total', count(*), 'kurang', count(*) filter (where n.aktual is null))
        from dco.kpi_def d left join dco.kpi_nilai n on n.kpi_id = d.id and n.toko = t.nama and n.bulan = blalu
        where d.aktif = 'Y' and d.sumber = 'manual' and d.pengisi = 'STORE') end
    ) order by t._seq), '[]') into r
  from dco.toko t where t.aktif <> 'N' and (p_toko is null or t.nama = p_toko);
  return jsonb_build_object('hari', td, 'jam', v_jam, 'toko', r);
end $fn$;

revoke all on function dco.rutin_berlaku(dco.rutin, date, text), dco.isian(text, timestamptz) from public;

create or replace function public.dco_isian(p_token text) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $fn$
declare me jsonb := dco.auth(p_token);
begin
  return dco.isian(case when (me->>'is_mgr')::boolean then null else coalesce(me->>'toko', '') end) || jsonb_build_object(
    'kunci', (select k.publik from dco.push_kunci k),
    'alat', (select count(*) from dco.push_langganan l where l.username = me->>'username'),
    'jalan', case when (me->>'is_master')::boolean then (select jsonb_build_object('waktu', floor(extract(epoch from j.waktu) * 1000), 'terkirim', j.terkirim, 'gagal', j.gagal,
        'pengguna', (select count(distinct l.username) from dco.push_langganan l)) from dco.push_jalan j) end);
end $fn$;

create or replace function public.dco_push_simpan(p_token text, p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $fn$
declare me jsonb := dco.auth(p_token); e text := coalesce(p->>'endpoint', ''); un text := me->>'username';
begin
  -- Hanya layanan notifikasi resmi browser (Chrome/Android, Apple, Firefox, Edge)
  if length(e) > 1000 or e !~ '^https://(fcm\.googleapis\.com|[a-z0-9-]+\.push\.apple\.com|updates\.push\.services\.mozilla\.com|[a-z0-9.-]+\.notify\.windows\.com)/[!-~]+$'
    then raise exception 'Browser ini belum didukung untuk notifikasi'; end if;
  if coalesce(p->>'p256dh', '') !~ '^[A-Za-z0-9_-]{80,100}=*$' or coalesce(p->>'auth', '') !~ '^[A-Za-z0-9_-]{16,40}=*$' then raise exception 'Data notifikasi tidak valid'; end if;
  insert into dco.push_langganan(endpoint, username, p256dh, auth, alat) values (e, un, p->>'p256dh', p->>'auth', left(coalesce(p->>'alat', ''), 40))
  on conflict (endpoint) do update set username = excluded.username, p256dh = excluded.p256dh, auth = excluded.auth, alat = excluded.alat;
  -- paling banyak 10 perangkat per akun, yang terlama dilepas
  delete from dco.push_langganan l where l.username = un and l.endpoint in (select x.endpoint from dco.push_langganan x where x.username = un and x.endpoint <> e order by x.dibuat desc offset 9);
  return jsonb_build_object('ok', true);
end $fn$;

create or replace function public.dco_push_hapus(p_token text, p_endpoint text) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $fn$
declare me jsonb := dco.auth(p_token);
begin
  delete from dco.push_langganan where endpoint = p_endpoint and username = me->>'username';
  return jsonb_build_object('ok', true);
end $fn$;

revoke all on function public.dco_isian(text), public.dco_push_simpan(text, jsonb), public.dco_push_hapus(text, text) from public;
grant execute on function public.dco_isian(text), public.dco_push_simpan(text, jsonb), public.dco_push_hapus(text, text) to anon, authenticated, service_role;

commit;
notify pgrst, 'reload schema';
