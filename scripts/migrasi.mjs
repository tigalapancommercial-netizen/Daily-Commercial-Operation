// Menjalankan file SQL baru di supabase/migrations ke Supabase secara otomatis (dipanggil .github/workflows/deploy.yml).
//  * Hanya file mulai 20261229_015. File yang lebih lama TIDAK PERNAH dijalankan dari sini (sebagian milik aplikasi versi lama).
//  * Setiap file dijalankan satu kali, urut nama, lalu dicatat di dco.migrasi_log. File yang sudah pernah dijalankan lewat SQL Editor dikenali dan hanya dicatat.
//  * Berhenti pada error pertama. Aplikasi tidak ikut diterbitkan bila migrasi gagal, jadi versi yang sedang dipakai tetap jalan.
//  * Log GitHub Actions bisa dibaca publik: jangan mencetak detail baris data, alamat, atau password.
// Secret: SUPABASE_DB_URL (Connect > Session pooler, boleh apa adanya dengan [YOUR-PASSWORD]) dan SUPABASE_DB_PASSWORD.
import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';

const DIR = process.env.MIGRASI_DIR || 'supabase/migrations', MULAI = '20261229_015';
// Tanda bahwa migrasi lama sudah terpasang manual
const TANDA = {
  '20261229_015': "to_regclass('dco.sales_target') is not null",
  '20261229_016': "to_regclass('dco.sales_toko') is not null",
  '20261229_017': "to_regprocedure('public.dco_skpi_atur(text,jsonb)') is not null",
};
const gagal = (m) => { console.log('::error::' + m); process.exit(1); };

const mentah = (process.env.SUPABASE_DB_URL || '').trim(), sandi = process.env.SUPABASE_DB_PASSWORD || '';
if (!mentah) { console.log('::notice::Migrasi otomatis dilewati: secret SUPABASE_DB_URL belum diisi. Panduan: docs/DEPLOY_OTOMATIS.md'); process.exit(0); }
const m = mentah.match(/^postgres(?:ql)?:\/\/([^:@/]+)(?::(.*))?@([^@/:?]+)(?::(\d+))?\/([^?]+)/);
if (!m) gagal('SUPABASE_DB_URL tidak dikenali. Salin dari Supabase > Connect > Session pooler.');
let pw = sandi;
if (!pw) { if (!m[2] || /^\[.*\]$/.test(m[2])) gagal('Password database belum diisi. Tambahkan secret SUPABASE_DB_PASSWORD.'); try { pw = decodeURIComponent(m[2]); } catch (e) { pw = m[2]; } }
const user = decodeURIComponent(m[1]), host = m[3], lokal = /^(localhost|127\.0\.0\.1)$/.test(host);
// Pastikan database yang dituju milik project yang sama dengan aplikasi
const refApp = ((process.env.VITE_SUPABASE_URL || '').match(/^https:\/\/([a-z0-9]+)\.supabase\.co/) || [])[1];
const refDb = (user.match(/^[^.]+\.([a-z0-9]+)$/) || host.match(/^db\.([a-z0-9]+)\.supabase\.co$/) || [])[1];
if (!lokal && (!refApp || !refDb)) gagal('Project Supabase tidak bisa dicocokkan. Periksa secret VITE_SUPABASE_URL dan SUPABASE_DB_URL.');
if (!lokal && refApp !== refDb) gagal('SUPABASE_DB_URL milik project Supabase yang berbeda dari aplikasi ini (VITE_SUPABASE_URL). Migrasi dibatalkan.');
if (!lokal && /^db\./.test(host)) console.log('::warning::Alamat ini koneksi langsung (IPv6) dan biasanya tidak bisa dijangkau GitHub Actions. Pakai Session pooler.');
if ((m[4] || '5432') === '6543') gagal('Ini alamat Transaction pooler (port 6543). Pakai Session pooler (port 5432).');

