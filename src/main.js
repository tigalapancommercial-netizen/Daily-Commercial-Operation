// Titik masuk: memasang "server" (port Code.gs) di browser untuk UI referensi Apps Script.
import { CONFIGURED, photoUrl, fileUrl, serverNow } from './db.js';
import { buildXlsx, downloadBytes } from './xlsx.js';
import { api, logoutToken, ping, A } from './server/index.js';

const token = () => (window.S && window.S.me && window.S.me.token) || '';
const toastSafe = (m, err) => { try { window.toast(m, err); } catch (e) { alert(m); } };

// Sama seperti google.script.run: argumen diserialisasi (salinan), hasil berupa string JSON
window.__dcoApi = (action, p, sesi) => api(action, JSON.parse(JSON.stringify(p == null ? {} : p)), sesi);
window.__dcoFotoUrl = (id, w) => photoUrl(id, w);
// v10.4: URL lampiran (PDF/Excel/Word…), export Excel, kompres lampiran non-foto (modul dimuat saat dibutuhkan)
window.__dcoFileUrl = (id, dl) => fileUrl(id, dl);
window.__dcoXlsx = (sheets, name) => downloadBytes(buildXlsx(sheets), name);
window.__dcoShrink = (file) => import('./shrink.js').then((m) => m.shrinkFile(file));
// Tanggal hari ini WITA dari jam server (dipakai pergantian tanggal otomatis)
window.__dcoToday = () => new Date(serverNow() + 8 * 3600000).toISOString().slice(0, 10);
window.__dcoBackup = (id) => {
  toastSafe('Mengunduh backup…');
  A.downloadBackup(token(), id).then((nama) => toastSafe('Backup diunduh: ' + nama, 'ok'), (e) => toastSafe(e.message || String(e), true));
};

// Keluar: cabut sesi di server juga
if (typeof window.logout === 'function') {
  const orig = window.logout;
  window.logout = function () { const t = token(); if (t) logoutToken(t); const pin = document.getElementById('lPin'); if (pin) { pin.value = ''; pin.type = 'password'; } return orig.apply(this, arguments); };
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
    const mine = regs.filter((r) => String(r.scope).indexOf(scope) === 0);
    if (!mine.length) return;
    await Promise.all(mine.map((r) => r.unregister().catch(() => false)));
    try { if (window.caches) { const keys = await caches.keys(); await Promise.all(keys.filter((k) => /dco/i.test(k)).map((k) => caches.delete(k))); } } catch (e) { /* abaikan */ }
    let again = false; try { again = sessionStorage.getItem('dco_sw_reset') === '1'; sessionStorage.setItem('dco_sw_reset', '1'); } catch (e) { again = true; }
    if (navigator.serviceWorker.controller && !again) location.reload();
  }).catch(() => {});
}
window.__dcoFlush && window.__dcoFlush();
