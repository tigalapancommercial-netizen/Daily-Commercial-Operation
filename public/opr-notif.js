/* opr-notif.js — hanya menampilkan notifikasi (v10.15). TIDAK menyimpan halaman dan TIDAK menangani permintaan jaringan,
   supaya aplikasi di HP selalu memuat versi terbaru. Jangan menambah cache di file ini. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('push', (e) => {
  let d = {}; try { d = e.data.json(); } catch (x) { /* abaikan */ }
  const b = self.registration.scope;
  e.waitUntil(self.registration.showNotification(d.judul || 'OPR Daily Operation Store', { body: d.isi || 'Buka aplikasi untuk melihat isian yang belum lengkap.', icon: b + 'opr-192.png', badge: b + 'opr-lencana-96.png', tag: 'isian', renotify: true, lang: 'id', data: { tab: d.tab || '' } }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close(); const tab = (e.notification.data && e.notification.data.tab) || '', b = self.registration.scope;
  e.waitUntil((async () => {
    const list = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).filter((c) => c.url.indexOf(b) === 0);
    if (list.length) { list[0].postMessage({ opr: 'buka', tab }); try { await list[0].focus(); return; } catch (x) { /* buka baru */ } }
    await self.clients.openWindow(b + (tab ? '?buka=' + encodeURIComponent(tab) : ''));
  })());
});
