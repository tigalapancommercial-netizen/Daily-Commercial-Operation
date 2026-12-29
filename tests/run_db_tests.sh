#!/usr/bin/env bash
# Uji migrasi SQL di PostgreSQL lokal: dijalankan 2x (idempotent) + impor data 2x.
set -euo pipefail
cd "$(dirname "$0")/.."
DB=${DB:-dcotest_db}
run() { su postgres -c "PGOPTIONS='-c client_min_messages=warning' psql -q -v ON_ERROR_STOP=1 -d $DB -f $1" >/dev/null; }
su postgres -c "psql -q -c 'drop database if exists $DB' -c 'create database $DB'" >/dev/null
run tests/sql/00_supabase_stub.sql
run supabase/migrations/20261112_006_dco_parity.sql && echo "OK   migrasi 006 (pertama)"
run supabase/migrations/20261112_006_dco_parity.sql && echo "OK   migrasi 006 (ulang, idempotent)"
run supabase/migrations/20261208_008_v10.sql && run supabase/migrations/20261208_008_v10.sql && echo "OK   migrasi 008 v10 (2x, idempotent)"
run supabase/migrations/20261208_009_v10_1_backup.sql && run supabase/migrations/20261208_009_v10_1_backup.sql && echo "OK   migrasi 009 v10.1 (2x, idempotent)"
run supabase/migrations/20261208_010_v10_2_storage.sql && run supabase/migrations/20261208_010_v10_2_storage.sql && echo "OK   migrasi 010 v10.2 (2x, idempotent)"
run supabase/migrations/20261209_011_v10_4_issue_lampiran.sql && run supabase/migrations/20261209_011_v10_4_issue_lampiran.sql && echo "OK   migrasi 011 v10.4 (2x, idempotent)"
run supabase/migrations/20261215_012_v10_5_laporan_periodik.sql && run supabase/migrations/20261215_012_v10_5_laporan_periodik.sql && echo "OK   migrasi 012 v10.5 laporan periodik (2x, idempotent)"
run supabase/migrations/20261223_013_v10_6_ringan.sql && run supabase/migrations/20261223_013_v10_6_ringan.sql && echo "OK   migrasi 013 v10.6 ringan (2x, idempotent)"
run supabase/migrations/20261229_014_v10_7_routine.sql && run supabase/migrations/20261229_014_v10_7_routine.sql && echo "OK   migrasi 014 v10.7 routine (2x, idempotent)"
run supabase/migrations/20261229_015_v10_9_sales_kpi.sql && run supabase/migrations/20261229_015_v10_9_sales_kpi.sql && echo "OK   migrasi 015 v10.9 sales & KPI (2x, idempotent)"
run supabase/migrations/20261229_016_v10_10_sales_store.sql && run supabase/migrations/20261229_016_v10_10_sales_store.sql && echo "OK   migrasi 016 v10.10 sales store (2x, idempotent)"
if [ -f supabase/data_import/20261112_007_import_data.sql ]; then
  run supabase/data_import/20261112_007_import_data.sql && run supabase/data_import/20261112_007_import_data.sql && echo "OK   impor data 007 (2x, tanpa duplikat)"
