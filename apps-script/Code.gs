/**
 * Backup otomatis Daily Commercial Operation ke Google Drive (v10.6).
 *
 * Cara pakai (sekali saja): buka aplikasi > Pengaturan > Backup & Arsip > "Backup otomatis ke Google Drive" > Salin kode,
 * tempel di script.google.com (akun pemilik folder Drive), lalu jalankan fungsi "setup".
 * Setelah itu fungsi "jalankan" berjalan sendiri tiap 1 jam, atau tiap 10 menit selama masih ada foto yang menunggu:
 *   1. Arsip Data/<Tahun>/<Bulan>/<Toko>/*.csv   data bulan lama, dibaca ulang & dicocokkan MD5 dengan database
 *   2. Backup Harian/<Tanggal>/*.csv             salinan seluruh data aktif, 14 hari terakhir
 *   3. Foto/<Tahun>/<Bulan>/*                    salinan foto bukti; foto dilepas dari Supabase setelah isi salinannya cocok
 * Agar penyalinan cepat: di editor Apps Script tekan tanda + di samping "Layanan", pilih "Drive API", lalu Tambahkan.
 * Tanpa itu penyalinan tetap jalan, tetapi satu per satu.
 */
var SUPABASE_URL = '__SUPABASE_URL__';
var SUPABASE_KEY = '__SUPABASE_KEY__';
var KUNCI = '__KUNCI__';

var BATAS_MS = 200 * 1000;      // satu kali jalan terjadwal maksimal ± 3,5 menit (batas Google 6 menit)
var BATAS_HARI_MS = 70 * 60000; // total waktu jadwal per hari; kuota Google 90 menit (Gmail) atau 6 jam (Workspace)
var SIMPAN_HARIAN = 14;         // jumlah hari Backup Harian yang disimpan
var BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
var mulai_ = 0, batas_ = BATAS_MS, cepat_ = true;

function setup() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'jalankan') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('jalankan').timeBased().everyMinutes(10).create();
  jalankan();
}

// e hanya ada bila dipanggil jadwal; dijalankan manual = langsung kerja tanpa menunggu giliran
function jalankan(e) {
  var kunci = LockService.getScriptLock();
  if (!kunci.tryLock(1000)) return;
  var prop = PropertiesService.getScriptProperties(), st = JSON.parse(prop.getProperty('jadwal') || '{}'), hari = new Date().toISOString().slice(0, 10);
  mulai_ = Date.now(); batas_ = e ? BATAS_MS : 270 * 1000;
  if (st.hari !== hari) { st.hari = hari; st.pakai = 0; }
  if (e) {
    var hemat = st.pakai > BATAS_HARI_MS;
    if ((hemat || !st.lanjut) && mulai_ - (st.akhir || 0) < 55 * 60000) { kunci.releaseLock(); return; }
    if (hemat) batas_ = 20 * 1000;
  }
  var hasil = { arsip: 0, harian: 0, foto: 0, lepas: 0, lanjut: false }, galat = null, teks = [];
  // satu bagian gagal tidak menghentikan bagian lain
  var coba = function (f) { try { f(); } catch (x) { galat = galat || x; } };
  try {
    var kerja = rpc_('dco_drive_mulai', {}), akar = DriveApp.getFolderById(kerja.folder);
    coba(function () { hasil.arsip = arsip_(akar, kerja.arsip); });
    coba(function () { hasil.harian = harian_(akar, kerja.hari, kerja.tabel); });
    coba(function () { foto_(akar, hasil); });
    if (hasil.arsip) teks.push(hasil.arsip + ' file arsip');
    if (hasil.harian) teks.push('backup harian ' + kerja.hari);
    if (hasil.foto) teks.push(hasil.foto + ' foto disalin' + (cepat_ ? '' : ' (mode lambat: tambahkan layanan Drive API di Apps Script)'));
    if (hasil.lepas) teks.push(hasil.lepas + ' foto dilepas dari Supabase');
    if (hasil.tertutup) teks.push('foto BELUM dilepas karena folder Drive belum bisa dilihat lewat link');
    if (galat) throw galat;
    rpc_('dco_drive_catat', { p_gagal: false, p_pesan: teks.length ? teks.join(', ') : 'Semua sudah tersimpan di Drive' });
  } catch (x) {
    var pesan = String(x && x.message || x);
    try { rpc_('dco_drive_catat', { p_gagal: true, p_pesan: teks.concat(pesan).join(', ') }); } catch (y) { /* server tidak terjangkau */ }
    if (!/too many times|quota/i.test(pesan)) throw x;   // kuota harian Google habis: dilanjutkan otomatis pada jadwal berikutnya
  } finally {
    st.akhir = Date.now(); st.lanjut = hasil.lanjut; if (e) st.pakai += st.akhir - mulai_;
    prop.setProperty('jadwal', JSON.stringify(st));
    kunci.releaseLock();
  }
  return hasil;
}

