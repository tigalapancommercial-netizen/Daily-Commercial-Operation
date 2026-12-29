-- Uji v10.11: import kategori, peta brand, hak akses (semua panggilan sebagai role anon)
set role anon;
do $t$
declare
  tm text := public.dco_login('master','1234')->'data'->>'token'; tp text := public.dco_login('spv','1234')->'data'->>'token'; ta text := public.dco_login('tk-bone','1234')->'data'->>'token';
  h date := (now() at time zone 'Asia/Makassar')::date; b text := to_char(h,'YYYY-MM'); r jsonb; x jsonb; ld jsonb;
begin
  perform public.dco_skpi_save(ta, jsonb_build_array(jsonb_build_object('j','sales','tanggal',h,'b','{"MAMU":"5"}'::jsonb,'transaksi','7','tcs','4','catatan','hujan')), 'a');
  -- toko lain di kiriman diabaikan: akun toko selalu masuk ke tokonya sendiri
  r := public.dco_skpi_save(ta, jsonb_build_array(jsonb_build_object('j','impor','toko','MAMU GOWA','tanggal',h,'transaksi','','kat','[["HOODIE MAMU",2,400000],["hoodie  mamu",-1,-100000.5],["Combed 24s",3,150000],["KATEGORI ANEH",1,50000]]'::jsonb)), 'a');
  ld := public.dco_skpi_load(ta,b); select value into x from jsonb_array_elements(ld->'sales') where value->>1 = h::text;
  if x->>0 <> 'TIGALAPANKAOS BONE' or (x->>2)::numeric <> 499999.5 or (x->9->>'MAMU')::numeric <> 299999.5 or (x->9->>'TIGALAPAN')::numeric <> 150000 or (x->9->>'LAIN')::numeric <> 50000 or x->>5 <> '5' or x->>3 <> '7' or x->>10 <> '4' or x->>6 <> 'hujan' or x->>15 <> 'true' then raise exception 'FAIL impor: % %', r, x; end if;
  if jsonb_array_length(ld->'baru') <> 1 or ld->'baru'->0->>0 <> 'KATEGORI ANEH' then raise exception 'FAIL baru: %', ld->'baru'; end if;
  if exists (select 1 from jsonb_array_elements(public.dco_skpi_load(tm,b)->'sales') where value->>0 = 'MAMU GOWA' and value->>15 = 'true') then raise exception 'FAIL: impor bocor ke toko lain'; end if;
  raise notice 'OK   impor: sales = net, qty = terjual - refund, brand ikut kategori; transaksi, traffic, catatan tidak tertimpa; toko lain aman';
  if public.dco_skpi_save(ta, '[{"j":"kat","kategori":"KATEGORI ANEH","brand":"MYNO"}]', 'a')->'hasil'->0->>'ok' <> 'false' or public.dco_skpi_save(tp, '[{"j":"kat","kategori":"KATEGORI ANEH","brand":"MYNO"}]', 'a')->'hasil'->0->>'ok' <> 'false' then raise exception 'FAIL: bukan Master bisa ubah peta'; end if;
  perform public.dco_skpi_save(ta, jsonb_build_array(jsonb_build_object('j','sales','tanggal',h,'bu','0','sales','1','b','{"MAMU":"1"}'::jsonb,'transaksi','8','qty','5')), 'a');
  r := public.dco_skpi_save(tm, '[{"j":"kat","kategori":"Kategori aneh","brand":"MYNO"},{"j":"kat","kategori":"X","brand":"NGAWUR"}]', 'm');
  ld := public.dco_skpi_load(ta,b); select value into x from jsonb_array_elements(ld->'sales') where value->>1 = h::text;
  if (x->>2)::numeric <> 499999.5 or (x->9->>'MYNO')::numeric <> 50000 or x->9 ? 'LAIN' or x->>3 <> '8' or jsonb_array_length(ld->'baru') <> 0 or r->'hasil'->1->>'ok' <> 'false' then raise exception 'FAIL peta: % %', r, x; end if;
  raise notice 'OK   Master memetakan kategori: hari yang sudah diimpor ikut berubah, total tetap; SPV & toko ditolak; isian transaksi tidak mengembalikan brand lama';
  perform public.dco_skpi_save(ta, jsonb_build_array(jsonb_build_object('j','sales','tanggal',h,'bu','1','b','{"MAMU":"-250"}'::jsonb)), 'a');
  perform public.dco_skpi_save(tm, '[{"j":"kat","kategori":"HOODIE MAMU","brand":"DEFECT"},{"j":"kat","kategori":"HOODIE MAMU","brand":"MAMU"}]', 'm');
  select value into x from jsonb_array_elements(public.dco_skpi_load(ta,b)->'sales') where value->>1 = h::text;
  if x->>2 <> '-250.00' or x->>15 <> 'false' then raise exception 'FAIL manual: %', x; end if;
  raise notice 'OK   brand yang dikoreksi manual tidak ditimpa peta; nilai minus (hari refund) diterima';
  r := public.dco_skpi_save(ta, jsonb_build_array(jsonb_build_object('j','impor','tanggal',h+1,'kat','[["A",1,1]]'::jsonb), jsonb_build_object('j','impor','tanggal',(h - interval '3 month')::date,'kat','[["A",1,1]]'::jsonb), jsonb_build_object('j','impor','tanggal',h,'kat','[]'::jsonb), jsonb_build_object('j','impor','tanggal',h,'kat','[["A",1,"1;drop"]]'::jsonb)), 'a');
  if r::text like '%"ok": true%' then raise exception 'FAIL: impor salah diterima %', r; end if;
  raise notice 'OK   impor tanggal depan, bulan terkunci, file kosong, dan angka rusak ditolak';
