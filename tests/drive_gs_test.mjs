// Uji apps-script/Code.gs tanpa Google: DriveApp/UrlFetchApp/Utilities ditiru, server = tests/mock_supabase.mjs.
// Pemakaian: node tests/drive_gs_test.mjs <port> <database>
import fs from 'node:fs';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import vm from 'node:vm';
import pg from 'pg';
const PORT = process.argv[2], DB = process.argv[3], URL0 = 'http://localhost:' + PORT;
const pool = new pg.Pool({ host: '/var/run/postgresql', database: DB, user: 'postgres', max: 2 });
let gagal = 0; const cek = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) gagal++; };
const rpc = async (fn, b) => { const r = http(URL0 + '/rest/v1/rpc/' + fn, { method: 'post', payload: JSON.stringify(b) }), j = JSON.parse(r.getContentText()); if (r.getResponseCode() >= 300) throw new Error(j.message); return j; };

// ---- Tiruan layanan Google ----
let seq = 0, rusak = false; const byId = new Map();
class Blob0 { constructor(buf, name) { this.b = Buffer.from(buf); this.n = name; } getBytes() { return Array.from(new Int8Array(this.b)); } setName(n) { this.n = n; return this; } }
class File0 { constructor(blob) { this.id = 'file_' + String(++seq).padStart(12, '0'); this.b = rusak ? Buffer.from('rusak') : blob.b; this.n = blob.n; this.t = false; byId.set(this.id, this); }
  getId() { return this.id; } getUrl() { return 'https://drive.google.com/file/d/' + this.id + '/view'; } getBlob() { return new Blob0(this.b, this.n); } getSize() { return this.b.length; } setTrashed(x) { this.t = x; } getName() { return this.n; } }
const iter = (a) => { let i = 0; return { hasNext: () => i < a.length, next: () => a[i++] }; };
class Folder0 { constructor(n) { this.n = n; this.d = []; this.f = []; this.t = false; } getName() { return this.n; } setTrashed(x) { this.t = x; }
  getFoldersByName(n) { return iter(this.d.filter((x) => x.n === n && !x.t)); } getFolders() { return iter(this.d.filter((x) => !x.t)); } createFolder(n) { const x = new Folder0(n); this.d.push(x); return x; }
  getFilesByName(n) { return iter(this.f.filter((x) => x.n === n && !x.t)); } createFile(b) { const x = new File0(b); this.f.push(x); return x; } }
const akar = new Folder0('AKAR');
const semua = (f, p = '') => f.f.filter((x) => !x.t).map((x) => p + x.n).concat(...f.d.filter((x) => !x.t).map((x) => semua(x, p + x.n + '/')));
function http(url, o = {}) {   // sinkron seperti UrlFetchApp
  const args = ['-s', '-X', (o.method || 'get').toUpperCase(), '-w', '\n%{http_code}', url];
  if (o.payload) args.push('-H', 'content-type: application/json', '--data-binary', '@-');
  const out = execFileSync('curl', args, { input: o.payload || '', maxBuffer: 1 << 28 }), i = out.lastIndexOf(10);
  return { getResponseCode: () => Number(out.subarray(i + 1).toString()), getContentText: () => out.subarray(0, i).toString('utf8'), getBlob: () => new Blob0(out.subarray(0, i), 'x') };
}
const props = {}; let trig = [];
const g = { JSON, Date, Math, Number, String, Error, Array, console,
  DriveApp: { getFolderById: (id) => { if (id !== 'folder_uji_1234567890') throw new Error('Folder tidak ditemukan'); return akar; }, getFileById: (id) => byId.get(id) },
  UrlFetchApp: { fetch: http, fetchAll: (l) => l.map((x) => http(x.url, x)) },
  Utilities: { newBlob: (s, m, n) => new Blob0(Buffer.from(s, 'utf8'), n), DigestAlgorithm: { MD5: 'md5' }, computeDigest: (a, b) => Array.from(new Int8Array(crypto.createHash('md5').update(Buffer.from(Int8Array.from(b).buffer)).digest())) },
  LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
  PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props[k] || null, setProperty: (k, v) => { props[k] = v; } }) },
  ScriptApp: { getProjectTriggers: () => trig.map((x) => ({ getHandlerFunction: () => x })), deleteTrigger: () => { trig = []; }, newTrigger: (n) => ({ timeBased: () => ({ everyHours: () => ({ create: () => trig.push(n) }) }) }) } };

