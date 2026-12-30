// v10.15: pengirim notifikasi HP. Dijalankan .github/workflows/pengingat.yml (pagi dan malam WITA) dan sekali saat deploy (--siapkan).
//  * Kunci pengirim (VAPID) dibuat sendiri satu kali dan disimpan di database (dco.push_kunci), tidak pernah dicetak dan tidak ada di repo.
//  * Satu orang menerima paling banyak satu pengingat per jadwal per hari, dan hanya bila ada yang belum diisi.
//  * Log GitHub Actions bisa dibaca publik: yang dicetak hanya jumlah.
import * as webpush from 'web-push';
import { pesan } from '../src/isian.js';
import { sambungkan, gagal, aman } from './koneksi.mjs';

const SITUS = 'https://tigalapancommercial-netizen.github.io/Daily-Commercial-Operation/', siapkan = process.argv.includes('--siapkan');
// GitHub sering terlambat menjalankan jadwal, jadi tiap jadwal punya rentang dan dicoba beberapa kali
const JADWAL = [['pagi', '09:45', '13:00'], ['malam', '19:45', '23:00']];
// Datang lebih awal: tunggu sampai jadwal berikutnya bila tinggal 2,5 jam atau kurang (sebelum menyambung ke database)
const tunggu = (kini) => { const w = new Date(kini + 8 * 3600000), d = w.getUTCHours() * 3600 + w.getUTCMinutes() * 60 + w.getUTCSeconds();
  for (const [, a] of JADWAL) { const s = a.slice(0, 2) * 3600 + a.slice(3) * 60 - d; if (s > 0 && s <= 9000) return s; } return 0; };
if (process.env.PENGINGAT_UJI_TUNGGU) { console.log(process.env.PENGINGAT_UJI_TUNGGU.split(',').map((x) => tunggu(Date.parse(x))).join(',')); process.exit(0); }   // hanya untuk uji lokal
const lama = siapkan || process.env.PENGINGAT_UJI_KINI ? 0 : tunggu(Date.now());
if (lama) { console.log('Menunggu jadwal, ' + Math.ceil(lama / 60) + ' menit lagi.'); await new Promise((ok) => setTimeout(ok, (lama + 5) * 1000)); }
const c = await sambungkan('Pengingat', 'dco-pengingat');
try {
  const satu = async (q, v) => (await c.query(q, v)).rows[0];
  if (!(await satu("select to_regclass('dco.push_kunci') is not null as ada")).ada) { console.log('::notice::Pengingat belum aktif: migrasi 018 belum dijalankan.'); await c.end(); process.exit(0); }
  if (!(await satu('select 1 as ada from dco.push_kunci'))) { const k = webpush.generateVAPIDKeys(); await c.query('insert into dco.push_kunci(id, publik, rahasia) values (1, $1, $2) on conflict do nothing', [k.publicKey, k.privateKey]); console.log('Kunci notifikasi dibuat.'); }
  if (!siapkan) {
    const kini = process.env.PENGINGAT_UJI_KINI || new Date().toISOString();   // hanya untuk uji lokal
    const { hari, jam } = await satu("select to_char($1::timestamptz at time zone 'Asia/Makassar', 'YYYY-MM-DD') hari, to_char($1::timestamptz at time zone 'Asia/Makassar', 'HH24:MI') jam", [kini]);
    const j = JADWAL.find((x) => jam >= x[1] && jam <= x[2]);
    if (!j) console.log('Di luar jadwal pengingat (' + jam + ' WITA). Tidak ada yang dikirim.');
    else {
      const k = await satu('select publik, rahasia from dco.push_kunci');
      // Hanya perangkat milik akun yang sesinya masih berlaku
      const L = (await c.query(`select l.endpoint, l.p256dh, l.auth, u.username, u.role, u.toko from dco.push_langganan l join dco.users u using (username)
        where exists (select 1 from dco.sessions s where s.username = u.username and s.expires_at > now()) order by u.username`)).rows;
      const d = L.length ? (await satu('select dco.isian(null, $1::timestamptz) r', [kini])).r : null, orang = new Map(); let ok = 0, no = 0;
      L.forEach((l) => orang.set(l.username, (orang.get(l.username) || []).concat(l)));
      const kirim = async (alat) => {
        const u = alat[0], mgr = u.role !== 'STORE';
        if (!(await c.query('insert into dco.push_log(tanggal, jadwal, username) values ($1, $2, $3) on conflict do nothing', [hari, j[0], u.username])).rowCount) return;
        const p = pesan(mgr ? d : { ...d, toko: d.toko.filter((t) => t.toko === u.toko) }, mgr); if (!p) return;
        const h = await Promise.all(alat.map((l) => webpush.sendNotification({ endpoint: l.endpoint, keys: { p256dh: l.p256dh, auth: l.auth } }, JSON.stringify(p),
          { vapidDetails: { subject: SITUS, publicKey: k.publik, privateKey: k.rahasia }, TTL: 4 * 3600, urgency: 'high', timeout: 15000 }).then(() => 'ok', async (e) => {
          if (e.statusCode === 404 || e.statusCode === 410) { await c.query('delete from dco.push_langganan where endpoint = $1', [l.endpoint]); return 'lepas'; }   // aplikasi sudah dihapus dari HP itu
          return 'gagal';
        })));
        ok += h.filter((x) => x === 'ok').length; const g = h.filter((x) => x === 'gagal').length; no += g;
        if (g && !h.includes('ok')) await c.query('delete from dco.push_log where tanggal = $1 and jadwal = $2 and username = $3', [hari, j[0], u.username]);   // dicoba lagi di jadwal ulang berikutnya
      };
      const antre = [...orang.values()];
      for (let i = 0; i < antre.length; i += 10) await Promise.all(antre.slice(i, i + 10).map(kirim));
      await c.query("delete from dco.push_log where tanggal < $1::date - 30", [hari]);
      await c.query(`insert into dco.push_jalan(id, waktu, jadwal, terkirim, gagal) values (1, now(), $1, $2, $3)
        on conflict (id) do update set waktu = excluded.waktu, jadwal = excluded.jadwal, terkirim = excluded.terkirim, gagal = excluded.gagal`, [hari + ' ' + j[0], ok, no]);
      console.log('Pengingat ' + j[0] + ' ' + jam + ' WITA: ' + ok + ' terkirim, ' + no + ' gagal.');
    }
  }
  await c.end();
} catch (e) { await c.end().catch(() => {}); gagal(aman(e)); }
