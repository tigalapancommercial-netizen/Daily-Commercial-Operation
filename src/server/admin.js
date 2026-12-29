// Port Code.gs v6: Foto, Pengaturan, Toko & User, Backup/Arsip/Hapus, Sinkron Rekap Masalah
import { rpc, toCamel, SUPABASE_URL, SUPABASE_KEY, uploadPhoto, removePhotos, photoUrl, STORAGE_PATH_RE, IMAGE_PATH_RE, storageError } from '../db.js';
import { DEFAULT_CFG, SCHEMA, TOKO_AWAL, SRC_MASALAH_ID, keys_, now_, stamp_, parseTglId_, mustMgr_, mustMaster_ } from './util.js';
import { getCfg_ } from './core.js';
import { buildXlsx, inspectXlsx, xlsxText, u8ToB64, b64ToU8, sha256Hex, downloadBytes } from '../xlsx.js';

// ================= FOTO =================
export async function uploadFoto_(ctx, dataUrl) { return { id: await uploadPhoto(ctx.token, dataUrl) }; }
export async function fotoB64_(id) {
  id = String(id || '');
  if (!IMAGE_PATH_RE.test(id)) return '';   // hanya foto (PDF/Excel tidak bisa disisipkan sebagai gambar); ID Drive lama: tampil via thumbnail Drive; tidak bisa diambil dari browser
  try {
    const res = await fetch(photoUrl(id)); if (!res.ok) return '';
    const blob = await res.blob();
    return await new Promise((ok) => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result || '')); fr.onerror = () => ok(''); fr.readAsDataURL(blob); });
  } catch (e) { return ''; }
}

// ================= PENGATURAN =================
export async function cfgSave_(ctx, key, value) {
  mustMaster_(ctx.me); if (!(key in DEFAULT_CFG)) throw new Error('Key tidak dikenal: ' + key);
  await ctx.save('CONFIG', [{ key, value: JSON.stringify(value) }], 'upsert');
  return getCfg_(ctx);
}
// Foto contoh laporan (v10.8): { 'WEEKLY_GENSET:oil': { foto, ket }, 'DSO:FD-001': {...} }. Digabung dengan data terbaru agar perubahan Master lain tidak tertimpa.
export async function contohSave_(ctx, p) {
  mustMaster_(ctx.me); const key = String(p.key || '');
  if (!/^(WEEKLY_SALES|MONTHLY_SALES|WEEKLY_GENSET|MONTHLY_APAR|DSO):[\w-]{1,40}$/.test(key)) throw new Error('Contoh tidak dikenal');
  if (p.foto && !IMAGE_PATH_RE.test(p.foto)) throw new Error('Foto contoh tidak valid');
  const c = Object.assign({}, (await getCfg_(ctx)).contoh), x = Object.assign({}, c[key]), def = (await ctx.read('FORM_DEF')).map((d) => 'DSO:' + d.id);
  if (p.foto != null) x.foto = p.foto; if (p.ket != null) x.ket = String(p.ket).slice(0, 200);
  ['foto', 'ket'].forEach((k) => { if (!x[k]) delete x[k]; });
  if (Object.keys(x).length) c[key] = x; else delete c[key];
  Object.keys(c).forEach((k) => { if (k.indexOf('DSO:') === 0 && def.indexOf(k) < 0) delete c[k]; });   // item form sudah dihapus
  await ctx.save('CONFIG', [{ key: 'contoh', value: JSON.stringify(c) }], 'upsert');
  return c;
}
export async function defSave_(ctx, type, d) {
  mustMaster_(ctx.me); d = d || {}; if (['FORM_DEF', 'VISIT_DEF'].indexOf(type) < 0) throw new Error('Tipe salah');
  const keys = keys_(type), r = {};
  keys.forEach((k) => { r[k] = d[k] != null ? d[k] : ''; });
  if (!r.label) throw new Error('Label wajib diisi');
  r.aktif = r.aktif === 'N' ? 'N' : 'Y';
  if (type === 'FORM_DEF') { r.multi = r.multi === 'Y' ? 'Y' : 'N'; r.wajib = r.wajib === 'N' ? 'N' : 'Y'; r.urutan = Number(r.urutan) || 99; }
  let saved = (await ctx.save(type, [r], 'upsert'))[0];
  if (type === 'VISIT_DEF' && !saved.kode) saved = (await ctx.save(type, [{ id: saved.id, kode: saved.id }], 'update'))[0];
  return saved;
}
export async function defHapus_(ctx, type, id) { mustMaster_(ctx.me); if (['FORM_DEF', 'VISIT_DEF'].indexOf(type) < 0) throw new Error('Tipe salah'); if (id) await ctx.del(type, [id]); return { ok: true }; }

