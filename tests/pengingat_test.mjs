// Uji v10.15: status pengisian (dco.isian) dan pengirim notifikasi. Pemakaian: node tests/pengingat_test.mjs <database> (dibuat dengan setup_db di run_e2e.sh)
// Layanan push ditiru server HTTPS lokal; isi notifikasi dibuka dengan kunci HP tiruan.
import https from 'node:https'; import crypto from 'node:crypto'; import fs from 'node:fs'; import os from 'node:os'; import { execFileSync, spawn } from 'node:child_process';
import { createRequire } from 'node:module'; import pg from 'pg';
import { butir, pesan, rentang } from '../src/isian.js'; 
// Fungsi aslinya diambil langsung dari src/server/core.js (modul itu hanya bisa dimuat lewat Vite)
const inti = fs.readFileSync('src/server/core.js', 'utf8').match(/export (function rutinBerlaku_[\s\S]*?\n})/)[1];
const rutinBerlaku_ = new Function('pad_', 'daysBetween_', 'return ' + inti)((n, w) => String(n).padStart(w, '0'), (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000));
const ece = createRequire(import.meta.url)('http_ece'), DB = process.argv[2]; let salah = 0;
const ok = (c, m, x) => { console.log((c ? 'OK   ' : 'FAIL ') + m + (c || x === undefined ? '' : ' -> ' + JSON.stringify(x))); if (!c) salah++; };
const c = new pg.Client({ host: '/var/run/postgresql', database: DB, user: 'postgres' }); await c.connect();
const q = async (s, v) => (await c.query(s, v)).rows, isian = async (t, k) => (await q('select dco.isian($1, $2) r', [t, k]))[0].r;
ok(rentang(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-03']) === '30-31 Des, 1, 3 Jan' && rentang(['2026-12-26', '2026-12-27']) === '26-27 Des' && rentang(['2026-12-01', '2026-12-05', '2026-12-06', '2026-12-29']) === '1, 5-6, 29 Des', 'rentang tanggal');
// ---- jadwal checklist SQL = aplikasi ----
await c.query("insert into dco.rutin(id, judul, frekuensi, hari, toko, aktif, \"interval\", mulai, akhir) values ('u1','a','Mingguan','1,3','SEMUA','Y','',''  ,''),('u2','b','Bulanan','5, 31','MAMU BTP|MAMU GOWA','Y','','',''),('u3','c','Tahunan','25-12','SEMUA','Y','','',''),('u4','d','Periodik','','SEMUA','Y','3','2026-12-01',''),('u5','e','Harian','','SEMUA','N','','','2026-12-20'),('u6','f','Harian','','SEMUA','N','','',''),('u7','g','Harian','','','Y','','2026-12-28',''),('u8','h','Periodik','','SEMUA','Y','','','')");
const R = await q('select r.*, to_jsonb(r) j from dco.rutin r'); let beda = 0, n = 0;
for (let i = 0; i < 45; i++) { const t = new Date(Date.UTC(2026, 10, 25 + i)).toISOString().slice(0, 10); for (const toko of ['MAMU BTP', 'MAMU PALOPO']) {
  const S = new Map((await q('select r.id, dco.rutin_berlaku(r, $1::date, $2) b from dco.rutin r', [t, toko])).map((x) => [x.id, x.b])); R.forEach((r) => { n++; if (S.get(r.id) !== rutinBerlaku_(r, t, toko)) { beda++; console.log(r.id, r.frekuensi, t, toko); } }); } }
ok(!beda, 'jadwal checklist sama dengan aplikasi (' + n + ' kombinasi)', beda);
// ---- status ----
await c.query("update dco.toko set _created = '2026-11-01'; delete from dco.sales_harian; delete from dco.dso where tanggal = '2026-12-29'; insert into dco.sales_harian(toko, tanggal, sales) select 'MAMU BTP', g, 0 from generate_series('2026-12-02'::date, '2026-12-26', '1 day') g; insert into dco.sales_harian(toko, tanggal, transaksi) values ('MAMU BTP', '2026-12-27', 5)");
const pagi = '2026-12-29T10:00:00+08:00', malam = '2026-12-29T20:00:00+08:00';
let d = await isian('MAMU BTP', pagi), t = d.toko[0], b = butir(t, d.jam);
ok(d.toko.length === 1 && t.sales.kosong.join() === '2026-12-01,2026-12-27,2026-12-28', 'sales kosong sejak awal bulan: hari bernilai 0 terisi, tanpa sales belum terisi', t.sales);
ok(t.dso.filter((f) => f.telat).map((f) => f.id).join() === 'OPENING', 'pagi: hanya DSO Opening lewat batas', t.dso);
ok(b.map((x) => x.k).join() === 'sales,dso,periodik,periodik' && b[0].teks === 'Sales 1, 27-28 Des' && b[1].teks === 'DSO Opening', 'pagi: checklist dan briefing belum ditagih', b);
d = await isian('MAMU BTP', malam); b = butir(d.toko[0], d.jam); ok(b.some((x) => x.k === 'briefing') && d.toko[0].dso.filter((f) => f.telat).length === 3, 'malam: briefing dan 3 DSO ditagih', b);
d = await isian('MAMU BTP', '2027-01-05T10:00:00+08:00'); ok(d.toko[0].kpi && d.toko[0].kpi.bulan === '2026-12' && d.toko[0].kpi.kurang === d.toko[0].kpi.total && d.toko[0].sales.kosong[0] === '2026-12-01' && d.toko[0].sales.kosong.includes('2026-12-29') && d.toko[0].sales.kosong.at(-1) === '2027-01-04', 'awal Januari: KPI Desember ditagih, sales lintas tahun', d.toko[0]);
d = await isian('MAMU BTP', '2027-01-08T10:00:00+08:00'); ok(d.toko[0].kpi === null && d.toko[0].sales.kosong[0] === '2027-01-01', 'mulai tanggal 8 KPI dan sales bulan lalu tidak ditagih');
d = await isian('MAMU BTP', '2027-01-09T10:00:00+08:00'); ok(d.toko[0].periodik.filter((p) => p.tagih).map((p) => p.jenis).join() === 'WEEKLY_SALES,WEEKLY_GENSET', 'Sabtu: laporan mingguan ditagih', d.toko[0].periodik);
// ---- hak akses ----
const login = async (u, p) => (await q('select public.dco_login($1, $2) r', [u, p]))[0].r.data.token, anon = async (s, v) => { await c.query('begin'); try { await c.query('set local role anon'); const r = await c.query(s, v); await c.query('commit'); return r.rows[0].r; } catch (e) { await c.query('rollback'); return 'ERR ' + e.message; } };
const st = (await q("select username, toko from dco.users where role = 'STORE' and toko = 'MAMU BTP' limit 1"))[0]; await c.query("update dco.users set pin_hash = (select pin_hash from dco.users where username = 'master') where username = $1", [st.username]);
const tm = await login('master', '1234'), ts = await login(st.username, '1234').catch(() => null);
ok(/^ERR.*login ulang/.test(await anon("select public.dco_isian('x') r")), 'tanpa sesi ditolak'); ok((await anon('select public.dco_isian($1) r', [tm])).toko.length > 5, 'Master melihat semua toko');
if (ts) { const x = await anon('select public.dco_isian($1) r', [ts]); ok(x.toko.length === 1 && x.toko[0].toko === 'MAMU BTP' && !x.jalan, 'toko hanya melihat tokonya'); } else ok(false, 'login toko');
for (const x of ['push_kunci', 'push_langganan', 'push_log', 'push_jalan']) ok(/permission denied/.test(await anon('select 1 r from dco.' + x)), 'tabel ' + x + ' tertutup');
for (const f of ["dco.isian()", "dco.rutin_berlaku(null, null, null)"]) ok(/permission denied/.test(await anon('select ' + f + '::text r')), 'fungsi ' + f + ' tertutup');
const kunciHP = () => { const e = crypto.createECDH('prime256v1'); e.generateKeys(); const a = crypto.randomBytes(16); return { e, a, p256dh: e.getPublicKey('base64url'), auth: a.toString('base64url') }; };
const H = [kunciHP(), kunciHP(), kunciHP()], simpan = (tk, ep, h) => anon('select public.dco_push_simpan($1, $2) r', [tk, { endpoint: ep, p256dh: h.p256dh, auth: h.auth, alat: 'uji' }]);
ok(/belum didukung/.test(await simpan(tm, 'https://jahat.example/x', H[0])) && /belum didukung/.test(await simpan(tm, 'https://fcm.googleapis.com.jahat.example/x', H[0])) && /belum didukung/.test(await simpan(tm, 'https://a@fcm.googleapis.com/x', H[0])), 'alamat push di luar layanan resmi ditolak');
for (const e of ['https://fcm.googleapis.com/fcm/send/a:b', 'https://web.push.apple.com/Qx_1', 'https://updates.push.services.mozilla.com/wpush/v2/g', 'https://wns2-pn1p.notify.windows.com/w/?token=B%2f']) ok((await simpan(tm, e, H[0])).ok, 'diterima ' + new URL(e).host);
await simpan(ts, 'https://fcm.googleapis.com/fcm/send/a:b', H[0]); ok((await q("select username u from dco.push_langganan where endpoint like '%a:b'"))[0].u === st.username, 'HP berganti akun: notifikasi ikut akun terakhir');
await anon('select public.dco_push_hapus($1, $2) r', [tm, 'https://fcm.googleapis.com/fcm/send/a:b']); ok((await q("select 1 from dco.push_langganan where endpoint like '%a:b'")).length === 1, 'tidak bisa menghapus langganan akun lain');
for (let i = 0; i < 12; i++) await simpan(tm, 'https://fcm.googleapis.com/x' + i, H[0]); ok((await q("select count(*)::int n from dco.push_langganan where username = 'master'"))[0].n === 10, 'paling banyak 10 perangkat per akun');
// ---- pengiriman ----
const dir = fs.mkdtempSync(os.tmpdir() + '/push'); execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=localhost', '-keyout', dir + '/k', '-out', dir + '/c'], { stdio: 'ignore' });
const masuk = []; let status = {}; const srv = https.createServer({ key: fs.readFileSync(dir + '/k'), cert: fs.readFileSync(dir + '/c') }, (rq, rs) => { const x = []; rq.on('data', (y) => x.push(y)); rq.on('end', () => { masuk.push({ u: rq.url, h: rq.headers, b: Buffer.concat(x) }); rs.writeHead(status[rq.url] || 201); rs.end(); }); }); await new Promise((r) => srv.listen(0, r)); const P = 'https://localhost:' + srv.address().port;
await c.query('drop role if exists push_uji'); await c.query("create role push_uji superuser login password 'x'");
const jalan = (kini, arg = []) => new Promise((r) => { let o = ''; const p = spawn('node', ['scripts/pengingat.mjs', ...arg], { env: { ...process.env, NODE_TLS_REJECT_UNAUTHORIZED: '0', NODE_NO_WARNINGS: '1', HTTPS_PROXY: '', https_proxy: '', SUPABASE_DB_URL: 'postgresql://push_uji:x@localhost:5432/' + DB, PENGINGAT_UJI_KINI: kini } }); p.stdout.on('data', (x) => { o += x; }); p.stderr.on('data', (x) => { o += x; }); p.on('close', (k) => r(k + ' ' + o.trim())); });
await c.query('delete from dco.push_langganan'); let o = await jalan(pagi, ['--siapkan']); ok(/^0 Kunci notifikasi dibuat/.test(o), 'deploy pertama membuat kunci', o); const k1 = (await q('select publik, rahasia from dco.push_kunci'))[0]; o = await jalan(pagi, ['--siapkan']); ok((await q('select publik from dco.push_kunci'))[0].publik === k1.publik, 'kunci tidak berganti'); ok(!o.includes(k1.rahasia) && !o.includes(k1.publik), 'kunci tidak dicetak');
ok((await anon('select public.dco_isian($1) r', [tm])).kunci === k1.publik, 'aplikasi menerima kunci publik saja');
const pasang = (e, u, h) => c.query('insert into dco.push_langganan(endpoint, username, p256dh, auth) values ($1, $2, $3, $4)', [P + e, u, h.p256dh, h.auth]);
await pasang('/toko', st.username, H[0]); await pasang('/bos', 'master', H[1]); await pasang('/hilang', 'master', H[2]); status = { '/hilang': 410 };
ok(/Di luar jadwal/.test(await jalan('2026-12-29T15:00:00+08:00')) && !masuk.length, 'di luar jadwal tidak mengirim');
const [a1, a2] = await Promise.all([jalan(pagi), jalan(pagi)]); const buka = (e, h) => { const m = masuk.find((x) => x.u === e); return m && JSON.parse(ece.decrypt(m.b, { version: 'aes128gcm', privateKey: h.e, authSecret: h.auth }).toString()); };
ok(masuk.filter((x) => x.u === '/toko').length === 1 && masuk.filter((x) => x.u === '/bos').length === 1, 'dua pengirim bersamaan: tiap HP tetap 1 notifikasi', [a1, a2]);
const m1 = buka('/toko', H[0]), m2 = buka('/bos', H[1]); console.log('     toko :', JSON.stringify(m1)); console.log('     master:', JSON.stringify(m2));
ok(m1 && /MAMU BTP: Sales 1, 27-28 Des · DSO Opening/.test(m1.isi) && m1.tab === 'skpi', 'isi untuk toko'); ok(m2 && /toko belum lengkap/.test(m2.judul) && m2.tab === 'dash' && !/Rp/.test(m2.isi), 'isi untuk Master'); ok(/^vapid t=/.test(masuk[0].h.authorization) && +masuk[0].h.ttl === 14400, 'tanda tangan VAPID ada');
ok(!(await q("select 1 from dco.push_langganan where endpoint like '%/hilang'")).length, 'HP yang sudah menghapus aplikasi dilepas'); ok(!/localhost|MAMU|master/.test(a1 + a2), 'log tidak memuat data', a1 + a2);
masuk.length = 0; await jalan('2026-12-29T10:30:00+08:00'); ok(!masuk.length, 'jadwal ulang: tidak dikirim dua kali');
status = { '/toko': 500 }; await jalan(malam); status = {}; masuk.length = 0; await jalan('2026-12-29T20:30:00+08:00'); ok(masuk.map((x) => x.u).join() === '/toko', 'gagal terkirim: dicoba lagi hanya untuk yang gagal', masuk.map((x) => x.u)); ok(/Briefing hari ini/.test((buka('/toko', H[0]) || {}).isi), 'malam: briefing ikut');
await c.query('update dco.sessions set expires_at = now() where username = $1', [st.username]); masuk.length = 0; await jalan('2026-12-30T10:00:00+08:00'); ok(!masuk.some((x) => x.u === '/toko'), 'sesi berakhir: tidak dikirimi lagi');
ok(pesan({ jam: '10:00', toko: [] }, false) === null, 'semua terisi: tidak ada pesan'); const j = (await anon('select public.dco_isian($1) r', [tm])).jalan; ok(j && j.pengguna === 2, 'Master melihat waktu pengiriman terakhir', j);
const tg = execFileSync('node', ['scripts/pengingat.mjs'], { env: { ...process.env, PENGINGAT_UJI_TUNGGU: ['07:14:59', '07:15:00', '09:44:00', '09:45:00', '13:30:00', '19:00:00', '03:15:00'].map((x) => '2026-12-30T' + x + '+08:00').join() } }).toString().trim();
ok(tg === '0,9000,60,0,0,2700,0', 'datang lebih awal: menunggu paling lama 2,5 jam', tg);
await c.query('drop role push_uji'); await c.end(); srv.close(); fs.rmSync(dir, { recursive: true }); console.log(salah ? salah + ' GAGAL' : 'Pengingat lulus'); process.exit(salah ? 1 : 0);
