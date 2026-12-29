// Konteks satu panggilan API: identitas user + cache baca (pengganti readAll_/sheet_ Code.gs)
import { rpc, toCamel, toSnake, setServerNow } from '../db.js';

const meCache = new Map(); // token -> {me, t}
export function forgetToken(token) { meCache.delete(token); }

const jadiMe = (w) => ({ username: w.username, role: w.role, toko: w.toko, nama: w.nama, email: w.email || '', isMaster: w.role === 'MASTER', isMgr: w.role === 'MASTER' || w.role === 'SPV' });
export function ingatMe(d) { meCache.set(d.token, { me: jadiMe(d), t: Date.now() }); }   // jawaban login sudah memuat identitas
export async function auth_(token) {
  if (!token) throw new Error('Sesi habis, silakan login ulang');
  const c = meCache.get(token);
  if (c && Date.now() - c.t < 5 * 60000) return c.me;
  let w;
  try { w = await rpc('dco_whoami', { p_token: token }); } catch (e) { meCache.delete(token); throw e; }
  setServerNow(w.now_ms);
  const me = jadiMe(w);
  meCache.set(token, { me, t: Date.now() });
  return me;
}

// v10.8: pengaturan dan daftar toko jarang berubah; dipakai bersama antar panggilan (diperbarui di belakang setelah 60 detik, maks. 10 menit)
// supaya tiap menu cukup satu kali bolak-balik ke server. Dikosongkan setiap ada penyimpanan data.
const BERSAMA = { CONFIG: 1, TOKO: 1 }, bersama = new Map();
export function lupaBersama() { bersama.clear(); }
const ambilBersama = (k) => { const c = bersama.get(k); return c && Date.now() - c.t < 600000 ? c : null; };

export class Ctx {
  // bagi: 1 = boleh memakai salinan bersama, 0 = selalu baca ulang (hasilnya tetap mengisi salinan bersama)
  constructor(me, token, bagi) { this.me = me; this.token = token; this.bagi = bagi; this.cache = new Map(); }
  simpan(type, key, p) {
    this.cache.set(key, p);
    if (!BERSAMA[type] || key !== type + '|{}') return;
    const k = this.token + key; bersama.set(k, { p, t: Date.now() });
    p.catch(() => { const c = bersama.get(k); if (c && c.p === p) bersama.delete(k); });
  }
  pinjam(type, key) {
    if (this.cache.has(key)) return true;
    const c = this.bagi && BERSAMA[type] && key === type + '|{}' && ambilBersama(this.token + key);
    if (!c) return false;
    this.cache.set(key, c.p);
    if (Date.now() - c.t > 60000 && !c.baru) { c.baru = 1; new Ctx(this.me, this.token, 0).read(type).catch(() => { c.baru = 0; }); }
    return true;
  }
  async read(type, filter) {
    const key = type + '|' + JSON.stringify(filter || {});
    if (!this.pinjam(type, key)) {
      this.simpan(type, key, rpc('dco_rows', { p_token: this.token, p_type: type, p_filter: filter || {} }).then((rows) => (rows || []).map(toCamel)));
    }
    // salinan agar perubahan objek tidak merusak cache
    return (await this.cache.get(key)).map((r) => Object.assign({}, r));
  }
  // Ambil beberapa tabel dalam 1 panggilan (RPC dco_rows_batch, migrasi 008). Gagal -> dibaca satu per satu.
  async prefetch(list) {
    const todo = list.filter(([t, f]) => !this.pinjam(t, t + '|' + JSON.stringify(f || {})));
    if (todo.length < 2 || Ctx.noBatch) return;
    const reqs = todo.map(([t, f], i) => ({ key: 'k' + i, type: t, filter: f || {} }));
    const p = rpc('dco_rows_batch', { p_token: this.token, p_reqs: reqs });
    todo.forEach(([t, f], i) => {
      const q = p.then((res) => (res['k' + i] || []).map(toCamel)); q.catch(() => {});
      this.simpan(t, t + '|' + JSON.stringify(f || {}), q);
    });
    try { await p; } catch (e) {
      if (/belum terpasang|Could not find|dco_rows_batch/i.test(String(e.message))) Ctx.noBatch = true;
      todo.forEach(([t, f]) => this.cache.delete(t + '|' + JSON.stringify(f || {})));
    }
  }
  invalidate(type) { for (const k of Array.from(this.cache.keys())) if (k.indexOf(type + '|') === 0) this.cache.delete(k); lupaBersama(); }
  async save(type, rows, mode) {
    if (!rows.length) return [];
    const out = [];
    for (let i = 0; i < rows.length; i += 500) {
      const part = await rpc('dco_save', { p_token: this.token, p_type: type, p_rows: rows.slice(i, i + 500).map(toSnake), p_mode: mode || 'upsert' });
      (part || []).forEach((r) => out.push(toCamel(r)));
    }
    this.invalidate(type);
    return out;
  }
  async del(type, ids) {
    const r = await rpc('dco_delete', { p_token: this.token, p_type: type, p_ids: ids });
    this.invalidate(type);
    return r;
  }
  call(fn, args) { return rpc(fn, Object.assign({ p_token: this.token }, args || {})); }
}
