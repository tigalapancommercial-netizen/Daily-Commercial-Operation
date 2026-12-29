// v10.15: menyusun daftar "belum diisi" dari status dco_isian. Dipakai aplikasi (ui/v10_15.js) dan pengirim notifikasi (scripts/pengingat.mjs),
// supaya isi peringatan di layar dan di HP selalu sama.
const BLN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
export const PERIODIK = { WEEKLY_SALES: 'Weekly Sales', MONTHLY_SALES: 'Monthly Sales', WEEKLY_GENSET: 'Weekly Genset', MONTHLY_APAR: 'Monthly APAR' };
export const MALAM = '19:30';   // checklist dan briefing baru dianggap terlambat mulai jam ini (WITA)
export function rentang(a) {   // ['2026-12-21','2026-12-22','2026-12-25','2027-01-02'] -> "21-22, 25 Des, 2 Jan": hanya tanggal yang ada di daftar
  const o = [];
  a.forEach((s) => { const b = s.slice(0, 7), h = +s.slice(8), k = o[o.length - 1]; if (!k || k.b !== b) o.push({ b, r: [[h, h]] }); else if (k.r[k.r.length - 1][1] === h - 1) k.r[k.r.length - 1][1] = h; else k.r.push([h, h]); });
  return o.map((k) => k.r.map(([x, y]) => (x === y ? x : x + '-' + y)).join(', ') + ' ' + BLN[+k.b.slice(5) - 1]).join(', ');
}
// Yang perlu diisi sekarang oleh satu toko
export function butir(t, jam) {
  if (t.belum) return [];   // toko belum buka
  const o = [], add = (k, teks, x) => o.push(Object.assign({ k, teks, toko: t.toko }, x));
  if (t.sales.kosong.length) add('sales', 'Sales ' + rentang(t.sales.kosong), { tgl: t.sales.kosong[0], n: t.sales.kosong.length });
  const telat = t.dso.filter((f) => f.telat), tolak = t.dso.filter((f) => f.tolak);
  if (telat.length) add('dso', 'DSO ' + telat.map((f) => f.nama.replace(/ ?Report ?/i, ' ').trim()).join(', '), { form: telat[0].id });
  if (tolak.length) add('dso', 'DSO ditolak: ' + tolak.map((f) => f.nama.replace(/ ?Report ?/i, ' ').trim()).join(', '), { form: tolak[0].id });
  t.periodik.filter((p) => p.tagih || p.tolak).forEach((p) => add('periodik', PERIODIK[p.jenis] + (p.tolak ? ' perlu revisi' : ''), { jenis: p.jenis }));
  if (t.kpi && t.kpi.kurang) add('kpi', 'KPI ' + BLN[+t.kpi.bulan.slice(5) - 1] + ' (' + t.kpi.kurang + ' angka)', { bulan: t.kpi.bulan });
  if (jam >= MALAM) {
    if (t.ceklis.isi < t.ceklis.total) add('ceklis', 'Checklist ' + t.ceklis.isi + '/' + t.ceklis.total);
    if (!t.briefing) add('briefing', 'Briefing hari ini');
  }
  return o;
}
const singkat = (a, n) => a.slice(0, n).join(', ') + (a.length > n ? ' +' + (a.length - n) + ' toko' : '');
// Isi notifikasi HP. Tidak memuat angka sales karena bisa terbaca di layar terkunci. null = semua sudah terisi.
export function pesan(d, mgr) {
  const L = d.toko.map((t) => ({ t: t.toko, b: butir(t, d.jam) })).filter((x) => x.b.length); if (!L.length) return null;
  const TAB = { sales: 'skpi', kpi: 'skpi', dso: 'dso', ceklis: 'ceklis', briefing: 'MASALAH', periodik: 'period' };
  if (!mgr) return { judul: L[0].b.length + ' isian belum lengkap', isi: L[0].t + ': ' + L[0].b.map((x) => x.teks).join(' · '), tab: TAB[L[0].b[0].k] };
  const per = (k) => L.filter((x) => x.b.some((y) => y.k === k)).map((x) => x.t), s = [];
  [['sales', 'Sales'], ['dso', 'DSO'], ['periodik', 'Laporan periodik'], ['kpi', 'KPI'], ['ceklis', 'Checklist'], ['briefing', 'Briefing']].forEach(([k, n]) => { const a = per(k); if (a.length) s.push(n + ': ' + singkat(a, 3)); });
  return { judul: L.length + ' dari ' + d.toko.filter((t) => !t.belum).length + ' toko belum lengkap', isi: s.join('\n'), tab: 'dash' };
}
