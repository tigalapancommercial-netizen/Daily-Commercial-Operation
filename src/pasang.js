// v10.13: pasang aplikasi ke layar utama (Android, iPhone, laptop). Cukup manifest + ikon, tanpa service worker, supaya tidak ada
// halaman lama yang tersimpan di HP dan muat ulang otomatis (src/pembaruan.js) tetap bekerja seperti di browser.
// Tombol [data-pasang] hanya tampil bila aplikasi belum dibuka sebagai aplikasi terpasang.
const terpasang = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
const el = (tag, kelas, teks) => { const e = document.createElement(tag); if (kelas) e.className = kelas; if (teks != null) e.textContent = teks; return e; };
const atur = () => document.documentElement.classList.toggle('dco-terpasang', terpasang());
atur(); matchMedia('(display-mode: standalone)').addEventListener?.('change', atur);
window.addEventListener('appinstalled', () => { window.__dcoPasang = null; try { window.toast('Aplikasi terpasang. Buka dari ikon Daily Ops.', 'ok'); } catch (e) { /* abaikan */ } });

function petunjuk() {
  if (document.getElementById('mPasang')) return;
  const langkah = ios
    ? ['Buka halaman ini di Safari.', 'Tekan tombol Bagikan (kotak dengan panah ke atas).', 'Pilih "Tambahkan ke Layar Utama", lalu tekan Tambah.', 'Buka dari ikon Daily Ops dan masuk satu kali lagi.']
    : /Android/.test(ua)
      ? ['Buka halaman ini di Chrome.', 'Tekan menu titik tiga di kanan atas.', 'Pilih "Instal aplikasi" atau "Tambahkan ke layar utama".', 'Buka dari ikon Daily Ops.']
      : ['Buka halaman ini di Chrome atau Edge.', 'Tekan ikon instal di ujung kanan kolom alamat, atau cari pilihan instal di menu browser.', 'Tekan Instal, lalu buka dari ikon Daily Ops.'];
  const m = el('div', 'modal on'), b = el('div', 'box vs-box'), ol = el('ol', 'vs-langkah'), k = el('div', 'vs-kaki'), t = el('button', 'btn p', 'Mengerti'); m.id = 'mPasang'; t.type = 'button';
  const tutup = () => m.remove();
  b.setAttribute('role', 'dialog'); b.setAttribute('aria-modal', 'true'); b.setAttribute('aria-label', 'Pasang aplikasi');
  langkah.forEach((x) => ol.append(el('li', '', x))); k.append(t); b.append(el('h3', '', 'Pasang aplikasi'), ol, k); m.append(b);
  t.addEventListener('click', tutup); m.addEventListener('click', (e) => { if (e.target === m) tutup(); }); m.addEventListener('keydown', (e) => { if (e.key === 'Escape') tutup(); });
  document.body.append(m); t.focus();
}
document.addEventListener('click', async (e) => {
  if (!(e.target && e.target.closest && e.target.closest('[data-pasang]'))) return;
  if (document.getElementById('v6Sheet') && typeof window.v6Sheet === 'function') window.v6Sheet(false);
  const p = window.__dcoPasang; if (!p) return petunjuk();
  window.__dcoPasang = null;   // satu tawaran browser hanya bisa dipakai sekali
  try { await p.prompt(); } catch (x) { petunjuk(); }
});
