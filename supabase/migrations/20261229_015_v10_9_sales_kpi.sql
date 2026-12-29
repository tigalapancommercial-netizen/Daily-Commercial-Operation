-- =====================================================================
-- v10.9 — SALES & KPI: sales harian, target toko, KPI toko.
-- Jalankan SETELAH 014. Aman dijalankan ulang (idempotent). TIDAK mengubah atau menghapus data yang ada.
--
-- Aturan akses diperiksa di database, bukan hanya di tampilan:
--  * STORE  : hanya membaca & mengisi tokonya sendiri (nama toko dari aplikasi diabaikan).
--  * SPV    : membaca semua toko, boleh mengoreksi sales & realisasi KPI.
--  * MASTER : semua, termasuk target dan daftar KPI.
--  * STORE mengisi bulan berjalan, dan bulan lalu sampai tanggal 7. Setelah itu terkunci.
-- =====================================================================
begin;

create table if not exists dco.sales_harian (
  toko text not null, tanggal date not null,
  sales numeric(16,2), transaksi integer, traffic integer, qty integer,
  catatan text not null default '', oleh text not null default '', perangkat text not null default '',
  waktu timestamptz not null default now(),
  primary key (toko, tanggal));
create index if not exists sales_harian_tanggal on dco.sales_harian(tanggal);

