-- Uji v10.5 Laporan Periodik (dijalankan oleh tests/run_db_tests.sh sebagai role anon).
-- Setiap pemeriksaan mencetak OK / melempar error (ON_ERROR_STOP) bila gagal.
set role anon;
do $t$
declare
  tm text := public.dco_login('master','1234')->'data'->>'token';
  ts text := public.dco_login('tk-btp','1234')->'data'->>'token';
  tg text := public.dco_login('mamu-gowa','1234')->'data'->>'token';
  tsp text := public.dco_login('spv','1234')->'data'->>'token';
  today date := (now() at time zone 'Asia/Makassar')::date;
  foto text := to_char(today,'YYYY-MM') || '/' || md5('a') || '_abcd.webp';
  foto2 text := to_char(today,'YYYY-MM') || '/' || md5('b') || '_efgh.webp';
  r jsonb; l jsonb; ok boolean; gp jsonb := '{"has_genset":"Ada Genset"}'::jsonb; ge jsonb := '{}'::jsonb; k text;
  id_sales uuid;
begin
  -- 1. Weekly Sales tanpa reason ditolak
  begin perform public.dco_period_submit(ts,'WEEKLY_SALES','',today,'{"achievement":"95","issues":"NIHIL","followup":"NIHIL"}','{}');
    raise exception 'FAIL: sales tanpa reason diterima';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;
  raise notice 'OK   sales tanpa Reason Pencapaian ditolak';

  -- 2. Store mengirim Weekly Sales: toko dipaksa = toko sendiri walau p_store diisi lain
  r := public.dco_period_submit(ts,'WEEKLY_SALES','MAMU GOWA',today,
     '{"target":"100000000","actual":"95000000","achievement":"95","reason":"Traffic turun karena hujan","issues":"NIHIL","followup":"NIHIL"}',
     jsonb_build_object('sales_report', foto || ',' || foto2));
  if r->>'toko' <> 'TIGALAPANKAOS BTP' then raise exception 'FAIL: toko store tidak dikunci'; end if;
  if r->'evidence'->>'sales_report' <> foto || ',' || foto2 then raise exception 'FAIL: evidence tidak dirapikan: %', r->'evidence'; end if;
  id_sales := (r->>'id')::uuid;
  raise notice 'OK   store kirim Weekly Sales (toko terkunci ke tokonya, 2 foto)';

  -- 3. Kirim ulang periode sama = update, bukan duplikat
  r := public.dco_period_submit(ts,'WEEKLY_SALES','',today,
     '{"achievement":"97","reason":"Promo akhir pekan berjalan","issues":"NIHIL","followup":"NIHIL"}','{}');
  if (r->>'id')::uuid <> id_sales then raise exception 'FAIL: kirim ulang membuat baris baru'; end if;
  raise notice 'OK   kirim ulang memperbarui laporan yang sama';

  -- 4. Store lain tidak melihat laporan toko BTP
  l := public.dco_period_list(tg,'WEEKLY_SALES',null,null,null,100,0);
  if (l->>'total')::int <> 0 then raise exception 'FAIL: store lain melihat laporan BTP'; end if;
  l := public.dco_period_list(tm,null,'SEMUA',null,null,100,0);
  if (l->>'total')::int <> 1 then raise exception 'FAIL: master tidak melihat laporan'; end if;
  raise notice 'OK   isolasi toko (store hanya tokonya, master semua)';

  -- 5. Foto tidak valid ditolak
  begin perform public.dco_period_submit(ts,'MONTHLY_APAR','',today,
     '{"pressure":"1","seal":"1","pin":"1","rust":"1","placement":"1","access":"1","expired_date":"2027-12-01"}','{"attachment":"../../etc/passwd"}');
    raise exception 'FAIL: foto tidak valid diterima';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;
  raise notice 'OK   path foto tidak valid ditolak';

  -- 6. Monthly APAR lengkap
  r := public.dco_period_submit(ts,'MONTHLY_APAR','',today,
     '{"pressure":"1","seal":"1","pin":"0","rust":"1","placement":"1","access":"1","expired_date":"2027-12-01","notes":"Pin diganti"}',
     jsonb_build_object('attachment', jsonb_build_array(foto)));
  if r->'evidence'->>'attachment' <> foto then raise exception 'FAIL: evidence array tidak dinormalisasi'; end if;
  raise notice 'OK   Monthly APAR tersimpan (bukti array JSON dinormalisasi)';

  -- 7. Genset: Ada Genset tanpa foto lengkap ditolak, Tidak ada Genset tanpa foto diterima
  begin perform public.dco_period_submit(ts,'WEEKLY_GENSET','',today,gp,'{}');
    raise exception 'FAIL: genset tanpa foto diterima';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;
  foreach k in array array['physical','oil','fuel','cooling','starter','cables','safety','running'] loop
    gp := gp || jsonb_build_object(k || '_status', 'OK'); ge := ge || jsonb_build_object(k, foto);
  end loop;
  gp := gp || '{"oil_status":"Perlu Perbaikan"}';
  begin perform public.dco_period_submit(ts,'WEEKLY_GENSET','',today,gp,ge);
    raise exception 'FAIL: poin perlu perbaikan tanpa catatan diterima';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;
  gp := gp || '{"oil_note":"Oli rembes, teknisi dijadwalkan"}';
  r := public.dco_period_submit(ts,'WEEKLY_GENSET','',today,gp,ge);
  r := public.dco_period_submit(tg,'WEEKLY_GENSET','',today,'{"has_genset":"Tidak ada Genset"}','{}');
  raise notice 'OK   Weekly Genset: 8 foto + status wajib; toko tanpa genset cukup pilih "Tidak ada Genset"';

  -- 8. Validasi: store tidak boleh, reject wajib catatan, SPV approve, store tidak bisa ubah setelah approve
  begin perform public.dco_period_validate(ts,id_sales,'Approved',''); raise exception 'FAIL: store bisa validasi';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;
  begin perform public.dco_period_validate(tsp,id_sales,'Rejected',''); raise exception 'FAIL: reject tanpa catatan';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;
  r := public.dco_period_validate(tsp,id_sales,'Rejected','Lengkapi angka target');
  if r->>'validation_status' <> 'Rejected' then raise exception 'FAIL reject'; end if;
  r := public.dco_period_validate(tsp,id_sales,'Approved','');
  begin perform public.dco_period_submit(ts,'WEEKLY_SALES','',today,'{"achievement":"99","reason":"ubah setelah approve","issues":"NIHIL","followup":"NIHIL"}','{}');
    raise exception 'FAIL: store mengubah laporan yang sudah approve';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;
  begin perform public.dco_period_validate(tsp,id_sales,'Pending',''); raise exception 'FAIL: SPV membatalkan approve';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;
  r := public.dco_period_validate(tm,id_sales,'Pending','Dibuka untuk revisi');
  if r->>'validation_status' <> 'Pending' or r->>'validated_by' <> '' then raise exception 'FAIL batal validasi'; end if;
  raise notice 'OK   validasi (store ditolak, reject wajib catatan, approve mengunci, master batal validasi)';

  -- 9. Matriks kepatuhan
  l := public.dco_period_summary(tm, today);
  if jsonb_array_length(l->'items') <> 48 then raise exception 'FAIL summary master: % baris', jsonb_array_length(l->'items'); end if;
  l := public.dco_period_summary(ts, today);
  if jsonb_array_length(l->'items') <> 4 then raise exception 'FAIL summary store'; end if;
  if not exists(select 1 from jsonb_array_elements(l->'items') e where e->>'type'='WEEKLY_SALES' and e->>'status'='Menunggu Validasi' and e->>'achievement'='97')
    then raise exception 'FAIL status/achievement summary: %', l; end if;
  raise notice 'OK   matriks kepatuhan (master 12 toko x 4 laporan, store hanya tokonya)';

  -- 10. Periode belum dimulai ditolak
  begin perform public.dco_period_submit(ts,'MONTHLY_SALES','',today+1,'{"achievement":"1","reason":"tes masa depan","issues":"N","followup":"N"}','{}');
    if date_trunc('month', (today+1)::timestamp)::date > today then raise exception 'FAIL: periode masa depan diterima'; end if;
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;
  raise notice 'OK   periode yang belum dimulai ditolak';
end $t$;
reset role;
-- 11. Foto laporan periodik terdaftar di indeks foto (tidak ikut dibersihkan Pembersih Storage)
do $t$ declare f text := to_char((now() at time zone 'Asia/Makassar')::date,'YYYY-MM') || '/' || md5('b') || '_efgh.webp';
begin
  if not exists(select 1 from dco.photo_ref where name = f and cnt > 0) then raise exception 'FAIL: foto laporan periodik tidak ada di photo_ref'; end if;
  if dco.grant_trash(array[f]) <> '{}'::text[] then raise exception 'FAIL: foto laporan periodik bisa dihapus'; end if;
  raise notice 'OK   foto laporan periodik terlindungi dari pembersihan storage';
end $t$;