// ---------- 1. Arsip bulanan ----------
function arsip_(akar, daftar) {
  var n = 0;
  for (var i = 0; i < daftar.length && !habis_(); i++) {
    var a = daftar[i], isi = rpc_('dco_drive_isi', { p_id: a.id });
    var f = folder_(akar, ['Arsip Data', a.bulan.slice(0, 4), namaBulan_(a.bulan), a.toko]);
    var baru = simpan_(f, a.jenis + '_' + a.toko.replace(/[^A-Za-z0-9]+/g, '-') + '_' + a.bulan + '.csv', isi);
    var r = rpc_('dco_drive_selesai', { p_id: a.id, p_versi: isi.versi, p_file: baru.file.getId(), p_url: baru.file.getUrl(), p_md5: baru.md5 });
    if (!r.ok) continue;
    if (a.file && a.file !== baru.file.getId()) { try { DriveApp.getFileById(a.file).setTrashed(true); } catch (e) { /* file versi lama sudah tidak ada */ } }
    n++;
  }
  return n;
}

// ---------- 2. Backup harian data aktif ----------
function harian_(akar, hari, tabel) {
  var prop = PropertiesService.getScriptProperties(), st = JSON.parse(prop.getProperty('harian') || '{}');
  if (st.hari !== hari) st = { hari: hari, i: 0 };
  if (st.i >= tabel.length) return 0;
  var f = folder_(akar, ['Backup Harian', hari]);
  while (st.i < tabel.length && !habis_()) {
    var t = tabel[st.i], isi = rpc_('dco_drive_isi', { p_tabel: t });
    simpan_(f, t + '.csv', isi);
    st.i++; prop.setProperty('harian', JSON.stringify(st));
  }
  if (st.i < tabel.length) return 0;
  // Buang (ke Sampah Drive) hanya folder tanggal yang lebih lama dari SIMPAN_HARIAN hari
  var batas = new Date(new Date(hari + 'T00:00:00Z').getTime() - SIMPAN_HARIAN * 86400000).toISOString().slice(0, 10);
  var it = folder_(akar, ['Backup Harian']).getFolders();
  while (it.hasNext()) { var x = it.next(); if (/^\d{4}-\d{2}-\d{2}$/.test(x.getName()) && x.getName() <= batas) x.setTrashed(true); }
  return 1;
}

