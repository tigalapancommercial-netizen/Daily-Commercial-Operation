-- Uji v10.9 Sales & KPI (dijalankan tests/run_db_tests.sh, semua panggilan sebagai role anon)
set role anon;
do $t$
declare
  tm text := public.dco_login('master','1234')->'data'->>'token'; tp text := public.dco_login('spv','1234')->'data'->>'token';
  ta text := public.dco_login('tk-btp','1234')->'data'->>'token'; tb text := public.dco_login('mamu-gowa','1234')->'data'->>'token';
  h date := (now() at time zone 'Asia/Makassar')::date; b text := to_char(h,'YYYY-MM'); r jsonb; l jsonb; t0 timestamptz;
begin
  r := public.dco_skpi_save(ta, jsonb_build_array(jsonb_build_object('j','sales','toko','MAMU GOWA','tanggal',h,'sales','5000000','transaksi','20','traffic','100','qty','30')), 'hp-a');
  if not (r->'hasil'->0->>'ok')::boolean then raise exception 'FAIL simpan: %', r; end if;
  l := public.dco_skpi_load(tb, b);
  if jsonb_array_length(l->'sales') <> 0 or l->'toko' <> '["MAMU GOWA"]' then raise exception 'FAIL: toko lain melihat / terisi: %', l; end if;
  l := public.dco_skpi_load(ta, b);
  if l->'sales'->0->>0 <> 'TIGALAPANKAOS BTP' or jsonb_array_length(l->'sales') <> 1 then raise exception 'FAIL: toko tidak dikunci: %', l->'sales'; end if;
  raise notice 'OK   sales: store hanya mengisi & membaca tokonya walau mengirim nama toko lain';

  r := public.dco_skpi_save(ta, jsonb_build_array(jsonb_build_object('j','target','bulan',b,'nilai','1'), jsonb_build_object('j','kpitarget','kpi','CSL','bulan',b,'nilai','5'),
    jsonb_build_object('j','kpi','kpi','EMP','bulan',b,'nilai','4'), jsonb_build_object('j','kpi','kpi','AOV','bulan',b,'nilai','4'), jsonb_build_object('j','kpi','kpi','CSL','bulan',b,'nilai','4.8')), 'hp-a');
  if (select string_agg(x->>'ok', ',' order by i) from jsonb_array_elements(r->'hasil') with ordinality q(x,i)) <> 'false,false,false,false,true' then raise exception 'FAIL hak store: %', r; end if;
  raise notice 'OK   store tidak bisa mengisi target, KPI pusat, atau KPI otomatis; isian benar tetap tersimpan';
  begin perform public.dco_skpi_def(tp, '{"nama":"x"}'); raise exception 'FAIL: SPV mengubah daftar KPI'; exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;
  if (public.dco_skpi_save(tp, jsonb_build_array(jsonb_build_object('j','target','toko','MAMU GOWA','bulan',b,'nilai','1')))->'hasil'->0->>'ok')::boolean then raise exception 'FAIL: SPV mengisi target'; end if;
  raise notice 'OK   target & daftar KPI hanya Master';

  r := public.dco_skpi_save(ta, jsonb_build_array(jsonb_build_object('j','sales','tanggal',h+1,'sales','1'), jsonb_build_object('j','sales','tanggal',h-70,'sales','1'),
    jsonb_build_object('j','sales','tanggal',h,'sales','-5'), jsonb_build_object('j','sales','tanggal','2026-02-31','sales','5'), jsonb_build_object('j','sales','tanggal',h,'sales','abc')), 'hp-a');
  if r::text like '%"ok": true%' then raise exception 'FAIL: isian salah diterima %', r; end if;
  if not (public.dco_skpi_save(tp, jsonb_build_array(jsonb_build_object('j','sales','toko','TIGALAPANKAOS BTP','tanggal',h-70,'sales','1')))->'hasil'->0->>'ok')::boolean then raise exception 'FAIL: SPV koreksi'; end if;
  raise notice 'OK   tanggal depan, bulan terkunci, angka negatif / huruf ditolak; SPV bisa koreksi';

  r := public.dco_skpi_save(ta, jsonb_build_array(jsonb_build_object('j','sales','tanggal',h,'sales','999','umur',600000)), 'hp-b');
  if not coalesce((r->'hasil'->0->>'basi')::boolean, false) or public.dco_skpi_load(ta,b)->'sales'->0->>2 <> '5000000.00' then raise exception 'FAIL: isian lama menimpa yang baru %', r; end if;
  raise notice 'OK   isian lama dari HP lain tidak menimpa isian yang lebih baru';

  perform public.dco_skpi_save(ta, jsonb_build_array(jsonb_build_object('j','sales','tanggal',h)), 'hp-a');
  if jsonb_array_length(public.dco_skpi_load(ta,b)->'sales') <> 0 then raise exception 'FAIL: pengosongan'; end if;
  begin perform public.dco_skpi_load('token-palsu', b); raise exception 'FAIL: tanpa login'; exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;
  raise notice 'OK   isian bisa dikosongkan; tanpa login ditolak';

  -- 12 toko x 3 tahun data, lalu ukur
  for i in 0..35 loop perform public.dco_skpi_save(tm, (select jsonb_agg(jsonb_build_object('j','sales','toko',x.toko,'tanggal',(h - i*30 - g),'sales','7000000','transaksi','30','traffic','200','qty','50'))
    from jsonb_array_elements_text(public.dco_skpi_load(tm,b)->'toko') x(toko), generate_series(0,29) g)); end loop;
  t0 := clock_timestamp(); for i in 1..20 loop l := public.dco_skpi_load(tm, b); end loop;
  if clock_timestamp() - t0 > interval '4 seconds' then raise exception 'FAIL: baca lambat'; end if;
  raise notice 'OK   baca 12 toko sebulan: % ms (database berisi 3 tahun data)', round(extract(epoch from clock_timestamp() - t0) * 50, 1);
  t0 := clock_timestamp(); for i in 1..50 loop perform public.dco_skpi_save(ta, jsonb_build_array(jsonb_build_object('j','sales','tanggal',h,'sales',(5000000+i)::text)), 'hp-a'); end loop;
  raise notice 'OK   simpan 1 isian: % ms', round(extract(epoch from clock_timestamp() - t0) * 20, 1);
end $t$;
reset role;
