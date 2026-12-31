-- v10.23: checklist di status pengisian hanya menghitung routine yang masih berlaku hari ini. Hanya mengganti satu fungsi baca; data tidak berubah.
-- Aman dijalankan ulang. Jalankan setelah 20261230_020.
begin;
CREATE OR REPLACE FUNCTION dco.isian(p_toko text DEFAULT NULL::text, p_kini timestamp with time zone DEFAULT now())
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
declare
  lokal timestamp := p_kini at time zone 'Asia/Makassar'; v_hari date := lokal::date; v_jam text := to_char(lokal, 'HH24:MI'); td text := to_char(lokal, 'YYYY-MM-DD');
  bln text := to_char(lokal, 'YYYY-MM'); blalu text := to_char(v_hari - interval '1 month', 'YYYY-MM');
  forms jsonb := dco.cfg()->'dsoForms'; w date := date_trunc('week', v_hari)::date; m date := date_trunc('month', v_hari)::date; r jsonb;
  awal date := case when extract(day from v_hari) <= 7 then (m - interval '1 month')::date else m end;
begin
  select coalesce(jsonb_agg(jsonb_build_object(
    'toko', t.nama, 'buka', t.buka, 'belum', t.buka > td,
    -- sales: semua hari kosong yang masih bisa diisi toko: bulan ini, dan bulan lalu sampai tanggal 7 (hari ini belum ditagih)
    'sales', jsonb_build_object(
      'kosong', (select coalesce(jsonb_agg(to_char(g, 'YYYY-MM-DD') order by g), '[]') from generate_series(awal, v_hari - 1, interval '1 day') g
        where g::date >= coalesce(nullif(t.buka, '')::date, least((t._created at time zone 'Asia/Makassar')::date, (select min(s.tanggal) from dco.sales_harian s where s.toko = t.nama and s.sales is not null)))
          and not exists (select 1 from dco.sales_harian s where s.toko = t.nama and s.tanggal = g::date and s.sales is not null)),
      'kemarin', (select s.sales from dco.sales_harian s where s.toko = t.nama and s.tanggal = v_hari - 1),
      'bulan', (select sum(s.sales) from dco.sales_harian s where s.toko = t.nama and s.tanggal >= m and s.tanggal <= v_hari),
      'target', (select g.target from dco.sales_target g where g.toko = t.nama and g.bulan = bln)),
    -- hanya item yang terjadwal hari ini; centang milik routine yang periodenya selesai tidak ikut
    'ceklis', (select jsonb_build_object('total', count(*), 'isi', count(*) filter (where exists (select 1 from dco.ceklis c
          where c.toko = t.nama and c.tanggal = td and c.rutin_id = x.id and c.status = 'Selesai')))
        from dco.rutin x where dco.rutin_berlaku(x, v_hari, t.nama)),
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
    'kpi', case when extract(day from v_hari) <= 7 and left(t.buka, 7) <= blalu then (select jsonb_build_object('bulan', blalu, 'total', count(*), 'kurang', count(*) filter (where n.aktual is null))
        from dco.kpi_def d left join dco.kpi_nilai n on n.kpi_id = d.id and n.toko = t.nama and n.bulan = blalu
        where d.aktif = 'Y' and d.sumber = 'manual' and d.pengisi = 'STORE') end
    ) order by t._seq), '[]') into r
  from dco.toko t where t.aktif <> 'N' and (p_toko is null or t.nama = p_toko);
  return jsonb_build_object('hari', td, 'jam', v_jam, 'toko', r);
end $function$;
commit;
