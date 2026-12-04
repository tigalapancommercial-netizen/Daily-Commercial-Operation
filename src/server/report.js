// Port Code.gs v6: Tracking, Scorecard, Notifikasi, Ringkasan 12 toko, Export
import { today_, addDays_, daysBetween_, hm_, mustMaster_ } from './util.js';
import { getCfg_, tokoAktif_, rutinBerlaku_, list_, issueList_ } from './core.js';

// dataSemua_ Code.gs — dibaca per kebutuhan rentang tanggal agar ringan
async function data_(ctx, opt) {
  const o = opt || {};
  const [masalah, rutin, ceklis, dso, visit, jadwal] = await Promise.all([
    ctx.read('MASALAH', o.masalah || {}), ctx.read('RUTIN'), ctx.read('CEKLIS', o.ceklis || {}), ctx.read('DSO', o.dso || {}),
    o.noVisit ? Promise.resolve([]) : ctx.read('VISIT', o.visit || {}), ctx.read('JADWAL', o.jadwal || {}),
  ]);
  let dsoAll = dso;
  if (o.dsoPending) {   // laporan DSO menunggu validasi (semua tanggal)
    const pend = await ctx.read('DSO', { pending: true }), seen = {};
    dsoAll = dso.concat(pend).filter((x) => (seen[x.id] ? false : (seen[x.id] = true)));
  }
  return { masalah, rutin, ceklis, dso: dsoAll, visit, jadwal };
}

