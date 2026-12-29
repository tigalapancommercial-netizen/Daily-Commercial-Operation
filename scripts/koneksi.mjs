// Koneksi ke database Supabase dari GitHub Actions. Dipakai migrasi.mjs dan pengingat.mjs.
// Log GitHub Actions bisa dibaca publik: jangan mencetak data, alamat, atau password.
import pg from 'pg';
export const gagal = (m) => { console.log('::error::' + m); process.exit(1); };
export const aman = (e) => (e.code ? e.code + ' ' : '') + String(e.message || e).split('\n')[0].slice(0, 300);
export async function sambungkan(judul, nama) {
  const mentah = (process.env.SUPABASE_DB_URL || '').trim(), sandi = process.env.SUPABASE_DB_PASSWORD || '';
  if (!mentah) { console.log('::notice::' + judul + ' dilewati: secret SUPABASE_DB_URL belum diisi. Panduan: docs/DEPLOY_OTOMATIS.md'); process.exit(0); }
  const m = mentah.match(/^postgres(?:ql)?:\/\/([^:@/]+)(?::(.*))?@([^@/:?]+)(?::(\d+))?\/([^?]+)/);
  if (!m) gagal('SUPABASE_DB_URL tidak dikenali. Salin dari Supabase > Connect > Session pooler.');
  let pw = sandi;
  if (!pw) { if (!m[2] || /^\[.*\]$/.test(m[2])) gagal('Password database belum diisi. Tambahkan secret SUPABASE_DB_PASSWORD.'); try { pw = decodeURIComponent(m[2]); } catch (e) { pw = m[2]; } }
  const user = decodeURIComponent(m[1]), host = m[3], lokal = /^(localhost|127\.0\.0\.1)$/.test(host);
  // Pastikan database yang dituju milik project yang sama dengan aplikasi
  const refApp = ((process.env.VITE_SUPABASE_URL || '').match(/^https:\/\/([a-z0-9]+)\.supabase\.co/) || [])[1];
  const refDb = (user.match(/^[^.]+\.([a-z0-9]+)$/) || host.match(/^db\.([a-z0-9]+)\.supabase\.co$/) || [])[1];
  if (!lokal && (!refApp || !refDb)) gagal('Project Supabase tidak bisa dicocokkan. Periksa secret VITE_SUPABASE_URL dan SUPABASE_DB_URL.');
  if (!lokal && refApp !== refDb) gagal('SUPABASE_DB_URL milik project Supabase yang berbeda dari aplikasi ini (VITE_SUPABASE_URL). Dibatalkan.');
  if (!lokal && /^db\./.test(host)) console.log('::warning::Alamat ini koneksi langsung (IPv6) dan biasanya tidak bisa dijangkau GitHub Actions. Pakai Session pooler.');
  if ((m[4] || '5432') === '6543') gagal('Ini alamat Transaction pooler (port 6543). Pakai Session pooler (port 5432).');
  const c = new pg.Client({ user, password: pw, host, port: +(m[4] || 5432), database: m[5], ssl: lokal ? false : { rejectUnauthorized: false }, connectionTimeoutMillis: 20000, application_name: nama });
  c.on('error', () => {});
  try { await c.connect(); } catch (e) {
    gagal('Tidak bisa masuk ke database (' + (e.code || 'koneksi') + '). Periksa SUPABASE_DB_URL (Session pooler) dan SUPABASE_DB_PASSWORD.');
  }
  return c;
}
