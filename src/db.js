// Lapisan akses Supabase: RPC dco_* + Storage foto. Tidak ada kunci rahasia di sini.
// v10.22: hanya dua bagian Supabase yang dipakai (RPC dan Storage), supaya unduhan pertama lebih kecil.
import { PostgrestClient } from '@supabase/postgrest-js';
import { StorageClient } from '@supabase/storage-js';

export const SUPABASE_URL = String(import.meta.env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
export const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY || '';
export const CONFIGURED = !!(SUPABASE_URL && SUPABASE_KEY);
export const BUCKET = 'dco-foto';

const kirim = (url, init) => {
  const h = new Headers((init || {}).headers);
  if (!h.has('apikey')) h.set('apikey', SUPABASE_KEY);
  if (!h.has('Authorization')) h.set('Authorization', 'Bearer ' + SUPABASE_KEY);
  return fetch(url, Object.assign({}, init, { headers: h }));
};
export const sb = CONFIGURED ? { rest: new PostgrestClient(SUPABASE_URL + '/rest/v1', { schema: 'public', fetch: kirim }), storage: new StorageClient(SUPABASE_URL + '/storage/v1', {}, kirim) } : null;

// Kolom angka (di spreadsheet tersimpan sebagai angka)
const NUMERIC = { progress: 1, urutan: 1, minggu: 1, finalScore: 1, totalPass: 1, totalDinilai: 1 };
const camel = (k) => k.replace(/_([a-z0-9])/g, (m, c) => c.toUpperCase());
const snake = (k) => k.replace(/[A-Z]/g, (c) => '_' + c.toLowerCase());
export function toCamel(row) {
  if (!row || typeof row !== 'object' || Array.isArray(row)) return row;
  const o = {};
  for (const k of Object.keys(row)) {
    const ck = camel(k); let v = row[k];
    if (NUMERIC[ck] && typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v)) v = Number(v);
    o[ck] = v;
  }
  return o;
}
export function toSnake(row) {
  const o = {};
  for (const k of Object.keys(row || {})) {
    let v = row[k];
    if (v === undefined) continue;
    if (v !== null && typeof v === 'object') v = JSON.stringify(v);
    o[snake(k)] = v == null ? '' : v;
  }
  return o;
}

function friendly(err) {
  const msg = String((err && (err.message || err.error_description || err.error)) || err || '');
  if (/AbortError|aborted/i.test(msg)) return 'Koneksi internet terlalu lambat. Coba lagi beberapa saat.';
  if (/Failed to fetch|NetworkError|Load failed|fetch failed/i.test(msg)) return 'Server tidak terhubung. Periksa koneksi internet lalu coba lagi.';
  if ((err && err.code === 'PGRST202') || /Could not find the function/i.test(msg)) {
    const fn = (msg.match(/function\s+public\.(\w+)/i) || [])[1];
    return 'Fungsi database ' + (fn ? '"' + fn + '" ' : '') + 'belum terpasang. Jalankan file SQL di folder supabase/migrations (urutan ada di README, terbaru: 20261229_017_v10_11_import_sales.sql) di Supabase SQL Editor.';
  }
  if ((err && err.code === '57014') || /statement timeout|canceling statement/i.test(msg))
    return 'Proses terlalu lama dan dihentikan server. Jalankan migrasi 009, atau perkecil rentang tanggal lalu coba lagi.';
  if (/Payload Too Large|request entity too large|\b413\b/i.test(msg)) return 'Data terlalu besar untuk sekali kirim. Perkecil rentang tanggal lalu coba lagi.';
  if (/JWT|Invalid API key|No API key/i.test(msg)) return 'Konfigurasi Supabase salah (URL / publishable key). Periksa GitHub Secrets.';
  return msg || 'Server tidak dapat memproses permintaan';
}

// v10.22: permintaan yang hanya membaca dicoba lagi sendiri saat sinyal putus sesaat, server sibuk, atau jawaban tidak kunjung datang.
// Penyimpanan tidak pernah diulang otomatis supaya tidak ada data ganda.
const BACA_RPC = new Set(['dco_ping', 'dco_whoami', 'dco_rows', 'dco_rows_batch', 'dco_isian', 'dco_skpi_load', 'dco_period_list', 'dco_period_summary', 'dco_photo_list', 'dco_foto_lokasi']);
const BATAS_MS = 45000, JEDA = [700, 2000], tidur = (ms) => new Promise((ok) => setTimeout(ok, ms));
async function panggil(fn, args) {
  if (!BACA_RPC.has(fn)) return sb.rest.rpc(fn, args);
  for (let n = 0; ; n++) {
    const c = new AbortController(), T = setTimeout(() => c.abort(), BATAS_MS);
    let res; try { res = await sb.rest.rpc(fn, args).abortSignal(c.signal); } catch (e) { res = { error: e, status: 0 }; } finally { clearTimeout(T); }
    const sementara = res.error && (!res.status || [502, 503, 504, 520, 522, 524].indexOf(res.status) >= 0);
    if (!sementara || n >= (c.signal.aborted ? 1 : JEDA.length) || navigator.onLine === false) return res;
    await tidur(JEDA[n]);
  }
}