// ================= TOKO & USER =================
export async function addToko_(ctx, nama, area) { mustMaster_(ctx.me); const r = await ctx.call('dco_toko_add', { p_nama: nama || '', p_area: area || '' }); ctx.invalidate('TOKO'); ctx.invalidate('USERS'); return r; }
export async function tokoBuka_(ctx, toko, buka) { mustMaster_(ctx.me); const r = await ctx.call('dco_toko_buka', { p_toko: toko || '', p_buka: buka || '' }); ctx.invalidate('TOKO'); return r; }
export async function tokoSave_(ctx, p) {
  mustMaster_(ctx.me);
  if (!(await ctx.read('TOKO')).some((t) => t.nama === p.nama)) throw new Error('Toko tidak ditemukan');
  await ctx.save('TOKO', [{ nama: p.nama, area: p.area || '', aktif: p.aktif === 'N' ? 'N' : 'Y' }], 'update');
  return { ok: true };
}
export async function userSave_(ctx, p) {
  mustMaster_(ctx.me);
  return ctx.call('dco_user_save', { p: { username: p.username || '', pin: p.pin ? String(p.pin) : '', role: p.role || '', toko: p.toko || '', nama: p.nama || '', email: p.email || '' } });
}
export async function hapusUser_(ctx, username) { mustMaster_(ctx.me); return ctx.call('dco_user_delete', { p_username: username || '' }); }
export async function gantiPin_(ctx, pinLama, pinBaru) { return ctx.call('dco_change_pin', { p_old: String(pinLama || ''), p_new: String(pinBaru || '') }); }

