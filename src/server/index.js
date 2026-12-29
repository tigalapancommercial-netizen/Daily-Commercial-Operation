// Dispatcher api(action, p, sesi) — sama persis dengan fungsi api() di Code.gs v6.
// Hasil berupa string JSON {ok,data} / {ok:false,error} seperti google.script.run.
import { rpc, setServerNow } from '../db.js';
import { Ctx, auth_, ingatMe, forgetToken, lupaBersama } from './ctx.js';
import * as C from './core.js';
import * as R from './report.js';
import * as A from './admin.js';
import * as P from './period.js';
import * as K from './sales.js';

async function login_(username, pin) {
  const r = await rpc('dco_login', { p_username: String(username || ''), p_pin: String(pin == null ? '' : pin) });
  if (!r || !r.ok) throw new Error((r && r.error) || 'Username atau PIN salah');
  if (r.data && r.data.token) ingatMe(r.data);
  return r.data;
}

// Setelah aksi yang bisa menghapus / mengganti foto, file lama di Storage ikut dibersihkan (latar belakang)
const GC_AFTER = new Set(['isuSave', 'isuHapus', 'update', 'add', 'bulk', 'ceklisSet', 'dsoSubmit', 'dsoPatch', 'dsoHapus', 'visitSave', 'visitHapus', 'issueUpdate',
  'rutinSave', 'rutinHapus', 'jadwalHapus', 'periodSubmit', 'defHapus', 'backup', 'backupDelete', 'wipe', 'fixDates', 'meta']);
// Aksi yang hanya membaca (v10.8). Selain ini dianggap mengubah data, sehingga salinan bersama dikosongkan.
export const BACA = new Set(['list', 'tracking', 'notif', 'storeSummary', 'issueList', 'ceklisHari', 'dsoHari', 'isuList', 'periodList', 'periodSummary', 'photoList']);
const BACA_LAIN = new Set(['meta', 'version', 'fotoB64', 'fotoLokasi', 'uploadFoto', 'exportData', 'dataCheck', 'arsipStatus', 'storageUsage', 'backupList', 'photoGc', 'autoRun', 'skpiLoad', 'skpiSave', 'isian']);
let gcTimer = null;
function scheduleGc_(ctx) { clearTimeout(gcTimer); gcTimer = setTimeout(() => { A.photoGc_(ctx).catch(() => {}); }, 2500); }