fi
su postgres -c "psql -tA -d $DB -c \"select 'toko='||(select count(*) from dco.toko)||' users='||(select count(*) from dco.users)||' form_def='||(select count(*) from dco.form_def)||' visit_def='||(select count(*) from dco.visit_def)||' masalah='||(select count(*) from dco.masalah)\""
su postgres -c "psql -qtA -d $DB -c \"set role anon; select case when (public.dco_login('master','1234')->>'ok')::boolean then 'OK   login master via role anon' else 'FAIL login' end\""
OUT=$(su postgres -c "psql -tA -d $DB -c \"set role anon; select 1 from dco.users\"" 2>&1 || true)
echo "$OUT" | grep -q "permission denied" && echo "OK   tabel dco tertutup untuk anon" || { echo "FAIL tabel dco terbuka"; exit 1; }
su postgres -c "psql -qtA -d $DB -c \"select case when public.dco_ping()->>'version' = 'v10.2' and (public.dco_ping()->>'photo_index')::boolean and (public.dco_ping()->>'lampiran')::boolean then 'OK   dco_ping v10.2 + indeks foto + lampiran (v10.4)' else 'FAIL versi' end\""
TO=$(su postgres -c "psql -qtA -d $DB -c \"select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and 'statement_timeout=60s' = any(p.proconfig)\"")
[ "$TO" -ge 20 ] && echo "OK   statement_timeout 60s pada $TO fungsi berat" || { echo "FAIL statement_timeout ($TO)"; exit 1; }
# Regresi v10.3: data besar (8000 foto, 3000 DSO, 6000 checklist) — fungsi storage harus selesai < 3 detik sebagai anon
su postgres -c "psql -q -v ON_ERROR_STOP=1 -d $DB -f tests/sql/90_data_besar.sql" >/dev/null 2>&1 || true
cat > /tmp/dco_perf.sql <<'SQL'
select (public.dco_login('master','1234')->'data'->>'token') as tok \gset
set role anon; set statement_timeout = '3s';
select 'OK   storage_usage < 3 dtk (' || (public.dco_storage_usage(:'tok')->'foto'->>'files') || ' foto)';
select 'OK   storage_orphans < 3 dtk (' || (public.dco_storage_orphans(:'tok')->>'remaining') || ' sisa)';
reset role;
select case when count(*) = 0 then 'OK   indeks foto (photo_ref) sama dengan data' else 'FAIL indeks foto beda ' || count(*) end from (
  select p, count(*) c from (select distinct x.ctid, m[1] p from dco.dso x, regexp_matches(to_jsonb(x)::text, '(\d{4}-\d{2}/[0-9a-f]{32}_[A-Za-z0-9]{4,16}\.(?:jpg|jpeg|png|webp))','g') m
   union all select distinct x.ctid, m[1] from dco.ceklis x, regexp_matches(to_jsonb(x)::text, '(\d{4}-\d{2}/[0-9a-f]{32}_[A-Za-z0-9]{4,16}\.(?:jpg|jpeg|png|webp))','g') m
   union all select distinct x.ctid, m[1] from dco.masalah x, regexp_matches(to_jsonb(x)::text, '(\d{4}-\d{2}/[0-9a-f]{32}_[A-Za-z0-9]{4,16}\.(?:jpg|jpeg|png|webp))','g') m
   union all select distinct x.ctid, m[1] from dco.tugas x, regexp_matches(to_jsonb(x)::text, '(\d{4}-\d{2}/[0-9a-f]{32}_[A-Za-z0-9]{4,16}\.(?:jpg|jpeg|png|webp))','g') m) z group by p) a
  full join dco.photo_ref r on r.name = a.p where a.c is distinct from r.cnt;
SQL
chmod 644 /tmp/dco_perf.sql
su postgres -c "psql -qtA -v ON_ERROR_STOP=1 -d $DB -f /tmp/dco_perf.sql" | grep -E "OK|FAIL" || { echo "FAIL fungsi storage melewati 3 detik"; exit 1; }
# v10.5: Laporan Periodik (Weekly/Monthly Sales + Reason Pencapaian, Weekly Genset, Monthly APAR)
su postgres -c "PGOPTIONS='-c client_min_messages=notice' psql -q -v ON_ERROR_STOP=1 -d $DB -f tests/sql/95_periodik.sql" 2>&1 | sed -n 's/^.*NOTICE:  //p'
# v10.6: arsip ringkas & pembersihan otomatis
su postgres -c "psql -q -v ON_ERROR_STOP=1 -d $DB -f tests/sql/96_ringan.sql" 2>&1 | sed -n 's/^.*NOTICE:  //p; /ERROR/p'
# v10.9: Sales & KPI
su postgres -c "PGOPTIONS='-c client_min_messages=notice' psql -q -v ON_ERROR_STOP=1 -d $DB -f tests/sql/97_sales_kpi.sql" 2>&1 | sed -n 's/^.*NOTICE:  //p; /ERROR/p'
# v10.10: Sales Store
su postgres -c "PGOPTIONS='-c client_min_messages=notice' psql -q -v ON_ERROR_STOP=1 -d $DB -f tests/sql/98_sales_store.sql" 2>&1 | sed -n 's/^.*NOTICE:  //p; /ERROR/p'
# v10.11: Import sales & peta brand (setelah uji 97/98, karena 017 mengganti fungsi simpan)
run supabase/migrations/20261229_017_v10_11_import_sales.sql && run supabase/migrations/20261229_017_v10_11_import_sales.sql && echo "OK   migrasi 017 v10.11 import sales (2x, idempotent)"
su postgres -c "PGOPTIONS='-c client_min_messages=notice' psql -q -v ON_ERROR_STOP=1 -d $DB -f tests/sql/99_import_sales.sql" 2>&1 | sed -n 's/^.*NOTICE:  //p; /ERROR/p'
