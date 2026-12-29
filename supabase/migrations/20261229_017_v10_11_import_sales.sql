-- =====================================================================
-- v10.11 — IMPORT SALES dari laporan kategori (Moka) + peta kategori ke brand.
-- Jalankan SETELAH 016. Aman dijalankan ulang (idempotent). TIDAK menghapus data sales yang ada.
--
--  * Sales = Net Sales, Qty = Item Sold - Item Refunded. Traffic, transaksi, dan catatan hari itu tidak ikut tertimpa.
--  * Rincian kategori disimpan, jadi saat Master mengubah brand sebuah kategori, semua hari yang pernah diimpor ikut benar.
--  * Kategori tanpa brand tetap masuk total sales sebagai LAIN ("belum dipetakan") dan muncul sebagai notifikasi Master.
--  * Master bisa menambah toko (beserta login), mengganti nama toko, menonaktifkan toko, dan menambah brand dari aplikasi.
--  * Hari yang lebih banyak refund daripada penjualan boleh bernilai minus.
-- =====================================================================
do $c$ begin
  if to_regclass('dco.sales_toko') is null then raise exception 'Jalankan dulu 20261229_016_v10_10_sales_store.sql di project Supabase aplikasi Daily Operation'; end if;
end $c$;
begin;

-- Daftar brand: bisa ditambah atau disembunyikan Master dari aplikasi
create table if not exists dco.brand (nama text primary key, aktif text not null default 'Y' check (aktif in ('Y', 'N')), urutan int not null default 100);
insert into dco.brand(nama, urutan) values ('TIGALAPAN', 1), ('MAMU', 2), ('MYNO', 3), ('GRAFIKA', 4), ('DEFECT', 5) on conflict (nama) do nothing;
create table if not exists dco.kategori_brand (
  kategori text primary key, brand text references dco.brand(nama),
  oleh text not null default '', waktu timestamptz not null default now());
create table if not exists dco.sales_kategori (
  toko text not null, tanggal date not null, kategori text not null references dco.kategori_brand(kategori) deferrable initially deferred,
  qty integer not null default 0, net numeric(16,2) not null default 0, primary key (toko, tanggal, kategori));
-- Nama lama toko, supaya nama file laporan lama tetap dikenali saat import
create table if not exists dco.sales_alias (alias text primary key, toko text not null);
insert into dco.sales_alias(alias, toko) values ('MAMU MAKASSAR', 'MAMU TAMALATE'), ('TIGALAPAN KAOS MAKASSAR', 'TIGALAPANKAOS BTP'), ('TK MAKASSAR', 'TIGALAPANKAOS BTP') on conflict (alias) do nothing;
create index if not exists sales_kategori_kat on dco.sales_kategori(kategori);
alter table dco.sales_alias enable row level security;
alter table dco.brand enable row level security;
alter table dco.kategori_brand enable row level security;
alter table dco.sales_kategori enable row level security;
revoke all on dco.brand, dco.sales_alias, dco.kategori_brand, dco.sales_kategori from public, anon, authenticated;

