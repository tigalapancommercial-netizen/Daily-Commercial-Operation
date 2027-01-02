// Pemeriksaan statis: sintaks modul, index.html = referensi + patch, semua RPC yang dipakai frontend ada di migrasi SQL.
import fs from 'node:fs';
import { execSync } from 'node:child_process';
let fail = 0;
const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fail++; };
for (const f of ['src/main.js', 'src/pembaruan.js', 'src/versi.js', 'src/riwayat.js', 'src/pasang.js', 'src/notif.js', 'src/isian.js', 'public/opr-notif.js', 'scripts/koneksi.mjs', 'scripts/pengingat.mjs', 'scripts/migrasi.mjs', 'src/db.js', 'src/xlsx.js', 'src/server/index.js', 'src/server/core.js', 'src/server/report.js', 'src/server/admin.js', 'src/server/util.js', 'src/server/ctx.js', 'src/server/period.js', 'src/server/sales.js', 'src/notif.js']) {
  try { execSync('node --check ' + f, { stdio: 'pipe' }); ok(true, 'sintaks ' + f); } catch (e) { ok(false, 'sintaks ' + f + ': ' + e.stderr); }
}
try {
  const tmp = (process.env.RUNNER_TEMP || '/tmp') + '/dco_index_check.html';
  execSync('python3 scripts/build_index.py ' + tmp, { stdio: 'pipe' });
  const same = fs.readFileSync('index.html', 'utf8') === fs.readFileSync(tmp, 'utf8');
  console.log((same ? 'OK   ' : 'INFO ') + 'index.html ' + (same ? 'identik dengan' : 'berbeda dari (sudah diedit manual)') + ' legacy/Index.reference.html + patch');
} catch (e) { console.log('INFO python3 tidak tersedia, pemeriksaan index.html dilewati'); }
const sql = fs.readdirSync('supabase/migrations').filter((f) => f.endsWith('.sql')).map((f) => fs.readFileSync('supabase/migrations/' + f, 'utf8')).join('\n');
const src = ['src/db.js', 'src/server/index.js', 'src/server/ctx.js', 'src/server/core.js', 'src/server/admin.js', 'src/server/period.js', 'src/server/sales.js'].map((f) => fs.readFileSync(f, 'utf8')).join('\n');
const used = new Set([...src.matchAll(/'(dco_[a-z_]+)'/g)].map((m) => m[1]));
for (const fn of used) ok(new RegExp('function public\\.' + fn + '\\(').test(sql), 'RPC ' + fn + ' ada di migrasi SQL');
const html = fs.readFileSync('index.html', 'utf8');
const actions = [...html.matchAll(/call\('([a-zA-Z]+)'/g)].map((m) => m[1]);
for (const f of ['ui/v10_core.js', 'ui/v10_pages.js', 'ui/v10_backup.js', 'ui/v10_week.js', 'ui/v10_lampiran.js', 'ui/v10_issue.js', 'ui/v10_periodik.js', 'ui/v10_6.js', 'ui/v10_6_laporan.js', 'ui/v10_7.js', 'ui/v10_8.js', 'ui/v10_9.js', 'ui/v10_11.js', 'ui/v10_15.js', 'ui/v10_16.js', 'ui/v10_17.js', 'ui/v10_18.js', 'ui/v10_20.js', 'ui/v10_24.js']) ok(!/\bconsole\.log\(/.test(fs.readFileSync(f, 'utf8')), 'tanpa console.log di ' + f);
const disp = fs.readFileSync('src/server/index.js', 'utf8');
for (const a of new Set(actions)) ok(a === 'login' || new RegExp('\\b' + a + ':').test(disp), 'aksi UI "' + a + '" ditangani server');
ok(!/service_role|SERVICE_ROLE|sb_secret_/.test(src + html), 'tidak ada kunci rahasia di frontend');
ok(!/@import\s+url/i.test(html), 'tanpa @import CSS di index.html (font dimuat lewat <link>)');
const sw = fs.existsSync('public/dco-sw.js') ? fs.readFileSync('public/dco-sw.js', 'utf8') : '';
ok(sw && /unregister\(\)/.test(sw) && !/addEventListener\(['"]fetch/.test(sw), 'public/dco-sw.js = penonaktif service worker lama (tanpa cache halaman)');
ok(!/serviceWorker\.register\(/.test(html), 'aplikasi tidak memasang service worker baru');
const sn = fs.readFileSync('public/opr-notif.js', 'utf8');
ok(!/addEventListener\(['"]fetch/.test(sn) && !/caches\b/.test(sn), 'public/opr-notif.js hanya untuk notifikasi (tanpa cache halaman)');
// File SQL berisi target/sales perusahaan tidak boleh masuk repo
const rahasia = (function cari(d) { return fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (/^(node_modules|\.git|dist)$/.test(e.name) ? [] : e.isDirectory() ? cari(d + '/' + e.name) : /jangan_ke_github|JANGAN_KE_GITHUB/i.test(e.name) ? [d + '/' + e.name] : [])); })('.');
ok(!rahasia.length, 'tidak ada file data perusahaan di repo' + (rahasia.length ? ': ' + rahasia.join(', ') + '. Hapus file ini dari repo sekarang' : ''));
const versi = JSON.parse(fs.readFileSync('package.json', 'utf8')).version, { RIWAYAT } = await import('../src/riwayat.js');
ok(RIWAYAT[0].v === versi, 'riwayat versi teratas (' + RIWAYAT[0].v + ') = package.json (' + versi + ')' + (RIWAYAT[0].v === versi ? '' : '. Tambahkan catatan versi baru di src/riwayat.js'));
const wf = fs.readFileSync('.github/workflows/deploy.yml', 'utf8');
// Hanya PERINGATAN (tidak menggagalkan build): file workflow lama tetap bisa membangun aplikasi.
const warn = (c, m) => console.log((c ? 'OK   ' : 'WARN ') + m);
warn(/needs:\s*(build|\[build)/.test(wf) && /deploy-pages@v4/.test(wf),
  'workflow .github/workflows/deploy.yml versi v10.1+ (job build & deploy terpisah). Bila WARN: buka file itu di GitHub > ikon pensil > ganti isinya dengan deploy.yml dari paket ZIP > Commit');
// File migrasi dari aplikasi versi lama (bukan bagian v9/v10) — jangan dijalankan
const known = ['20261112_006_dco_parity.sql', '20261208_008_v10.sql', '20261208_009_v10_1_backup.sql', '20261208_010_v10_2_storage.sql', '20261209_011_v10_4_issue_lampiran.sql', '20261215_012_v10_5_laporan_periodik.sql', '20261223_013_v10_6_ringan.sql', '20261229_014_v10_7_routine.sql', '20261229_015_v10_9_sales_kpi.sql', '20261229_016_v10_10_sales_store.sql', '20261229_017_v10_11_import_sales.sql'];
const stray = fs.readdirSync('supabase/migrations').filter((f) => f.endsWith('.sql') && f < '20261229_015' && known.indexOf(f) < 0);
warn(!stray.length, 'supabase/migrations hanya berisi file v9/v10.6' + (stray.length ? ' — file versi lama (JANGAN dijalankan, sebaiknya dihapus dari repo): ' + stray.join(', ') : ''));
console.log(fail ? '\n' + fail + ' pemeriksaan GAGAL' : '\nSemua pemeriksaan lulus');
process.exit(fail ? 1 : 0);