end $t$;
do $t$ begin perform 1 from dco.sales_kategori; raise exception 'FAIL tabel impor terbuka'; exception when insufficient_privilege then raise notice 'OK   tabel impor tertutup untuk anon'; end $t$;
reset role;
-- Pengaturan toko & brand
set role anon;
do $t$
declare tm text := public.dco_login('master','1234')->'data'->>'token'; tp text := public.dco_login('spv','1234')->'data'->>'token'; ta text := public.dco_login('tk-bone','1234')->'data'->>'token';
  h date := (now() at time zone 'Asia/Makassar')::date; b text := to_char(h,'YYYY-MM'); r jsonb; n int := 0; p jsonb; tk text;
begin
  foreach tk in array array[tp, ta] loop begin perform public.dco_skpi_atur(tk, '{"j":"brand","nama":"BAJUTA"}'); exception when others then n := n + 1; end; end loop;
  foreach p in array array['{"j":"toko_tambah","nama":"MAMU BARU","pin":"12"}', '{"j":"toko_tambah","nama":"<b>x</b>","pin":"1234"}', '{"j":"toko_tambah","nama":"MAMU GOWA","pin":"1234"}', '{"j":"toko_nama","nama":"MAMU GOWA","baru":"MAMU BTP"}', '{"j":"brand","nama":"LAIN"}']::jsonb[] loop
    begin perform public.dco_skpi_atur(tm, p); exception when others then n := n + 1; end; end loop;
  if n <> 7 then raise exception 'FAIL: pengaturan salah diterima %', n; end if;
  raise notice 'OK   pengaturan toko & brand hanya Master; nama dobel, PIN pendek, nama aneh ditolak';
  r := public.dco_skpi_atur(tm, '{"j":"toko_tambah","nama":"mamu  baru","spv":"budi","area":"area 1","pin":"8765"}');
  if public.dco_login(r->>'username','8765')->'data'->>'token' is null then raise exception 'FAIL login toko baru: %', r; end if;
  perform public.dco_skpi_atur(tm, '{"j":"brand","nama":"bajuta"}');
  r := public.dco_skpi_save(tm, jsonb_build_array(jsonb_build_object('j','sales','toko','MAMU BARU','tanggal',h,'b','{"BAJUTA":"900"}'::jsonb), jsonb_build_object('j','target','toko','MAMU BARU','bulan',b,'brand','BAJUTA','nilai','5000'), jsonb_build_object('j','kat','kategori','JAKET BAJUTA','brand','BAJUTA'), jsonb_build_object('j','impor','toko','TIGALAPANKAOS BONE','tanggal',h,'kat','[["JAKET BAJUTA",1,700]]'::jsonb)), 'm');
  if r::text like '%false%' then raise exception 'FAIL brand baru: %', r; end if;
  raise notice 'OK   toko baru langsung punya login; brand baru bisa dipakai di sales, target, dan peta';
end $t$;
reset role;
do $t$
declare tm text := public.dco_login('master','1234')->'data'->>'token'; tb text; ta text; a bigint; z bigint; r jsonb; t record; k bigint;
begin
  ta := public.dco_login('mamu-gowa','1234')->'data'->>'token';
  select count(*) into a from dco.ceklis where toko = 'MAMU GOWA'; a := a + (select coalesce(sum(n),0) from dco.arsip where toko = 'MAMU GOWA');
  insert into dco.rutin(id, toko) values ('RT-UJI', 'MAMU BTP|MAMU GOWA') on conflict do nothing;
  perform public.dco_skpi_atur(tm, '{"j":"toko_nama","nama":"MAMU GOWA","baru":"mamu gowa kota"}');
  select count(*) into z from dco.ceklis where toko = 'MAMU GOWA KOTA'; z := z + (select coalesce(sum(n),0) from dco.arsip where toko = 'MAMU GOWA KOTA');
  if a <> z or a = 0 or (select toko from dco.rutin where id = 'RT-UJI') <> 'MAMU BTP|MAMU GOWA KOTA' or exists (select 1 from dco.arsip x, jsonb_array_elements(x.rows) e where e->>'toko' = 'MAMU GOWA') then raise exception 'FAIL ganti nama: % %', a, z; end if;
  for t in select table_name n from information_schema.columns where table_schema = 'dco' and column_name = 'toko' and table_name <> 'sales_alias' loop
    execute format('select count(*) from dco.%I where toko = $1', t.n) into k using 'MAMU GOWA'; if k > 0 then raise exception 'FAIL nama lama tersisa di %', t.n; end if; end loop;
  r := public.dco_skpi_load(ta); if r->'toko' <> '["MAMU GOWA KOTA"]' or r->'alias'->>'MAMU GOWA' <> 'MAMU GOWA KOTA' then raise exception 'FAIL baca setelah ganti nama: %', r->'toko'; end if;
  perform public.dco_skpi_atur(tm, '{"j":"toko_nama","nama":"MAMU GOWA KOTA","baru":"MAMU GOWA"}');
  raise notice 'OK   ganti nama toko: % baris riwayat & arsip ikut pindah, login lama tetap jalan', z;
end $t$;