// ================= BACKUP (file Excel tersimpan di Supabase) & HAPUS =================
const ARSIP_TYPES = ['CEKLIS', 'DSO', 'MASALAH', 'TUGAS'];
const BACKUP_TYPES = ['MASALAH', 'TUGAS', 'CEKLIS', 'DSO', 'VISIT', 'VISIT_ISSUE', 'JADWAL', 'ISSUE'];
function archiveTypes_(scope) { if (scope === 'SEMUA') return BACKUP_TYPES.slice(); if (BACKUP_TYPES.indexOf(scope) < 0) throw new Error('Jenis data tidak valid'); return scope === 'VISIT' ? ['VISIT', 'VISIT_ISSUE'] : [scope]; }
export async function archivePreview_(ctx, scope, from, to) {
  mustMaster_(ctx.me); if (from && to && from > to) throw new Error('Tanggal Dari tidak boleh melebihi Sampai');
  return ctx.call('dco_archive_preview', { p_types: archiveTypes_(scope), p_from: from || '', p_to: to || '' });
}
const isOpen_ = (r) => r.status !== 'Selesai' && r.status !== 'Dibatalkan';
const kataKonfirmasi_ = (s) => String(s || '').trim().toUpperCase().replace(/\s+/g, ' ');
// opt.skipOpen: mode arsip tetap jalan; masalah/tugas/issue yang masih open (dan visit yang issue-nya open) TETAP aktif
export async function backup_(ctx, scope, from, to, hapus, opt) {
  const me = ctx.me; mustMaster_(me); if (from && to && from > to) throw new Error('Rentang tanggal salah: "Dari" melewati "Sampai"');
  const skipOpen = !!(opt && opt.skipOpen);
  const types = archiveTypes_(scope), raw = await ctx.call('dco_archive_rows', { p_types: types, p_from: from || '', p_to: to || '' });
  // Mode salin: data bulan lama yang sudah pindah ke arsip otomatis ikut disalin (tanpa rentang = seluruh arsip)
  if (!hapus) for (const t of types.filter((x) => ARSIP_TYPES.indexOf(x) >= 0)) {
    const old = (await ctx.read(t, { from: from || '', to: to || '', arsip: true })).filter((r) => r.arsip);
    raw[t] = old.map((r) => { delete r.arsip; return r; }).concat(raw[t] || []);
  }
  const plans = {}, counts = {}; let total = 0;
  types.forEach((t) => { plans[t] = (raw[t] || []).map(toCamel); counts[t] = plans[t].length; total += counts[t]; });
  if (!total) throw new Error('Tidak ada data untuk periode yang dipilih');
  // Baris yang tidak boleh diarsipkan karena masih open/pending
  const keep = {}, kept = {};
  if (hapus) {
    ['MASALAH', 'TUGAS', 'VISIT_ISSUE', 'ISSUE'].forEach((t) => { if (plans[t]) keep[t] = new Set(plans[t].filter(isOpen_).map((r) => String(r.id))); });
    if (plans.VISIT && plans.VISIT.length) {
      const openVisit = new Set((await ctx.read('VISIT_ISSUE', { belumTuntas: true })).filter(isOpen_).map((i) => String(i.visitId)));
      keep.VISIT = new Set(plans.VISIT.filter((v) => openVisit.has(String(v.id))).map((v) => String(v.id)));
    }
    Object.keys(keep).forEach((t) => { if (keep[t].size) kept[t] = keep[t].size; });
    if (Object.keys(kept).length && !skipOpen) {
      throw new Error('Tidak boleh mengarsipkan data yang masih open/pending (' + Object.keys(kept).map((t) => t + ': ' + kept[t]).join(', ') + '). Selesaikan dulu, pilih mode Salin saja, atau arsipkan yang sudah selesai saja.');
    }
  }
  const name = 'BACKUP_' + scope + '_' + (from || 'AWAL') + '_sd_' + (to || 'AKHIR') + '_' + stamp_();
  const info = [['Backup', name], ['Dibuat', now_()], ['Oleh', me.nama], ['Scope', scope], ['Rentang', (from || 'awal') + ' sampai ' + (to || 'akhir')],
    ['Mode', hapus ? 'ARSIP (hapus data aktif setelah verifikasi)' : 'SALIN SAJA'], ['Jumlah baris', String(total)]];
  if (Object.keys(kept).length) info.push(['Tetap aktif (masih open)', Object.keys(kept).map((t) => t + ': ' + kept[t]).join(', ')]);
  const sheets = [{ name: 'INFO', rows: info }];
  types.forEach((t) => { const keys = keys_(t); sheets.push({ name: t, rows: [SCHEMA[t].map((c) => c[1])].concat(plans[t].map((r) => keys.map((k) => (r[k] == null ? '' : r[k])))) }); });
  const file = buildXlsx(sheets);
  // Verifikasi isi file SEBELUM disimpan / sebelum data aktif dihapus (jumlah, ID awal & akhir)
  const chk = inspectXlsx(file);
  types.forEach((t) => {
    const n = plans[t].length, c = chk[t];
    if (!c || c.rows !== n) throw new Error('Verifikasi backup gagal untuk ' + t + '; tidak ada data aktif yang dihapus');
    if (n && String(c.firstId) !== String(plans[t][0].id)) throw new Error('ID awal backup ' + t + ' tidak cocok');
    if (n && String(c.lastId) !== String(plans[t][n - 1].id)) throw new Error('ID akhir backup ' + t + ' tidak cocok');
  });
  const hash = await sha256Hex(file);
  const saved = await ctx.call('dco_backup_save', { p_nama: name, p_info: { scope, from: from || '', to: to || '', counts, total, kept, mode: hapus ? 'ARSIP' : 'SALIN' }, p_b64: u8ToB64(file) });
  if (saved.sha256 !== hash || saved.size !== file.length) throw new Error('Verifikasi backup tersimpan gagal; tidak ada data aktif yang dihapus');
  // Foto data yang diarsipkan: disimpan untuk file backup (default) atau ikut dihapus (opt.hapusFoto)
  const hapusFoto = !!(hapus && opt && opt.hapusFoto);
  const keepList = hapus && !hapusFoto ? photoPathsIn_(JSON.stringify(plans)) : [];
  await ctx.call('dco_backup_keep', { p_id: saved.id, p_photos: keepList }).catch(() => null);
  let deleted = {}, fotoDihapus = 0;
  if (hapus) {
    const ids = {}; let nDel = 0;
    types.forEach((t) => { ids[t] = plans[t].filter((r) => !(keep[t] && keep[t].has(String(r.id)))).map((r) => r.id); nDel += ids[t].length; });
    if (nDel) {
      const r = await ctx.call('dco_archive_delete', { p_types: types, p_from: from || '', p_to: to || '', p_ids: ids, p_block_open: true, p_collect_photos: hapusFoto, p_confirm: '' });
      deleted = r.deleted || {};
      if (hapusFoto) fotoDihapus = await removePhotos(r.photos || []);
    }
    types.forEach((t) => ctx.invalidate(t));
  }
  return { id: saved.id, nama: name, url: '#dco-backup:' + saved.id, size: saved.size, counts, total, deleted, kept, dihapus: !!hapus,
    fotoDisimpan: keepList.length, fotoDihapus };
}
export async function backupList_(ctx) {
  mustMaster_(ctx.me);
  return (await ctx.call('dco_backup_list')).map((b) => ({ nama: b.nama, url: '#dco-backup:' + b.id, tgl: b.tgl, id: b.id, size: b.size, oleh: b.oleh || '', info: b.info || {} }));
}
export async function backupDelete_(ctx, id) {
  mustMaster_(ctx.me); if (!Number(id)) throw new Error('ID backup tidak valid');
  return ctx.call('dco_backup_delete', { p_id: Number(id) });
}
export async function downloadBackup(token, id) {
  const b = await rpc('dco_backup_get', { p_token: token, p_id: Number(id) });
  const u8 = b64ToU8(b.b64);
  if ((await sha256Hex(u8)) !== b.sha256) throw new Error('File backup rusak (checksum tidak cocok)');
  downloadBytes(u8, b.nama + '.xlsx');
  return b.nama;
}
export async function wipe_(ctx, scope, from, to, hapusFoto, confirm, allTime) {
  mustMaster_(ctx.me); confirm = kataKonfirmasi_(confirm);
  if (confirm !== 'HAPUS PERMANEN') throw new Error('Ketik HAPUS PERMANEN untuk konfirmasi');
  if (!from && !to && !allTime) throw new Error('Pilih rentang tanggal atau konfirmasi semua waktu');
  if (from && to && from > to) throw new Error('Rentang tanggal salah');
  const types = archiveTypes_(scope);
  hapusFoto = hapusFoto !== false;
  const r = await ctx.call('dco_archive_delete', { p_types: types, p_from: from || '', p_to: to || '', p_ids: null, p_block_open: false, p_collect_photos: !!hapusFoto, p_confirm: confirm });
  types.forEach((t) => ctx.invalidate(t));
  const del = r.deleted || {}, photos = r.photos || [], trashed = hapusFoto ? await removePhotos(photos) : 0;
  return { jumlah: types.reduce((a, t) => a + (del[t] || 0), 0), byType: types.map((t) => ({ type: t, count: del[t] || 0 })), fotoTrashed: trashed, fotoErrors: Math.max(0, photos.length - trashed) };
}

