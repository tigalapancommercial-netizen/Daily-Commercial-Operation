// v10.13: nomor versi di aplikasi. Semua elemen [data-versi] diisi nomor versi dan membuka jendela riwayat bila ditekan.
import { RIWAYAT } from './riwayat.js';
import { BUILD, VERSI, cekVersi, muatSekarang } from './pembaruan.js';

const pendek = (v) => 'v' + String(v || '').replace(/\.0$/, '');
const el = (tag, kelas, teks) => { const e = document.createElement(tag); if (kelas) e.className = kelas; if (teks != null) e.textContent = teks; return e; };
const waktu = (t) => { try { const d = new Date(t); return isNaN(d) ? '' : new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Makassar', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(d) + ' WITA'; } catch (e) { return ''; } };
window.DCO_VERSI = pendek(VERSI);
document.querySelectorAll('[data-versi]').forEach((e) => { e.textContent = 'Versi ' + window.DCO_VERSI.slice(1); });

let asal = null;
function tutup() { const m = document.getElementById('mVersi'); if (m) m.remove(); if (asal && asal.isConnected) asal.focus(); asal = null; }
function buka() {
  if (document.getElementById('mVersi')) return;
  const m = el('div', 'modal on'), b = el('div', 'box vs-box'); m.id = 'mVersi';
  b.setAttribute('role', 'dialog'); b.setAttribute('aria-modal', 'true'); b.setAttribute('aria-label', 'Versi aplikasi');
  const status = el('p', 'vs-st'), rinci = el('p', 'mu'), kaki = el('div', 'vs-kaki'), daftar = el('div', 'vs-list');
  status.setAttribute('role', 'status');
  const tCek = el('button', 'btn', 'Cek pembaruan'), tMuat = el('button', 'btn p', 'Muat ulang'), tTutup = el('button', 'btn', 'Tutup');
  [tCek, tMuat, tTutup].forEach((t) => { t.type = 'button'; }); tMuat.hidden = true;
  const cek = async () => {
    tCek.disabled = true; tMuat.hidden = true; status.className = 'vs-st'; status.textContent = 'Memeriksa versi terbaru…';
    const r = await cekVersi(); tCek.disabled = false;
    if (r.hasil === 'sama') { status.classList.add('ok'); status.textContent = '✓ Sudah versi terbaru'; const w = waktu(r.info.terbit); if (w) rinci.textContent = 'Terakhir diterbitkan ' + w + ' · kode ' + BUILD.slice(0, 7); }
    else if (r.hasil === 'baru') { status.classList.add('baru'); status.textContent = r.info.versi && r.info.versi !== VERSI ? 'Versi baru tersedia: ' + pendek(r.info.versi) : 'Pembaruan baru tersedia'; tMuat.hidden = false; }
    else status.textContent = 'Belum bisa memeriksa. Cek koneksi internet, lalu coba lagi.';
  };
  tCek.addEventListener('click', cek); tTutup.addEventListener('click', tutup);
  tMuat.addEventListener('click', async () => { tMuat.disabled = true; await muatSekarang(); tMuat.disabled = false; status.textContent = 'Belum bisa memuat ulang. Cek koneksi internet, lalu coba lagi.'; });
  m.addEventListener('click', (e) => { if (e.target === m) tutup(); });
  m.addEventListener('keydown', (e) => { if (e.key === 'Escape') tutup(); });
  rinci.textContent = BUILD ? 'Kode ' + BUILD.slice(0, 7) : 'Mode pengembangan';
  RIWAYAT.forEach((r) => {
    const d = el('div', 'vs-item'), j = el('div', 'vs-j'), u = el('ul');
    j.append(el('b', '', pendek(r.v)), el('span', 'mu', r.tgl)); if (r.v === VERSI) j.append(el('span', 'vs-pakai', 'Dipakai sekarang'));
    r.isi.forEach((t) => u.append(el('li', '', t))); d.append(j, u); daftar.append(d);
  });
  kaki.append(tCek, tMuat, tTutup);
  b.append(el('h3', '', 'Versi ' + window.DCO_VERSI.slice(1)), status, rinci, el('h4', '', 'Riwayat pembaruan'), daftar, kaki);
  m.append(b); document.body.append(m); tTutup.focus(); cek();
}
document.addEventListener('click', (e) => {
  const t = e.target && e.target.closest && e.target.closest('[data-versi]'); if (!t) return;
  asal = t; if (document.getElementById('v6Sheet') && typeof window.v6Sheet === 'function') window.v6Sheet(false);
  buka();
});