export async function api(action, p, sesi) {
  try {
    p = p || {};
    if (action === 'login') return JSON.stringify({ ok: true, data: await login_(p.username, p.pin) });
    const awal = action === 'meta' ? new Ctx(null, sesi, 0) : null, siap = awal && awal.prefetch(C.META_BACA);   // dibaca bersamaan dengan cek sesi
    const me = await auth_(sesi), ctx = awal || new Ctx(me, sesi, BACA.has(action) ? 1 : 0), ubah = !BACA.has(action) && !BACA_LAIN.has(action);
    if (awal) { ctx.me = me; await siap; }
    if (ubah) lupaBersama();
    const fn = {
      meta: () => C.meta_(ctx),
      list: () => C.list_(ctx, p.type, p.filter),
      storeSummary: () => R.storeSummary_(ctx, p.tanggal),
      issueList: () => C.issueList_(ctx, p.filter),
      issueUpdate: () => C.issueUpdate_(ctx, p.data),
      exportData: () => R.exportData_(ctx, p.module, p.filter),
      archivePreview: () => A.archivePreview_(ctx, p.scope, p.from, p.to),
      syncMasalah: () => A.syncMasalah_(ctx),
      add: () => C.add_(ctx, p.type, p.data, p.tokoList),
      update: () => C.update_(ctx, p.type, p.id, p.data),
      bulk: () => C.bulk_(ctx, p.type, p.ids, p.op, p.value),
      ceklisHari: () => C.ceklisHari_(ctx, p.tanggal, p.toko),
      ceklisSet: () => C.ceklisSet_(ctx, p),
      rutinSave: () => C.rutinSave_(ctx, p.data),
      rutinAktif: () => C.rutinAktif_(ctx, p.ids, p.aktif),
      rutinHapus: () => C.rutinHapus_(ctx, p.id),
      dsoHari: () => C.dsoHari_(ctx, p.tanggal, p.toko),
      dsoSubmit: () => C.dsoSubmit_(ctx, p),
      dsoValidasi: () => C.dsoValidasi_(ctx, p),
      dsoValidasiBulk: () => C.dsoValidasiBulk_(ctx, p.ids, p.ketSpv),
      visitSave: () => C.visitSave_(ctx, p.data),
      visitValidasi: () => C.visitValidasi_(ctx, p),
      visitHapus: () => C.visitHapus_(ctx, p.id),
      dsoPatch: () => C.dsoPatch_(ctx, p),
      dsoHapus: () => C.dsoHapus_(ctx, p.id),
      jadwalSave: () => C.jadwalSave_(ctx, p.data),
      jadwalHapus: () => C.jadwalHapus_(ctx, p.id),
      tracking: () => R.tracking_(ctx, p.from, p.to, p.toko),
      notif: () => R.notif_(ctx),
      uploadFoto: () => A.uploadFoto_(ctx, p.dataUrl, p.nama),
      fotoB64: () => A.fotoB64_(p.id),
      cfgSave: () => A.cfgSave_(ctx, p.key, p.value),
      contohSave: () => A.contohSave_(ctx, p),
      defSave: () => A.defSave_(ctx, p.type, p.data),
      defHapus: () => A.defHapus_(ctx, p.type, p.id),
      addToko: () => A.addToko_(ctx, p.nama, p.area),
      tokoBuka: () => A.tokoBuka_(ctx, p.toko, p.buka),
      tokoSave: () => A.tokoSave_(ctx, p),
      userSave: () => A.userSave_(ctx, p),
      hapusUser: () => A.hapusUser_(ctx, p.username),
      gantiPin: () => A.gantiPin_(ctx, p.pinLama, p.pinBaru).then((u) => { forgetToken(sesi); return u; }),
      backup: () => A.backup_(ctx, p.scope, p.from, p.to, p.hapus, { skipOpen: !!p.skipOpen, hapusFoto: !!p.hapusFoto }),
      backupList: () => A.backupList_(ctx),
      backupDelete: () => A.backupDelete_(ctx, p.id),
      wipe: () => A.wipe_(ctx, p.scope, p.from, p.to, p.hapusFoto, p.confirm, p.allTime),
      // ---- v10 ----
      dataCheck: () => A.dataCheck_(ctx, p.from, p.to),
      fixDates: () => A.fixDates_(ctx, p.type, p.ids),
      photoList: () => A.photoList_(ctx, p.from, p.to, p.toko),
      version: () => rpc('dco_ping', {}).then((r) => ({ version: r.version, photoIndex: !!r.photo_index, lampiran: !!r.lampiran, ringan: !!r.ringan, today: r.today, now: r.now })),
      // ---- v10.2: kebersihan storage ----
      storageUsage: () => A.storageUsage_(ctx),
      storageClean: () => A.storageClean_(ctx),
      storageLegacy: () => A.storageLegacy_(ctx, p.confirm),
      photoGc: () => A.photoGc_(ctx),
      // ---- v10.4: Issue SPV + kompres ulang lampiran ----
      isuList: () => C.isuList_(ctx, p.filter),
      isuSave: () => C.isuSave_(ctx, p.data),
      isuHapus: () => C.isuHapus_(ctx, p.ids || p.id),
      recompressList: () => A.recompressList_(ctx, p.minKb, p.limit),
      replacePath: () => A.replacePath_(ctx, p.old, p.dataUrl, p.before),
      recompressSkip: () => A.recompressSkip_(ctx, p.name),
      // ---- v10.5: Laporan Periodik (Weekly/Monthly Sales + Reason Pencapaian, Weekly Genset, Monthly APAR) ----
      // ---- v10.6: arsip ringkas, pembersihan otomatis, Google Drive ----
      autoRun: () => A.autoRun_(ctx, p.paksa),
      arsipStatus: () => A.arsipStatus_(ctx),
      arsipKembalikan: () => A.arsipKembalikan_(ctx, p.id),
      arsipExcel: () => A.arsipExcel_(ctx, p.bulan),
      driveSetup: () => A.driveSetup_(ctx, p),
      driveScript: () => A.driveScript_(ctx, p.kunci),
      fotoLokasi: () => A.fotoLokasi_(ctx, p.paths),
      periodList: () => P.list_(ctx, p),
      periodSubmit: () => P.submit_(ctx, p),
      periodValidate: () => P.validate_(ctx, p),
      periodSummary: () => P.summary_(ctx, p),
      // ---- v10.10: Sales Store ----
      isian: () => ctx.call('dco_isian'),
      skpiLoad: () => K.load_(ctx, p),
      skpiSave: () => K.save_(ctx, p),
      skpiDef: () => K.def_(ctx, p),
      skpiAtur: () => K.atur_(ctx, p),
    }[action];
    if (!fn) throw new Error('Aksi tidak dikenal: ' + action);
    let data; try { data = await fn(); } finally { if (ubah) lupaBersama(); }
    if (GC_AFTER.has(action)) scheduleGc_(ctx);
    return JSON.stringify({ ok: true, data });
  } catch (e) {
    const msg = String((e && e.message) || e);
    if (/login ulang/.test(msg)) forgetToken(sesi);
    return JSON.stringify({ ok: false, error: msg });
  }
}

export async function logoutToken(token) { forgetToken(token); try { await rpc('dco_logout', { p_token: token }); } catch (e) {} }
export async function ping() { const r = await rpc('dco_ping', {}); setServerNow(r.now_ms); return r; }
export { A };