// ================= SINKRON REKAP MASALAH (sheet sumber REKAP GLOBAL) =================
function parseCsv(text) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
    else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
async function sourceValues_() {
  const key = import.meta.env.VITE_GOOGLE_API_KEY;
  const sheet = 'REKAP GLOBAL';
  try {
    if (key) {
      const res = await fetch('https://sheets.googleapis.com/v4/spreadsheets/' + SRC_MASALAH_ID + '/values/' + encodeURIComponent(sheet) + '?valueRenderOption=FORMATTED_VALUE&key=' + encodeURIComponent(key));
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return (await res.json()).values || [];
    }
    const res = await fetch('https://docs.google.com/spreadsheets/d/' + SRC_MASALAH_ID + '/gviz/tq?tqx=out:csv&headers=1&sheet=' + encodeURIComponent(sheet));
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const txt = await res.text();
    if (/^\s*</.test(txt)) throw new Error('bukan CSV');
    return parseCsv(txt);
  } catch (e) {
    throw new Error('Sheet sumber Rekap Masalah tidak bisa dibaca (' + (e.message || e) + '). Pastikan sheet dibagikan "Siapa saja yang memiliki link: Viewer" atau isi VITE_GOOGLE_API_KEY.');
  }
}
export async function syncMasalah_(ctx) {
  mustMgr_(ctx.me);
  const values = await sourceValues_(), keys = keys_('MASALAH'), current = await ctx.read('MASALAH', { arsip: true }), byOld = {};
  current.forEach((r) => { if (r.idLama) byOld[r.idLama] = r; });
  const fresh = [], update = [], seen = {}, now = now_();
  values.slice(1).forEach((v) => {
    const g = (i) => (v[i] == null ? '' : String(v[i]));
    const oldId = g(19).trim(), desc = g(6).trim();
    if (!oldId || !desc || seen[oldId]) return; seen[oldId] = true;
    const m = oldId.match(/^[TM](\d{2})-/), toko = m && TOKO_AWAL[+m[1] - 1] ? TOKO_AWAL[+m[1] - 1] : g(1).trim();
    const obj = { tanggal: parseTglId_(g(0)), toko, sesi: g(2), pemimpin: g(3), peserta: g(4), kategori: g(5) || 'Lainnya',
      masalah: g(6), akar: g(7), solusi: g(8), pic: g(9), dueDate: parseTglId_(g(10)), prioritas: g(11) || 'Sedang',
      status: g(12) || 'Open', progress: g(13) !== '' ? g(13).replace('%', '') : (g(12) === 'Selesai' ? 100 : 0), tglSelesai: parseTglId_(g(14)), update: g(15), linkBukti: g(16) };
    const existing = byOld[oldId];
    if (!existing) {
      const r = { id: '', validasi: '', validasiOleh: '', validasiTgl: '', fotoId: '', dibuatOleh: 'SYNC_SOURCE', updateTgl: now, updateOleh: 'SYNC_SOURCE', idLama: oldId };
      Object.keys(obj).forEach((k) => { r[k] = obj[k]; }); keys.forEach((k) => { if (r[k] == null) r[k] = ''; }); fresh.push(r); return;
    }
    if (existing.arsip) return;   // sudah diarsipkan otomatis
    if (existing.updateOleh !== 'MIGRASI' && existing.updateOleh !== 'SYNC_SOURCE') return;   // data yang sudah diedit di aplikasi tidak disentuh
    let diff = false; const u = { id: existing.id };
    Object.keys(obj).forEach((k) => { if (String(obj[k] || '') !== String(existing[k] || '')) { if (obj[k] !== '' || ['status', 'progress'].indexOf(k) >= 0) { u[k] = obj[k]; diff = true; } } });
    if (diff) { u.updateOleh = 'SYNC_SOURCE'; update.push(u); }
  });
  if (update.length) await ctx.save('MASALAH', update, 'update');
  if (fresh.length) await ctx.save('MASALAH', fresh, 'insert');
  return { added: fresh.length, updated: update.length, existing: current.length, sourceValid: Object.keys(seen).length };
}