export async function tracking_(ctx, from, to, tokoF) {
  // v35: do not silently truncate requested periods to 31 days. Scorecards
  // aggregate the WHOLE selected period; the daily chart shows the last 31
  // elapsed dates within that period to keep the UI usable.
  const me = ctx.me, cfg = await getCfg_(ctx), td = today_();
  const valid = (d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d || '')) && !Number.isNaN(Date.parse(d + 'T00:00:00Z')) && new Date(d+'T00:00:00Z').toISOString().slice(0,10) === d;
  if (from && !valid(from) || to && !valid(to)) throw new Error('Tanggal filter tracking tidak valid');
  to = to || td;
  if (from && from > to) throw new Error('Tanggal awal tracking lebih besar dari tanggal akhir');
  let tokoList = me.isMgr ? await tokoAktif_(ctx) : [me.toko];
  if (me.isMgr && tokoF && tokoF !== 'SEMUA') {
    if (!tokoList.includes(tokoF)) throw new Error('Toko tidak ditemukan dalam akses Anda');
    tokoList = [tokoF];
  }
  const scope = from ? {from, to} : {to};
  const D = await data_(ctx, { masalah: scope, ceklis: scope, dso: scope, visit: scope, jadwal: scope });
  if (!from) {
    const dated = [D.masalah, D.ceklis, D.dso, D.visit, D.jadwal].flat()
      .filter(x => tokoList.includes(x.toko) && valid(x.tanggal)).map(x => x.tanggal);
    from = dated.length ? dated.reduce((a,b) => a < b ? a : b) : td;
    if (from > to) from = to;
  }
  const periodDays = daysBetween_(from, to) + 1;
  if (periodDays < 1 || periodDays > 7305) throw new Error('Rentang tracking terlalu panjang (maksimal 20 tahun); sempitkan filter tanggal');
  const todayOrEnd = to <= td ? to : td;
  const elapsedDays = from > todayOrEnd ? 0 : daysBetween_(from, todayOrEnd) + 1;
  const dates = [];
  if (elapsedDays) {
    const startChart = elapsedDays > 31 ? addDays_(todayOrEnd, -30) : from;
    for (let day = startChart; day <= todayOrEnd; day = addDays_(day, 1)) dates.push(day);
  }
  const key = (t,day) => t+'\u001f'+day;
  const byDate = (rows) => {
    const map = new Map();
    rows.forEach(r => { if (tokoList.includes(r.toko) && valid(r.tanggal)) {
      const k=key(r.toko,r.tanggal), list=map.get(k)||[];list.push(r);map.set(k,list);
    }});
    return map;
  };
  const ckByDate = byDate(D.ceklis), msByDate = byDate(D.masalah), dsoByDate = byDate(D.dso), visitByDate = byDate(D.visit);
  const grid = {}, score = {}, forms = cfg.dsoForms.map(f => f.id);
  const summary = { briefingSubmitted: 0, briefingExpected: 0, checklistDone: 0, checklistExpected: 0, dsoSubmitted: 0, dsoExpected: 0, storeCount: tokoList.length };
  for (const t of tokoList) {
    grid[t]={};
    const agg={ckD:0,ckT:0,lapor:0,dsoS:0,dsoOT:0,dsoA:0,dsoExp:0};
    for(let day=from;day<=todayOrEnd;day=addDays_(day,1)) {
      const cks=ckByDate.get(key(t,day))||[], ms=msByDate.get(key(t,day))||[], ds=dsoByDate.get(key(t,day))||[];
      const tot=D.rutin.filter(r => rutinBerlaku_(r,day,t)).length;
      const done=cks.filter(c=>c.status==='Selesai').length;
      const dso={};ds.forEach(x=>{dso[x.form]=(x.validasi==='Approved'?'A':x.validasi==='Rejected'?'R':'S')+(x.slaSubmit==='Terlambat'?'!':'');});
      agg.ckD+=done;agg.ckT+=tot;if(ms.length)agg.lapor++;
      agg.dsoExp+=forms.length;forms.forEach(f=>{const v=dso[f];if(v){agg.dsoS++;if(!v.includes('!'))agg.dsoOT++;if(v[0]==='A')agg.dsoA++;}});
      if(dates.includes(day))grid[t][day]={ckTot:tot,ckDone:done,msLapor:ms.length,msNihil:ms.some(m=>/^nihil$/i.test(String(m.masalah||'').trim())),dso};
    }
    summary.briefingSubmitted += agg.lapor;
    summary.briefingExpected += elapsedDays;
    summary.checklistDone += agg.ckD;
    summary.checklistExpected += agg.ckT;
    summary.dsoSubmitted += agg.dsoS;
    summary.dsoExpected += agg.dsoExp;
    const msT=D.masalah.filter(m=>m.toko===t), op=msT.filter(m=>m.status!=='Selesai'&&m.status!=='Dibatalkan'), ov=op.filter(m=>m.dueDate&&m.dueDate<td);
    const vis=D.visit.filter(v=>v.toko===t&&v.tanggal>=from&&v.tanggal<=to).sort((a,b)=>b.tanggal.localeCompare(a.tanggal));
    const visAvg=vis.length?vis.reduce((a,v)=>a+(+v.finalScore||0),0)/vis.length:null;
    const pct=(a,b)=>b?Math.round(a*100/b):null;
    const sc={ceklis:pct(agg.ckD,agg.ckT),lapor:pct(agg.lapor,elapsedDays),dso:pct(agg.dsoS,agg.dsoExp),dsoOnTime:pct(agg.dsoOT,agg.dsoS),dsoApproved:pct(agg.dsoA,agg.dsoS),
      visit:visAvg==null?null:Math.round(visAvg),visitN:vis.length,visitTgl:vis[0]?.tanggal||'',visitRating:vis[0]?.rating||'',
      msOpen:op.length,msOverdue:ov.length,msTotal:msT.length,masalah:!elapsedDays?null:(op.length?Math.max(0,Math.round(100-ov.length*100/op.length)):100)};
    const w=cfg.bobot;let tw=0,ts=0;
    for(const k of ['ceklis','lapor','dso','visit','masalah'])if(sc[k]!=null&&w[k]){tw+=w[k];ts+=sc[k]*w[k];}
    sc.total=tw?Math.round(ts/tw):null;score[t]=sc;
  }
  const visR=D.visit.filter(v=>v.tanggal>=from&&v.tanggal<=to&&tokoList.includes(v.toko)),rd={};
  visR.forEach(v=>{rd[v.rating]=(rd[v.rating]||0)+1;});
  const schedules=D.jadwal.filter(j=>tokoList.includes(j.toko)&&j.tanggal>=from&&j.tanggal<=to);
  const reference=todayOrEnd>=from?todayOrEnd:from;
  const jd=schedules.filter(j=>j.tanggal===reference).sort((a,b)=>String(a.jamMulai).localeCompare(String(b.jamMulai)));
  return {from,to,periodDays,elapsedDays,dates,chartFrom:dates[0]||'',chartTo:dates.at(-1)||'',chartLimited:elapsedDays>31,refDate:reference,
    toko:tokoList,grid,score,summary,forms:cfg.dsoForms,bobot:cfg.bobot,
    visit:{n:visR.length,avg:visR.length?Math.round(visR.reduce((a,v)=>a+(+v.finalScore||0),0)/visR.length):null,rating:rd,pending:visR.filter(v=>!['Y','Approved'].includes(v.validasi)).length},
    rutinAktif:D.rutin.filter(r=>r.aktif!=='N'&&tokoList.some(t=>rutinBerlaku_(r,reference,t))).length,
    jadwalHariIni:jd,jadwalMinggu:schedules.length};
}

