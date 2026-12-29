// v10.12: aplikasi memuat ulang sendiri saat versi baru sudah terbit.
// Setiap build menulis versi.json (sidik isi aplikasi). Halaman yang terbuka mencocokkannya berkala. Muat ulang hanya terjadi saat aman:
// layar sedang dilihat, tidak disentuh sebentar, tidak ada form terbuka, isian yang belum disimpan, unggahan, atau pengiriman yang berjalan.
// Bila belum aman, muncul pemberitahuan kecil dengan tombol "Muat ulang" dan aplikasi mencoba lagi sendiri.
/* global __DCO_BUILD__, __DCO_VERSI__ */
export const BUILD = typeof __DCO_BUILD__ === 'string' ? __DCO_BUILD__ : '', VERSI = typeof __DCO_VERSI__ === 'string' ? __DCO_VERSI__ : '';
const CEK = 5 * 60000, DIAM = 20000, LAMA = 10 * 60000, K = 'dco_muat';
let baru = null, foto = false, isian = new Set(), sentuh = Date.now(), pilih = 0, sembunyi = 0, cek = 0, jalan = 0, tunda = 0, pergi = false;

const baca = () => { try { return JSON.parse(sessionStorage.getItem(K) || 'null'); } catch (e) { return null; } };
const tulis = (v) => { try { if (v) sessionStorage.setItem(K, JSON.stringify(v)); else sessionStorage.removeItem(K); return true; } catch (e) { return false; } };