// ================= v10: Kualitas Data & Galeri Bukti =================
export async function dataCheck_(ctx, from, to) { mustMgr_(ctx.me); return ctx.call('dco_data_check', { p_from: from || '', p_to: to || '' }); }
export async function fixDates_(ctx, type, ids) {
  mustMaster_(ctx.me); if (!ids || !ids.length) throw new Error('Tidak ada data terpilih');
  const r = await ctx.call('dco_fix_dates', { p_type: type, p_ids: ids }); ctx.invalidate(type); return r;
}
export async function photoList_(ctx, from, to, toko) {
  const rows = await ctx.call('dco_photo_list', { p_from: from || '', p_to: to || '', p_toko: toko || 'SEMUA' });
  return (rows || []).map((r) => {
    let ids = [];
    if (r.modul === 'DSO' || r.modul === 'Visit') { try { const o = JSON.parse(r.foto || '{}'); ids = Object.keys(o).map((k) => ({ k, v: o[k] })); } catch (e) { ids = []; } }
    else ids = String(r.foto || '').split(',').filter(Boolean).map((v) => ({ k: '', v }));
    const out = [];
    ids.forEach((x) => String(x.v || '').split(',').filter(Boolean).forEach((v) => out.push({ foto: v.trim(), item: x.k })));
    return Object.assign({}, r, { fotos: out });
  });
}