const tok = (await rpc('dco_login', { p_username: 'master', p_pin: '1234' })).data.token;
const setup = await rpc('dco_drive_setup', { p_token: tok, p_folder: 'https://drive.google.com/drive/folders/folder_uji_1234567890?usp=sharing', p_aktif: true, p_kunci_baru: true });
cek(setup.folder === 'folder_uji_1234567890' && setup.kunci.length === 64, 'link folder dibaca & kunci dibuat');
// Foto uji: 13 foto lama (60 hari) dipakai satu baris visit; 1 tanpa file fisik
const dir = 'tests/.storage/dco-foto/2026-10/'; fs.mkdirSync(dir, { recursive: true });
const paths = Array.from({ length: 13 }, (_, i) => '2026-10/' + crypto.createHash('md5').update('gs' + i).digest('hex') + '_abcd1234.webp');
for (let i = 0; i < 13; i++) { const isi = crypto.randomBytes(500 + i); if (i) fs.writeFileSync('tests/.storage/dco-foto/' + paths[i], isi);
  await pool.query("insert into storage.objects(bucket_id,name,metadata,created_at) values ('dco-foto',$1,$2,now()-interval '60 days') on conflict do nothing", [paths[i], JSON.stringify({ size: 500 + i, mimetype: 'image/webp' })]); }
await pool.query("insert into dco.visit(id,tanggal,toko,foto) values ('VS-90001','2026-10-20','MAMU GOWA',$1)", [JSON.stringify({ A: paths.join(',') })]);

const kode = fs.readFileSync('apps-script/Code.gs', 'utf8').replace('__SUPABASE_URL__', URL0).replace('__SUPABASE_KEY__', 'k').replace('__KUNCI__', setup.kunci);
const jalan = (nama) => { const c = vm.createContext(Object.assign({}, g)); vm.runInContext(kode, c); return vm.runInContext(nama + '()', c); };
jalan('setup');
cek(trig.length === 1 && trig[0] === 'jalankan', 'jadwal tiap jam terpasang satu kali');
let st = await rpc('dco_arsip_status', { p_token: tok });
cek(st.arsip.length > 0 && st.arsip.every((a) => a.drive && /^https:\/\/drive/.test(a.url)), 'semua paket arsip (' + st.arsip.length + ') tersimpan & terverifikasi di Drive');
const files = semua(akar);
cek(files.some((x) => /^Arsip Data\/\d{4}\/\d\d - \w+\/[A-Z ]+\/CEKLIS_[A-Z-]+_\d{4}-\d\d\.csv$/.test(x)), 'struktur Tahun/Bulan/Toko benar');
const h = files.filter((x) => x.startsWith('Backup Harian/'));
cek(h.length === 15, 'backup harian berisi 15 tabel (' + h.length + ')');
const users = Array.from(byId.values()).find((x) => x.n === 'users.csv').b.toString('utf8');
cek(/"username"/.test(users) && !/pin/i.test(users.split('\r\n')[0]) && users.split('\r\n').length > 3, 'CSV user tanpa PIN');
const { rows: [f1] } = await pool.query("select count(*)::int n, count(dilepas_at)::int l from dco.foto_drive where path = any($1)", [paths]);
cek(f1.n === 12 && f1.l === 0, '12 foto disalin, foto tanpa file dilewati, belum ada yang dilepas (' + f1.n + '/' + f1.l + ')');
await pool.query("update dco.foto_drive set at = now() - interval '2 days'");
jalan('jalankan');
const { rows: [f2] } = await pool.query("select count(dilepas_at)::int l, (select count(*)::int from storage.objects where name = any($1)) o from dco.foto_drive where path = any($1)", [paths]);
cek(f2.l === 12 && f2.o === 1, 'foto lama dilepas dari Supabase setelah salinan terverifikasi; yang belum tersalin tetap ada');
const lok = await rpc('dco_foto_lokasi', { p_token: tok, p_paths: paths }); cek(Object.keys(lok).length === 12 && byId.has(lok[paths[3]]), 'aplikasi bisa menemukan foto di Drive');
// Kuota: foto 10 hari (belum 45 hari) tetap dilepas mulai dari yang tertua bila total melebihi batas; foto 1 hari tidak
const besar = 40 * 1048576, q = (i) => '2026-12/' + crypto.createHash('md5').update('kuota' + i).digest('hex') + '_abcd1234.webp';
for (let i = 0; i < 4; i++) { await pool.query("insert into storage.objects(bucket_id,name,metadata,created_at) values ('dco-foto',$1,$2,now()-$3::interval)", [q(i), JSON.stringify({ size: besar }), i < 3 ? (12 - i) + ' days' : '1 day']);
  await pool.query("insert into dco.foto_drive(path,file_id,bytes,at) values ($1,$2,$3,now()-interval '2 hours')", [q(i), 'file_kuota_000' + i, besar]); }