function pendingToko_(t, td, D, cfg) {
  const open = (r) => r.status !== 'Selesai' && r.status !== 'Dibatalkan', ms = D.masalah.filter((r) => r.toko === t);
  const ckTot = D.rutin.filter((r) => rutinBerlaku_(r, td, t)).length, ckDone = D.ceklis.filter((c) => c.tanggal === td && c.toko === t && c.status === 'Selesai').length;
  const h = hm_().split(':'), nowMin = (+h[0]) * 60 + (+h[1]), dsoToday = D.dso.filter((x) => x.tanggal === td && x.toko === t);
  const dsoBelum = cfg.dsoForms.filter((f) => { const bm = f.batas.split(':'); return nowMin > (+bm[0]) * 60 + (+bm[1]) && !dsoToday.some((x) => x.form === f.id); }).map((f) => f.nama);
  const dsoRejected = dsoToday.filter((x) => x.validasi === 'Rejected').map((x) => x.form);
  return { toko: t, ckBelum: Math.max(ckTot - ckDone, 0), ckTot, belumLapor: !ms.some((m) => m.tanggal === td), dsoBelum, dsoRejected,
    dsoPending: D.dso.filter((x) => x.toko === t && !x.validasi).length, msTerlambat: ms.filter((r) => open(r) && r.dueDate && r.dueDate < td).length, msOpen: ms.filter(open).length };
}

export async function notif_(ctx) {
  const me = ctx.me, td = today_(), cfg = await getCfg_(ctx), items = [];
  const D = await data_(ctx, { ceklis: { tanggal: td }, dso: { tanggal: td }, dsoPending: true, jadwal: { tanggal: td }, noVisit: !me.isMaster, visit: { pending: true } });
  const add = (n, teks, tab, f, lvl) => { if (n > 0) items.push({ n, teks, tab, f: f || {}, lvl: lvl || 'warn' }); };
  if (!me.isMgr) {
    const p = pendingToko_(me.toko, td, D, cfg);
    add(p.dsoBelum.length, 'Daily Store Operation belum dikirim (lewat batas): ' + p.dsoBelum.join(', '), 'dso', {}, 'danger');
    add(p.dsoRejected.length, 'Laporan DSO ditolak SPV, perbaiki & kirim ulang: ' + p.dsoRejected.join(', '), 'dso', {}, 'danger');
    add(p.ckBelum, 'Checklist harian belum dicentang', 'ceklis', {}, 'warn');
    add(p.belumLapor ? 1 : 0, 'Belum lapor briefing / masalah hari ini (isi NIHIL jika tidak ada)', 'MASALAH', { tambah: 1 }, 'warn');
    add(p.msTerlambat, 'Masalah melewati due date', 'MASALAH', { khusus: 'terlambat' }, 'danger');
    add(p.msOpen - p.msTerlambat, 'Masalah masih open', 'MASALAH', { khusus: 'open' }, 'info');
    const jdS = D.jadwal.filter((j) => j.tanggal === td && j.toko === me.toko && j.status !== 'Batal');
    add(jdS.length, 'Kunjungan SPV hari ini: ' + jdS.map((j) => j.pic + ' ' + j.jamMulai + '–' + j.jamSelesai).join(', '), 'jadwal', {}, 'info');
  } else {
    const jdM = D.jadwal.filter((j) => j.tanggal === td && j.pic === me.nama && j.status === 'Rencana');
    add(jdM.length, 'Jadwal visit Anda hari ini: ' + jdM.map((j) => j.toko + ' ' + j.jamMulai + '–' + j.jamSelesai).join(', '), 'jadwal', {}, 'info');
    const ps = (await tokoAktif_(ctx)).map((t) => pendingToko_(t, td, D, cfg)), nm = (a) => a.map((p) => p.toko).join(', ');
    const dsoB = ps.filter((p) => p.dsoBelum.length), lap = ps.filter((p) => p.belumLapor), ck = ps.filter((p) => p.ckBelum > 0);
    const pend = ps.reduce((a, p) => a + p.dsoPending, 0);
    add(pend, 'Laporan DSO menunggu validasi SPV', 'dso', { riwayat: 1 }, 'warn');
    add(dsoB.length, 'Toko belum kirim DSO (lewat batas): ' + dsoB.map((p) => p.toko + ' (' + p.dsoBelum.join('/') + ')').join(', '), 'dash', {}, 'danger');
    add(lap.length, 'Toko belum lapor briefing hari ini: ' + nm(lap), 'dash', {}, 'warn');
    add(ck.length, 'Toko checklist belum lengkap: ' + ck.map((p) => p.toko + ' (' + p.ckBelum + ')').join(', '), 'dash', {}, 'warn');
    add(ps.reduce((a, p) => a + p.msTerlambat, 0), 'Masalah melewati due date', 'MASALAH', { khusus: 'terlambat' }, 'danger');
    if (me.isMaster) add(D.visit.filter((v) => !v.validasi).length, 'Visiting check point menunggu validasi Manager', 'visit', {}, 'info');
  }
  return { today: td, items, total: items.filter((i) => i.lvl !== 'info').reduce((a, i) => a + i.n, 0) };
}