// ===================== v10.2: kebersihan Storage =====================
const PATH_G = /\d{4}-\d{2}\/[0-9a-f]{32}_[A-Za-z0-9]{4,16}\.(?:jpg|jpeg|png|webp|pdf|xlsx|xls|csv|docx|doc|pptx|txt)(?![A-Za-z0-9])/g;
export function photoPathsIn_(text) { return Array.from(new Set(String(text || '').match(PATH_G) || [])); }

// Antrean foto lama (baris dihapus / foto diganti) -> hapus filenya. Boleh dipanggil semua pengguna.
let gcBusy = false;
export async function photoGc_(ctx) {
  if (gcBusy) return { deleted: 0 };
  gcBusy = true; let deleted = 0;
  try {
    for (let i = 0; i < 10; i++) {
      const r = await ctx.call('dco_photo_gc', { p_limit: 300 });
      const list = (r && r.photos) || [];
      if (list.length) deleted += await removePhotos(list);
      if (!r || !r.remaining || !list.length) break;
    }
  } catch (e) { /* fungsi belum ada (SQL 010 belum dijalankan) -> abaikan */ } finally { gcBusy = false; }
  return { deleted };
}

export async function storageUsage_(ctx) { mustMaster_(ctx.me); return ctx.call('dco_storage_usage'); }

// Daftarkan foto milik backup lama (dibuat sebelum v10.2) agar link fotonya tidak ikut dibersihkan
async function registerOldBackups_(ctx, ids) {
  if (!ids || !ids.length) return 0;
  const info = {}; (await ctx.call('dco_backup_list')).forEach((b) => { info[b.id] = b.info || {}; });
  let n = 0;
  for (const id of ids) {
    const mode = (info[id] || {}).mode;
    let paths = [];
    if (mode !== 'SALIN') {
      const b = await ctx.call('dco_backup_get', { p_id: Number(id) });
      paths = photoPathsIn_(xlsxText(b64ToU8(b.b64)));
    }
    await ctx.call('dco_backup_keep', { p_id: Number(id), p_photos: paths }); n++;
  }
  return n;
}

// Bersihkan foto yatim (tidak dipakai data apa pun & bukan milik backup arsip), umur > 1 jam
export async function storageClean_(ctx) {
  mustMaster_(ctx.me);
  const u = await ctx.call('dco_storage_usage');
  const registered = await registerOldBackups_(ctx, (u.backups && u.backups.perlu_daftar) || []);
  const gc = await photoGc_(ctx);
  let deleted = gc.deleted, bytes = 0, failed = 0, err = '';
  for (let i = 0; i < 60; i++) {
    const r = await ctx.call('dco_storage_orphans', { p_bucket: 'dco-foto', p_limit: 200, p_min_age: 60, p_confirm: '' });
    const names = r.names || [];
    if (!names.length) break;
    const n = await removePhotos(names);
    deleted += n; if (n) bytes += Math.round(r.bytes * (n / names.length));
    if (n < names.length) { failed += names.length - n; err = storageError || 'Storage menolak penghapusan (izin hapus). Jalankan SQL 006 & 010 lagi.'; break; }
    if (!r.remaining) break;
  }
  return { deleted, bytes, failed, registered, error: err };
}