await pool.query("insert into dco.config values ('otomatis','{\"fotoMB\":100}') on conflict (key) do update set value=excluded.value");
const lp = await rpc('dco_drive_lepas', { p_kunci: setup.kunci }); const kuota = lp.foto.filter((x) => x.startsWith('2026-12/'));
cek(kuota.length === 2 && kuota[0] === q(0) && kuota[1] === q(1), 'saat kuota terlampaui, foto tertua dilepas hanya sampai di bawah batas (' + kuota.length + ')');
// Foto yatim (tidak dipakai data apa pun): dibersihkan otomatis setelah 7 hari, yang baru dibiarkan
const y = (i) => '2026-12/' + crypto.createHash('md5').update('yatim' + i).digest('hex') + '_abcd1234.webp';
for (const [i, u] of [[0, '8 days'], [1, '2 days']]) await pool.query("insert into storage.objects(bucket_id,name,metadata,created_at) values ('dco-foto',$1,'{\"size\":1000}',now()-$2::interval)", [y(i), u]);
const yt = (await rpc('dco_drive_lepas', { p_kunci: setup.kunci })).foto;
cek(yt.includes(y(0)) && !yt.includes(y(1)), 'foto yatim lebih dari 7 hari dibersihkan, yang baru dibiarkan');
await pool.query("delete from storage.objects where name like '2026-12/%'"); await pool.query("delete from dco.foto_drive where file_id like 'file_kuota%'"); await pool.query("delete from dco.config where key='otomatis'");
cek(semua(akar).length === files.length, 'jalan ulang tidak membuat file ganda');
rusak = true; await pool.query("update dco.arsip set versi = versi + 1 where id = (select min(id) from dco.arsip where n > 0)"); let galat = ''; try { jalan('jalankan'); } catch (e) { galat = e.message; }
st = await rpc('dco_arsip_status', { p_token: tok }); cek(/tidak cocok/.test(galat) && st.arsip.filter((a) => !a.drive).length === 1 && st.log.some((l) => l.kejadian === 'DRIVE GAGAL'), 'file rusak di Drive terdeteksi, dicatat, dan tidak dianggap berhasil');
rusak = false; jalan('jalankan'); st = await rpc('dco_arsip_status', { p_token: tok }); cek(st.arsip.every((a) => a.drive), 'percobaan berikutnya berhasil');
await pool.end(); console.log(gagal ? gagal + ' GAGAL' : 'Semua uji Drive lulus'); process.exit(gagal ? 1 : 0);