-- Peta awal: tab MASTER BRAND 2027 (sheet DASHBOARD SALES), dilengkapi peta di dashboard Commercial. Perubahan Master tidak ditimpa.
insert into dco.kategori_brand(kategori, brand) values
  ('24S MAMU', 'MAMU'),
  ('BOMBER MAMU', 'MAMU'),
  ('BOWLING SHIRT', 'MAMU'),
  ('BOXY TEE MAMU', 'MAMU'),
  ('CARGO MAMU', 'MAMU'),
  ('CHINOS MAMU', 'MAMU'),
  ('COACH JACKET MAMU', 'MAMU'),
  ('COLLAR SHIRT MAMU', 'MAMU'),
  ('CREWNECK MAMU', 'MAMU'),
  ('DRESS MAMU', 'MAMU'),
  ('DRESS SHANGHAI KID MAMU', 'MAMU'),
  ('EASY PANTS MAMU', 'MAMU'),
  ('EASY SHORTS MAMU', 'MAMU'),
  ('FLANNEL SHIRT MAMU', 'MAMU'),
  ('GRAPHIC MAMU', 'MAMU'),
  ('HALF ZIP POLO MAMU', 'MAMU'),
  ('HENLEY MAMU', 'MAMU'),
  ('HOODIE KAOS MAMU', 'MAMU'),
  ('HOODIE MAMU', 'MAMU'),
  ('HOODIE ZIPPER', 'MAMU'),
  ('KEMEJA MAMU', 'MAMU'),
  ('KID COLLAR SHIRT MAMU', 'MAMU'),
  ('KID SHORTS MAMU', 'MAMU'),
  ('KID TROUSERS MAMU', 'MAMU'),
  ('KIDS 16S MAMU', 'MAMU'),
  ('KIDS 20S MAMU', 'MAMU'),
  ('KIDS HW MAMU', 'MAMU'),
  ('KIDS MAMU', 'MAMU'),
  ('KIDS MAMU DANBOWL', 'MAMU'),
  ('KURTA MAMU', 'MAMU'),
  ('LOOSE SLEEVE TSHIRT MAMU', 'MAMU'),
  ('MAMU BIOWASH', 'MAMU'),
  ('OVERSHIRT MAMU', 'MAMU'),
  ('OVERSIZE 16S MAMU', 'MAMU'),
  ('OVERSIZE 20S MAMU', 'MAMU'),
  ('OVERSIZE HW MAMU', 'MAMU'),
  ('OVERSIZE MAMU', 'MAMU'),
  ('OVERSIZE MAMU DANBOWL', 'MAMU'),
  ('OVERSIZE RAGLAN KID MAMU', 'MAMU'),
  ('OVERSIZE RAGLAN MAMU', 'MAMU'),
  ('OXFORD FORMAL MAMU', 'MAMU'),
  ('PLEATED DRESS MAMU', 'MAMU'),
  ('POLO KID MAMU', 'MAMU'),
  ('PRINT T-SHIRT', 'MAMU'),
  ('RIB MAMU', 'MAMU'),
  ('STRAIGHT JEANS MAMU', 'MAMU'),
  ('STRIP MAMU', 'MAMU'),
  ('TOPI MAMU', 'MAMU'),
  ('TSHIRT MAMU', 'MAMU'),
  ('WANGKI MAMU', 'MAMU'),
  ('RAGLAN', 'MAMU'),
  ('TUNIK MAMU', 'MAMU'),
  ('TWOTONE', 'MAMU'),
  ('POLO TUNIK MYNO', 'MYNO'),
  ('TUNIK MYNO', 'MYNO'),
  ('WANGKI MYNO', 'MYNO'),
  ('25KG', 'TIGALAPAN'),
  ('5 L', 'TIGALAPAN'),
  ('ALAT SABLON', 'TIGALAPAN'),
  ('ANT INK', 'TIGALAPAN'),
  ('COMBED 24S', 'TIGALAPAN'),
  ('COMBED 30S', 'TIGALAPAN'),
  ('DTF', 'TIGALAPAN'),
  ('DTF 30S', 'TIGALAPAN'),
  ('GOODIE BAG', 'TIGALAPAN'),
  ('KIDS', 'TIGALAPAN'),
  ('KIDS 24S', 'TIGALAPAN'),
  ('MASKER SCUBA', 'TIGALAPAN'),
  ('NEOPLAST', 'TIGALAPAN'),
  ('PANJANG + RIB', 'TIGALAPAN'),
  ('PANJANG + RIB KID', 'TIGALAPAN'),
  ('PLASTIK', 'TIGALAPAN'),
  ('SCARF', 'TIGALAPAN'),
  ('STICKER', 'TIGALAPAN'),
  ('STICKER CUSTOM', 'TIGALAPAN'),
  ('TIGALAPAN', 'TIGALAPAN'),
  ('TOTEBAG', 'TIGALAPAN'),
  ('TUNIK 24S', 'TIGALAPAN'),
  ('UNIMATE', 'TIGALAPAN'),
  ('VEST', 'TIGALAPAN'),
  ('UNCATEGORIZED', 'TIGALAPAN'),
  ('SUBLIM', 'GRAFIKA'),
  ('JERSEY', 'GRAFIKA'),
  ('MAKLON DTF', 'GRAFIKA'),
  ('DTF JASA', 'GRAFIKA'),
  ('REJECT+DTF', 'GRAFIKA'),
  ('DEFECT + DTF', 'DEFECT'),
  ('REJECT', 'DEFECT'),
  ('DEFECT MAMU', 'DEFECT')
