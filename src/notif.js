// v10.15: notifikasi HP (Web Push). Service worker public/opr-notif.js hanya menampilkan notifikasi, tidak menyimpan halaman.
// Izin diminta hanya saat tombol [data-notif] ditekan. Keluar dari akun = HP ini berhenti menerima notifikasi akun itu.
import { rpc } from './db.js';
import { butir, rentang, teksWa, JENIS, MALAM } from './isian.js';
window.__dcoIsian = { butir, rentang, teksWa, JENIS, MALAM };
const BASE = import.meta.env.BASE_URL || '/', FILE = 'opr-notif.js', K = 'opr_notif';
const ada = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
const terpasang = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const ingat = (v) => { try { if (v === undefined) return localStorage.getItem(K) === '1'; if (v) localStorage.setItem(K, '1'); else localStorage.removeItem(K); } catch (e) { /* abaikan */ } return !!v; };
const token = () => (window.S && window.S.me && window.S.me.token) || '';
const toast = (m, j) => { try { window.toast(m, j); } catch (e) { /* abaikan */ } };
let aktif = ingat(), sibuk = false, untuk = '';

// aktif | mati | blokir | pasang (iPhone: harus dipasang dulu) | tidak (browser tidak mendukung)
export function status() {
  if (!ada) return ios && !terpasang() ? 'pasang' : 'tidak';
  if (Notification.permission === 'denied') return 'blokir';
  return aktif && Notification.permission === 'granted' ? 'aktif' : 'mati';
}
const kabari = () => { document.dispatchEvent(new CustomEvent('opr-notif')); };
const byte = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const sama = (a, b) => { const x = new Uint8Array(a); return x.length === b.length && x.every((v, i) => v === b[i]); };
const reg = async () => (await navigator.serviceWorker.getRegistrations()).find((r) => [r.active, r.waiting, r.installing].some((w) => w && w.scriptURL.endsWith('/' + FILE)));
function siap(r) {   // tunggu service worker aktif
  if (r.active) return r;
  const w = r.installing || r.waiting;
  return new Promise((ok, no) => { const T = setTimeout(() => no(new Error('Notifikasi belum siap. Coba lagi.')), 15000); w.addEventListener('statechange', () => { if (w.state === 'activated') { clearTimeout(T); ok(r); } }); });
}
async function sambung(t) {
  const d = await rpc('dco_isian', { p_token: t }); if (!d.kunci) throw new Error('Notifikasi belum disiapkan di server. Coba lagi nanti.');
  const kunci = byte(d.kunci), r = await siap(await navigator.serviceWorker.register(BASE + FILE, { scope: BASE, updateViaCache: 'none' }));
  let s = await r.pushManager.getSubscription();
  if (s && s.options && s.options.applicationServerKey && !sama(s.options.applicationServerKey, kunci)) { await s.unsubscribe(); s = null; }
  if (!s) s = await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: kunci });
  const j = s.toJSON();
  await rpc('dco_push_simpan', { p_token: t, p: { endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, alat: ios ? 'iPhone/iPad' : /Android/.test(ua) ? 'Android' : 'Laptop' } });
  if (token() !== t) { await lepas(t); return null; }   // keluar akun saat sedang menyambung
  aktif = true; untuk = t; ingat(1); return r;
}
async function lepas(t) {
  aktif = false; untuk = ''; if (!ada) return;
  const r = await reg(), s = r && await r.pushManager.getSubscription(); if (!s) return;
  await Promise.allSettled([rpc('dco_push_hapus', { p_token: t, p_endpoint: s.endpoint }), s.unsubscribe()]);
}
export async function nyalakan() {
  if (sibuk || !token()) return; sibuk = true; kabari();
  try {
    const izin = await Notification.requestPermission();   // harus langsung dari tekanan tombol (aturan iPhone)
    if (izin === 'granted') {
      const r = await sambung(token());
      if (r) { toast('Notifikasi HP menyala', 'ok'); r.showNotification('Notifikasi menyala', { body: 'Pengingat isian dikirim sekitar jam 10.00 dan 20.00 WITA, hanya bila ada yang belum diisi.', icon: BASE + 'opr-192.png', badge: BASE + 'opr-lencana-96.png', tag: 'isian', lang: 'id' }).catch(() => {}); }
    } else if (izin === 'denied') toast('Notifikasi diblokir di HP ini. Buka pengaturan aplikasi atau browser, lalu izinkan notifikasi.', true);
  } catch (e) { toast(String((e && e.message) || e), true); }
  sibuk = false; kabari();
}
export async function matikan() { if (sibuk) return; sibuk = true; try { await lepas(token()); ingat(0); toast('Notifikasi HP dimatikan'); } finally { sibuk = false; kabari(); } }
// Dipanggil saat keluar akun, sebelum sesi dicabut. Pilihan "menyala" diingat untuk login berikutnya di HP ini.
export const keluar = (t) => Promise.race([lepas(t).catch(() => {}), new Promise((ok) => setTimeout(ok, 4000))]);

window.__dcoNotif = { status, sibuk: () => sibuk };
document.addEventListener('click', (e) => {
  const b = e.target && e.target.closest && e.target.closest('[data-notif]'); if (!b) return;
  if (b.dataset.notif === 'mati') matikan(); else nyalakan();
});
// Sambung ulang diam-diam setelah aplikasi dibuka atau berganti akun
setInterval(() => {
  const t = token(); if (!ada || !t || !window.S.meta || t === untuk || sibuk || !ingat() || Notification.permission !== 'granted') return;
  untuk = t; sambung(t).then(kabari, () => { aktif = false; kabari(); });   // gagal: tombol Nyalakan muncul lagi
}, 3000);
// Notifikasi ditekan: buka menu yang dimaksud
let tuju = '';
try { const u = new URL(location.href); tuju = u.searchParams.get('buka') || ''; if (tuju) { u.searchParams.delete('buka'); history.replaceState(null, '', u.pathname + u.search + u.hash); } } catch (e) { /* abaikan */ }
function buka() {
  const T = setInterval(() => { const s = window.S || {}; if (!tuju) return clearInterval(T); if (!s.me || !s.meta || typeof window.isiBuka !== 'function') return; clearInterval(T); const t = tuju; tuju = ''; setTimeout(() => window.isiBuka(t), 400); }, 300);
}
if (tuju) buka();
if (ada) navigator.serviceWorker.addEventListener('message', (e) => { if (e.data && e.data.opr === 'buka') { tuju = String(e.data.tab || ''); if (tuju) buka(); } });