const files = fs.readdirSync(DIR).filter((f) => /^\d{8}_\d{3}_.+\.sql$/.test(f) && f.slice(0, 12) >= MULAI).sort();
const c = new pg.Client({ user, password: pw, host, port: +(m[4] || 5432), database: m[5], ssl: lokal ? false : { rejectUnauthorized: false }, connectionTimeoutMillis: 20000, application_name: 'dco-migrasi' });
const aman = (e) => (e.code ? e.code + ' ' : '') + String(e.message || e).split('\n')[0].slice(0, 300);
c.on('error', () => {});
try { await c.connect(); } catch (e) {
  gagal('Tidak bisa masuk ke database (' + (e.code || 'koneksi') + '). Periksa SUPABASE_DB_URL (Session pooler) dan SUPABASE_DB_PASSWORD.');
}
try {
  const satu = async (q, v) => (await c.query(q, v)).rows[0];
  if (!(await satu("select to_regclass('dco.toko') is not null as ada")).ada) throw new Error('Project ini belum berisi aplikasi Daily Operation (tabel dco.toko tidak ada). Migrasi dibatalkan.');
  if (!(await satu("select exists (select 1 from information_schema.columns where table_schema = 'dco' and table_name = 'rutin' and column_name = 'akhir') as ada")).ada) throw new Error('Migrasi 006 sampai 014 belum lengkap di database. Jalankan dulu sesuai README, lalu ulangi.');
  await c.query("select pg_advisory_lock(hashtext('dco-migrasi'))");
  await c.query(`create table if not exists dco.migrasi_log (nama text primary key, sidik text not null default '', cara text not null default '', waktu timestamptz not null default now());
    alter table dco.migrasi_log enable row level security; revoke all on dco.migrasi_log from public, anon, authenticated;`);
  const { createHash } = await import('node:crypto');
  const sudah = new Map((await c.query('select nama, sidik from dco.migrasi_log')).rows.map((r) => [r.nama, r.sidik]));
  // 017 terpasang berarti 015 dan 016 juga: menjalankan ulang 015/016 akan mengembalikan fungsi versi lama
  let manual = -1;
  for (let i = 0; i < files.length; i++) { const t = TANDA[files[i].slice(0, 12)]; if (t && !sudah.has(files[i]) && (await satu('select ' + t + ' as ada')).ada) manual = i; }
  let n = 0;
  for (let i = 0; i < files.length; i++) {
    const f = files[i], sql = fs.readFileSync(path.join(DIR, f), 'utf8').replace(/^\uFEFF/, ''), sidik = createHash('sha256').update(sql.replace(/\r\n/g, '\n')).digest('hex').slice(0, 16);
    if (sudah.has(f)) { if (sudah.get(f) !== sidik) console.log('::warning::' + f + ' berubah setelah dijalankan. Perubahannya TIDAK dijalankan; buat file migrasi baru.'); continue; }
    if (i <= manual) { await c.query('insert into dco.migrasi_log(nama, sidik, cara) values ($1, $2, $3)', [f, sidik, 'manual']); console.log('SUDAH ADA  ' + f); continue; }
    if (/\b(drop\s+(table|schema|column)|truncate)\b/i.test(sql.replace(/--.*$/gm, '')) && !/--\s*izinkan-hapus/i.test(sql)) throw new Error(f + ' berisi perintah yang menghapus tabel atau kolom. Bila memang disengaja, tambahkan baris "-- izinkan-hapus" di file itu.');
    try { await c.query(sql); } catch (e) { await c.query('rollback').catch(() => {}); throw new Error(f + ' gagal: ' + aman(e)); }
    await c.query('insert into dco.migrasi_log(nama, sidik, cara) values ($1, $2, $3)', [f, sidik, 'otomatis']); n++; console.log('DIJALANKAN ' + f);
  }
  if (n) await c.query("notify pgrst, 'reload schema'");
  console.log(n ? n + ' migrasi baru selesai.' : 'Database sudah terbaru.');
  await c.end();
} catch (e) { await c.end().catch(() => {}); gagal(aman(e)); }