on conflict (kategori) do nothing;

-- ---------- Bantuan ----------
create or replace function dco.sk_kat(v text) returns text language sql immutable set search_path = pg_catalog, pg_temp as $$
  select coalesce(nullif(left(btrim(regexp_replace(upper(coalesce(v, '')), '\s+', ' ', 'g')), 120), ''), 'TANPA KATEGORI') $$;
create or replace function dco.sk_angkam(v text, nama text, maks numeric) returns numeric language sql immutable set search_path = pg_catalog, pg_temp as $$
  select case when btrim(v) like '-%' then -dco.sk_angka(substr(btrim(v), 2), nama, maks) else dco.sk_angka(v, nama, maks) end $$;
create or replace function dco.sk_brandm(p jsonb) returns jsonb language plpgsql stable set search_path = pg_catalog, pg_temp as $$
declare k text; v text; n numeric; r jsonb := '{}';
begin
  if jsonb_typeof(p) is distinct from 'object' then return r; end if;
  for k, v in select * from jsonb_each_text(p) loop
    if k <> 'LAIN' and not exists (select 1 from dco.brand m where m.nama = k) then raise exception 'Brand tidak dikenal'; end if;
    n := dco.sk_angkam(v, k, 100000000000);
    if n is not null then r := r || jsonb_build_object(k, n); end if;
  end loop;
  return r;
end $$;
create or replace function dco.sk_brandt(p_brand text, p_nilai text) returns jsonb language plpgsql stable set search_path = pg_catalog, pg_temp as $$
declare n numeric := dco.sk_angka(p_nilai, p_brand, 100000000000);
begin
  if not exists (select 1 from dco.brand m where m.nama = p_brand) then raise exception 'Brand tidak dikenal'; end if;
  return case when n is null then '{}'::jsonb else jsonb_build_object(p_brand, n) end;
end $$;
create or replace function dco.sk_jumlah_brand(p jsonb) returns jsonb language sql immutable set search_path = pg_catalog, pg_temp as $$
  select coalesce(jsonb_object_agg(z.key, z.n), '{}') from (select e.key, sum(e.value::numeric) n from jsonb_array_elements(coalesce(p, '[]')) a, jsonb_each_text(a.value) e group by 1) z $$;
create or replace function dco.sk_dari_kat(p_toko text, p_tgl date) returns jsonb language sql stable set search_path = pg_catalog, pg_temp as $$
  select coalesce(jsonb_object_agg(z.b, z.n), '{}') from (select coalesce(b.brand, 'LAIN') b, sum(q.net) n
    from dco.sales_kategori q left join dco.kategori_brand b on b.kategori = q.kategori where q.toko = p_toko and q.tanggal = p_tgl group by 1) z $$;
create or replace function dco.sk_baris(s dco.sales_harian) returns jsonb language sql stable set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_array(s.toko, s.tanggal, s.sales, s.transaksi, s.traffic, s.qty, s.catatan, s.oleh, floor(extract(epoch from s.waktu) * 1000),
    s.brand, s.traffic_cs, s.loss_sales, s.komplain_layanan, s.komplain_produk, s.fokus,
    exists (select 1 from dco.sales_kategori q where q.toko = s.toko and q.tanggal = s.tanggal)) $$;
revoke all on function dco.sk_kat(text), dco.sk_angkam(text, text, numeric), dco.sk_brandm(jsonb), dco.sk_brandt(text, text), dco.sk_jumlah_brand(jsonb), dco.sk_dari_kat(text, date), dco.sk_baris(dco.sales_harian) from public;