// Kosongkan bucket versi lama "store-evidence" (foto aplikasi sebelum v9, tidak dipakai aplikasi ini)
export async function storageLegacy_(ctx, confirm) {
  mustMaster_(ctx.me); confirm = kataKonfirmasi_(confirm);
  if (confirm !== 'HAPUS BUCKET LAMA') throw new Error('Ketik HAPUS BUCKET LAMA untuk konfirmasi');
  let deleted = 0, bytes = 0, err = '';
  for (let i = 0; i < 200; i++) {
    const r = await ctx.call('dco_storage_orphans', { p_bucket: 'store-evidence', p_limit: 500, p_min_age: 0, p_confirm: confirm });
    const names = r.names || [];
    if (!names.length) break;
    const n = await removePhotos(names, 'store-evidence');
    deleted += n; if (n) bytes += Math.round(r.bytes * (n / names.length));
    if (n < names.length) { err = storageError || 'Storage menolak penghapusan bucket lama. Jalankan SQL 010.'; break; }
    if (!r.remaining) break;
  }
  return { deleted, bytes, error: err };
}

// ===================== v10.4: kompres ulang lampiran lama =====================
export async function recompressList_(ctx, minKb, limit) { mustMaster_(ctx.me); return ctx.call('dco_recompress_list', { p_min_kb: Number(minKb) || 230, p_limit: Number(limit) || 20 }); }
// Foto baru (sudah dikompres & diunggah) menggantikan foto lama di semua data, lalu file lama dihapus
export async function replacePath_(ctx, oldId, dataUrl, before) {
  mustMaster_(ctx.me);
  const newId = await uploadPhoto(ctx.token, dataUrl);
  const after = Math.round(String(dataUrl).length * 0.75);
  const r = await ctx.call('dco_replace_path', { p_old: oldId, p_new: newId, p_hemat: Math.max(0, (Number(before) || 0) - after) });
  const removed = await removePhotos(r.trash || []);
  return { id: newId, rows: r.rows, removed };
}
export async function recompressSkip_(ctx, name) { mustMaster_(ctx.me); return ctx.call('dco_recompress_skip', { p_name: name }); }

// ===================== v10.6: arsip ringkas, pembersihan otomatis & Google Drive =====================
export async function autoRun_(ctx, paksa) { return ctx.call('dco_auto_run', { p_paksa: !!paksa }); }
export async function arsipStatus_(ctx) { mustMaster_(ctx.me); return ctx.call('dco_arsip_status'); }
export async function arsipKembalikan_(ctx, id) { mustMaster_(ctx.me); return ctx.call('dco_arsip_kembalikan', { p_id: Number(id) }); }
export async function driveSetup_(ctx, p) { mustMaster_(ctx.me); return ctx.call('dco_drive_setup', { p_folder: p.folder || '', p_aktif: !!p.aktif, p_kunci_baru: !!p.kunciBaru }); }
export async function driveScript_(ctx, kunci) {
  mustMaster_(ctx.me); if (!/^[0-9a-f]{64}$/.test(String(kunci || ''))) throw new Error('Kunci tidak valid');
  const kode = (await import('../../apps-script/Code.gs?raw')).default;
  return kode.replace('__SUPABASE_URL__', SUPABASE_URL).replace('__SUPABASE_KEY__', SUPABASE_KEY).replace('__KUNCI__', kunci);
}
export async function fotoLokasi_(ctx, paths) {
  const list = Array.from(new Set((paths || []).map(String))).filter((p) => STORAGE_PATH_RE.test(p)).slice(0, 1000);
  return list.length ? ctx.call('dco_foto_lokasi', { p_paths: list }) : {};
}
// Unduh satu bulan arsip sebagai Excel (semua jenis & toko)
export async function arsipExcel_(ctx, bulan) {
  mustMaster_(ctx.me); if (!/^\d{4}-\d{2}$/.test(String(bulan || ''))) throw new Error('Bulan tidak valid');
  const f = { from: bulan + '-01', to: bulan + '-31' }, sheets = []; let n = 0;
  for (const t of ARSIP_TYPES) {
    const rows = (await ctx.read(t, f)).filter((r) => r.arsip), keys = keys_(t); n += rows.length;
    if (rows.length) sheets.push({ name: t, rows: [SCHEMA[t].map((c) => c[1])].concat(rows.map((r) => keys.map((k) => (r[k] == null ? '' : r[k])))) });
  }
  if (!n) throw new Error('Arsip bulan ini kosong');
  downloadBytes(buildXlsx(sheets), 'ARSIP_DCO_' + bulan + '.xlsx');
  return { baris: n };
}
