// Titik masuk: memasang "server" (port Code.gs) di browser untuk UI referensi Apps Script.
import { CONFIGURED, photoUrl, fileUrl, serverNow } from './db.js';
import { buildXlsx, downloadBytes, readTable } from './xlsx.js';
import { api, logoutToken, ping, A, BACA } from './server/index.js';
import { pantau } from './pembaruan.js';
import './versi.js';
import './pasang.js';
import { keluar } from './notif.js';

const token = () => (window.S && window.S.me && window.S.me.token) || '';
const toastSafe = (m, err) => { try { window.toast(m, err); } catch (e) { alert(m); } };

// Sama seperti google.script.run: argumen diserialisasi (salinan), hasil berupa string JSON
// v10.8: hasil baca terakhir disimpan di memori. Saat menu dibuka lagi (window.__dcoNav aktif) hasil itu langsung ditampilkan,
// sementara data terbaru tetap diambil; bila berbeda, layar diberi tahu lewat window.__dcoBaru. Semua dikosongkan setelah ada perubahan data.
const ingat = new Map(); let babak = 0;
const lupa = () => { babak++; ingat.clear(); };
const TETAP = { uploadFoto: 1, fotoB64: 1, fotoLokasi: 1, version: 1, meta: 1, photoGc: 1, autoRun: 1, exportData: 1, arsipStatus: 1, skpiLoad: 1, skpiSave: 1, isian: 1 };
// Penyimpanan yang mengubah status pengisian (v10.15)
const UBAH_ISIAN = { skpiSave: 1, dsoSubmit: 1, dsoHapus: 1, ceklisSet: 1, add: 1, periodSubmit: 1, periodValidate: 1, dsoValidasi: 1, rutinSave: 1, skpiAtur: 1, skpiDef: 1, tokoBuka: 1, tokoSave: 1 };
window.__dcoLupa = lupa;
window.__dcoApi = (action, p, sesi) => {
  p = JSON.parse(JSON.stringify(p == null ? {} : p));
  if (!BACA.has(action)) {
    if (!TETAP[action]) lupa();
    return pantau(api(action, p, sesi), !TETAP[action]).finally(() => { if (!TETAP[action]) lupa(); if (window.__dcoIsi && UBAH_ISIAN[action]) window.__dcoIsi(); });
  }
  const k = [sesi, action, JSON.stringify(p)].join('|'), ada = ingat.get(k), b = babak, nav = Date.now() < (window.__dcoNav || 0);
  if (ada && nav && window.__dcoPakai && Date.now() - ada.t < 60000) return Promise.resolve(ada.raw);
  const baru = api(action, p, sesi).then((raw) => {
    if (b === babak) {
      ingat.delete(k);
      if (raw.indexOf('{"ok":true') === 0 && raw.length < 1500000) { ingat.set(k, { raw, t: Date.now() }); if (ingat.size > 40) ingat.delete(ingat.keys().next().value); }
    }
    return raw;
  });
  if (!ada || !nav) return baru;
  if (window.__dcoTunggu) window.__dcoTunggu(baru.then((raw) => b === babak && raw !== ada.raw, () => true));
  return Promise.resolve(ada.raw);
};
window.__dcoFotoUrl = (id, w) => photoUrl(id, w);
// v10.4: URL lampiran (PDF/Excel/Word…), export Excel, kompres lampiran non-foto (modul dimuat saat dibutuhkan)
window.__dcoFileUrl = (id, dl) => fileUrl(id, dl);
window.__dcoXlsx = (sheets, name) => downloadBytes(buildXlsx(sheets), name);
window.__dcoTabel = (file) => file.arrayBuffer().then((b) => readTable(new Uint8Array(b)));
window.__dcoShrink = (file) => import('./shrink.js').then((m) => m.shrinkFile(file));
// Tanggal hari ini WITA dari jam server (dipakai pergantian tanggal otomatis)
window.__dcoJam = serverNow;
window.__dcoToday = () => new Date(serverNow() + 8 * 3600000).toISOString().slice(0, 10);
window.__dcoBackup = (id) => {
  toastSafe('Mengunduh backup…');
  A.downloadBackup(token(), id).then((nama) => toastSafe('Backup diunduh: ' + nama, 'ok'), (e) => toastSafe(e.message || String(e), true));
};

// Keluar: cabut sesi di server juga
if (typeof window.logout === 'function') {
  const orig = window.logout;
  window.logout = function () { lupa(); const t = token(); if (t) keluar(t).then(() => logoutToken(t)); const pin = document.getElementById('lPin'); if (pin) { pin.value = ''; pin.type = 'password'; } return orig.apply(this, arguments); };
}

if (!CONFIGURED) {
  const box = document.querySelector('#vLogin .box');
  if (box) box.insertAdjacentHTML('beforeend', '<p style="margin-top:12px;color:#b91c1c;font-size:12px">Konfigurasi Supabase belum diisi (VITE_SUPABASE_URL & VITE_SUPABASE_PUBLISHABLE_KEY). Lihat README.</p>');
} else {
  ping().catch((e) => { const box = document.querySelector('#vLogin .box'); if (box) box.insertAdjacentHTML('beforeend', '<p style="margin-top:12px;color:#b91c1c;font-size:12px">' + String(e.message || e).replace(/</g, '&lt;') + '</p>'); });
}
// Bersihkan service worker & cache peninggalan versi lama (dco-sw.js) agar HP selalu memuat versi terbaru.
// Hanya service worker di folder aplikasi ini (aplikasi lain di domain github.io yang sama tidak disentuh).
if ('serviceWorker' in navigator) {
  const scope = new URL(import.meta.env.BASE_URL || '/', location.origin).href;
  navigator.serviceWorker.getRegistrations().then(async (regs) => {
    const mine = regs.filter((r) => String(r.scope).indexOf(scope) === 0 && ![r.active, r.waiting, r.installing].some((w) => w && /\/opr-notif\.js$/.test(w.scriptURL)));   // opr-notif.js = notifikasi HP (v10.15)
    if (!mine.length) return;
    await Promise.all(mine.map((r) => r.unregister().catch(() => false)));
    try { if (window.caches) { const keys = await caches.keys(); await Promise.all(keys.filter((k) => /dco/i.test(k)).map((k) => caches.delete(k))); } } catch (e) { /* abaikan */ }
    let again = false; try { again = sessionStorage.getItem('dco_sw_reset') === '1'; sessionStorage.setItem('dco_sw_reset', '1'); } catch (e) { again = true; }
    if (navigator.serviceWorker.controller && !again) location.reload();
  }).catch(() => {});
}
window.__dcoFlush && window.__dcoFlush();