-- ---------- Baca satu bulan ----------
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
    'v', 3, 'bulan', bln, 'hari', hari, 'buka', dco.sk_buka(bln),
    'toko', (select coalesce(jsonb_agg(t.nama order by t._seq), '[]') from dco.toko t where t.aktif <> 'N' and (mgr or t.nama = punya)),
    'sales', (select coalesce(jsonb_agg(dco.sk_baris(s)), '[]')
              from dco.sales_harian s where s.tanggal >= awal and s.tanggal < akhir and (mgr or s.toko = punya)),
    'lalu', (select coalesce(jsonb_object_agg(x.toko, x.n), '{}') from (select s.toko, sum(s.sales) n from dco.sales_harian s
              where s.tanggal >= lalu_awal and s.tanggal < lalu_akhir and (mgr or s.toko = punya) group by s.toko) x),
    'target', (select coalesce(jsonb_agg(jsonb_build_array(g.toko, g.bulan, g.target, g.brand)), '[]') from dco.sales_target g
              where g.bulan between thn || '-01' and thn || '-12' and (mgr or g.toko = punya)),
    -- peta kategori -> brand, dan kategori yang sudah dipakai tetapi belum punya brand
    'kb', (select coalesce(jsonb_agg(jsonb_build_array(b.kategori, b.brand) order by b.kategori), '[]') from dco.kategori_brand b),
    'baru', (select coalesce(jsonb_agg(jsonb_build_array(z.kategori, z.hari, z.net, z.toko, z.akhir) order by z.net desc), '[]') from (
      select q.kategori, count(*) hari, sum(q.net) net, count(distinct q.toko) toko, max(q.tanggal) akhir
      from dco.sales_kategori q join dco.kategori_brand b on b.kategori = q.kategori and b.brand is null where mgr or q.toko = punya group by 1) z),
    'nama', (select coalesce(jsonb_agg(t.nama), '[]') from dco.toko t),   -- hanya nama, supaya file milik toko lain dikenali dan ditolak
    'alias', (select coalesce(jsonb_object_agg(a.alias, a.toko), '{}') from dco.sales_alias a),
    'semua', case when (me->>'is_master')::boolean then (select coalesce(jsonb_agg(jsonb_build_array(t.nama, t.aktif) order by t._seq), '[]') from dco.toko t) end,
    'brand', (select coalesce(jsonb_agg(jsonb_build_array(m.nama, m.aktif) order by m.urutan, m.nama), '[]') from dco.brand m),
    'info', (select coalesce(jsonb_agg(jsonb_build_array(i.toko, i.spv, i.area, i.inti, i.bobot)), '[]') from dco.sales_toko i where mgr or i.toko = punya),
    -- jumlah per bulan sepanjang tahun untuk "tahun berjalan"
    'tahun', (select coalesce(jsonb_agg(jsonb_build_array(a.toko, a.bulan, a.hari, a.sales, a.trx, a.traffic, a.tcs, a.qty, a.loss, a.kl, a.kp, a.sa, a.ta, a.sk, a.tk, a.brand)), '[]') from (
      select y.toko, to_char(y.tanggal, 'YYYY-MM') bulan, count(y.sales) hari, coalesce(sum(y.sales), 0) sales, coalesce(sum(y.transaksi), 0) trx, coalesce(sum(y.traffic), 0) traffic,
        coalesce(sum(y.traffic_cs), 0) tcs, coalesce(sum(y.qty), 0) qty, coalesce(sum(y.loss_sales), 0) loss, coalesce(sum(y.komplain_layanan), 0) kl, coalesce(sum(y.komplain_produk), 0) kp,
        coalesce(sum(y.sales) filter (where y.transaksi > 0), 0) sa, coalesce(sum(y.transaksi) filter (where y.sales is not null), 0) ta,
        coalesce(sum(y.transaksi) filter (where coalesce(y.traffic, 0) + coalesce(y.traffic_cs, 0) > 0), 0) sk, coalesce(sum(coalesce(y.traffic, 0) + coalesce(y.traffic_cs, 0)) filter (where y.transaksi is not null), 0) tk,
        dco.sk_jumlah_brand(jsonb_agg(y.brand) filter (where y.brand <> '{}')) brand
      from dco.sales_harian y where y.tanggal >= (thn || '-01-01')::date and y.tanggal < awal and (mgr or y.toko = punya) group by 1, 2) a),
    'def', (select coalesce(jsonb_agg(to_jsonb(d) order by d.urutan, d.id), '[]') from dco.kpi_def d where d.aktif = 'Y' or (me->>'is_master')::boolean),
    'kpi', (select coalesce(jsonb_agg(jsonb_build_array(k.toko, k.bulan, k.kpi_id, k.target, k.aktual, k.catatan, k.oleh, floor(extract(epoch from k.waktu) * 1000))), '[]')
              from dco.kpi_nilai k where k.bulan between thn || '-01' and thn || '-12' and (mgr or k.toko = punya)));