create table if not exists dco.sales_target (
  toko text not null, bulan text not null check (bulan ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  target numeric(16,2) not null, oleh text not null default '', waktu timestamptz not null default now(),
  primary key (toko, bulan));

create table if not exists dco.kpi_def (
  id text primary key, nama text not null, satuan text not null default '%',
  arah text not null default 'naik' check (arah in ('naik','turun')),
  bobot numeric(6,2) not null default 0 check (bobot between 0 and 100),
  sumber text not null default 'manual' check (sumber in ('manual','sales','transaksi','aov','traffic','konversi')),
  pengisi text not null default 'STORE' check (pengisi in ('STORE','PUSAT')),
  target_umum numeric(16,4), ket text not null default '',
  urutan int not null default 100, aktif text not null default 'Y' check (aktif in ('Y','N')));

create table if not exists dco.kpi_nilai (
  toko text not null, bulan text not null check (bulan ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  kpi_id text not null references dco.kpi_def(id),
  target numeric(16,4), aktual numeric(16,4), catatan text not null default '',
  oleh text not null default '', perangkat text not null default '', waktu timestamptz not null default now(),
  primary key (toko, bulan, kpi_id));
create index if not exists kpi_nilai_bulan on dco.kpi_nilai(bulan);

alter table dco.sales_harian enable row level security;
alter table dco.sales_target enable row level security;
alter table dco.kpi_def enable row level security;
alter table dco.kpi_nilai enable row level security;
revoke all on dco.sales_harian, dco.sales_target, dco.kpi_def, dco.kpi_nilai from public, anon, authenticated;

-- Daftar awal. Bobot & target sengaja kosong: diisi Master di aplikasi (tidak disimpan di repo).
insert into dco.kpi_def(id, nama, satuan, arah, sumber, pengisi, ket, urutan) values
  ('SALES', 'Sales',                     'Rp',   'naik',  'sales',     'STORE', 'Total sales harian', 10),
  ('CSL',   'Customer Satisfaction Level','skor', 'naik',  'manual',    'STORE', 'Rata-rata skor layanan, skala 1-5', 20),
  ('AOV',   'AoV',                       'Rp',   'naik',  'aov',       'STORE', 'Sales dibagi transaksi', 30),
  ('TC',    'Transaction Count',         'angka','naik',  'transaksi', 'STORE', 'Jumlah transaksi sebulan', 40),
  ('OPEX',  'Listrik, air & kemasan',    '%',    'turun', 'manual',    'STORE', 'Tiga biaya dibagi sales', 50),
  ('EMP',   'Employee cost ratio',       '%',    'turun', 'manual',    'PUSAT', 'Biaya staff toko dibagi sales', 60),
  ('STOK',  'Akurasi stok toko',         '%',    'naik',  'manual',    'STORE', 'Stok sesuai sistem dibagi stok diperiksa', 70)
on conflict (id) do nothing;

-- ---------- Bantuan ----------
-- Bulan yang masih boleh diisi STORE: bulan berjalan, dan bulan lalu sampai tanggal 7 (WITA)
create or replace function dco.sk_buka(p_bulan text) returns boolean language sql stable set search_path = pg_catalog, pg_temp as $$
  select p_bulan = to_char(d, 'YYYY-MM') or (extract(day from d) <= 7 and p_bulan = to_char(d - interval '1 month', 'YYYY-MM'))
  from (select now() at time zone 'Asia/Makassar' as d) x $$;
create or replace function dco.sk_angka(v text, nama text, maks numeric) returns numeric language plpgsql immutable set search_path = pg_catalog, pg_temp as $$
declare n numeric;
begin
  if btrim(coalesce(v, '')) = '' then return null; end if;
  if v !~ '^\d{1,14}(\.\d{1,6})?$' then raise exception '% harus berupa angka', nama; end if;
  n := v::numeric;
  if n > maks then raise exception '% terlalu besar', nama; end if;
  return n;
end $$;
revoke all on function dco.sk_buka(text), dco.sk_angka(text, text, numeric) from public;

-- ---------- Baca satu bulan sekaligus (1 panggilan untuk seluruh menu) ----------
create or replace function public.dco_skpi_load(p_token text, p_bulan text default null) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $fn$
declare
  me jsonb := dco.auth(p_token); mgr boolean := (me->>'is_mgr')::boolean; punya text := me->>'toko';
  hari date := (now() at time zone 'Asia/Makassar')::date;
  bln text := coalesce(nullif(p_bulan, ''), to_char(hari, 'YYYY-MM'));
  awal date; akhir date; lalu_awal date; lalu_akhir date; thn text;
begin
  if bln !~ '^\d{4}-(0[1-9]|1[0-2])$' then raise exception 'Bulan tidak valid'; end if;
  awal := (bln || '-01')::date; akhir := (awal + interval '1 month')::date; thn := left(bln, 4);
  -- pembanding: tanggal yang sama di bulan lalu bila bulan ini masih berjalan
  lalu_awal := (awal - interval '1 month')::date;
  lalu_akhir := case when hari >= awal and hari < akhir then least(lalu_awal + (hari - awal) + 1, awal) else awal end;
  return jsonb_build_object(
    'bulan', bln, 'hari', hari, 'buka', dco.sk_buka(bln),
    'toko', (select coalesce(jsonb_agg(t.nama order by t._seq), '[]') from dco.toko t where t.aktif <> 'N' and (mgr or t.nama = punya)),
    'sales', (select coalesce(jsonb_agg(jsonb_build_array(s.toko, s.tanggal, s.sales, s.transaksi, s.traffic, s.qty, s.catatan, s.oleh, floor(extract(epoch from s.waktu) * 1000))), '[]')
              from dco.sales_harian s where s.tanggal >= awal and s.tanggal < akhir and (mgr or s.toko = punya)),
    'lalu', (select coalesce(jsonb_object_agg(x.toko, x.n), '{}') from (select s.toko, sum(s.sales) n from dco.sales_harian s
              where s.tanggal >= lalu_awal and s.tanggal < lalu_akhir and (mgr or s.toko = punya) group by s.toko) x),
    'target', (select coalesce(jsonb_agg(jsonb_build_array(g.toko, g.bulan, g.target)), '[]') from dco.sales_target g
              where g.bulan between thn || '-01' and thn || '-12' and (mgr or g.toko = punya)),
    'def', (select coalesce(jsonb_agg(to_jsonb(d) order by d.urutan, d.id), '[]') from dco.kpi_def d where d.aktif = 'Y' or (me->>'is_master')::boolean),
    'kpi', (select coalesce(jsonb_agg(jsonb_build_array(k.toko, k.bulan, k.kpi_id, k.target, k.aktual, k.catatan, k.oleh, floor(extract(epoch from k.waktu) * 1000))), '[]')
              from dco.kpi_nilai k where k.bulan between thn || '-01' and thn || '-12' and (mgr or k.toko = punya)));
end $fn$;

-- ---------- Simpan banyak isian sekaligus ----------
-- Tiap isian diperiksa sendiri: satu isian yang salah tidak menggagalkan isian lain.
-- umur = lama sejak diketik (ms). Isian lama yang baru terkirim (HP sempat offline) tidak menimpa isian perangkat lain yang lebih baru.
create or replace function public.dco_skpi_save(p_token text, p_ops jsonb, p_perangkat text default '') returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $fn$
declare
  me jsonb := dco.auth(p_token); mgr boolean := (me->>'is_mgr')::boolean; master boolean := (me->>'is_master')::boolean;
  un text := me->>'username'; hari date := (now() at time zone 'Asia/Makassar')::date; alat text := left(coalesce(p_perangkat, ''), 40);
  o jsonb; hasil jsonb := '[]'; tk text; bln text; tgl date; t timestamptz; d dco.kpi_def%rowtype;
  s dco.sales_harian%rowtype; k dco.kpi_nilai%rowtype; n numeric; cat text;
begin
  if jsonb_typeof(p_ops) is distinct from 'array' then raise exception 'Isian tidak valid'; end if;
  if jsonb_array_length(p_ops) > 500 then raise exception 'Terlalu banyak isian sekali kirim'; end if;
  for o in select value from jsonb_array_elements(p_ops) loop
    begin
      tk := case when mgr then btrim(coalesce(o->>'toko', '')) else me->>'toko' end;
      if not exists (select 1 from dco.toko x where x.nama = tk and x.aktif <> 'N') then raise exception 'Pilih toko yang aktif'; end if;
      t := now() - least(greatest(coalesce((o->>'umur')::numeric, 0), 0), 2592000000) * interval '1 millisecond';
      cat := left(btrim(coalesce(o->>'catatan', '')), 500);

      if o->>'j' = 'sales' then
        if coalesce(o->>'tanggal', '') !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'Tanggal tidak valid'; end if;
        tgl := (o->>'tanggal')::date;
        if tgl > hari or tgl < date '2020-01-01' then raise exception 'Tanggal belum berjalan atau tidak valid'; end if;
        if not mgr and not dco.sk_buka(to_char(tgl, 'YYYY-MM')) then raise exception 'Bulan ini sudah dikunci. Minta SPV atau Master untuk koreksi.'; end if;
        select * into s from dco.sales_harian x where x.toko = tk and x.tanggal = tgl for update;
        if found and s.waktu > t and s.perangkat <> alat then
          hasil := hasil || jsonb_build_object('ok', true, 'basi', true, 'baris', jsonb_build_array(s.toko, s.tanggal, s.sales, s.transaksi, s.traffic, s.qty, s.catatan, s.oleh, floor(extract(epoch from s.waktu) * 1000)));
          continue;
        end if;
        insert into dco.sales_harian as h (toko, tanggal, sales, transaksi, traffic, qty, catatan, oleh, perangkat, waktu)
        values (tk, tgl, dco.sk_angka(o->>'sales', 'Sales', 100000000000), dco.sk_angka(o->>'transaksi', 'Transaksi', 1000000)::int,
          dco.sk_angka(o->>'traffic', 'Traffic', 1000000)::int, dco.sk_angka(o->>'qty', 'Qty', 1000000)::int, cat, un, alat, t)
        on conflict (toko, tanggal) do update set sales = excluded.sales, transaksi = excluded.transaksi, traffic = excluded.traffic,
          qty = excluded.qty, catatan = excluded.catatan, oleh = excluded.oleh, perangkat = excluded.perangkat, waktu = excluded.waktu;
        delete from dco.sales_harian x where x.toko = tk and x.tanggal = tgl and x.sales is null and x.transaksi is null and x.traffic is null and x.qty is null and x.catatan = '';

      elsif o->>'j' in ('target', 'kpi', 'kpitarget') then
        bln := coalesce(o->>'bulan', '');
        if bln !~ '^20\d{2}-(0[1-9]|1[0-2])$' then raise exception 'Bulan tidak valid'; end if;
        if o->>'j' <> 'kpi' and not master then raise exception 'Target hanya bisa diisi Master'; end if;
        if o->>'j' = 'target' then
          n := dco.sk_angka(o->>'nilai', 'Target', 100000000000);
          if n is null then delete from dco.sales_target x where x.toko = tk and x.bulan = bln;
          else insert into dco.sales_target(toko, bulan, target, oleh, waktu) values (tk, bln, n, un, now())
            on conflict (toko, bulan) do update set target = excluded.target, oleh = excluded.oleh, waktu = excluded.waktu; end if;
        else
          select * into d from dco.kpi_def x where x.id = o->>'kpi';
          if not found or d.aktif <> 'Y' then raise exception 'KPI tidak ditemukan atau nonaktif'; end if;
          n := dco.sk_angka(o->>'nilai', d.nama, 100000000000);
          if o->>'j' = 'kpitarget' then
            insert into dco.kpi_nilai(toko, bulan, kpi_id, target, oleh) values (tk, bln, d.id, n, un)
            on conflict (toko, bulan, kpi_id) do update set target = excluded.target;
          else
            if d.sumber <> 'manual' then raise exception '% dihitung otomatis dari sales harian', d.nama; end if;
            if bln > to_char(hari, 'YYYY-MM') then raise exception 'Bulan ini belum berjalan'; end if;
            if not mgr and d.pengisi <> 'STORE' then raise exception '% diisi oleh SPV atau Master', d.nama; end if;
            if not mgr and not dco.sk_buka(bln) then raise exception 'Bulan ini sudah dikunci. Minta SPV atau Master untuk koreksi.'; end if;
            select * into k from dco.kpi_nilai x where x.toko = tk and x.bulan = bln and x.kpi_id = d.id for update;
            if found and k.waktu > t and k.perangkat <> alat and k.aktual is not null then
              hasil := hasil || jsonb_build_object('ok', true, 'basi', true, 'baris', jsonb_build_array(k.toko, k.bulan, k.kpi_id, k.target, k.aktual, k.catatan, k.oleh, floor(extract(epoch from k.waktu) * 1000)));
              continue;
            end if;
            insert into dco.kpi_nilai(toko, bulan, kpi_id, aktual, catatan, oleh, perangkat, waktu) values (tk, bln, d.id, n, cat, un, alat, t)
            on conflict (toko, bulan, kpi_id) do update set aktual = excluded.aktual, catatan = excluded.catatan, oleh = excluded.oleh, perangkat = excluded.perangkat, waktu = excluded.waktu;
          end if;
          delete from dco.kpi_nilai x where x.toko = tk and x.bulan = bln and x.kpi_id = d.id and x.target is null and x.aktual is null and x.catatan = '';
        end if;
      else raise exception 'Jenis isian tidak dikenal'; end if;
      hasil := hasil || jsonb_build_object('ok', true);
    exception when raise_exception then hasil := hasil || jsonb_build_object('ok', false, 'error', sqlerrm);
      when invalid_datetime_format or datetime_field_overflow or invalid_text_representation or numeric_value_out_of_range then
        hasil := hasil || jsonb_build_object('ok', false, 'error', 'Isian tidak valid');
    end;
  end loop;
  return jsonb_build_object('hasil', hasil);
end $fn$;

-- ---------- Daftar KPI (Master) ----------
create or replace function public.dco_skpi_def(p_token text, p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $fn$
declare me jsonb := dco.auth(p_token); kid text := upper(regexp_replace(coalesce(p->>'id', ''), '[^A-Za-z0-9_]', '', 'g')); nm text := left(btrim(coalesce(p->>'nama', '')), 80);
begin
  perform dco.must_master(me);
  if (p->>'hapus')::boolean is true then
    if exists (select 1 from dco.kpi_nilai where kpi_id = kid) then update dco.kpi_def set aktif = 'N' where id = kid;   -- riwayat tetap ada
    else delete from dco.kpi_def where id = kid; end if;
    return jsonb_build_object('ok', true);
  end if;
  if nm = '' then raise exception 'Isi nama KPI'; end if;
  if kid = '' then
    perform pg_advisory_xact_lock(hashtext('dco:kpi_def'));
    select 'K' || (coalesce(max(substr(id, 2)::int), 0) + 1) into kid from dco.kpi_def where id ~ '^K\d{1,6}$';
  end if;
  insert into dco.kpi_def(id, nama, satuan, arah, bobot, sumber, pengisi, target_umum, ket, urutan, aktif)
  values (kid, nm, coalesce(nullif(left(btrim(p->>'satuan'), 12), ''), '%'), coalesce(nullif(p->>'arah', ''), 'naik'), coalesce(dco.sk_angka(p->>'bobot', 'Bobot', 100), 0),
    coalesce(nullif(p->>'sumber', ''), 'manual'), coalesce(nullif(p->>'pengisi', ''), 'STORE'), dco.sk_angka(p->>'target_umum', 'Target umum', 100000000000),
    left(btrim(coalesce(p->>'ket', '')), 200), coalesce(dco.sk_angka(p->>'urutan', 'Urutan', 9999)::int, 100), coalesce(nullif(p->>'aktif', ''), 'Y'))
  on conflict (id) do update set nama = excluded.nama, satuan = excluded.satuan, arah = excluded.arah, bobot = excluded.bobot, sumber = excluded.sumber,
    pengisi = excluded.pengisi, target_umum = excluded.target_umum, ket = excluded.ket, urutan = excluded.urutan, aktif = excluded.aktif;
  return (select to_jsonb(d) from dco.kpi_def d where d.id = kid);
end $fn$;

revoke all on function public.dco_skpi_load(text, text), public.dco_skpi_save(text, jsonb, text), public.dco_skpi_def(text, jsonb) from public;
grant execute on function public.dco_skpi_load(text, text), public.dco_skpi_save(text, jsonb, text), public.dco_skpi_def(text, jsonb) to anon, authenticated, service_role;

commit;
notify pgrst, 'reload schema';
