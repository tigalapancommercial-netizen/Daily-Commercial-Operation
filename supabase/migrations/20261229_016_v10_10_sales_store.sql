-- =====================================================================
-- v10.10 — SALES STORE: rincian brand, template harian toko, target harian, SPV per toko.
-- Jalankan SETELAH 015. Aman dijalankan ulang (idempotent). TIDAK mengubah atau menghapus data yang ada.
--
--  * Sales harian: kolom sama dengan TEMPLATE HARIAN TOKO (5 brand, traffic store/CS, transaksi, qty, loss sales, komplain, reason, focus).
--    Total sales = jumlah brand, dihitung di database.
--  * Target harian TIDAK disimpan per hari: target bulan x bobot hari / jumlah bobot hari dalam bulan itu.
--    Jumlah sebulan selalu sama dengan target bulan, dan ikut berubah bila target diubah.
--  * Batas akses sama dengan 015: STORE hanya tokonya, SPV membaca semua & koreksi, target & pengaturan hanya MASTER.
-- =====================================================================
do $c$ begin
  if to_regclass('dco.sales_harian') is null then raise exception 'Jalankan dulu 20261229_015_v10_9_sales_kpi.sql di project Supabase aplikasi Daily Operation'; end if;
end $c$;
begin;

alter table dco.sales_harian add column if not exists brand jsonb not null default '{}';
alter table dco.sales_harian add column if not exists traffic_cs integer;
alter table dco.sales_harian add column if not exists loss_sales numeric(16,2);
alter table dco.sales_harian add column if not exists komplain_layanan integer;
alter table dco.sales_harian add column if not exists komplain_produk integer;
alter table dco.sales_harian add column if not exists fokus text not null default '';
alter table dco.sales_target add column if not exists brand jsonb not null default '{}';

-- SPV, area, dan pola penjualan per hari (Senin..Minggu). inti = masuk hitungan AoV area ("toko lama").
create table if not exists dco.sales_toko (
  toko text primary key, spv text not null default '', area text not null default '', inti boolean not null default true,
  bobot numeric[] not null default '{1,1,1,1,1,1,1}' check (array_length(bobot, 1) = 7));
alter table dco.sales_toko enable row level security;
revoke all on dco.sales_toko from public, anon, authenticated;

-- ---------- Bantuan ----------
create or replace function dco.sk_brand(p jsonb) returns jsonb language plpgsql immutable set search_path = pg_catalog, pg_temp as $$
declare k text; v text; n numeric; r jsonb := '{}';
begin
  if jsonb_typeof(p) is distinct from 'object' then return r; end if;
  for k, v in select * from jsonb_each_text(p) loop
    if k not in ('TIGALAPAN', 'MAMU', 'MYNO', 'GRAFIKA', 'DEFECT') then raise exception 'Brand tidak dikenal'; end if;
    n := dco.sk_angka(v, k, 100000000000);
    if n is not null then r := r || jsonb_build_object(k, n); end if;
  end loop;
  return r;
end $$;
create or replace function dco.sk_jumlah(p jsonb) returns numeric language sql immutable set search_path = pg_catalog, pg_temp as $$
  select coalesce(sum(value::numeric), 0) from jsonb_each_text(p) $$;
create or replace function dco.sk_baris(s dco.sales_harian) returns jsonb language sql stable set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_array(s.toko, s.tanggal, s.sales, s.transaksi, s.traffic, s.qty, s.catatan, s.oleh, floor(extract(epoch from s.waktu) * 1000),
    s.brand, s.traffic_cs, s.loss_sales, s.komplain_layanan, s.komplain_produk, s.fokus) $$;