end $fn$;

-- ---------- Simpan banyak isian sekaligus ----------
create or replace function public.dco_skpi_save(p_token text, p_ops jsonb, p_perangkat text default '') returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $fn$
declare
  me jsonb := dco.auth(p_token); mgr boolean := (me->>'is_mgr')::boolean; master boolean := (me->>'is_master')::boolean;
  un text := me->>'username'; hari date := (now() at time zone 'Asia/Makassar')::date; alat text := left(coalesce(p_perangkat, ''), 40);
  o jsonb; hasil jsonb := '[]'; tk text; bln text; tgl date; t timestamptz; d dco.kpi_def%rowtype;
  s dco.sales_harian%rowtype; k dco.kpi_nilai%rowtype; n numeric; cat text; ada boolean; br jsonb; adakat boolean; g dco.sales_target%rowtype; hr int;
begin
  if jsonb_typeof(p_ops) is distinct from 'array' then raise exception 'Isian tidak valid'; end if;
  if jsonb_array_length(p_ops) > 500 then raise exception 'Terlalu banyak isian sekali kirim'; end if;
  for o in select value from jsonb_array_elements(p_ops) loop
    begin
      if o->>'j' = 'kat' then   -- peta kategori -> brand; hari yang pernah diimpor ikut dihitung ulang
        if not master then raise exception 'Peta brand hanya bisa diubah Master'; end if;
        cat := dco.sk_kat(o->>'kategori'); bln := nullif(o->>'brand', '');
        if bln is not null and not exists (select 1 from dco.brand m where m.nama = bln) then raise exception 'Brand tidak dikenal'; end if;
        insert into dco.kategori_brand(kategori, brand, oleh) values (cat, bln, un)
        on conflict (kategori) do update set brand = excluded.brand, oleh = excluded.oleh, waktu = now();
        update dco.sales_harian h set brand = dco.sk_dari_kat(h.toko, h.tanggal)
        from (select distinct q.toko, q.tanggal from dco.sales_kategori q where q.kategori = cat) z where h.toko = z.toko and h.tanggal = z.tanggal;
        hasil := hasil || jsonb_build_object('ok', true);
        continue;
      end if;
      tk := case when mgr then btrim(coalesce(o->>'toko', '')) else me->>'toko' end;
      if not exists (select 1 from dco.toko x where x.nama = tk and x.aktif <> 'N') then raise exception 'Pilih toko yang aktif'; end if;
      t := now() - least(greatest(coalesce((o->>'umur')::numeric, 0), 0), 2592000000) * interval '1 millisecond';
      cat := left(btrim(coalesce(o->>'catatan', '')), 500);

      if o->>'j' in ('sales', 'impor') then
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
        if o->>'j' = 'impor' then   -- laporan kategori: sales = net sales, qty = terjual - refund; isian lain tidak berubah
          if jsonb_typeof(o->'kat') is distinct from 'array' then raise exception 'Isi file import tidak valid'; end if;
          if jsonb_array_length(o->'kat') not between 1 and 500 then raise exception 'Isi file import kosong atau terlalu banyak'; end if;
          delete from dco.sales_kategori x where x.toko = tk and x.tanggal = tgl;
          insert into dco.sales_kategori(toko, tanggal, kategori, qty, net)
          select tk, tgl, dco.sk_kat(x->>0), sum(coalesce(dco.sk_angkam(x->>1, 'Qty', 1000000), 0))::int, sum(coalesce(dco.sk_angkam(x->>2, 'Net sales', 100000000000), 0))
          from jsonb_array_elements(o->'kat') x group by 3;
          insert into dco.kategori_brand(kategori, oleh) select q.kategori, un from dco.sales_kategori q where q.toko = tk and q.tanggal = tgl on conflict (kategori) do nothing;
          br := dco.sk_dari_kat(tk, tgl);
          insert into dco.sales_harian as h (toko, tanggal, sales, brand, qty, transaksi, oleh, perangkat, waktu)
          values (tk, tgl, dco.sk_jumlah(br), br, (select sum(q.qty) from dco.sales_kategori q where q.toko = tk and q.tanggal = tgl), dco.sk_angka(o->>'transaksi', 'Transaksi', 1000000)::int, un, alat, t)
          on conflict (toko, tanggal) do update set sales = excluded.sales, brand = excluded.brand, qty = excluded.qty, transaksi = coalesce(excluded.transaksi, h.transaksi),
            oleh = excluded.oleh, perangkat = excluded.perangkat, waktu = excluded.waktu;
          hasil := hasil || jsonb_build_object('ok', true);
          continue;
        end if;
        n := dco.sk_angkam(o->>'sales', 'Sales', 100000000000);
        adakat := exists (select 1 from dco.sales_kategori q where q.toko = tk and q.tanggal = tgl);
        if o ? 'b' then
          br := dco.sk_brandm(o->'b');
          if br <> '{}' then n := dco.sk_jumlah(br); end if;   -- total selalu = jumlah brand
          -- hari hasil import: brand hanya berubah bila memang diketik, supaya layar yang belum memuat peta terbaru tidak mengembalikan brand lama
          if ada and adakat and o->>'bu' = '0' then br := s.brand; n := s.sales; end if;
        else   -- aplikasi versi lama (tanpa rincian brand): kolom baru yang sudah terisi jangan hilang
          br := case when ada and s.sales is not distinct from n then s.brand else '{}'::jsonb end;
          if ada then o := jsonb_build_object('tcs', s.traffic_cs::text, 'loss', s.loss_sales::text, 'kl', s.komplain_layanan::text, 'kp', s.komplain_produk::text, 'fokus', s.fokus) || o; end if;
        end if;
        -- brand diketik manual di atas hasil import: rincian import tidak berlaku lagi
        if adakat and br is distinct from s.brand then delete from dco.sales_kategori q where q.toko = tk and q.tanggal = tgl; end if;
        insert into dco.sales_harian as h (toko, tanggal, sales, brand, traffic_cs, loss_sales, komplain_layanan, komplain_produk, fokus, transaksi, traffic, qty, catatan, oleh, perangkat, waktu)
        values (tk, tgl, n, br, dco.sk_angka(o->>'tcs', 'Traffic CS', 1000000)::int, dco.sk_angka(o->>'loss', 'Loss sales', 100000000000),
          dco.sk_angka(o->>'kl', 'Komplain pelayanan', 100000)::int, dco.sk_angka(o->>'kp', 'Komplain produk', 100000)::int, left(btrim(coalesce(o->>'fokus', '')), 500), dco.sk_angka(o->>'transaksi', 'Transaksi', 1000000)::int,
          dco.sk_angka(o->>'traffic', 'Traffic', 1000000)::int, dco.sk_angkam(o->>'qty', 'Qty', 1000000)::int, cat, un, alat, t)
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
            br := (br - (o->>'brand')) || dco.sk_brandt(o->>'brand', o->>'nilai');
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

