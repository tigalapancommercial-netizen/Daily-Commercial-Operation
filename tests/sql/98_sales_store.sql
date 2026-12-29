-- Uji v10.10 Sales Store: rincian brand, target per brand, SPV/pola hari (semua panggilan sebagai role anon)
set role anon;
do $t$
declare
  tm text := public.dco_login('master','1234')->'data'->>'token'; tp text := public.dco_login('spv','1234')->'data'->>'token'; ta text := public.dco_login('tk-bone','1234')->'data'->>'token';
  h date := (now() at time zone 'Asia/Makassar')::date; b text := to_char(h,'YYYY-MM'); r jsonb; x jsonb;
begin
  r := public.dco_skpi_save(ta, jsonb_build_array(jsonb_build_object('j','sales','tanggal',h,'sales','1','b','{"TIGALAPAN":"700","MAMU":"300"}'::jsonb,'transaksi','2','tcs','5','loss','40','kl','1','kp','0','fokus','promo')), 'a');
  select value into x from jsonb_array_elements(public.dco_skpi_load(ta,b)->'sales') where value->>1 = h::text;
  if x->>2 <> '1000.00' or x->9->>'MAMU' <> '300' or x->>10 <> '5' or x->>14 <> 'promo' then raise exception 'FAIL brand: % %', r, x; end if;
  r := public.dco_skpi_save(ta, jsonb_build_array(jsonb_build_object('j','sales','tanggal',h,'b','{"LAIN":"5"}'::jsonb), jsonb_build_object('j','sales','tanggal',h,'b','{"MAMU":"-5"}'::jsonb)), 'a');
  if r::text like '%"ok": true%' then raise exception 'FAIL: brand salah diterima %', r; end if;
  raise notice 'OK   total sales = jumlah brand (total kiriman aplikasi diabaikan); brand asing & angka negatif ditolak';
  perform public.dco_skpi_save(ta, jsonb_build_array(jsonb_build_object('j','sales','tanggal',h,'sales','1000','transaksi','3','traffic','','qty','','catatan','')), 'a');
  select value into x from jsonb_array_elements(public.dco_skpi_load(ta,b)->'sales') where value->>1 = h::text;
  if x->9->>'MAMU' <> '300' or x->>3 <> '3' or x->>14 <> 'promo' then raise exception 'FAIL aplikasi lama: %', x; end if;
  raise notice 'OK   HP yang masih membuka aplikasi versi lama tidak menghapus rincian brand';

  r := public.dco_skpi_save(tm, jsonb_build_array(jsonb_build_object('j','target','toko','TIGALAPANKAOS BONE','bulan','2031-01','brand','MAMU','nilai','100'), jsonb_build_object('j','target','toko','TIGALAPANKAOS BONE','bulan','2031-01','brand','MYNO','nilai','50'),
    jsonb_build_object('j','target','toko','TIGALAPANKAOS BONE','bulan','2031-01','nilai','999'), jsonb_build_object('j','info','toko','TIGALAPANKAOS BONE','spv','Budi','area','Area 9','inti','N'), jsonb_build_object('j','bobot','toko','TIGALAPANKAOS BONE','hari',7,'nilai','0.5')), 'm');
  if (select string_agg(q->>'ok', ',' order by i) from jsonb_array_elements(r->'hasil') with ordinality z(q,i)) <> 'true,true,false,true,true' then raise exception 'FAIL target brand: %', r; end if;
  r := public.dco_skpi_load(ta,'2031-01');
  if r->'target'->0->>2 <> '150.00' or r->'info'->0->>1 <> 'BUDI' or r->'info'->0->4->>6 <> '0.5' or jsonb_array_length(r->'info') <> 1 then raise exception 'FAIL baca target: %', r; end if;
  raise notice 'OK   target total = jumlah target brand dan tidak bisa diubah langsung; SPV & pola hari tersimpan';
  r := public.dco_skpi_save(tp, jsonb_build_array(jsonb_build_object('j','info','toko','MAMU BTP','spv','X'), jsonb_build_object('j','bobot','toko','MAMU BTP','hari',1,'nilai','2'), jsonb_build_object('j','target','toko','MAMU BTP','bulan',b,'brand','MAMU','nilai','2')), 's');
  if r::text like '%"ok": true%' then raise exception 'FAIL: SPV mengubah pengaturan %', r; end if;
  raise notice 'OK   target brand, SPV toko, dan pola hari hanya bisa diubah Master';
end $t$;
reset role;