// Export selalu dari data server terbaru dan mengikuti batas role (tidak pernah memuat PIN)
export async function exportData_(ctx, module, f) {
  const me = ctx.me; f = f || {};
  const types = ['MASALAH', 'TUGAS', 'CEKLIS', 'DSO', 'VISIT', 'VISIT_ISSUE', 'JADWAL', 'RUTIN'];
  if (module === 'TOKO') { mustMaster_(me); return { module, rows: (await ctx.read('TOKO')).map((x) => ({ toko: x.nama, area: x.area, aktif: x.aktif })) }; }
  if (module === 'PENGATURAN') {
    mustMaster_(me); const rows = [];
    (await ctx.read('TOKO')).forEach((x) => { rows.push({ kelompok: 'TOKO', kode: x.nama, keterangan: x.area || '', nilai: x.aktif }); });
    (await ctx.read('USERS')).forEach((x) => { rows.push({ kelompok: 'USER', kode: x.username, keterangan: x.nama || '', nilai: x.role + ' / ' + x.toko }); });
    (await ctx.read('CONFIG')).forEach((x) => { rows.push({ kelompok: 'CONFIG', kode: x.key, keterangan: '', nilai: x.value }); });
    return { module, rows };
  }
  if (types.indexOf(module) < 0) throw new Error('Modul export tidak dikenal');
  if (module === 'RUTIN' && !me.isMgr) throw new Error('Hanya SPV dan Master');
  const rows = module === 'VISIT_ISSUE' ? await issueList_(ctx, f) : await list_(ctx, module, f);
  return { module, rows, max: rows.length };
}

// Kepatuhan per modul 12 toko (Master & SPV) — data apa adanya
export async function storeSummary_(ctx, date, opts = {}) {
  // v35: daily compliance is an explicitly dated snapshot; pending issues
  // are counted among issues opened in the full selected filter period.
  const me=ctx.me, day=/^\d{4}-\d{2}-\d{2}$/.test(String(date||''))?date:today_();
  let stores=me.isMgr?await tokoAktif_(ctx):[me.toko];
  if(me.isMgr&&opts.toko&&opts.toko!=='SEMUA') {
    if(!stores.includes(opts.toko))throw new Error('Toko tidak ditemukan dalam akses Anda');
    stores=[opts.toko];
  }
  const f={tanggal:day},range={};
  if(opts.from)range.from=opts.from;if(opts.to)range.to=opts.to;
  if(stores.length===1)range.toko=stores[0];
  const [D,cfg,issues]=await Promise.all([
    data_(ctx,{masalah:f,ceklis:f,dso:f,visit:f,jadwal:f}),getCfg_(ctx),me.isMgr?ctx.read('VISIT_ISSUE',range):Promise.resolve([])
  ]);
  return stores.map(t=>{
    const c=D.ceklis.filter(x=>x.tanggal===day&&x.toko===t),r=D.rutin.filter(x=>rutinBerlaku_(x,day,t)),
      done=c.filter(x=>x.status==='Selesai').length,dso=D.dso.filter(x=>x.tanggal===day&&x.toko===t),
      ms=D.masalah.filter(x=>x.tanggal===day&&x.toko===t&&String(x.masalah||'').trim()),
      visits=D.visit.filter(x=>x.tanggal===day&&x.toko===t),plans=D.jadwal.filter(x=>x.tanggal===day&&x.toko===t&&x.status!=='Batal');
    const pending=issues.filter(x=>x.toko===t&&(!opts.from||x.tanggal>=opts.from)&&(!opts.to||x.tanggal<=opts.to)&&x.status!=='Dibatalkan'&&(x.status!=='Selesai'||x.validasi!=='Y')).length;
    return {toko:t,tanggal:day,checklist:{total:r.length,done,valid:c.filter(x=>x.validasi==='Y').length},
      dso:{total:cfg.dsoForms.length,submitted:dso.length,approved:dso.filter(x=>x.validasi==='Approved').length},
      masalah:{lapor:ms.length,nihil:ms.some(x=>/^nihil$/i.test(String(x.masalah).trim())),open:ms.filter(x=>x.status!=='Selesai'&&x.status!=='Dibatalkan').length},
      visit:{planned:plans.length,completed:visits.length},issues:{pending}};
  });
}
