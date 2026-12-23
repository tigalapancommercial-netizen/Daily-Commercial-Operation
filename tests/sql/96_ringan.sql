-- Uji v10.6: arsip ringkas, pembersihan otomatis, data lama tetap terbaca, kembalikan arsip, backup Drive.
do $t$
declare tm text := public.dco_login('master','1234')->'data'->>'token'; ts text := public.dco_login('tk-btp','1234')->'data'->>'token';
  bl text := to_char((now() at time zone 'Asia/Makassar')::date - 120, 'YYYY-MM'); d1 text := bl || '-05'; d2 text := bl || '-28'; td text := dco.today();
  a jsonb; b jsonb; r jsonb; n int; k text; idm text; f jsonb; ft text := bl || '/' || md5('ringan') || '_abcd1234.webp'; idn text;
begin
  insert into dco.ceklis(id, tanggal, toko, rutin_id, judul, status, foto_id) select 'CK-8' || lpad(i::text, 5, '0'), bl || '-' || lpad((i % 28 + 1)::text, 2, '0'),
     case when i % 2 = 0 then 'TIGALAPANKAOS BTP' else 'MAMU GOWA' end, 'RX-' || i, 'Uji "kutip", koma', 'Selesai', case when i = 2 then ft else '' end from generate_series(1, 60) i;
  insert into dco.dso(id, tanggal, toko, form, jawaban, validasi) values ('DS-800001', d1, 'TIGALAPANKAOS BTP', 'OPENING', '{"FD-1":"x"}', 'Approved'), ('DS-800002', d1, 'TIGALAPANKAOS BTP', 'CLOSING', '{}', '');
  insert into dco.masalah(id, tanggal, toko, masalah, status, validasi, tgl_selesai) values ('MS-80001', d1, 'TIGALAPANKAOS BTP', 'lama selesai', 'Selesai', 'Y', d2),
     ('MS-80002', d1, 'TIGALAPANKAOS BTP', 'lama masih open', 'Open', '', ''), ('MS-80003', d1, 'TIGALAPANKAOS BTP', 'baru selesai', 'Selesai', 'Y', td), ('MS-80004', d1, 'MAMU GOWA', 'NIHIL', 'Selesai', '', d1);
  f := jsonb_build_object('from', d1, 'to', d2);
  select jsonb_agg(e order by e->>'id') into a from jsonb_array_elements(public.dco_rows(ts, 'CEKLIS', f)) e;
  r := dco.auto_run(25, 'uji');
  if not (r->>'jalan')::boolean or (r->>'sisa')::boolean then raise exception 'FAIL auto_run %', r; end if;
  select count(*) into n from dco.ceklis where left(tanggal, 7) <= bl; if n <> 0 then raise exception 'FAIL ceklis lama masih aktif: %', n; end if;
  raise notice 'OK   data lama dipindah otomatis (% baris)', r->>'baris';
  select jsonb_agg(e - 'arsip' order by e->>'id') into b from jsonb_array_elements(public.dco_rows(ts, 'CEKLIS', f)) e;
  if a is distinct from b then raise exception 'FAIL isi arsip berbeda'; end if;
  raise notice 'OK   rentang tanggal lama terbaca sama persis dari arsip';
  if exists (select 1 from jsonb_array_elements(public.dco_rows(ts, 'CEKLIS', f)) e where e->>'toko' <> 'TIGALAPANKAOS BTP') then raise exception 'FAIL store melihat arsip toko lain'; end if;
  raise notice 'OK   store hanya melihat arsip tokonya sendiri';
  select string_agg(id, ',' order by id) into k from dco.masalah where id like 'MS-8000%'; if k <> 'MS-80002,MS-80003' then raise exception 'FAIL masalah aktif: %', k; end if;
  select string_agg(id, ',') into k from dco.dso where id like 'DS-80000%'; if k <> 'DS-800002' then raise exception 'FAIL dso aktif: %', k; end if;
  raise notice 'OK   masalah open / baru selesai & DSO menunggu validasi tetap aktif';
  if jsonb_array_length(public.dco_rows(tm, 'CEKLIS', '{}')) >= jsonb_array_length(public.dco_rows(tm, 'CEKLIS', '{"arsip":true}')) then raise exception 'FAIL tanpa rentang ikut memuat arsip'; end if;
  if (select count(*) from jsonb_object_keys(public.dco_rows(tm, 'CEKLIS', f || '{"cols":["toko"]}')->0)) <> 3 then raise exception 'FAIL cols'; end if;
  raise notice 'OK   tanpa rentang tanggal hanya data aktif; kolom bisa dipilih';
  begin insert into dco.ceklis(id, tanggal, toko, rutin_id) values ('CK-999999', bl || '-03', 'TIGALAPANKAOS BTP', 'RX-2'); raise exception 'FAIL dobel diterima';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;
  raise notice 'OK   input ulang tanggal yang sudah diarsipkan ditolak';
  idn := dco.next_id('CEKLIS', '{}'); if substr(idn, 4)::int <= 800060 then raise exception 'FAIL ID dipakai ulang %', idn; end if;
  raise notice 'OK   nomor ID tidak dipakai ulang (%)', idn;
  if not dco.photo_referenced(ft) then raise exception 'FAIL foto arsip dianggap yatim'; end if;
  if (public.dco_photo_gc(tm)->'photos') ? ft then raise exception 'FAIL foto arsip terhapus'; end if;
  raise notice 'OK   foto milik arsip tidak dianggap yatim';
  begin perform public.dco_arsip_status(ts); raise exception 'FAIL store membuka status'; exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;
  begin perform public.dco_drive_mulai('salah'); raise exception 'FAIL kunci salah diterima'; exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;
  raise notice 'OK   status arsip khusus Master; kunci Drive salah ditolak';
  perform public.dco_arsip_kembalikan(tm, (select id from dco.arsip where jenis = 'CEKLIS' and toko = 'TIGALAPANKAOS BTP' and bulan = bl));
  select count(*) into n from dco.ceklis where toko = 'TIGALAPANKAOS BTP' and left(tanggal, 7) = bl; if n <> 30 then raise exception 'FAIL kembalikan %', n; end if;
  perform dco.auto_run(25, 'uji'); select count(*) into n from dco.ceklis where toko = 'TIGALAPANKAOS BTP' and left(tanggal, 7) = bl; if n <> 30 then raise exception 'FAIL ditahan 3 hari'; end if;
  update dco.arsip set tahan_sampai = now() - interval '1 minute' where tahan_sampai is not null;
  perform dco.auto_run(25, 'uji'); select count(*) into n from dco.ceklis where toko = 'TIGALAPANKAOS BTP' and left(tanggal, 7) = bl; if n <> 0 then raise exception 'FAIL arsip ulang'; end if;
  raise notice 'OK   arsip bisa dikembalikan, ditahan 3 hari, lalu diarsipkan lagi';
  create temp table pr0 as select * from dco.photo_ref; perform dco.photo_ref_rebuild();
  select count(*) into n from pr0 full join dco.photo_ref q using (name) where pr0.cnt is distinct from q.cnt; if n <> 0 then raise exception 'FAIL indeks foto beda %', n; end if;
  raise notice 'OK   indeks foto tetap sama dengan data';
  delete from dco.config where key = 'otomatis'; r := dco.cfg_otomatis();
  if (r->>'dataHari')::int <> 30 or not (r->>'fotoLangsung')::boolean then raise exception 'FAIL bawaan %', r; end if;
  insert into dco.config values ('otomatis', '{"dataHari":10,"fotoLangsung":false}'); r := dco.cfg_otomatis();
  if (r->>'dataHari')::int <> 30 or (r->>'fotoLangsung')::boolean then raise exception 'FAIL batas %', r; end if;
  delete from dco.config where key = 'otomatis';
  raise notice 'OK   bawaan: data aktif 30 hari (batas terendah), foto langsung dilepas';
end $t$;