-- ---------- Pengaturan toko dan brand (Master) ----------
create or replace function public.dco_skpi_atur(p_token text, p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp set statement_timeout = '60s' as $fn$
declare
  me jsonb := dco.auth(p_token); j text := p->>'j'; r jsonb; t record;
  nm text := upper(btrim(regexp_replace(coalesce(p->>'nama', ''), '\s+', ' ', 'g'))); br text := upper(btrim(regexp_replace(coalesce(p->>'baru', ''), '\s+', ' ', 'g')));
begin
  perform dco.must_master(me);
  if j = 'toko_tambah' then
    if nm !~ '^[A-Z0-9][A-Z0-9 .&()+-]{1,58}$' or nm = 'SEMUA' then raise exception 'Nama toko 2 sampai 59 huruf atau angka'; end if;
    if coalesce(p->>'pin', '') !~ '^\d{4,8}$' then raise exception 'PIN awal harus 4 sampai 8 angka'; end if;
    if exists (select 1 from dco.users u where u.username = dco.user_slug(nm)) then raise exception 'Username % sudah dipakai. Pakai nama toko lain.', dco.user_slug(nm); end if;
    r := public.dco_toko_add(p_token, nm, upper(btrim(coalesce(p->>'area', ''))));
    update dco.users u set pin_hash = extensions.crypt(p->>'pin', extensions.gen_salt('bf', 8)) where u.username = r->>'username' and u.toko = nm;
    insert into dco.sales_toko as i (toko, spv, area, inti) values (nm, upper(left(btrim(coalesce(p->>'spv', '')), 60)), upper(left(btrim(coalesce(p->>'area', '')), 30)), false)
    on conflict (toko) do update set spv = case when excluded.spv <> '' then excluded.spv else i.spv end, area = case when excluded.area <> '' then excluded.area else i.area end;
    return r;
  elsif j = 'toko_aktif' then
    update dco.toko x set aktif = case when p->>'aktif' = 'N' then 'N' else 'Y' end where x.nama = p->>'nama';
    if not found then raise exception 'Toko tidak ditemukan'; end if;
    return jsonb_build_object('ok', true);
  elsif j = 'toko_nama' then   -- ganti nama di semua data, termasuk riwayat dan arsip
    nm := p->>'nama';
    if br !~ '^[A-Z0-9][A-Z0-9 .&()+-]{1,58}$' or br = 'SEMUA' then raise exception 'Nama toko 2 sampai 59 huruf atau angka'; end if;
    if br = nm then return jsonb_build_object('ok', true); end if;
    if exists (select 1 from dco.toko x where x.nama = br) then raise exception 'Nama % sudah dipakai toko lain', br; end if;
    perform 1 from dco.toko x where x.nama = nm for update;
    if not found then raise exception 'Toko tidak ditemukan'; end if;
    begin
      update dco.toko x set nama = br where x.nama = nm;
      update dco.users u set nama = br where u.toko = nm and u.nama = nm;
      update dco.rutin x set toko = array_to_string(array_replace(string_to_array(x.toko, '|'), nm, br), '|') where nm = any(string_to_array(x.toko, '|')) and x.toko <> nm;
      update dco.arsip x set rows = (select coalesce(jsonb_agg(case when e.v->>'toko' = nm then e.v || jsonb_build_object('toko', br) else e.v end order by e.i), '[]') from jsonb_array_elements(x.rows) with ordinality e(v, i)), versi = x.versi + 1 where x.toko = nm;
      for t in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace join pg_attribute a on a.attrelid = c.oid and a.attname = 'toko' and not a.attisdropped
        where n.nspname = 'dco' and c.relkind in ('r', 'p') and c.relname <> 'sales_alias' loop
        execute format('update dco.%I set toko = $1 where toko = $2', t.relname) using br, nm;
      end loop;
      insert into dco.sales_alias(alias, toko) values (nm, br) on conflict (alias) do update set toko = excluded.toko;
      update dco.sales_alias a set toko = br where a.toko = nm;
      delete from dco.sales_alias a where a.alias = br;
    exception when unique_violation then raise exception 'Nama % sudah punya data sales atau target sendiri. Pakai nama lain.', br;
    end;
    return jsonb_build_object('ok', true);
  elsif j = 'brand' then
    if nm !~ '^[A-Z0-9][A-Z0-9 &+-]{1,29}$' or nm in ('LAIN', 'SEMUA', 'TOTAL') then raise exception 'Nama brand 2 sampai 30 huruf atau angka'; end if;
    insert into dco.brand(nama, aktif, urutan) values (nm, 'Y', (select coalesce(max(m.urutan), 0) + 1 from dco.brand m))
    on conflict (nama) do update set aktif = case when p->>'aktif' = 'N' then 'N' else 'Y' end;
    return jsonb_build_object('ok', true);
  end if;
  raise exception 'Pengaturan tidak dikenal';
end $fn$;

revoke all on function public.dco_skpi_load(text, text), public.dco_skpi_save(text, jsonb, text), public.dco_skpi_atur(text, jsonb) from public;
grant execute on function public.dco_skpi_load(text, text), public.dco_skpi_save(text, jsonb, text), public.dco_skpi_atur(text, jsonb) to anon, authenticated, service_role;

commit;
notify pgrst, 'reload schema';