// v10.25: dua bagian layar yang meminta data baca yang sama pada saat yang sama memakai satu permintaan. Tidak ada jawaban yang disimpan setelah selesai,
// dan setiap penyimpanan memutus pemakaian bersama supaya data sesudahnya selalu dibaca baru.
const BAGI_RPC = new Set(['dco_rows', 'dco_rows_batch', 'dco_isian', 'dco_period_summary']), jalan = new Map();
export function rpc(fn, args) {
  if (!BACA_RPC.has(fn)) { jalan.clear(); return kirimRpc(fn, args).finally(() => jalan.clear()); }
  if (!BAGI_RPC.has(fn)) return kirimRpc(fn, args);
  const k = fn + JSON.stringify(args || {}); let p = jalan.get(k);
  if (!p) { p = kirimRpc(fn, args); jalan.set(k, p); const lepas = () => { if (jalan.get(k) === p) jalan.delete(k); }; p.then(lepas, lepas); }
  return p;
}
async function kirimRpc(fn, args) {
  if (!CONFIGURED) throw new Error('Aplikasi belum dikonfigurasi: isi VITE_SUPABASE_URL dan VITE_SUPABASE_PUBLISHABLE_KEY.');
  let res;
  try { res = await panggil(fn, args || {}); } catch (e) { throw new Error(friendly(e)); }
  if (res.error) throw new Error(friendly(res.error));
  return res.data;
}

// ---- Jam server (WITA) ----
let offsetMs = 0;
export function setServerNow(ms) { if (ms) offsetMs = Number(ms) - Date.now(); }
export function serverNow() { return Date.now() + offsetMs; }

// ---- Foto ----
let ticketCache = null;
async function getTicket(token, force) {
  if (!force && ticketCache && ticketCache.token === token && ticketCache.expires_ms - serverNow() > 120000) return ticketCache;
  const t = await rpc('dco_upload_ticket', { p_token: token });
  ticketCache = Object.assign({ token }, t);
  return ticketCache;
}
// Lampiran yang diizinkan: foto + PDF + Excel/CSV + Word + PowerPoint + TXT (ekstensi file = jenisnya)
export const ATT_MIME = {
  'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx', 'application/vnd.ms-excel': 'xls', 'text/csv': 'csv',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx', 'application/msword': 'doc',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx', 'text/plain': 'txt',
};
export const EXT_MIME = Object.fromEntries(Object.entries(ATT_MIME).filter(([m]) => m !== 'image/jpg').map(([m, e]) => [e, m]));
function dataUrlToBlob(dataUrl) {
  const m = String(dataUrl || '').match(/^data:([\w.+/-]+?)(?:;[^,]*)?;base64,(.+)$/);
  const ext = m && ATT_MIME[m[1].toLowerCase()];
  if (!ext) throw new Error('Jenis lampiran tidak didukung (foto, PDF, Excel, CSV, Word, PowerPoint, TXT)');
  const bin = atob(m[2]); const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  if (u8.length > 10 * 1024 * 1024) throw new Error('Lampiran terlalu besar (maks 10 MB setelah dikompres)');
  return { blob: new Blob([u8], { type: EXT_MIME[ext] }), ext };
}
function rand(n) {
  const a = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789', u = new Uint8Array(n); crypto.getRandomValues(u);
  return Array.from(u, (x) => a[x % a.length]).join('');
}
export async function uploadPhoto(token, dataUrl) {
  const { blob, ext } = dataUrlToBlob(dataUrl);
  for (let attempt = 0; attempt < 2; attempt++) {
    const t = await getTicket(token, attempt > 0);
    const path = t.bulan + '/' + t.ticket + '_' + rand(10) + '.' + ext;
    const { error } = await sb.storage.from(BUCKET).upload(path, blob, { contentType: blob.type, upsert: false, cacheControl: '31536000' });
    if (!error) return path;
    if (attempt === 1 || !/row-level security|Unauthorized|403|policy/i.test(String(error.message || error))) {
      throw new Error('Gagal mengunggah lampiran: ' + friendly(error));
    }
  }
  throw new Error('Gagal mengunggah foto');
}
// Hapus file di Supabase Storage (izin hapus diberikan server lewat dco.photo_trash, berlaku 15 menit).
// Mengembalikan jumlah file yang benar-benar terhapus; pesan gagal terakhir disimpan di storageError.
export let storageError = '';
export async function removePhotos(paths, bucket) {
  bucket = bucket || BUCKET;
  const list = (paths || []).map(String).filter((p) => (bucket === BUCKET ? /^\d{4}-\d{2}\/[0-9a-f]{32}_/.test(p) : !!p));
  if (!list.length || !sb) return 0;
  let n = 0;
  for (let i = 0; i < list.length; i += 100) {
    try {
      const { data, error } = await sb.storage.from(bucket).remove(list.slice(i, i + 100));
      if (error) storageError = friendly(error); else n += (data || []).length;
    } catch (e) { storageError = friendly(e); }
  }
  return n;
}
export const STORAGE_PATH_RE = /^\d{4}-\d{2}\/[0-9a-f]{32}_[A-Za-z0-9]{4,16}\.(jpg|jpeg|png|webp|pdf|xlsx|xls|csv|docx|doc|pptx|txt)$/;
export const IMAGE_PATH_RE = /^\d{4}-\d{2}\/[0-9a-f]{32}_[A-Za-z0-9]{4,16}\.(jpg|jpeg|png|webp)$/;
// URL lampiran; download = nama file unduhan (untuk Excel/Word dll.)
export function fileUrl(id, download) {
  id = String(id || '');
  if (!STORAGE_PATH_RE.test(id)) return photoUrl(id);
  return SUPABASE_URL + '/storage/v1/object/public/' + BUCKET + '/' + id + (download ? '?download=' + encodeURIComponent(download) : '');
}
export function photoUrl(id, w) {
  id = String(id || '');
  if (STORAGE_PATH_RE.test(id)) return SUPABASE_URL + '/storage/v1/object/public/' + BUCKET + '/' + id;
  return 'https://drive.google.com/thumbnail?id=' + encodeURIComponent(id) + '&sz=w' + (w || 800);
}
