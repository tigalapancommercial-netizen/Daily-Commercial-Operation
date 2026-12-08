/* dco-sw.js — PENONAKTIF service worker versi lama (v10.1).
   Versi lama aplikasi memasang service worker yang menyimpan halaman di cache HP,
   sehingga pengguna terus melihat tampilan lama walau situs sudah diperbarui.
   File ini menggantikannya: menghapus cache aplikasi (nama berisi "dco"), mencabut dirinya, lalu memuat ulang halaman.
   JANGAN dihapus dari repo — HP yang masih memakai service worker lama perlu file ini. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    try { const keys = await caches.keys(); await Promise.all(keys.filter((k) => /dco/i.test(k)).map((k) => caches.delete(k))); } catch (e) { /* abaikan */ }
    try { await self.registration.unregister(); } catch (e) { /* abaikan */ }
    try { const list = await self.clients.matchAll({ type: 'window' }); list.forEach((c) => { try { c.navigate(c.url); } catch (e) { /* abaikan */ } }); } catch (e) { /* abaikan */ }
  })());
});
