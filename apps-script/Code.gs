/**
 * Backup otomatis Daily Commercial Operation ke Google Drive (v10.6).
 *
 * Cara pakai (sekali saja): buka aplikasi > Pengaturan > Backup > "Backup otomatis ke Google Drive" > Salin kode,
 * tempel di script.google.com (akun pemilik folder Drive), lalu jalankan fungsi "setup".
 * Setelah itu fungsi "jalankan" berjalan sendiri tiap 1 jam:
 *   1. Arsip Data/<Tahun>/<Bulan>/<Toko>/*.csv   data bulan lama, dibaca ulang & dicocokkan MD5 dengan database
 *   2. Backup Harian/<Tanggal>/*.csv             salinan seluruh data aktif, 14 hari terakhir
 *   3. Foto/<Tahun>/<Bulan>/*                    salinan foto bukti; foto lama di Supabase baru dilepas setelah salinannya cocok
 */
var SUPABASE_URL = '__SUPABASE_URL__';
var SUPABASE_KEY = '__SUPABASE_KEY__';
var KUNCI = '__KUNCI__';

var BATAS_MS = 200 * 1000;      // satu kali jalan maksimal ± 3,5 menit; 24x sehari tetap di bawah kuota pemicu Apps Script (90 menit/hari)
var SIMPAN_HARIAN = 14;         // jumlah hari Backup Harian yang disimpan
var BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
var mulai_ = 0;

function setup() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'jalankan') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('jalankan').timeBased().everyHours(1).create();
  jalankan();
}

function jalankan() {
  var kunci = LockService.getScriptLock();
  if (!kunci.tryLock(1000)) return;
  mulai_ = Date.now();
  var hasil = { arsip: 0, harian: 0, foto: 0, lepas: 0 };
  try {
    var kerja = rpc_('dco_drive_mulai', {}), akar = DriveApp.getFolderById(kerja.folder);
    hasil.arsip = arsip_(akar, kerja.arsip);
    hasil.harian = harian_(akar, kerja.hari, kerja.tabel);
    hasil.foto = foto_(akar);
    hasil.lepas = lepas_();
    var teks = [];
    if (hasil.arsip) teks.push(hasil.arsip + ' file arsip');
    if (hasil.harian) teks.push('backup harian ' + kerja.hari);
    if (hasil.foto) teks.push(hasil.foto + ' foto disalin');
    if (hasil.lepas) teks.push(hasil.lepas + ' foto lama dilepas dari Supabase');
    rpc_('dco_drive_catat', { p_gagal: false, p_pesan: teks.length ? teks.join(', ') : 'Semua sudah tersimpan di Drive' });
  } catch (e) {
    try { rpc_('dco_drive_catat', { p_gagal: true, p_pesan: String(e && e.message || e) }); } catch (x) { /* server tidak terjangkau */ }
    throw e;
  } finally { kunci.releaseLock(); }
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
function foto_(akar) {
  var n = 0, gagal = 0;
  while (!habis_()) {
    var daftar = rpc_('dco_drive_foto', { p_limit: 60, p_lewati: gagal }).foto;
    if (!daftar.length) break;
    for (var i = 0; i < daftar.length && !habis_(); i += 10) {
      var grup = daftar.slice(i, i + 10), item = [];
      var res = UrlFetchApp.fetchAll(grup.map(function (g) { return { url: SUPABASE_URL + '/storage/v1/object/public/dco-foto/' + g.path, muteHttpExceptions: true }; }));
      grup.forEach(function (g, k) {
        if (res[k].getResponseCode() !== 200) return;
        var blob = res[k].getBlob();
        if (blob.getBytes().length !== Number(g.bytes)) return;
        var b = g.path.slice(0, 7), f = folder_(akar, ['Foto', b.slice(0, 4), namaBulan_(b)]);
        var file = f.createFile(blob.setName(g.path.slice(8)));
        item.push({ path: g.path, file: file.getId(), bytes: file.getSize() });
      });
      var ok = item.length ? rpc_('dco_drive_foto_ok', { p_items: item }).tercatat : 0;
      n += ok; gagal += grup.length - ok;
    }
  }
  return n;
}
function lepas_() {
  var n = 0;
  for (var i = 0; i < 10 && !habis_(); i++) {
    var daftar = rpc_('dco_drive_lepas', {}).foto;
    if (!daftar.length) break;
    var r = UrlFetchApp.fetch(SUPABASE_URL + '/storage/v1/object/dco-foto', { method: 'delete', contentType: 'application/json', headers: kepala_(), payload: JSON.stringify({ prefixes: daftar }), muteHttpExceptions: true });
    if (r.getResponseCode() >= 300) throw new Error('Storage menolak pelepasan foto: ' + r.getContentText().slice(0, 200));
    var k = rpc_('dco_drive_lepas_ok', {}).dilepas; n += k;
    if (!k) break;
  }
  return n;
}

// ---------- Pembantu ----------
function habis_() { return Date.now() - mulai_ > BATAS_MS; }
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