// ---------- 3. Foto ----------
// Salin lalu langsung lepas, bergantian, supaya Supabase berkurang sejak putaran pertama
function foto_(akar, hasil) {
  var gagal = 0;
  hasil.tertutup = !terlihat_(akar);
  if (!hasil.tertutup) hasil.lepas += lepas_();
  while (!habis_()) {
    var daftar = rpc_('dco_drive_foto', { p_limit: 200, p_lewati: gagal }).foto;
    if (!daftar.length) return;
    while (daftar.length && !habis_()) {
      var grup = [], besar = 0;   // maksimal 20 file atau 15 MB sekali kirim
      while (daftar.length && grup.length < 20 && (!grup.length || besar + Number(daftar[0].bytes) < 15e6)) { besar += Number(daftar[0].bytes); grup.push(daftar.shift()); }
      var item = salin_(akar, grup), ok = item.length ? rpc_('dco_drive_foto_ok', { p_items: item }).tercatat : 0;
      hasil.foto += ok; gagal += grup.length - ok;
    }
    if (!hasil.tertutup) hasil.lepas += lepas_();
  }
  hasil.lanjut = true;
}
// Setelah dilepas, aplikasi membuka foto dari Drive. Itu hanya bisa bila folder dapat dilihat lewat link.
function terlihat_(akar) {
  try { var a = akar.getSharingAccess(); return a === DriveApp.Access.ANYONE_WITH_LINK || a === DriveApp.Access.ANYONE; } catch (e) { return false; }
}
// Hasil hanya berisi foto yang ukuran DAN MD5-nya di Drive sama dengan file asli di Supabase
function salin_(akar, grup) {
  var res = UrlFetchApp.fetchAll(grup.map(function (g) { return { url: SUPABASE_URL + '/storage/v1/object/public/dco-foto/' + g.path, muteHttpExceptions: true }; })), antre = [], item = [];
  grup.forEach(function (g, k) {
    if (res[k].getResponseCode() !== 200) return;
    var isi = res[k].getBlob().getBytes(), b = g.path.slice(0, 7);
    if (isi.length !== Number(g.bytes)) return;
    antre.push({ path: g.path, nama: g.path.slice(8), mime: g.mime || 'application/octet-stream', isi: isi, md5: md5_(isi), folder: folder_(akar, ['Foto', b.slice(0, 4), namaBulan_(b)]) });
  });
  var terima = function (x, id, ukuran, md5) {
    if (Number(ukuran) === x.isi.length && md5 === x.md5) item.push({ path: x.path, file: id, bytes: x.isi.length });
    else DriveApp.getFileById(id).setTrashed(true);
  };
  for (var n = 0; cepat_ && antre.length && n < 4; n++) {
    if (n) Utilities.sleep(Math.pow(2, n) * 1000 + Math.floor(Math.random() * 1000));
    var sisa = [], jawab = UrlFetchApp.fetchAll(antre.map(kirim_));
    antre.forEach(function (x, k) {
      var kode = jawab[k].getResponseCode(), teks = jawab[k].getContentText();
      if (kode === 200) { var f = JSON.parse(teks); terima(x, f.id, f.size, f.md5Checksum); return; }
      if (kode === 401 || (kode === 403 && !/rate ?limit/i.test(teks))) cepat_ = false;   // layanan Drive API belum ditambahkan
      sisa.push(x);
    });
    antre = sisa;
  }
  if (!cepat_) antre.forEach(function (x) {
    if (habis_()) return;
    var f = x.folder.createFile(Utilities.newBlob(x.isi, x.mime, x.nama));
    terima(x, f.getId(), f.getSize(), md5_(f.getBlob().getBytes()));
  });
  return item;
}
function kirim_(x) {
  var batas = 'dco' + x.md5, kepala = '--' + batas + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + JSON.stringify({ name: x.nama, parents: [x.folder.getId()] })
    + '\r\n--' + batas + '\r\nContent-Type: ' + x.mime + '\r\n\r\n';
  return { url: 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id,size,md5Checksum', method: 'post', contentType: 'multipart/related; boundary=' + batas,
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, payload: Utilities.newBlob(kepala).getBytes().concat(x.isi, Utilities.newBlob('\r\n--' + batas + '--').getBytes()), muteHttpExceptions: true };
}
function lepas_() {
  var n = 0;
  for (var i = 0; i < 10 && !habis_(); i++) {
    var daftar = rpc_('dco_drive_lepas', {}).foto;
    if (!daftar.length) break;
    var r = UrlFetchApp.fetch(SUPABASE_URL + '/storage/v1/object/dco-foto', { method: 'delete', contentType: 'application/json', headers: kepala_(), payload: JSON.stringify({ prefixes: daftar }), muteHttpExceptions: true });
    if (r.getResponseCode() >= 300) throw new Error('Storage menolak pelepasan foto: ' + r.getContentText().slice(0, 200));
    n += rpc_('dco_drive_lepas_ok', {}).dilepas;
  }
  return n;
}

// ---------- Pembantu ----------
function habis_() { return Date.now() - mulai_ > batas_; }
function kepala_() { return { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + SUPABASE_KEY }; }
function rpc_(fn, isi) {
  isi.p_kunci = KUNCI;
  var r = UrlFetchApp.fetch(SUPABASE_URL + '/rest/v1/rpc/' + fn, { method: 'post', contentType: 'application/json', headers: kepala_(), payload: JSON.stringify(isi), muteHttpExceptions: true });
  var teks = r.getContentText();
  if (r.getResponseCode() >= 300) { var p = teks; try { p = JSON.parse(teks).message || teks; } catch (e) { /* bukan JSON */ } throw new Error(String(p).slice(0, 300)); }
  return JSON.parse(teks);
}
function namaBulan_(b) { return b.slice(5, 7) + ' - ' + (BULAN[Number(b.slice(5, 7)) - 1] || 'Lainnya'); }
var folderCache_ = {};
function folder_(akar, jalur) {
  var f = akar, k = '';
  jalur.forEach(function (nama) {
    k += '/' + nama;
    if (!folderCache_[k]) { var it = f.getFoldersByName(nama); folderCache_[k] = it.hasNext() ? it.next() : f.createFolder(nama); }
    f = folderCache_[k];
  });
  return f;
}
// File baru dibuat lalu DIBACA ULANG dari Drive; file lama bernama sama baru dibuang bila isinya cocok
function simpan_(folder, nama, isi) {
  var lama = [], it = folder.getFilesByName(nama); while (it.hasNext()) lama.push(it.next());
  var file = folder.createFile(Utilities.newBlob(isi.csv, 'text/csv', nama));
  var md5 = md5_(file.getBlob().getBytes());
  if (md5 !== isi.md5) { file.setTrashed(true); throw new Error('Isi ' + nama + ' di Drive tidak cocok dengan database'); }
  lama.forEach(function (x) { x.setTrashed(true); });
  return { file: file, md5: md5 };
}
function md5_(bytes) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, bytes).map(function (b) { return ('0' + ((b + 256) % 256).toString(16)).slice(-2); }).join('');
}
