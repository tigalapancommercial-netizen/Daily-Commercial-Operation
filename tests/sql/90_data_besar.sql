-- Data besar untuk uji kecepatan (v10.3): ±8000 foto (≈1,2 GB), 3000 laporan DSO berfoto, 6000 checklist, 1500 masalah.
create or replace function pg_temp.p(i int) returns text language sql as $$ select '2026-'||lpad((1+i%11)::text,2,'0')||'/'||md5(i::text)||'_'||substr(md5('r'||i),1,10)||'.webp' $$;
insert into storage.objects(bucket_id,name,metadata,created_at)
 select 'dco-foto', pg_temp.p(i), jsonb_build_object('size',130000+(i%50)*1000), now()-interval '3 day' from generate_series(1,8000) i on conflict do nothing;
insert into dco.dso(id,form,tanggal,toko,oleh,jawaban,waktu_submit,validasi)
 select 'DSB-'||i, (array['OPENING','DURING','CLOSING','LAMPU'])[1+i%4], '2025-'||lpad((1+i%11)::text,2,'0')||'-'||lpad((1+(i/4)%28)::text,2,'0'),
   (select nama from dco.toko order by nama offset (i/1232)%12 limit 1),'x',
   jsonb_build_object('FD-001',pg_temp.p(i),'FD-002',pg_temp.p(i+3000),'FD-003','Ya','FD-009','catatan '||repeat('lorem ipsum ',20))::text, '2025-11-01 08:00','Approved'
 from generate_series(1,3000) i on conflict do nothing;
insert into dco.ceklis(id,rutin_id,tanggal,toko,judul,status,foto_id,catatan,update_tgl)
 select 'CKB-'||i,'RT-B'||i,'2025-'||lpad((1+i%11)::text,2,'0')||'-'||lpad((1+i%28)::text,2,'0'),'MAMU GOWA','Item '||i,'Selesai',
   case when i%3=0 then pg_temp.p(i%7000) else '' end,'ok','2025-11-01 08:00' from generate_series(1,6000) i on conflict do nothing;
insert into dco.masalah(id,tanggal,toko,kategori,masalah,prioritas,status,foto_id,dibuat_oleh)
 select 'MSB-'||i,'2025-11-01','MAMU GOWA','Operasional','Masalah '||i||' '||repeat('detail ',30),'Sedang','Selesai',
   case when i%2=0 then pg_temp.p(6000+i) else '' end,'x' from generate_series(1,1500) i on conflict do nothing;
analyze;
