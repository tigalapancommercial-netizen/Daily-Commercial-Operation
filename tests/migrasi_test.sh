#!/usr/bin/env bash
# Uji scripts/migrasi.mjs di PostgreSQL lokal. Pemakaian: bash tests/migrasi_test.sh
cd "$(dirname "$0")/.."; D=${DB:-dcomig}; T=$(mktemp -d); chmod 755 $T; GAGAL=0
q() { su postgres -c "psql -q -tA -v ON_ERROR_STOP=1 -d $1 -c \"$2\""; }
f() { su postgres -c "PGOPTIONS='-c client_min_messages=warning' psql -q -v ON_ERROR_STOP=1 -d $1 -f $2" >/dev/null; }
jalan() { MIGRASI_DIR=${2:-$T/m} SUPABASE_DB_URL="postgresql://dcomig_uji:[YOUR-PASSWORD]@localhost:5432/$1" SUPABASE_DB_PASSWORD='p@s#s' node scripts/migrasi.mjs 2>&1; }
cek() { if echo "$2" | grep -q -- "$3"; then echo "OK   $1"; else echo "FAIL $1 -> $2"; GAGAL=1; fi; }
su postgres -c "psql -q -c 'drop database if exists $D' -c 'create database $D'"
su postgres -c "psql -q -c \"drop role if exists dcomig_uji\" -c \"create role dcomig_uji superuser login password 'p@s#s'\"" 2>/dev/null
cp -r tests supabase $T/ && chmod -R a+rX $T
f $D $T/tests/sql/00_supabase_stub.sql
O=$(jalan $D supabase/migrations); cek "project tanpa aplikasi ditolak" "$O" "dco.toko tidak ada"
for s in 20261112_006_dco_parity 20261208_008_v10 20261208_009_v10_1_backup 20261208_010_v10_2_storage 20261209_011_v10_4_issue_lampiran 20261215_012_v10_5_laporan_periodik 20261223_013_v10_6_ringan; do f $D $T/supabase/migrations/$s.sql; done
O=$(jalan $D supabase/migrations); cek "migrasi dasar belum lengkap ditolak" "$O" "belum lengkap"
f $D $T/supabase/migrations/20261229_014_v10_7_routine.sql; f $D $T/tests/sql/05_fixture_impor.sql
for x in a b; do su postgres -c "psql -q -c 'drop database if exists ${D}_$x' -c 'create database ${D}_$x template $D'"; done
mkdir $T/m; cp supabase/migrations/*.sql $T/m/
O=$(jalan $D); cek "belum terpasang: 015 sampai 020 dijalankan" "$O" "6 migrasi baru selesai"; cek "file lama tidak disentuh" "$([ "$(echo "$O" | grep -c '20261113_015\|20261111')" = 0 ] && echo bersih)" bersih
O=$(jalan $D); cek "dijalankan ulang: tidak ada yang diulang" "$O" "sudah terbaru"
for s in 015_v10_9_sales_kpi 016_v10_10_sales_store 017_v10_11_import_sales; do f ${D}_a $T/supabase/migrations/20261229_$s.sql; done
O=$(jalan ${D}_a); cek "terpasang lewat SQL Editor: dikenali" "$(echo "$O" | grep -c 'SUDAH ADA')" "^3$"; cek "terpasang lewat SQL Editor: 018 sampai 020 dijalankan" "$O" "3 migrasi baru selesai"
for s in 015_v10_9_sales_kpi 016_v10_10_sales_store; do f ${D}_b $T/supabase/migrations/20261229_$s.sql; done
O=$(jalan ${D}_b); cek "v10.10 terpasang: 017 sampai 020 dijalankan" "$O" "4 migrasi baru selesai"
echo "create table dco.uji_baru(id int);" > $T/m/20270105_018_uji.sql; O=$(jalan $D); cek "file baru dijalankan" "$O" "DIJALANKAN 20270105_018"
printf 'begin;\ncreate table dco.uji_x(id int);\nselect 1/0;\ncommit;\n' > $T/m/20270106_019_rusak.sql; echo "create table dco.uji_y(id int);" > $T/m/20270107_020_y.sql
O=$(jalan $D); cek "file rusak: berhenti" "$O" "019_rusak.sql gagal: 22012"; cek "file rusak: dibatalkan, file sesudahnya tidak jalan" "$(q $D "select to_regclass('dco.uji_x') is null and to_regclass('dco.uji_y') is null")" "^t$"
jalan $D >/dev/null; [ $? = 1 ] && echo "OK   file rusak: status gagal" || { echo "FAIL status"; GAGAL=1; }
echo "drop table dco.uji_baru;" > $T/m/20270106_019_rusak.sql; O=$(jalan $D); cek "perintah hapus tabel ditahan" "$O" "menghapus tabel"
printf -- '-- izinkan-hapus\ndrop table dco.uji_baru;\n' > $T/m/20270106_019_rusak.sql; O=$(jalan $D); cek "hapus tabel dengan izin" "$O" "2 migrasi baru"
echo "-- ubah" >> $T/m/20270105_018_uji.sql; O=$(jalan $D); cek "file lama yang diubah: peringatan" "$O" "berubah setelah dijalankan"
cek "catatan migrasi tertutup untuk publik" "$(su postgres -c "psql -tA -d $D -c 'set role anon' -c 'select * from dco.migrasi_log'" 2>&1)" "permission denied"
O=$(node scripts/migrasi.mjs); cek "tanpa secret: dilewati" "$O" "dilewati"
O=$(VITE_SUPABASE_URL=https://aaaa.supabase.co SUPABASE_DB_PASSWORD=RAHASIA1 SUPABASE_DB_URL='postgresql://postgres.bbbb:[YOUR-PASSWORD]@aws-0-x.pooler.supabase.com:5432/postgres' node scripts/migrasi.mjs); cek "project berbeda ditolak" "$O" "project Supabase yang berbeda"
O=$(VITE_SUPABASE_URL=https://aaaa.supabase.co SUPABASE_DB_URL='postgresql://postgres.aaaa:[YOUR-PASSWORD]@aws-0-x.pooler.supabase.com:5432/postgres' node scripts/migrasi.mjs); cek "password belum diisi" "$O" "Password database belum diisi"
O=$(VITE_SUPABASE_URL=https://aaaa.supabase.co SUPABASE_DB_PASSWORD=RAHASIA1 SUPABASE_DB_URL='postgresql://postgres.aaaa:x@tidak-ada.invalid:5432/postgres' node scripts/migrasi.mjs); cek "gagal masuk" "$O" "Tidak bisa masuk"; echo "$O" | grep -q "RAHASIA1\|invalid" && { echo "FAIL rahasia bocor di log"; GAGAL=1; } || echo "OK   log tidak memuat alamat atau password"
rm -rf $T; for x in "" _a _b; do su postgres -c "psql -q -c 'drop database if exists $D$x'"; done; su postgres -c "psql -q -c 'drop role if exists dcomig_uji'"; exit $GAGAL