revoke all on function dco.sk_brand(jsonb), dco.sk_jumlah(jsonb), dco.sk_baris(dco.sales_harian) from public;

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
    'v', 2, 'bulan', bln, 'hari', hari, 'buka', dco.sk_buka(bln),
    'toko', (select coalesce(jsonb_agg(t.nama order by t._seq), '[]') from dco.toko t where t.aktif <> 'N' and (mgr or t.nama = punya)),
    'sales', (select coalesce(jsonb_agg(dco.sk_baris(s)), '[]')
              from dco.sales_harian s where s.tanggal >= awal and s.tanggal < akhir and (mgr or s.toko = punya)),
    'lalu', (select coalesce(jsonb_object_agg(x.toko, x.n), '{}') from (select s.toko, sum(s.sales) n from dco.sales_harian s
              where s.tanggal >= lalu_awal and s.tanggal < lalu_akhir and (mgr or s.toko = punya) group by s.toko) x),
    'target', (select coalesce(jsonb_agg(jsonb_build_array(g.toko, g.bulan, g.target, g.brand)), '[]') from dco.sales_target g
              where g.bulan between thn || '-01' and thn || '-12' and (mgr or g.toko = punya)),
    'info', (select coalesce(jsonb_agg(jsonb_build_array(i.toko, i.spv, i.area, i.inti, i.bobot)), '[]') from dco.sales_toko i where mgr or i.toko = punya),
    -- jumlah per bulan sepanjang tahun untuk "tahun berjalan"
    'tahun', (select coalesce(jsonb_agg(jsonb_build_array(a.toko, a.bulan, a.hari, a.sales, a.trx, a.traffic, a.tcs, a.qty, a.loss, a.kl, a.kp, a.sa, a.ta, a.sk, a.tk, a.brand)), '[]') from (
      select y.toko, to_char(y.tanggal, 'YYYY-MM') bulan, count(y.sales) hari, coalesce(sum(y.sales), 0) sales, coalesce(sum(y.transaksi), 0) trx, coalesce(sum(y.traffic), 0) traffic,
        coalesce(sum(y.traffic_cs), 0) tcs, coalesce(sum(y.qty), 0) qty, coalesce(sum(y.loss_sales), 0) loss, coalesce(sum(y.komplain_layanan), 0) kl, coalesce(sum(y.komplain_produk), 0) kp,
        coalesce(sum(y.sales) filter (where y.transaksi > 0), 0) sa, coalesce(sum(y.transaksi) filter (where y.sales is not null), 0) ta,
        coalesce(sum(y.transaksi) filter (where coalesce(y.traffic, 0) + coalesce(y.traffic_cs, 0) > 0), 0) sk, coalesce(sum(coalesce(y.traffic, 0) + coalesce(y.traffic_cs, 0)) filter (where y.transaksi is not null), 0) tk,
        jsonb_build_object('TIGALAPAN', coalesce(sum((y.brand->>'TIGALAPAN')::numeric), 0), 'MAMU', coalesce(sum((y.brand->>'MAMU')::numeric), 0), 'MYNO', coalesce(sum((y.brand->>'MYNO')::numeric), 0),
          'GRAFIKA', coalesce(sum((y.brand->>'GRAFIKA')::numeric), 0), 'DEFECT', coalesce(sum((y.brand->>'DEFECT')::numeric), 0)) brand
      from dco.sales_harian y where y.tanggal >= (thn || '-01-01')::date and y.tanggal < awal and (mgr or y.toko = punya) group by 1, 2) a),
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
  s dco.sales_harian%rowtype; k dco.kpi_nilai%rowtype; n numeric; cat text; ada boolean; br jsonb; g dco.sales_target%rowtype; hr int;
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
        ada := found;
        if ada and s.waktu > t and s.perangkat <> alat then
          hasil := hasil || jsonb_build_object('ok', true, 'basi', true, 'baris', dco.sk_baris(s));
          continue;
        end if;
        n := dco.sk_angka(o->>'sales', 'Sales', 100000000000);
        if o ? 'b' then
          br := dco.sk_brand(o->'b');
          if br <> '{}' then n := dco.sk_jumlah(br); end if;   -- total selalu = jumlah brand
        else   -- aplikasi versi lama (tanpa rincian brand): kolom baru yang sudah terisi jangan hilang
          br := case when ada and s.sales is not distinct from n then s.brand else '{}'::jsonb end;
          if ada then o := jsonb_build_object('tcs', s.traffic_cs::text, 'loss', s.loss_sales::text, 'kl', s.komplain_layanan::text, 'kp', s.komplain_produk::text, 'fokus', s.fokus) || o; end if;
        end if;
        insert into dco.sales_harian as h (toko, tanggal, sales, brand, traffic_cs, loss_sales, komplain_layanan, komplain_produk, fokus, transaksi, traffic, qty, catatan, oleh, perangkat, waktu)
        values (tk, tgl, n, br, dco.sk_angka(o->>'tcs', 'Traffic CS', 1000000)::int, dco.sk_angka(o->>'loss', 'Loss sales', 100000000000),
          dco.sk_angka(o->>'kl', 'Komplain pelayanan', 100000)::int, dco.sk_angka(o->>'kp', 'Komplain produk', 100000)::int, left(btrim(coalesce(o->>'fokus', '')), 500), dco.sk_angka(o->>'transaksi', 'Transaksi', 1000000)::int,
          dco.sk_angka(o->>'traffic', 'Traffic', 1000000)::int, dco.sk_angka(o->>'qty', 'Qty', 1000000)::int, cat, un, alat, t)
        on conflict (toko, tanggal) do update set sales = excluded.sales, brand = excluded.brand, traffic_cs = excluded.traffic_cs, loss_sales = excluded.loss_sales,
          komplain_layanan = excluded.komplain_layanan, komplain_produk = excluded.komplain_produk, fokus = excluded.fokus, transaksi = excluded.transaksi, traffic = excluded.traffic,
          qty = excluded.qty, catatan = excluded.catatan, oleh = excluded.oleh, perangkat = excluded.perangkat, waktu = excluded.waktu;
        delete from dco.sales_harian x where x.toko = tk and x.tanggal = tgl and x.sales is null and x.transaksi is null and x.traffic is null and x.qty is null and x.catatan = ''
          and x.traffic_cs is null and x.loss_sales is null and x.komplain_layanan is null and x.komplain_produk is null and x.fokus = '';

      elsif o->>'j' in ('target', 'kpi', 'kpitarget') then
        bln := coalesce(o->>'bulan', '');
        if bln !~ '^20\d{2}-(0[1-9]|1[0-2])$' then raise exception 'Bulan tidak valid'; end if;
        if o->>'j' <> 'kpi' and not master then raise exception 'Target hanya bisa diisi Master'; end if;
        if o->>'j' = 'target' then
          n := dco.sk_angka(o->>'nilai', 'Target', 100000000000);
          select * into g from dco.sales_target x where x.toko = tk and x.bulan = bln for update;
          br := coalesce(g.brand, '{}');
          if coalesce(o->>'brand', '') <> '' then
            br := (br - (o->>'brand')) || dco.sk_brand(jsonb_build_object(o->>'brand', o->>'nilai'));
            n := case when br = '{}' then null else dco.sk_jumlah(br) end;
          elsif br <> '{}' and n is distinct from g.target then raise exception 'Target toko ini dirinci per brand. Ubah lewat target brand.'; end if;
          if n is null then delete from dco.sales_target x where x.toko = tk and x.bulan = bln;
          else insert into dco.sales_target(toko, bulan, target, brand, oleh, waktu) values (tk, bln, n, br, un, now())
            on conflict (toko, bulan) do update set brand = excluded.brand, target = excluded.target, oleh = excluded.oleh, waktu = excluded.waktu; end if;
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
      elsif o->>'j' in ('info', 'bobot') then
        if not master then raise exception 'Pengaturan toko hanya bisa diubah Master'; end if;
        insert into dco.sales_toko(toko) values (tk) on conflict (toko) do nothing;
        if o->>'j' = 'info' then
          update dco.sales_toko set spv = upper(left(btrim(coalesce(o->>'spv', '')), 60)), area = upper(left(btrim(coalesce(o->>'area', '')), 30)), inti = coalesce(o->>'inti', 'Y') = 'Y' where toko = tk;
        else
          if coalesce(o->>'hari', '') !~ '^[1-7]$' then raise exception 'Hari tidak valid'; end if;
          n := dco.sk_angka(o->>'nilai', 'Bobot hari', 100); hr := (o->>'hari')::int;
          update dco.sales_toko set bobot[hr] = coalesce(n, 1) where toko = tk;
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

revoke all on function public.dco_skpi_load(text, text), public.dco_skpi_save(text, jsonb, text) from public;
grant execute on function public.dco_skpi_load(text, text), public.dco_skpi_save(text, jsonb, text) to anon, authenticated, service_role;

commit;
notify pgrst, 'reload schema';
