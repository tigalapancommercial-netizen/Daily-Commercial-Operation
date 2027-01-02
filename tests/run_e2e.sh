#!/usr/bin/env bash
# Uji lokal penuh: PostgreSQL lokal + stub Supabase + migrasi 006/008/009 + impor 007 + build + Playwright.
# Butuh: PostgreSQL 16 (psql via user postgres), Node 20+, Python3 + playwright + Google Chrome.
set -euo pipefail
cd "$(dirname "$0")/.."
service postgresql start >/dev/null 2>&1 || true
DB=${DB:-dcotest}; PORT=${PORT:-54321}
psql_() { su postgres -c "PGOPTIONS='-c client_min_messages=warning' psql -q -v ON_ERROR_STOP=1 -d $1 -f $2" >/dev/null; }
setup_db() {
  su postgres -c "psql -q -c 'drop database if exists $1' -c 'create database $1'" >/dev/null
  psql_ $1 tests/sql/00_supabase_stub.sql
  psql_ $1 supabase/migrations/20261112_006_dco_parity.sql
  psql_ $1 supabase/migrations/20261208_008_v10.sql
  psql_ $1 supabase/migrations/20261208_009_v10_1_backup.sql
  psql_ $1 supabase/migrations/20261208_010_v10_2_storage.sql
  psql_ $1 supabase/migrations/20261209_011_v10_4_issue_lampiran.sql
  psql_ $1 supabase/migrations/20261215_012_v10_5_laporan_periodik.sql
  psql_ $1 supabase/migrations/20261223_013_v10_6_ringan.sql
  psql_ $1 supabase/migrations/20261229_014_v10_7_routine.sql
  psql_ $1 supabase/migrations/20261229_015_v10_9_sales_kpi.sql
  psql_ $1 supabase/migrations/20261229_016_v10_10_sales_store.sql
  psql_ $1 supabase/migrations/20261229_017_v10_11_import_sales.sql
  psql_ $1 supabase/migrations/20261229_018_v10_15_pengingat.sql
  psql_ $1 supabase/migrations/20261229_019_v10_16_toko_buka.sql
  psql_ $1 supabase/migrations/20261230_020_v10_19_tanggal_kosong.sql
  psql_ $1 supabase/migrations/20261231_021_v10_23_item_rutin.sql
  if [ -f supabase/data_import/20261112_007_import_data.sql ]; then psql_ $1 supabase/data_import/20261112_007_import_data.sql; else psql_ $1 tests/sql/05_fixture_impor.sql; fi
}
setup_db $DB
rm -rf tests/.storage tests/screenshots
VITE_SUPABASE_URL=http://localhost:$PORT VITE_SUPABASE_PUBLISHABLE_KEY=local-test-key npm run build >/dev/null
node tests/mock_supabase.mjs $PORT $DB dist > /tmp/dco_mock.log 2>&1 &
MOCK=$!; trap 'kill $MOCK 2>/dev/null || true' EXIT
sleep 1.5
E2E_URL=http://localhost:$PORT python3 tests/e2e_test.py
kill $MOCK 2>/dev/null || true; sleep 0.5
setup_db ${DB}_period
node tests/mock_supabase.mjs $PORT ${DB}_period dist > /tmp/dco_mock_period.log 2>&1 &
MOCK=$!
sleep 1.5
E2E_URL=http://localhost:$PORT python3 tests/e2e_periodik.py   # v10.5/v10.6 Laporan Periodik
# Sales Store memakai database sendiri: uji periodik di atas sudah mengisi Weekly Sales toko yang sama
kill $MOCK 2>/dev/null || true; sleep 0.5
setup_db ${DB}_sales
node tests/mock_supabase.mjs $PORT ${DB}_sales dist > /tmp/dco_mock_sales.log 2>&1 &
MOCK=$!
sleep 1.5
E2E_URL=http://localhost:$PORT python3 tests/e2e_sales_kpi.py   # v10.10 Sales Store
E2E_URL=http://localhost:$PORT python3 tests/e2e_import.py      # v10.11 import & peta brand
# Uji klik UI Backup & Hapus di database baru (jumlah data dapat diprediksi)
kill $MOCK 2>/dev/null || true; sleep 0.5
setup_db ${DB}_ui
node tests/mock_supabase.mjs $PORT ${DB}_ui dist > /tmp/dco_mock_ui.log 2>&1 &
MOCK=$!
sleep 1.5
echo "I. UI Backup & Hapus (v10.1)"
E2E_URL=http://localhost:$PORT DB=${DB}_ui python3 tests/ui_backup_probe.py
# Uji v10.2: sidebar, hapus = foto ikut terhapus di Storage, pembersih storage, filter Week
kill $MOCK 2>/dev/null || true; sleep 0.5
setup_db ${DB}_v102
node tests/mock_supabase.mjs $PORT ${DB}_v102 dist > /tmp/dco_mock_v102.log 2>&1 &
MOCK=$!
sleep 1.5
echo "J. v10.2 — sidebar, storage, week"
E2E_URL=http://localhost:$PORT DB=${DB}_v102 python3 tests/ui_v102_probe.py
# Uji v10.4: Issue SPV, lampiran PDF/Excel/Word (dikompres), Export/Salin semua menu, kompres ulang foto lama
kill $MOCK 2>/dev/null || true; sleep 0.5
python3 tests/make_fixtures.py >/dev/null
setup_db ${DB}_v104
rm -rf tests/.storage
node tests/mock_supabase.mjs $PORT ${DB}_v104 dist > /tmp/dco_mock_v104.log 2>&1 &
MOCK=$!
sleep 1.5
echo "K. v10.4 — Issue SPV, lampiran, export, kompres ulang"
E2E_URL=http://localhost:$PORT DB=${DB}_v104 python3 tests/ui_v104_probe.py
# Uji v10.15: status pengisian, peringatan, notifikasi HP
kill $MOCK 2>/dev/null || true; sleep 0.5
setup_db ${DB}_v1015
node tests/mock_supabase.mjs $PORT ${DB}_v1015 dist > /tmp/dco_mock_v1015.log 2>&1 &
MOCK=$!
sleep 1.5
echo "L. v10.15 — status pengisian & notifikasi HP"
E2E_URL=http://localhost:$PORT DB=${DB}_v1015 python3 tests/ui_v1015_probe.py
setup_db ${DB}_push
node tests/pengingat_test.mjs ${DB}_push
# Uji v10.18: filter Hari ini, angka penuh, isian dan beberapa tanggal di menu Import
kill $MOCK 2>/dev/null || true; sleep 0.5
setup_db ${DB}_v1018
node tests/mock_supabase.mjs $PORT ${DB}_v1018 dist > /tmp/dco_mock_v1018.log 2>&1 &
MOCK=$!
sleep 1.5
echo "M. v10.18 — Hari ini, angka penuh, import beberapa tanggal"
E2E_URL=http://localhost:$PORT DB=${DB}_v1018 python3 tests/ui_v1018_probe.py
# Uji v10.22: buka lebih ringan, baca data diulang saat sinyal putus, penyimpanan tidak diulang
kill $MOCK 2>/dev/null || true; sleep 0.5
setup_db ${DB}_v1022
node tests/mock_supabase.mjs $PORT ${DB}_v1022 dist > /tmp/dco_mock_v1022.log 2>&1 &
MOCK=$!
sleep 1.5
echo "N. v10.22 — lebih ringan dan tahan sinyal putus"
E2E_URL=http://localhost:$PORT DB=${DB}_v1022 python3 tests/ui_v1022_probe.py
# Uji v10.23: routine yang periodenya selesai tidak ikut dihitung
kill $MOCK 2>/dev/null || true; sleep 0.5
setup_db ${DB}_v1023
node tests/mock_supabase.mjs $PORT ${DB}_v1023 dist > /tmp/dco_mock_v1023.log 2>&1 &
MOCK=$!
sleep 1.5
echo "O. v10.23 — item rutin yang periodenya selesai"
E2E_URL=http://localhost:$PORT DB=${DB}_v1023 python3 tests/ui_v1023_probe.py
# Uji v10.24: salin pemberitahuan ke WhatsApp
kill $MOCK 2>/dev/null || true; sleep 0.5
setup_db ${DB}_v1024
node tests/mock_supabase.mjs $PORT ${DB}_v1024 dist > /tmp/dco_mock_v1024.log 2>&1 &
MOCK=$!
sleep 1.5
echo "P. v10.24 — salin pemberitahuan ke WhatsApp"
E2E_URL=http://localhost:$PORT DB=${DB}_v1024 python3 tests/ui_v1024_probe.py
# Uji v10.25: lebih ringan di HP
kill $MOCK 2>/dev/null || true; sleep 0.5
setup_db ${DB}_v1025
node tests/mock_supabase.mjs $PORT ${DB}_v1025 dist > /tmp/dco_mock_v1025.log 2>&1 &
MOCK=$!
sleep 1.5
echo "Q. v10.25 — lebih ringan di HP"
E2E_URL=http://localhost:$PORT DB=${DB}_v1025 python3 tests/ui_v1025_probe.py