// Dipanggil main.js untuk setiap aksi selain baca. simpan = aksi yang benar-benar menyimpan form
export function pantau(p, simpan) {
  jalan++;
  return p.then((raw) => { jalan--; if (simpan && String(raw).indexOf('{"ok":true') === 0) foto = false; return raw; }, (e) => { jalan--; throw e; });
}
// Isian yang diketik orang dan belum tersimpan: kolomnya masih tampil dan isinya beda dari saat digambar (setelah disimpan, layar digambar ulang)
function kotor() {
  if (foto) return true;
  for (const t of isian) {
    if (!t.isConnected) { isian.delete(t); continue; }
    if (!t.offsetParent) continue;
    if (t.type === 'checkbox' || t.type === 'radio' ? t.checked !== t.defaultChecked : t.tagName === 'SELECT' ? true : t.value !== t.defaultValue) return true;
  }
  return false;
}
function aman(ms) {
  if (document.hidden || kotor() || jalan > 0 || Date.now() - sentuh < ms || Date.now() - pilih < 5 * 60000) return false;
  const a = document.activeElement;
  if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.value && a.type !== 'button') return false;
  if (document.querySelector('.modal.on')) return false;
  const k = window.S && window.S.sk;
  return !(k && ((k.q && Object.keys(k.q).length) || (k.imp && k.imp.f && k.imp.f.length)));
}
async function muat() {
  if (pergi || !baru) return; pergi = true;
  const s = window.S || {}, lalu = baca(), sama = lalu && lalu.v === baru.v;
  const k = s.sk || {};
  const ok = tulis({ v: baru.v, versi: baru.versi, n: sama ? lalu.n + 1 : 1, t: Date.now(), tab: s.me ? s.tab : '', sk: s.me && s.tab === 'skpi' ? { tab: k.tab, bulan: k.bulan, tgl: k.tgl, toko: k.toko } : null, y: Math.round(scrollY) });
  if (!ok) { pergi = false; return; }   // tanpa penyimpanan sesi, muat ulang otomatis bisa berulang terus
  // Ambil halaman langsung dari server supaya cache browser tidak memberi versi lama
  try { await fetch(location.href.split('#')[0], { cache: 'reload' }); } catch (e) { pergi = false; return; }
  location.reload();
}
function boleh() { const l = baca(); return !(l && l.v === baru.v && (l.n >= 3 || Date.now() - l.t < LAMA)); }   // cegah muat ulang berulang bila versi lama masih tersaji
function coba(ms) { if (!baru || pergi) return; if (boleh() && aman(ms)) muat(); else spanduk(); }
function spanduk() {
  if (Date.now() < tunda || document.getElementById('dcoBaru')) return;
  const d = document.createElement('div'); d.id = 'dcoBaru'; d.setAttribute('role', 'status');
  d.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:calc(84px + env(safe-area-inset-bottom,0px));z-index:9998;display:flex;gap:8px;align-items:center;width:max-content;max-width:calc(100vw - 24px);box-sizing:border-box;background:#0f172a;color:#fff;border-radius:14px;padding:10px 12px;font-size:13px;box-shadow:0 10px 30px rgba(15,23,42,.35)';
  const t = document.createElement('span'); t.textContent = 'Versi baru tersedia. Simpan dulu isian Anda, lalu muat ulang.';
  const tombol = (teks, gaya, f) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = teks; b.style.cssText = 'border:0;border-radius:10px;min-height:44px;padding:0 12px;font:inherit;font-weight:700;cursor:pointer;white-space:nowrap;' + gaya; b.addEventListener('click', f); return b; };
  d.append(t, tombol('Muat ulang', 'background:#22c55e;color:#052e16', () => { pergi = false; muat(); }), tombol('Nanti', 'background:transparent;color:#cbd5e1', () => { tunda = Date.now() + LAMA; d.remove(); }));
  document.body.appendChild(d);
}
async function periksa(paksa) {
  if (pergi || document.hidden || (!paksa && Date.now() - cek < 60000)) return null; cek = Date.now();
  try {
    const r = await fetch((import.meta.env.BASE_URL || '/') + 'versi.json?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) return null;
    const j = await r.json(); if (!j || typeof j.v !== 'string') return null;
    if (j.v === BUILD) { baru = null; const d = document.getElementById('dcoBaru'); if (d) d.remove(); } else baru = j;
    return j;
  } catch (e) { return null; /* offline: dicoba lagi nanti */ }
}
// Dipakai jendela versi (src/versi.js)
export async function cekVersi() { const j = BUILD ? await periksa(true) : null; return j ? { hasil: j.v === BUILD ? 'sama' : 'baru', info: j } : { hasil: 'gagal' }; }
export async function muatSekarang() { pergi = false; await muat(); }
// Setelah dimuat ulang: kembali ke menu semula dan beri tahu
function pulih() {
  const l = baca(); if (!l) return;
  if (l.v !== BUILD) return;
  tulis(null);
  const awal = Date.now(), beri = () => { try { window.toast('Aplikasi diperbarui ke versi ' + VERSI, 'ok'); } catch (e) { /* abaikan */ } };
  // Menu dibuka lagi setelah data awal (toko, form) selesai dimuat; dibatalkan bila orangnya sudah lebih dulu menekan sesuatu
  const T = setInterval(() => {
    const s = window.S || {};
    if (!s.me || sentuh > awal || Date.now() - awal > 20000) { clearInterval(T); return beri(); }
    if (!s.meta) return;
    clearInterval(T);
    setTimeout(() => {
      try {
        if (l.sk && s.sk) Object.keys(l.sk).forEach((k) => { if (l.sk[k]) s.sk[k] = l.sk[k]; });
        if (l.tab && typeof window.go === 'function' && l.tab !== s.tab) window.go(l.tab);
        if (l.y) setTimeout(() => { if (sentuh <= awal) scrollTo(0, l.y); }, 900);
      } catch (e) { /* abaikan */ }
      beri();
    }, 300);
  }, 150);
}
if (BUILD) {
  const tanda = (e) => {
    sentuh = Date.now(); const t = e.target; if (!t || !t.closest) return;
    if (e.type === 'click') { const l = t.closest('label'), f = t.type === 'file' ? t : l && (l.control || l.querySelector('input[type=file]')); if (f && f.type === 'file') pilih = Date.now(); }   // kamera/galeri sedang dibuka
    if (e.type === 'change' && t.type === 'file') { foto = true; pilih = 0; return; }
    // Filter dan kolom Sales Store dilewati: filter tidak disimpan, kolom sales masuk antrean (S.sk.q) yang diperiksa terpisah
    if ((e.type === 'input' || e.type === 'change') && 'value' in t && !t.closest('#vLogin,#filterCard,[data-sk]') && !(t.tagName === 'SELECT' && !t.closest('.modal') && t.closest('#pSkpi'))) isian.add(t);
  };
  ['click', 'keydown', 'touchstart', 'wheel', 'input', 'change'].forEach((n) => document.addEventListener(n, tanda, { capture: true, passive: true }));
  if (typeof window.go === 'function') { const g = window.go; window.go = function () { foto = false; isian.clear(); pilih = 0; return g.apply(this, arguments); }; }
  document.addEventListener('visibilitychange', async () => {
    if (document.hidden) { sembunyi = Date.now(); return; }
    const lama = Date.now() - sembunyi > LAMA; await periksa(); coba(lama ? 0 : DIAM);
  });
  window.addEventListener('online', () => periksa());
  window.addEventListener('vite:preloadError', () => periksa(true).then(() => coba(DIAM)));   // potongan aplikasi lama sudah tidak ada di server
  setInterval(() => periksa().then(() => coba(DIAM)), CEK);
  setInterval(() => { if (baru) coba(DIAM); }, 5000);
  pulih(); periksa(true).then(() => coba(DIAM));
  window.__dcoCekVersi = () => periksa(true).then(() => coba(DIAM));
}
