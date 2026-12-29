// =======================================================================
// v10.10: menu SALES STORE — dashboard sales, lembar tiap toko (sama dengan TEMPLATE HARIAN TOKO), KPI, target, pengaturan.
//  • Store: hanya tokonya (dikunci di database). SPV: semua toko + koreksi. Master: + target & daftar KPI.
//  • Tanpa tombol simpan: isian langsung tampil di layar dan dicatat di HP, lalu dikirim di belakang secara bergabung.
//    Sinyal putus atau aplikasi ditutup: isian tetap ada di HP dan terkirim saat aplikasi terhubung lagi.
//  • Satu bulan data = satu panggilan server; pindah tab / toko / tanggal tidak menunggu server.
//  • Target harian = target bulan x bobot hari / jumlah bobot hari sebulan, dihitung di perangkat.
//  Database: supabase/migrations/20261229_015_v10_9_sales_kpi.sql lalu 20261229_016_v10_10_sales_store.sql
// =======================================================================
var SK_SQL='20261229_015_v10_9_sales_kpi.sql</b> lalu <b>20261229_016_v10_10_sales_store.sql</b> lalu <b>20261229_017_v10_11_import_sales.sql';
var SK_B=['TIGALAPAN','MAMU','MYNO','GRAFIKA','DEFECT'],SK_BS=SK_B.concat('LAIN');   // LAIN = kategori import yang belum dipetakan. Daftar brand diperbarui dari database (Pengaturan)
var SK_KOLB={TIGALAPAN:5,MAMU:6,MYNO:7,GRAFIKA:8,DEFECT:9};function skKb(q,j){return SK_KOLB[q]||100+j;}   // nomor kolom tempel sesuai template
// [kunci, label, label pendek, kolom di TEMPLATE HARIAN TOKO (A=1)]
var SK_F=[['traffic','Traffic store','Traffic store',11],['tcs','Traffic CS','Traffic CS',12],['transaksi','Transaksi','Transaksi',13],['qty','Qty produk (pcs)','Qty',14],['loss','Loss sales (Rp)','Loss sales',28],['kl','Komplain pelayanan','Komplain pelayanan',29],['kp','Komplain produk','Komplain produk',30]];
var SK_X=[['catatan','Daily reason','contoh: hujan sejak sore',31],['fokus','Focus performance','contoh: follow up chat Tigalapan',32]];
var SK_HARI=['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'];
var SK_SRC={manual:'Diisi manual',sales:'Otomatis: total sales',transaksi:'Otomatis: jumlah transaksi',aov:'Otomatis: AoV',traffic:'Otomatis: total traffic',konversi:'Otomatis: konversi (%)'};
var SK_CAP=1.2;   // pencapaian satu KPI dihitung paling tinggi 120%, sama dengan KPI Operation di dashboard Commercial
S.sk={tab:'',bulan:'',tgl:'',toko:'',data:{},q:{},no:0,kirim:0,gagal:0,err:'',tg:'SALES',f:skF0(),mode:''};
function skF0(){return {per:'bulan',dari:'',ke:'',spv:'',toko:'',brand:'',kon:''};}
(function(){var ix=-1;NAV.forEach(function(n,i){if(n[0]==='MASALAH')ix=i;});
  NAV.splice(ix+1,0,['skpi','Sales Store','<path d="M12 1v22"/><path d="M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6"/>','','#047857,#22c55e']);
  TITLE.skpi='Sales Store';SHORT.skpi='Sales';STORE_TABS.push('skpi');V6_MAIN.splice(1,0,'skpi');
  document.querySelector('main').insertAdjacentHTML('beforeend','<section id="pSkpi" class="hid"></section>');})();

// ---------- angka & tanggal ----------
function skN(v){if(v==null||v==='')return null;var n=Number(v);return isFinite(n)?n:null;}
// Sales & qty boleh minus: hari dengan refund lebih besar dari penjualan
function skBulatM(s){var v=skBulat(s);return v&&v!=='0'&&/^\s*(-|\()/.test(String(s))?'-'+v:v;}
function skBulat(s){return String(s==null?'':s).replace(/[^\d]/g,'').replace(/^0+(?=\d)/,'');}
// Nilai KPI: Rp & angka = bilangan bulat (titik ribuan); %, skor, dll = boleh desimal dengan koma atau titik
function skDes(sat){return !(sat==='Rp'||sat==='angka');}
function skBaca(s,sat){s=String(s==null?'':s).trim();if(!skDes(sat))return skBulat(s);s=s.replace(/[^\d.,]/g,'').replace(',','.');var p=s.split('.');return p.length>1?(p[0]||'0')+'.'+p.slice(1).join('').slice(0,4):s;}
function skTulis(v,sat){var n=skN(v);if(n==null)return '';return skDes(sat)?String(n).replace('.',','):Math.round(n).toLocaleString('id-ID');}
function skTampil(v,sat){var n=skN(v);if(n==null)return '—';if(sat==='Rp')return 'Rp '+Math.round(n).toLocaleString('id-ID');if(sat==='angka')return Math.round(n).toLocaleString('id-ID');
  return n.toLocaleString('id-ID',{maximumFractionDigits:2})+(sat==='%'?'%':sat&&sat!=='skor'?' '+sat:'');}
function skRp(v){return skTampil(v,'Rp');}
function skPct(r){return r==null?'—':(Math.round(r*1000)/10).toLocaleString('id-ID')+'%';}
function skTone(r){return r==null?'n':r>=1?'g':r>=.9?'y':'r';}
function skPill(r){return r==null?'<span class="mu">—</span>':pill(skPct(r),skTone(r));}
function skHr(b){return new Date(Date.UTC(+b.slice(0,4),+b.slice(5,7),0)).getUTCDate();}
function skGeser(b,n){var d=new Date(Date.UTC(+b.slice(0,4),+b.slice(5,7)-1+n,1));return d.toISOString().slice(0,7);}
function skNmBln(b){return BULAN[+b.slice(5,7)-1]+' '+b.slice(0,4);}
function skD(){return S.sk.data[S.sk.bulan];}
function skHari(){return prToday();}

// ---------- antrean kirim ----------
function skKey(){return 'dco_skpi_'+(S.me?S.me.username:'');}
function skAlat(){var k='dco_skpi_alat',v='';try{v=localStorage.getItem(k)||'';if(!v){v=Math.random().toString(36).slice(2)+Date.now().toString(36);localStorage.setItem(k,v);}}catch(e){v=S.sk.alat=S.sk.alat||Math.random().toString(36).slice(2);}return v;}
function skCatat(){try{var q=S.sk.q;if(Object.keys(q).length)localStorage.setItem(skKey(),JSON.stringify(q));else localStorage.removeItem(skKey());}catch(e){}}
function skPulih(){S.sk.q={};try{S.sk.q=JSON.parse(localStorage.getItem(skKey())||'{}')||{};}catch(e){}}
function skAntre(op){op.t=Date.now();var id=op.j==='kat'?'kat|'+op.kategori:[op.j,op.toko,op.tanggal||op.bulan,op.kpi||op.brand||op.hari||''].join('|');delete S.sk.q[id];S.sk.q[id]=op;S.sk.no++;skPakai(op);if(!S.sk.massal)skCatat();skStatus();clearTimeout(S.sk.T);S.sk.T=setTimeout(skKirim,700);}
// Terapkan satu isian ke data di layar
function skPakai(o){Object.keys(S.sk.data).forEach(function(b){var d=S.sk.data[b],k;
  if(o.j==='kat'){if(d.kb)d.kb[o.kategori]=o.brand;return;}
  if(o.j==='impor'){if(!d.kb||o.tanggal.slice(0,7)!==b)return;k=o.toko+'|'+o.tanggal;var w=skDariKat(d,o.kat),a=d.s[k]=d.s[k]||{catatan:'',fokus:''};a.sales=w.sales;a.b=w.b;a.qty=w.qty;a.imp=true;if(o.transaksi!=='')a.transaksi=skN(o.transaksi);a.oleh=S.me.username;a.waktu=o.t;w.baru.forEach(function(x){if(!(x[0] in d.kb))d.kb[x[0]]='';if(!d.baru.some(function(y){return y[0]===x[0];}))d.baru.push([x[0],1,x[2],1,o.tanggal]);});return;}
  if(o.j==='sales'){if(o.tanggal.slice(0,7)!==b)return;k=o.toko+'|'+o.tanggal;var r=d.s[k]={sales:skN(o.sales),b:{},catatan:o.catatan||'',fokus:o.fokus||'',oleh:S.me.username,waktu:o.t,imp:o.bu==='0'&&!!(d.s[k]||{}).imp};SK_F.forEach(function(f){r[f[0]]=skN(o[f[0]]);});SK_BS.forEach(function(q){var v=skN((o.b||{})[q]);if(v!=null)r.b[q]=v;});}
  else if(o.j==='info'||o.j==='bobot'){var i=d.i[o.toko]=d.i[o.toko]||skInfo0();if(o.j==='info'){i.spv=o.spv.toUpperCase();i.area=o.area.toUpperCase();i.inti=o.inti==='Y';}else{i.w[o.hari-1]=o.nilai===''?1:Number(o.nilai);d.c={};}}
  else{if(o.bulan.slice(0,4)!==b.slice(0,4))return;k=o.toko+'|'+o.bulan;
    if(o.j==='target'){if(o.brand){var z=d.tb[k]=d.tb[k]||{},v2=skN(o.nilai);if(v2==null)delete z[o.brand];else z[o.brand]=v2;var ks=Object.keys(z);d.t[k]=ks.length?ks.reduce(function(a,q){return a+z[q];},0):null;}else d.t[k]=skN(o.nilai);}else{k+='|'+o.kpi;var x=d.k[k]=d.k[k]||{target:null,aktual:null,catatan:''};if(o.j==='kpitarget')x.target=skN(o.nilai);else{x.aktual=skN(o.nilai);x.catatan=o.catatan||'';x.oleh=S.me.username;x.waktu=o.t;}}}});}
function skKirim(){var P=S.sk,ids=Object.keys(P.q).slice(0,200);clearTimeout(P.T);if(P.kirim||!ids.length||!S.me||!window.__dcoApi)return;
  var ops=ids.map(function(i){return P.q[i];}),kini=Date.now(),siapa=S.me.username;P.kirim=1;skStatus();
  prQuiet('skpiSave',{perangkat:skAlat(),ops:ops.map(function(o){var x=Object.assign({},o,{umur:Math.max(0,kini-o.t)});delete x.t;return x;})}).then(function(r){P.kirim=0;if(!S.me||S.me.username!==siapa)return;P.gagal=0;P.err='';var ulang=0,salah='',peta=0;
    ids.forEach(function(id,i){var h=r.hasil[i]||{},o=ops[i];if(P.q[id]===o)delete P.q[id];else return;   // diketik lagi saat dikirim: versi barunya menyusul
      if(!h.ok)salah=h.error||'Isian ditolak';if(!h.ok||h.basi)ulang=1;if(o.j==='kat')peta=1;});
    P.no++;skCatat();skStatus();
    if(salah)toast(salah,true);else if(ulang)toast('Ada isian yang lebih baru dari perangkat lain. Data terbaru dimuat.');
    if(peta){var kini2=P.data[P.bulan];P.data={};if(kini2)P.data[P.bulan]=kini2;}if(ulang||peta)skMuat(P.bulan,1);if(Object.keys(P.q).length)skKirim();
  },function(e){P.kirim=0;if(!S.me||S.me.username!==siapa)return;var m=String((e&&e.message)||e);P.gagal++;P.err=/login ulang/.test(m)?'login':prSqlMissing(e)||/dco_skpi/.test(m)?'sql':'sinyal';skStatus();
    P.T=setTimeout(skKirim,Math.min(60000,4000*P.gagal));});}
function skStatus(){var P=S.sk,n=Object.keys(P.q).length,el=$('skSt'),t,c;if(!el)return;
  if(P.err&&n){c='w';t=P.err==='login'?'⚠ '+n+' isian tersimpan di perangkat ini. Login ulang untuk mengirim':P.err==='sql'?'⚠ '+n+' isian tersimpan di perangkat ini. Database belum diperbarui':'⏳ '+n+' isian tersimpan di perangkat ini, terkirim saat ada sinyal';}
  else if(n){c='k';t='Menyimpan…';}else{c='ok';t='✓ Semua tersimpan';}
  if(el.textContent!==t){el.textContent=t;el.className='sk-st '+c;}}
window.addEventListener('online',function(){S.sk.gagal=0;skKirim();});
document.addEventListener('visibilitychange',function(){skSelesaiKetik();skKirim();});
window.addEventListener('pagehide',function(){skSelesaiKetik();});

// ---------- ambil data ----------
function skInfo0(){return {spv:'',area:'',inti:true,w:[1,1,1,1,1,1,1]};}
function skBaris(x){var r={sales:skN(x[2]),transaksi:skN(x[3]),traffic:skN(x[4]),qty:skN(x[5]),catatan:x[6]||'',oleh:x[7],waktu:x[8],b:{},tcs:skN(x[10]),loss:skN(x[11]),kl:skN(x[12]),kp:skN(x[13]),fokus:x[14]||'',imp:!!x[15]},b=x[9]||{};SK_BS.forEach(function(q){if(b[q]!=null)r.b[q]=Number(b[q]);});return r;}
function skSusun(r){if(!(r.v>=2))throw new Error('dco_skpi versi lama');if(r.brand){SK_B=r.brand.filter(function(x){return x[1]!=='N';}).map(function(x){return x[0];});SK_BS=r.brand.map(function(x){return x[0];}).concat('LAIN');}
  var d={v:r.v,brand:r.brand||[],alias:r.alias||{},nama:r.nama||r.toko,semua:r.semua,kb:{},baru:r.baru||[],bulan:r.bulan,buka:r.buka,toko:r.toko,def:r.def,lalu:r.lalu||{},s:{},t:{},tb:{},k:{},i:{},y:{},c:{},t0:Date.now()};
  (r.kb||[]).forEach(function(x){d.kb[x[0]]=x[1]||'';});
  r.sales.forEach(function(x){d.s[x[0]+'|'+x[1]]=skBaris(x);});
  r.target.forEach(function(x){var k=x[0]+'|'+x[1],b=x[3]||{},o={};d.t[k]=skN(x[2]);Object.keys(b).forEach(function(q){o[q]=Number(b[q]);});d.tb[k]=o;});
  r.info.forEach(function(x){d.i[x[0]]={spv:x[1]||'',area:x[2]||'',inti:x[3]!==false,w:(x[4]||[]).map(Number)};});
  r.tahun.forEach(function(x){var o={},b=x[15]||{};['hari','sales','trx','traffic','tcs','qty','loss','kl','kp','sA','tA','kK','tK'].forEach(function(k,i){o[k]=Number(x[i+2])||0;});o.b={};SK_BS.forEach(function(q){o.b[q]=Number(b[q])||0;});d.y[x[0]+'|'+x[1]]=o;});
  r.kpi.forEach(function(x){d.k[x[0]+'|'+x[1]+'|'+x[2]]={target:skN(x[3]),aktual:skN(x[4]),catatan:x[5]||'',oleh:x[6],waktu:x[7]};});return d;}
function skAmbil(b){var P=S.sk,no=P.no,siapa=S.me&&S.me.username;return prQuiet('skpiLoad',{bulan:b}).then(function(r){if(!S.me||S.me.username!==siapa)throw new Error('batal');
  if(no!==P.no&&P.data[b])return P.data[b];   // ada isian baru selama menunggu: data di layar lebih baru
  P.data[b]=skSusun(r);skSub();Object.keys(P.q).forEach(function(i){skPakai(P.q[i]);});skNotif();return P.data[b];});}
function skMuat(b,paksa){var P=S.sk,ada=P.data[b];if(ada&&!paksa)skGambar();else if(!ada)skRangka();
  if(ada&&!paksa&&Date.now()-ada.t0<20000)return Promise.resolve();
  return skAmbil(b).then(function(){if(S.tab==='skpi'&&P.bulan===b&&(paksa||!skSibuk()))skGambar();},function(e){if(S.tab!=='skpi'||P.bulan!==b||ada)return;var m=String((e&&e.message)||e),el=$('skIsi');if(!el)return;
    el.innerHTML='<div class="card empty">'+(prSqlMissing(e)||/dco_skpi/.test(m)?'⚠️ Menu ini belum aktif di database. Master: jalankan berurutan <b>'+SK_SQL+'</b> (folder supabase/migrations) di Supabase → SQL Editor, lalu muat ulang aplikasi.':esc(m)+'<div style="margin-top:10px"><button class="btn" onclick="skMuat(S.sk.bulan,1)">Coba lagi</button></div>')+'</div>';});}
function skSibuk(){var a=document.activeElement;return !!(a&&a.closest&&a.closest('#skIsi')&&/INPUT|SELECT|TEXTAREA/.test(a.tagName));}

// ---------- hitungan (di perangkat, tanpa server) ----------
function skI(d,tk){return d.i[tk]||skInfo0();}
function skUD(g){return new Date(Date.UTC(+g.slice(0,4),+g.slice(5,7)-1,+g.slice(8))).getUTCDay();}
function skTglKe(b,i){return b+'-'+('0'+i).slice(-2);}
function skW(d,tk,g){return skI(d,tk).w[(skUD(g)+6)%7]||0;}
function skWBln(d,tk,b){var n=skHr(b),t=0,i;for(i=1;i<=n;i++)t+=skW(d,tk,skTglKe(b,i));return t;}
// target satu bulan (br = satu brand); null = belum diisi
function skTBln(d,tk,b,br){var k=tk+'|'+b;if(br){var x=(d.tb[k]||{})[br];return x==null?null:x;}return d.t[k]==null?null:d.t[k];}
// bagian target tanggal g dari target sebulan
function skPorsi(d,tk,g){var b=g.slice(0,7),k=tk+'|'+b,c=d.c[k],t;if(!c){c=d.c[k]=[];t=skWBln(d,tk,b);for(var i=1,n=skHr(b);i<=n;i++)c[i]=t?skW(d,tk,skTglKe(b,i))/t:1/n;}return c[+g.slice(8)]||0;}
function skTHari(d,tk,g,br){var t=skTBln(d,tk,g.slice(0,7),br);return t==null?null:t*skPorsi(d,tk,g);}
function skTcBln(d,tk,b){var f=d.def.filter(function(f){return f.aktif==='Y'&&f.sumber==='transaksi';})[0],x=f&&d.k[tk+'|'+b+'|'+f.id];return x&&x.target!=null?x.target:f?skN(f.target_umum):null;}
function skAovT(d,tk,b){var f=d.def.filter(function(f){return f.aktif==='Y'&&f.sumber==='aov';})[0],x=f&&d.k[tk+'|'+b+'|'+f.id];return x&&x.target!=null?x.target:f?skN(f.target_umum):null;}
var SK_JML=['hari','sales','trx','traffic','tcs','qty','loss','kl','kp','sA','tA','kK','tK'];
function skNol(){var o={b:{},akhir:'',target:null,tMtd:null,tTc:null,tTcM:null};SK_JML.forEach(function(k){o[k]=0;});SK_BS.forEach(function(q){o.b[q]=0;});return o;}
function skPlus(a,b){return b==null?a:(a||0)+b;}
function skBagi(a,b){return b?a/b:null;}
function skTurunan(o){o.aov=skBagi(o.sA,o.tA);o.konversi=o.tK?o.kK*100/o.tK:null;o.upt=o.trx?o.qty/o.trx:null;o.ach=o.target?o.sales/o.target:null;o.achM=o.tMtd?o.sales/o.tMtd:null;o.achTc=o.tTcM?o.trx/o.tTcM:null;return o;}
function skIsi(r){return !!r&&(r.sales!=null||SK_F.some(function(f){return r[f[0]]!=null;}));}
// Hitungan satu toko. dari/ke = bagian bulan itu; br = satu brand saja (sales & target).
// tMtd = target sampai hari terakhir yang berjalan: hari ini ikut dihitung setelah sales hari ini diisi.
function skHitung(d,tk,dari,ke,br){var o=skNol(),b=d.bulan,n=skHr(b),td=skHari(),jalan=b===td.slice(0,7),i,g,r,v,wI=0,a=dari||skTglKe(b,1),z=ke||skTglKe(b,n),hi=d.s[tk+'|'+td],batas=hi&&hi.sales!=null?td:prAdd(td,-1),tb=skTBln(d,tk,b,br),tc=skTcBln(d,tk,b),p;
  for(i=1;i<=n;i++){g=skTglKe(b,i);if(g<a||g>z)continue;p=skPorsi(d,tk,g);
    if(tb!=null){o.target=(o.target||0)+tb*p;if(g<=batas)o.tMtd=(o.tMtd||0)+tb*p;}if(tc!=null){o.tTc=(o.tTc||0)+tc*p;if(g<=batas)o.tTcM=(o.tTcM||0)+tc*p;}
    r=d.s[tk+'|'+g];if(!skIsi(r))continue;v=br?r.b[br]:r.sales;
    if(r.sales!=null){o.hari++;o.sales+=v||0;o.akhir=g;wI+=p;SK_BS.forEach(function(q){o.b[q]+=r.b[q]||0;});}
    o.trx+=r.transaksi||0;['traffic','tcs','qty','loss','kl','kp'].forEach(function(k){o[k]+=r[k]||0;});
    if(r.sales!=null&&r.transaksi){o.sA+=r.sales;o.tA+=r.transaksi;}if((r.traffic||r.tcs)&&r.transaksi!=null){o.kK+=r.transaksi;o.tK+=(r.traffic||0)+(r.tcs||0);}}
  skTurunan(o);o.jalan=jalan;o.proy=(o.hari>=5||!jalan&&o.hari)&&wI?o.sales/wI:null;o.proyAch=o.target&&o.proy!=null?o.proy/o.target:null;
  o.sisa=jalan?n-(+td.slice(8))+(o.akhir===td?0:1):0;o.perlu=o.target&&o.sisa>0?Math.max(0,o.target-o.sales)/o.sisa:null;
  o.lalu=skN(d.lalu[tk]);o.tumbuh=o.lalu?o.sales/o.lalu-1:null;o.tAov=skAovT(d,tk,b);
  if(!dari&&!br)skNilai(o,d.def.filter(function(f){return f.aktif==='Y';}).map(function(f){var x=d.k[tk+'|'+b+'|'+f.id]||{},s=f.sumber,sd=jalan&&(s==='sales'||s==='transaksi');
    return {f:f,x:x,sd:sd,v:s==='manual'?skN(x.aktual):s==='sales'?(o.hari?o.sales:null):s==='transaksi'?o.trx||null:s==='traffic'?o.traffic||null:o[s],
      tg:s==='sales'?(sd?o.tMtd:o.target):s==='transaksi'?(sd?o.tTcM:o.tTc):x.target!=null?x.target:skN(f.target_umum)};}));
  return o;}
// Skor berbobot dari daftar KPI (paling tinggi 120% per KPI)
function skNilai(o,L){var W=0,sk=0;L.forEach(function(x){x.a=null;if(x.v!=null&&x.tg)x.a=x.f.arah==='turun'?(x.v<=0?SK_CAP:x.tg/x.v):x.v/x.tg;x.b=skN(x.f.bobot)||0;if(x.a!=null&&x.b){W+=x.b;sk+=Math.min(SK_CAP,Math.max(0,x.a))*x.b;}});o.kpi=L;o.skor=W?sk/W:null;o.bobot=W;return o;}
// Tahun berjalan: bulan sebelumnya (jumlah dari server) + bulan yang sedang dibuka
function skYtd(d,tk,o,br){var y=skNol(),th=d.bulan.slice(0,4),m,b,x;SK_JML.forEach(function(k){y[k]=o[k];});SK_BS.forEach(function(q){y.b[q]=o.b[q];});y.tMtd=o.tMtd;y.tTcM=o.tTcM;y.akhir=o.akhir;y.tAov=o.tAov;y.lewat={};
  for(m=1;m<=12;m++){b=th+'-'+('0'+m).slice(-2);y.target=skPlus(y.target,skTBln(d,tk,b,br));y.tTc=skPlus(y.tTc,skTcBln(d,tk,b));if(b>=d.bulan)continue;y.tMtd=skPlus(y.tMtd,skTBln(d,tk,b,br));y.tTcM=skPlus(y.tTcM,skTcBln(d,tk,b));x=d.y[tk+'|'+b];if(!x)continue;
    y.lewat[b]=br?x.b[br]:x.sales;SK_JML.forEach(function(k){y[k]+=k==='sales'&&br?x.b[br]:x[k];});SK_BS.forEach(function(q){y.b[q]+=x.b[q];});}
  return skTurunan(y);}
// Gabungan beberapa toko (per SPV / semua). L = [{t,o,k}] ; k = hitungan sebulan penuh untuk KPI
function skGab(d,L){var g=skNol(),nT=0;L.forEach(function(x){var o=x.o;SK_JML.forEach(function(k){g[k]+=o[k];});SK_BS.forEach(function(q){g.b[q]+=o.b[q];});['target','tMtd','tTc','tTcM'].forEach(function(k){g[k]=skPlus(g[k],o[k]);});if(o.akhir>g.akhir)g.akhir=o.akhir;});skTurunan(g);if(S.sk.f.per==='hari')skSehari(g);
  var rata=function(a,w){var t=0,n=0;a.forEach(function(x){if(x[0]==null)return;var q=w?x[1]||0:1;t+=x[0]*q;n+=q;});return n?t/n:null;},inti=L.filter(function(x){return skI(d,x.t).inti;});if(!inti.length)inti=L;
  g.aovInti=skBagi(inti.reduce(function(s,x){return s+x.k.sA;},0),inti.reduce(function(s,x){return s+x.k.tA;},0));
  g.tAov=rata(inti.map(function(x){return [x.k.tAov,x.k.tTc];}),1);if(g.tAov==null)g.tAov=rata(inti.map(function(x){return [x.k.tAov];}));
  if(!L.length)return skNilai(g,[]);
  return skNilai(g,L[0].k.kpi.map(function(z,i){var f=z.f,s=f.sumber,A=L.map(function(x){return x.k.kpi[i];}),jml=function(p){return A.reduce(function(a,q){return skPlus(a,q[p]);},null);},v,tg;
    if(s==='sales'||s==='transaksi'||s==='traffic'){v=jml('v');tg=jml('tg');}
    else if(s==='aov'){v=g.aovInti;tg=g.tAov;}
    else if(s==='konversi'){v=skBagi(L.reduce(function(a,x){return a+x.k.kK;},0)*100,L.reduce(function(a,x){return a+x.k.tK;},0));tg=rata(A.map(function(q){return [q.tg];}));}
    else{var bs=f.satuan==='%'&&f.arah==='turun',pr=L.map(function(x,j){return [A[j].v,x.k.sales];}),jm=f.satuan==='Rp'||f.satuan==='angka';v=jm?jml('v'):bs?rata(pr,1):null;if(v==null)v=rata(pr);tg=jm?jml('tg'):rata(A.map(function(q){return [q.tg];}));}
    return {f:f,x:{},v:v,tg:tg,sd:z.sd};}));}

// ---------- kerangka ----------
var skGo=go;go=function(t){if(S.tab==='skpi'){skSelesaiKetik();skKirim();}var el=$('pSkpi');el.classList.add('hid');if(t!=='skpi'||!S.me){var bl=skGo.apply(this,arguments);skSub();return bl;}
  v8Nav();S.v6No++;S.tab=t;S.sel={};$('pageTitle').textContent=TITLE[t];document.querySelectorAll('[data-t]').forEach(function(b){b.classList.toggle('on',b.dataset.t===t);});v6NavOn();
  document.querySelectorAll('main>section').forEach(function(e){e.classList.add('hid');});$('filterCard').classList.add('hid');document.querySelectorAll('.onlyMs').forEach(function(e){e.classList.add('hid');});
  el.classList.remove('hid');window.scrollTo(0,0);skSub();var b=document.querySelector('#sideNav button.on');if(b&&b.offsetParent)b.scrollIntoView({block:'nearest'});refresh();};
var skRefresh=refresh;refresh=function(manual){if(S.tab!=='skpi')return skRefresh.apply(this,arguments);if(!S.meta)return Promise.resolve();skSiap();skKirim();
  if(manual)return skMuat(S.sk.bulan,1).then(function(){toast('Data diperbarui','ok');});return skMuat(S.sk.bulan);};
var skExp=exportActive;exportActive=function(){return S.tab==='skpi'?skExport():skExp.apply(this,arguments);};
var skBoot=boot;boot=function(){var r;S.sk.data={};S.sk.tab='';S.sk.bulan='';S.sk.tgl='';S.sk.toko='';S.sk.kirim=0;S.sk.gagal=0;S.sk.err='';S.sk.f=skF0();S.sk.mode='';S.sk.imp=null;skPulih();r=skBoot.apply(this,arguments);skSub();
  // setelah masuk: kirim isian yang tertinggal, lalu siapkan bulan berjalan supaya menu terbuka seketika
  clearTimeout(S.sk.B);S.sk.B=setTimeout(function(){if(!S.me||!S.meta)return;skSiap();skKirim();if(!skD())skAmbil(S.sk.bulan).catch(function(){});},900);return r;};
var skLogout=logout;logout=function(){skSelesaiKetik();S.sk.imp=null;S.sk.data={};S.sk.q={};clearTimeout(S.sk.T);clearTimeout(S.sk.B);$('pSkpi').innerHTML='';return skLogout.apply(this,arguments);};
function skSiap(){var P=S.sk;if(!P.tgl)P.tgl=skHari();if(!P.bulan)P.bulan=skHari().slice(0,7);if(!P.tab)P.tab=isMgr()?'ringkas':'harian';if(!P.toko)P.toko=isMgr()?((S.meta.toko||[])[0]||''):S.me.toko;if(!P.mode)P.mode=window.innerWidth>1000?'tabel':'form';}
// Submenu di sidebar (SPV & Master): dashboard, tiap toko, target. Toko cukup memakai tab di halaman.
function skSub(){var b=document.querySelector('#sideNav button[data-t=skpi]'),e=$('skSub'),P=S.sk,d=skD();if(!b||!S.me||!isMgr()){if(e)e.remove();return;}if(!e){b.insertAdjacentHTML('afterend','<div id="skSub"></div>');e=$('skSub');}
  var L=(d?d.toko:(S.meta&&S.meta.toko)||[]),di=S.tab==='skpi',x=function(on,l,k,t){return '<button type="button" class="'+(on&&di?'on':'')+'" data-sub="'+k+'" data-toko="'+esc(t||'')+'">'+esc(l)+'</button>';};e.classList.toggle('buka',di);
  e.innerHTML=x(P.tab==='ringkas','Dashboard sales','ringkas')+L.map(function(t){return x(P.tab==='toko'&&P.toko===t,t,'toko',t);}).join('')+x(P.tab==='harian','Isi semua toko','harian')+x(P.tab==='impor','Import sales','impor')+(isMaster()?x(P.tab==='target','Target','target')+x(P.tab==='peta','Peta brand'+(skBaruN()?' ('+skBaruN()+')':''),'peta')+x(P.tab==='atur','Pengaturan','atur'):'');}
document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('#skSub button');if(!b)return;skBuka(b.dataset.sub,b.dataset.toko);});
function skBuka(k,t){skSelesaiKetik();if(t)S.sk.toko=t;S.sk.tab=k;var kini=skHari().slice(0,7);if(k!=='target'&&k!=='kpi'&&k!=='toko'&&S.sk.bulan>kini)S.sk.bulan=kini;if(S.tab!=='skpi')return go('skpi');skMuat(S.sk.bulan);window.scrollTo(0,0);}
function skTab(k){skBuka(k);}
function skLangkah(n){skBulan(skGeser(S.sk.bulan,S.sk.tab==='target'?n*12:n));}
function skBulan(b){if(!b||b>skGeser(skHari().slice(0,7),13))return;skSelesaiKetik();var P=S.sk;P.bulan=b;P.tgl=b===skHari().slice(0,7)?skHari():b+'-'+('0'+skHr(b)).slice(-2);P.f.dari=P.f.ke='';if(P.f.per==='hari')P.f.per='bulan';skMuat(b);}
function skToko(t){skSelesaiKetik();S.sk.toko=t;skGambar();}
function skKepala(){var P=S.sk,t=function(k,l){return '<button class="'+(P.tab===k?'on':'')+'" onclick="skTab(\''+k+'\')">'+l+'</button>';};
  return '<div class="tabs sk-tabs">'+(isMgr()?t('ringkas','📊 Dashboard')+t('toko','🏪 Per Toko')+t('harian','✍️ Isi Semua Toko')+t('impor','⬆ Import')+t('kpi','🎯 KPI Toko'):t('ringkas','📊 Dashboard')+t('harian','✍️ Sales Harian')+t('impor','⬆ Import')+t('kpi','🎯 KPI Toko'))+(isMaster()?t('target','🏁 Target')+t('peta','🏷️ Peta Brand'+(skBaruN()?'<span class="sk-n">'+skBaruN()+'</span>':''))+t('atur','⚙️ Pengaturan'):'')+'</div>'
   +(P.tab==='impor'||P.tab==='peta'?'<div class="card sk-bar"><b>'+(P.tab==='peta'?'Peta Brand':'Import sales')+'</b>':'<div class="card sk-bar"><button class="btn ic" aria-label="Sebelumnya" onclick="skLangkah(-1)">◀</button><b>'+(P.tab==='target'?'Tahun '+P.bulan.slice(0,4):esc(skNmBln(P.bulan)))+'</b><button class="btn ic" aria-label="Berikutnya" onclick="skLangkah(1)">▶</button>')+'<span id="skSt" class="sk-st" role="status" aria-live="polite"></span></div>';}
function skRangka(){$('pSkpi').innerHTML=skKepala()+'<div id="skIsi"><div class="card"><div class="skel"></div><div class="skel"></div></div></div>';skStatus();}
function skGambar(){var d=skD(),P=S.sk;if(S.tab!=='skpi')return;if(!d)return skRangka();skHariPas();if(P.tab==='target'||P.tab==='atur'||P.tab==='peta'){if(!isMaster())P.tab='ringkas';}
  if(isMgr()&&d.toko.indexOf(P.toko)<0)P.toko=d.toko[0]||'';
  $('pSkpi').innerHTML=skKepala()+'<div id="skIsi">'+(P.tab==='toko'||P.tab==='harian'&&!isMgr()?skHarian(d):P.tab==='harian'?skHarianSemua(d):P.tab==='kpi'?skKpi(d):P.tab==='target'?skTarget(d):P.tab==='atur'?skAtur(d):P.tab==='impor'?skImpor(d):P.tab==='peta'?skPeta(d):isMgr()?skRingkas(d):skRingkasToko(d,S.me.toko))+'</div>';skStatus();skSub();}

// ---------- 1. sales harian ----------
function skKunci(d){return !isMgr()&&!d.buka;}
function skInp(f,tk,tgl,v,lbl,dis,rc){var tx=f==='catatan'||f==='fokus';return '<input '+(tx?'maxlength="500"':'inputmode="numeric"')+' autocomplete="off" data-sk="'+f+'" data-toko="'+esc(tk)+'" data-tgl="'+tgl+'"'+(rc?' data-r="'+rc[0]+'" data-c="'+rc[1]+'"':'')+' aria-label="'+esc(lbl)+'" value="'+(tx?esc(v||''):skTulis(v,'angka'))+'" placeholder="'+(tx?'':'–')+'"'+(dis?' disabled':'')+'>';}
// Brand yang dipakai toko ini: punya target tahun ini atau sudah ada isian. Sisanya di balik tombol "Brand lain".
function skBrandToko(d,tk){var th=d.bulan.slice(0,4),L=SK_B.filter(function(q){for(var k in d.tb)if(k.indexOf(tk+'|'+th)===0&&d.tb[k][q])return true;for(k in d.s)if(k.indexOf(tk+'|')===0&&d.s[k].b[q]!=null)return true;return false;});if(!L.length)L=SK_B.slice(0,3);return L.concat(SK_BS.filter(function(q){if(q==='LAIN'||SK_B.indexOf(q)>=0)return false;for(var k in d.s)if(k.indexOf(tk+'|')===0&&d.s[k].b[q])return true;return false;}));}
function skHarian(d){var P=S.sk,tk=P.toko,h='',I=skI(d,tk),o=skHitung(d,tk);
  h+='<div class="card sk-tk"><div class="sk-atas">'+(isMgr()?'<label>Toko <select id="skPilihTk" onchange="skToko(this.value)">'+v10Opt(d.toko,tk)+'</select></label>':'<b>'+esc(tk)+'</b>')+(I.spv?'<span class="mu">SPV <b>'+esc(I.spv)+'</b>'+(I.area?' · '+esc(I.area):'')+'</span>':'')
    +skImpBtn()+'<div class="sk-mode" role="group" aria-label="Cara mengisi"><button type="button" class="'+(P.mode==='form'?'on':'')+'" onclick="skMode(\'form\')">Per hari</button><button type="button" class="'+(P.mode==='tabel'?'on':'')+'" onclick="skMode(\'tabel\')">Tabel sebulan</button></div></div>'
    +'<div id="skMaju">'+skMaju(o,skYtd(d,tk,o))+'</div></div>';
  return h+(P.mode==='tabel'?skTabel(d,tk):skForm(d,tk));}
function skMode(m){skSelesaiKetik();S.sk.mode=m;skGambar();}
function skForm(d,tk){var P=S.sk,n=skHr(d.bulan),td=skHari(),dis=skKunci(d),r=d.s[tk+'|'+P.tgl]||{b:{}},chip='',pk=skBrandToko(d,tk),B=function(q){return '<label class="besar"><span>'+skNmBr(q)+'</span>'+skInp('b:'+q,tk,P.tgl,r.b[q],q,dis)+'</label>';},lain=SK_B.filter(function(q){return pk.indexOf(q)<0;});
  if(d.bulan>td.slice(0,7))return '<div class="card empty">Bulan ini belum berjalan. Buka "Tabel sebulan" untuk melihat target hariannya.</div>';
  for(var i=1;i<=n;i++){var g=skTglKe(d.bulan,i);if(g>td)break;var x=d.s[tk+'|'+g];chip+='<button type="button" data-chip="'+g+'" class="'+(g===P.tgl?'on ':'')+(x&&x.sales!=null?'isi':'')+'" onclick="skPilih(\''+g+'\')"><small>'+SK_HARI[skUD(g)].slice(0,3)+'</small>'+i+'</button>';}
  setTimeout(function(){var c=document.querySelector('#skChips .on');if(c)c.parentNode.scrollLeft=c.offsetLeft-c.parentNode.clientWidth/2;},0);
  return '<div class="card"><div class="sk-chips" id="skChips">'+chip+'</div>'+(dis?'<div class="pr-ban wait">Bulan ini sudah dikunci. Hubungi SPV atau Master bila ada koreksi.</div>':'')
    +'<h3 class="sk-h">'+SK_HARI[skUD(P.tgl)]+', '+fmtTgl(P.tgl)+(P.tgl===td?' · hari ini':'')+'</h3><div id="skHasil">'+skHasil(d,tk,P.tgl)+'</div>'
    +'<h4 class="sk-h4">Sales per brand (Rp)'+(r.imp?' · <span class="mu">dari file import</span>':'')+'</h4><div class="sk-form sk-fb">'+pk.map(B).join('')+(r.b.LAIN!=null?B('LAIN'):'')+'</div>'+(lain.length?'<details class="sk-lain"><summary>Brand lain ('+lain.join(', ')+')</summary><div class="sk-form sk-fb">'+lain.map(B).join('')+'</div></details>':'')
    +'<h4 class="sk-h4">Pengunjung dan transaksi</h4><div class="sk-form">'+SK_F.slice(0,4).map(function(f){return '<label><span>'+f[1]+'</span>'+skInp(f[0],tk,P.tgl,r[f[0]],f[1],dis)+'</label>';}).join('')+'</div>'
    +'<h4 class="sk-h4">Loss sales, komplain, dan catatan</h4><div class="sk-form">'+SK_F.slice(4).map(function(f){return '<label><span>'+f[1]+'</span>'+skInp(f[0],tk,P.tgl,r[f[0]],f[1],dis)+'</label>';}).join('')
    +SK_X.map(function(f){return '<label class="penuh"><span>'+f[1]+' (opsional)</span><input data-sk="'+f[0]+'" data-toko="'+esc(tk)+'" data-tgl="'+P.tgl+'" maxlength="500" value="'+esc(r[f[0]]||'')+'" placeholder="'+f[2]+'"'+(dis?' disabled':'')+'></label>';}).join('')+'</div></div>';}
function skPilih(g){skSelesaiKetik();S.sk.tgl=g;skGambar();}
function skHasil(d,tk,g){var r=d.s[tk+'|'+g]||{},hr=skTHari(d,tk,g),tc=skTcBln(d,tk,d.bulan),a=['Total <b>'+skRp(r.sales==null?0:r.sales)+'</b>'];
  if(hr)a.push('Target hari ini <b>'+skRp(hr)+'</b> '+(r.sales!=null?skPill(r.sales/hr):''));if(tc)a.push('Target transaksi <b>'+Math.ceil(tc*skPorsi(d,tk,g))+'</b>');if(r.sales!=null&&r.transaksi)a.push('AoV <b>'+skRp(r.sales/r.transaksi)+'</b>');if(r.qty&&r.transaksi)a.push('UPT <b>'+(r.qty/r.transaksi).toLocaleString('id-ID',{maximumFractionDigits:1})+'</b>');if((r.traffic||r.tcs)&&r.transaksi!=null)a.push('SCR <b>'+skPct(r.transaksi/((r.traffic||0)+(r.tcs||0)))+'</b>');
  return '<div class="sk-hasil">'+a.map(function(x){return '<span>'+x+'</span>';}).join('')+'</div>';}
function skMaju(o,y){var p=o.ach==null?0:Math.min(100,o.ach*100),K=function(l,v,s){return '<div><span class="mu">'+l+'</span><b>'+v+'</b>'+(s||'')+'</div>';};
  return '<div class="sk-maju">'+K('Sales bulan ini',skRp(o.hari?o.sales:0))+K('Target s.d. '+(o.jalan?'hari ini':'akhir bulan'),o.tMtd!=null?skRp(o.tMtd):'—',o.tMtd?' '+skPill(o.achM):'')+K('Target sebulan',o.target?skRp(o.target):'belum diisi',o.target?' <small>'+skPct(o.ach)+' tercapai</small>':'')+(y?K('Tahun berjalan',skJt(y.sales)+(y.tMtd?' <small>dari '+skJt(y.tMtd)+'</small>':''),y.tMtd?' '+skPill(y.achM):''):'')+'</div>'
   +'<div class="sk-prog"><i style="width:'+p.toFixed(1)+'%"></i></div>'+(o.perlu!=null?'<div class="mu">'+(o.perlu>0?'Perlu rata-rata <b>'+skRp(o.perlu)+'</b> per hari untuk '+o.sisa+' hari tersisa.':'Target bulan ini sudah tercapai.')+'</div>':'');}

// Tabel sebulan: urutan kolom sama dengan TEMPLATE HARIAN TOKO, jadi baris dari template bisa ditempel langsung
var SK_KOL=[['total','TOTAL SALES'],['th','TARGET HARIAN'],['ah','% HARIAN'],['mtd','REVENUE MTD'],['tm','TARGET MTD'],['am','% MTD'],['ab','% BULAN'],['tt','TARGET TC'],['at','% TC'],['atv','ATV'],['upt','UPT'],['scr','% SCR']];
function skTurun(d,tk){var tb=skTBln(d,tk,d.bulan),tc=skTcBln(d,tk,d.bulan),n=skHr(d.bulan),td=skHari(),m=0,tm=0,out=[],i;
  for(i=1;i<=n;i++){var g=skTglKe(d.bulan,i),r=d.s[tk+'|'+g]||{},p=skPorsi(d,tk,g),th=tb==null?null:tb*p,isi=r.sales!=null,kj=(r.traffic||0)+(r.tcs||0);m+=r.sales||0;tm+=th||0;
    out.push({total:isi?skTampil(r.sales,'angka'):'',th:th==null?'—':skTampil(th,'angka'),ah:isi&&th?skPill(r.sales/th):'',mtd:g<=td&&m?skTampil(m,'angka'):'',tm:th==null?'—':skTampil(tm,'angka'),am:g<=td&&m&&tm?skPill(m/tm):'',ab:g<=td&&m&&tb?skPct(m/tb):'',tt:tc==null?'—':Math.ceil(tc*p),at:r.transaksi!=null&&tc?skPill(r.transaksi/(tc*p)):'',atv:isi&&r.transaksi?skTampil(r.sales/r.transaksi,'angka'):'',upt:r.qty!=null&&r.transaksi?(r.qty/r.transaksi).toLocaleString('id-ID',{maximumFractionDigits:1}):'',scr:kj&&r.transaksi!=null?skPct(r.transaksi/kj):''});}return out;}
function skTabel(d,tk){var n=skHr(d.bulan),td=skHari(),kunci=skKunci(d),T=skTurun(d,tk),h='',i,D=function(i,k){return '<td data-d="'+k+'"'+(k==='total'?' class="tot"':'')+'>'+T[i][k]+'</td>';},H=function(a){return a.map(function(x){return '<th>'+x+'</th>';}).join('');};
  h='<div class="card">'+(kunci&&d.bulan<=td.slice(0,7)?'<div class="pr-ban wait">Bulan ini sudah dikunci. Hubungi SPV atau Master bila ada koreksi.</div>':'')+'<p class="mu">Kotak putih diisi, kolom abu-abu dihitung otomatis. Bisa tempel langsung dari Excel atau Google Sheets: urutan kolom sama dengan TEMPLATE HARIAN TOKO. Enter pindah ke hari berikutnya.</p><div class="tbl sk-tbl sk-bln" id="skBln"><table><thead><tr><th>TANGGAL</th>'+H(SK_B)+'<th class="ot">TOTAL SALES</th>'+H(SK_F.slice(0,4).map(function(f){return f[1].toUpperCase();}))+SK_KOL.slice(1).map(function(k){return '<th class="ot">'+k[1]+'</th>';}).join('')+H(SK_F.slice(4).map(function(f){return f[1].toUpperCase();}))+H(['DAILY REASON','FOCUS PERFORMANCE'])+'</tr></thead><tbody>';
  for(i=0;i<n;i++){var g=skTglKe(d.bulan,i+1),r=d.s[tk+'|'+g]||{b:{}},dis=kunci||g>td,L=fmtTgl(g);
    h+='<tr data-tgl="'+g+'" class="'+(g===td?'kini':'')+(skUD(g)===0?' ming':'')+'"><td><b>'+(i+1)+'</b> '+SK_HARI[skUD(g)]+'</td>'+SK_B.map(function(q,j){return '<td>'+skInp('b:'+q,tk,g,r.b[q],q+' '+L,dis,[i,skKb(q,j)])+'</td>';}).join('')+D(i,'total')+SK_F.slice(0,4).map(function(f){return '<td>'+skInp(f[0],tk,g,r[f[0]],f[2]+' '+L,dis,[i,f[3]])+'</td>';}).join('')+SK_KOL.slice(1).map(function(k){return D(i,k[0]);}).join('')+SK_F.slice(4).map(function(f){return '<td>'+skInp(f[0],tk,g,r[f[0]],f[2]+' '+L,dis,[i,f[3]])+'</td>';}).join('')+SK_X.map(function(f){return '<td class="tx">'+skInp(f[0],tk,g,r[f[0]],f[1]+' '+L,dis,[i,f[3]])+'</td>';}).join('')+'</tr>';}
  setTimeout(function(){var w=$('skBln'),k=w&&w.querySelector('tr.kini');if(k&&w.scrollHeight>w.clientHeight)w.scrollTop=k.offsetTop-w.clientHeight/2;},0);
  return h+'</tbody></table></div></div>';}
function skTabelSegar(d,tk){var T=skTurun(d,tk);document.querySelectorAll('#skBln tbody tr').forEach(function(tr,i){tr.querySelectorAll('[data-d]').forEach(function(c){var v=String(T[i][c.dataset.d]);if(c._v!==v){c._v=v;c.innerHTML=v;}});});}

function skHarianSemua(d){var P=S.sk,g=P.tgl,td=skHari();if(d.bulan>td.slice(0,7))return '<div class="card empty">Bulan ini belum berjalan.</div>';var L=d.toko.filter(function(t){return !P.f.spv||skI(d,t).spv===P.f.spv;}),K=SK_B.map(function(q,j){return ['b:'+q,q,skKb(q,j)];}).concat(SK_F.map(function(f){return [f[0],f[2],f[3]];}),SK_X.map(function(f){return [f[0],f[1],f[3]];}));
  return '<div class="card"><div class="sk-atas"><button class="btn ic" aria-label="Hari sebelumnya" onclick="skTglSemua(prAdd(S.sk.tgl,-1))">◀</button><label>Tanggal <input type="date" id="skTgl" value="'+g+'" max="'+td+'" onchange="skTglSemua(this.value)"></label><button class="btn ic" aria-label="Hari berikutnya" onclick="skTglSemua(prAdd(S.sk.tgl,1))">▶</button>'+skPilSpv(d,'S.sk.f.spv=this.value;S.sk.f.toko=\'\';skGambar()')+'<span class="mu" id="skJml">'+skJmlIsi(d,g)+'</span>'+skImpBtn()+'</div>'
   +'<div class="tbl sk-tbl sk-bln"><table><thead><tr><th>Toko</th>'+K.slice(0,SK_B.length).map(function(k){return '<th>'+k[1]+'</th>';}).join('')+'<th class="ot">TOTAL</th><th class="ot">Target harian</th>'+K.slice(SK_B.length).map(function(k){return '<th>'+k[1]+'</th>';}).join('')+'<th class="ot">AoV</th></tr></thead><tbody>'+L.map(function(t,i){var r=d.s[t+'|'+g]||{b:{}},I=function(k){var br=k[0].indexOf('b:')===0;return '<td'+(k[2]>30&&k[2]<100?' class="tx"':'')+'>'+skInp(k[0],t,g,br?r.b[k[1]]:r[k[0]],k[1]+' '+t,false,[i,k[2]])+'</td>';};
     return '<tr data-baris="'+esc(t)+'"><td><b>'+esc(t)+'</b>'+(r.oleh?'<div class="mu">diisi '+esc(r.oleh)+'</div>':'')+'</td>'+K.slice(0,SK_B.length).map(I).join('')+'<td data-total class="tot">'+(r.sales==null?'':skTampil(r.sales,'angka'))+'</td><td data-ach>'+skAchH(d,t,r)+'</td>'+K.slice(SK_B.length).map(I).join('')+'<td data-aov>'+skAov(r)+'</td></tr>';}).join('')+'</tbody></table></div></div>';}
function skJmlIsi(d,g){return d.toko.filter(function(t){var r=d.s[t+'|'+g];return r&&r.sales!=null;}).length+' dari '+d.toko.length+' toko sudah mengisi';}
function skAov(r){return r.sales!=null&&r.transaksi?skRp(r.sales/r.transaksi):'—';}
function skAchH(d,t,r,g){var x=skTHari(d,t,g||S.sk.tgl);return x==null?'—':skTampil(x,'angka')+(r.sales!=null&&x?' '+skPill(r.sales/x):'');}
function skTglSemua(v){if(!v||v>skHari())return;skSelesaiKetik();S.sk.tgl=v;if(v.slice(0,7)!==S.sk.bulan){S.sk.bulan=v.slice(0,7);return skMuat(S.sk.bulan);}skGambar();}

// ---------- 2. KPI ----------
function skPilihToko(d){return isMgr()?'<div class="sk-atas"><label>Toko <select onchange="skToko(this.value)">'+v10Opt(d.toko,S.sk.toko)+'</select></label></div>':'';}
function skSkor(o){return '<div class="sk-skor '+skTone(o.skor)+'"><b>'+skPct(o.skor)+'</b><span>'+(o.skor==null?'Skor KPI muncul setelah bobot, target, dan realisasi terisi':'Skor KPI dari '+o.bobot.toLocaleString('id-ID')+'% bobot yang sudah terisi')+'</span></div>';}
function skKpi(d){var P=S.sk,tk=P.toko,o=skHitung(d,tk),depan=d.bulan>skHari().slice(0,7);
  return '<div class="card">'+skPilihToko(d)+(skKunci(d)&&!depan?'<div class="pr-ban wait">Bulan ini sudah dikunci. Hubungi SPV atau Master bila ada koreksi.</div>':'')+'<div id="skSkor">'+skSkor(o)+'</div><div class="sk-kpis">'+o.kpi.map(function(x){var f=x.f,man=f.sumber==='manual',boleh=man&&!depan&&!skKunci(d)&&(isMgr()||f.pengisi==='STORE');
    return '<div class="sk-kpi"><div class="sk-kpi-h"><div><b>'+esc(f.nama)+'</b><div class="mu">'+esc(f.ket)+(f.arah==='turun'?' · makin kecil makin baik':'')+(x.b?' · bobot '+x.b.toLocaleString('id-ID')+'%':'')+'</div></div><span data-kach="'+f.id+'">'+skPill(x.a)+'</span></div>'
     +'<div class="sk-kpi-v"><div><span class="mu">Target'+(x.sd?' s.d. hari ini':'')+'</span><b>'+skTampil(x.tg==null?null:f.satuan==='angka'?Math.ceil(x.tg):x.tg,f.satuan)+'</b></div><div><span class="mu">Realisasi'+(man&&!boleh&&f.pengisi==='PUSAT'&&!isMgr()?' (diisi SPV / Master)':man?'':' (otomatis)')+'</span>'
     +(boleh?'<div class="sk-sat"><input inputmode="decimal" autocomplete="off" data-sk="kpi" data-kpi="'+f.id+'" data-toko="'+esc(tk)+'" aria-label="Realisasi '+esc(f.nama)+'" value="'+skTulis(x.v,f.satuan)+'" placeholder="belum diisi"><i>'+esc(f.satuan)+'</i></div>':'<b>'+skTampil(x.v,f.satuan)+'</b>')+'</div></div></div>';}).join('')+'</div></div>';}

// ---------- 3. ringkasan ----------
function skUbin(l,v,s){return '<div class="v6-tile"><span>'+l+'</span><b>'+v+'</b>'+(s?'<small>'+s+'</small>':'')+'</div>';}
function skRingkasToko(d,tk){var o=skHitung(d,tk),n=skHr(d.bulan),h='<div class="card" id="skMaju">'+skMaju(o,skYtd(d,tk,o))+'</div><div class="v6-tiles">'+skUbin('Proyeksi akhir bulan',skJt(o.proy),o.proyAch!=null?skPct(o.proyAch)+' dari target':o.proy==null?'muncul setelah 5 hari terisi':'')+skUbin('AoV',o.aov==null?'—':skRp(o.aov),o.trx.toLocaleString('id-ID')+' transaksi')+skUbin('SCR (konversi)',o.konversi==null?'—':skPct(o.konversi/100),(o.traffic+o.tcs).toLocaleString('id-ID')+' traffic')+skUbin('Skor KPI',skPct(o.skor),'')+'</div>';
  h+='<div class="card tbl sk-riw" style="padding:0"><table><thead><tr><th>Tanggal</th><th>Sales</th><th>Transaksi</th><th>AoV</th><th>Target harian</th></tr></thead><tbody>';var ada=0;
  for(var i=n;i>0;i--){var g=skTglKe(d.bulan,i),r=d.s[tk+'|'+g];if(g>skHari())continue;ada=1;h+='<tr class="clk" onclick="S.sk.tgl=\''+g+'\';skTab(\'harian\')"><td>'+fmtTgl(g)+'</td><td>'+(r&&r.sales!=null?skRp(r.sales):'<span class="late">belum diisi</span>')+'</td><td>'+(r?skTampil(r.transaksi,'angka'):'—')+'</td><td>'+(r?skAov(r):'—')+'</td><td>'+(r?skAchH(d,tk,r,g):'—')+'</td></tr>';}
  return h+(ada?'':'<tr><td colspan="5" class="empty">Bulan ini belum berjalan.</td></tr>')+'</tbody></table></div>';}
// Dashboard sales: filter -> ubin -> grafik harian -> brand -> SPV -> toko -> KPI
function skSpvs(d){var o={};d.toko.forEach(function(t){var x=skI(d,t).spv;if(x)o[x]=1;});return Object.keys(o).sort();}
function skPilSpv(d,js){var L=skSpvs(d);return L.length?'<label>SPV <select data-fl="spv" onchange="'+js+'">'+v10Opt([['','Semua SPV']].concat(L.map(function(x){return [x,x];})),S.sk.f.spv)+'</select></label>':'';}
function skF(k,v){var F=S.sk.f;if(k==='per'&&(v==='hari'||F.per==='hari'))F.dari=F.ke='';F[k]=v;if(k==='per'&&v==='hari'&&S.sk.bulan!==skHari().slice(0,7)){S.sk.bulan=skHari().slice(0,7);S.sk.tgl=skHari();return skMuat(S.sk.bulan);}if(k==='spv')F.toko='';if(k==='per'&&v==='rentang'&&!F.dari){F.ke=S.sk.tgl;F.dari=S.sk.bulan+'-01';}if((k==='dari'||k==='ke')&&F.dari&&F.ke&&F.dari>F.ke){if(k==='dari')F.ke=v;else F.dari=v;}skGambar();}
function skFReset(){S.sk.f=skF0();skGambar();}
function skSaring(d){var F=S.sk.f,b=d.bulan,rt=skRt(),L=d.toko.filter(function(t){return (!F.spv||skI(d,t).spv===F.spv)&&(!F.toko||t===F.toko);}).map(function(t){var k=skHitung(d,t),o=rt||F.brand?skHitung(d,t,rt?F.dari:skTglKe(b,1),rt?F.ke:skTglKe(b,skHr(b)),F.brand):k;if(F.per==='tahun')o=skYtd(d,t,o,F.brand);if(F.per==='hari')skSehari(o);return {t:t,o:o,k:k};});
  if(F.kon==='bawah')L=L.filter(function(x){return x.o.achM!=null&&x.o.achM<1;});if(F.kon==='capai')L=L.filter(function(x){return x.o.achM!=null&&x.o.achM>=1;});if(F.kon==='belum'){var k=skHariIsi(d);L=L.filter(function(x){var r=d.s[x.t+'|'+k];return tkBuka(x.t,k)&&!(r&&r.sales!=null);});}return L;}
function skHariIsi(d){var td=skHari();if(S.sk.f.per==='hari')return td;return d.bulan===td.slice(0,7)?(td.slice(8)==='01'?td:prAdd(td,-1)):skTglKe(d.bulan,skHr(d.bulan));}
function skAngka(v){return v?Math.round(v).toLocaleString('id-ID'):'—';}
function skFilter(d){var F=S.sk.f,b=d.bulan,mx=skTglKe(b,skHr(b)),sel=function(k,l,o){return '<label>'+l+' <select data-fl="'+k+'" onchange="skF(\''+k+'\',this.value)">'+v10Opt(o,F[k])+'</select></label>';},tk=d.toko.filter(function(t){return !F.spv||skI(d,t).spv===F.spv;}),pakai=F.per!=='bulan'||F.spv||F.toko||F.brand||F.kon;
  return '<div class="card sk-fil">'+sel('per','Periode',SK_PER)+(F.per==='rentang'?'<label>Dari <input type="date" min="'+b+'-01" max="'+mx+'" value="'+F.dari+'" onchange="skF(\'dari\',this.value)"></label><label>Sampai <input type="date" min="'+b+'-01" max="'+mx+'" value="'+F.ke+'" onchange="skF(\'ke\',this.value)"></label>':'')
   +skPilSpv(d,"skF('spv',this.value)")+sel('toko','Toko',[['','Semua toko']].concat(tk.map(function(t){return [t,t];})))+sel('brand','Brand',[['','Semua brand']].concat(SK_B.map(function(q){return [q,q];})))+sel('kon','Kondisi',[['','Semua'],['bawah','Di bawah target'],['capai','Sudah capai target'],['belum','Belum isi '+fmtTgl(skHariIsi(d))]])+(pakai?'<button class="btn s" onclick="skFReset()">Hapus filter</button>':'')+'</div>';}
function skPer(d){var F=S.sk.f;return F.per==='hari'?'hari ini, '+fmtTgl(F.dari):F.per==='tahun'?'Januari s.d. '+skNmBln(d.bulan):F.per==='rentang'&&F.dari?fmtTgl(F.dari)+' s.d. '+fmtTgl(F.ke):skNmBln(d.bulan);}
function skGrafik(d,L){var F=S.sk.f,A=[],i,g,mx=0,hrini=skHari();
  if(F.per==='tahun'){var th=d.bulan.slice(0,4);for(i=1;i<=12;i++){g=th+'-'+('0'+i).slice(-2);if(g>d.bulan)break;var v=0,t=0;L.forEach(function(x){v+=g===d.bulan?(F.brand?x.k.b[F.brand]:x.k.sales):x.o.lewat[g]||0;t+=skTBln(d,x.t,g,F.brand)||0;});A.push([BULAN[i-1].slice(0,3),skNmBln(g),v,t]);}}
  else for(i=1;i<=skHr(d.bulan);i++){g=skTglKe(d.bulan,i);if(F.per==='rentang'&&F.dari&&(g<F.dari||g>F.ke))continue;var s=0,q=0;L.forEach(function(x){var r=d.s[x.t+'|'+g];s+=r?(F.brand?r.b[F.brand]:r.sales)||0:0;q+=skTHari(d,x.t,g,F.brand)||0;});A.push([i,SK_HARI[skUD(g)]+', '+fmtTgl(g),s,q,g>hrini]);}
  A.forEach(function(a){mx=Math.max(mx,a[2],a[3]);});if(!mx)return '<div class="card empty">Belum ada sales dan target untuk pilihan ini.</div>';
  var u=Math.pow(10,Math.floor(Math.log(mx)/Math.LN10)),at=[1,1.5,2,3,4,5,6,8,10].filter(function(z){return z*u>=mx;})[0]*u;
  return '<div class="card sk-gr"><div class="sk-gr-h"><b>Sales '+(F.per==='tahun'?'per bulan':'per hari')+' dan target'+(F.per==='hari'?' · '+esc(skNmBln(d.bulan)):'')+'</b><span class="lg"><i class="b"></i>Sales</span><span class="lg"><i class="t"></i>Target</span></div><div class="sk-plot" id="skPlot">'+[1,.5].map(function(z){return '<div class="gr" style="bottom:'+z*100+'%"><span>'+skTampil(at*z,'angka')+'</span></div>';}).join('')
   +'<div class="sk-kol">'+A.map(function(a){return '<div class="k" tabindex="0" data-tip="'+esc(a[1])+'|'+(a[4]?'':skRp(a[2]))+'|'+(a[3]?skRp(a[3]):'')+'|'+(a[3]&&!a[4]?skPct(a[2]/a[3]):'')+'" aria-label="'+esc(a[1]+': sales '+skRp(a[2])+', target '+skRp(a[3]))+'"><i class="b" style="height:'+(a[2]/at*100).toFixed(2)+'%"></i>'+(a[3]?'<i class="t" style="bottom:'+(a[3]/at*100).toFixed(2)+'%"></i>':'')+'</div>';}).join('')+'<div id="skTip" class="hid"></div></div></div><div class="sk-sb">'+A.map(function(a,i){return '<span>'+(A.length>16&&i%2?'<em>'+a[0]+'</em>':a[0])+'</span>';}).join('')+'</div></div>';}
function skTip(e){var k=e.target.closest&&e.target.closest('#skPlot .k'),t=$('skTip');if(!t)return;if(!k){t.classList.add('hid');return;}var a=k.dataset.tip.split('|');t.textContent='';[a[0],a[1]?'Sales '+a[1]:'Belum berjalan',a[2]?'Target '+a[2]:'',a[3]?'Pencapaian '+a[3]:''].forEach(function(x,i){if(!x)return;var r=document.createElement(i?'span':'b');r.textContent=x;t.appendChild(r);});
  t.classList.remove('hid');var w=k.parentNode.clientWidth,x=k.offsetLeft+k.offsetWidth/2,h=t.offsetWidth/2;t.style.left=Math.max(h,Math.min(w-h,x))+'px';}
['mouseover','focusin','click'].forEach(function(n){document.addEventListener(n,function(e){if(S.tab==='skpi')skTip(e);});});
function skBrandT(d,L,G){var F=S.sk.f,tg={};if(F.brand)return '';SK_B.forEach(function(q){tg[q]=null;L.forEach(function(x){var b=d.bulan,rt=skRt(),o;if(F.per==='tahun'){o=skYtd(d,x.t,skHitung(d,x.t,skTglKe(b,1),skTglKe(b,skHr(b)),q),q);}else o=skHitung(d,x.t,rt?F.dari:skTglKe(b,1),rt?F.ke:skTglKe(b,skHr(b)),q);tg[q]=skPlus(tg[q],F.per==='hari'?o.target:o.tMtd);});});
  var punya=SK_BS.slice(0,-1),ada=punya.filter(function(q){return G.b[q]||tg[q]||SK_B.indexOf(q)>=0;}),rinci=ada.some(function(q){return tg[q];}),kos=ada.filter(function(q){return !G.b[q];}),tot=punya.reduce(function(a,q){return a+G.b[q];},0),blm=G.b.LAIN||0,lain=G.sales-tot-blm;if(!G.sales&&!G.tMtd&&!rinci)return '';
  return '<div class="card tbl sk-riw sk-brand"><table><thead><tr><th>Brand</th><th>Sales</th><th>Target '+(F.per==='hari'?'':'s.d. ')+'hari ini</th><th>Pencapaian</th><th>Porsi</th></tr></thead><tbody>'+ada.map(function(q){return '<tr'+(G.b[q]?'':' class="nol"')+'><td><b>'+esc(q)+'</b></td><td>'+(G.b[q]?skAngka(G.b[q]):'0')+'</td><td>'+skAngka(tg[q])+'</td><td>'+skPill(tg[q]?G.b[q]/tg[q]:null)+'</td><td><span class="sk-por"><i style="width:'+(G.sales?G.b[q]/G.sales*100:0).toFixed(1)+'%"></i></span> '+skPct(G.sales?G.b[q]/G.sales:null)+'</td></tr>';}).join('')+(blm?'<tr'+(isMaster()?' class="clk" onclick="skBuka(\'peta\')"':'')+'><td>'+SK_LAINT+'</td><td>'+skAngka(blm)+'</td><td></td><td></td><td>'+skPct(G.sales?blm/G.sales:null)+'</td></tr>':'')+(lain>.5?'<tr><td class="mu">Belum dirinci per brand</td><td>'+skAngka(lain)+'</td><td></td><td></td><td>'+skPct(lain/G.sales)+'</td></tr>':'')+'<tr class="jml"><td>TOTAL</td><td>'+skAngka(G.sales)+'</td><td>'+skAngka(G.tMtd)+'</td><td>'+skPill(G.achM)+'</td><td></td></tr></tbody></table>'
    +(!rinci&&G.tMtd||kos.length?'<p class="mu">'+(!rinci&&G.tMtd?'Target periode ini berupa total per toko, belum dirinci per brand, jadi pencapaian hanya ada di baris TOTAL. ':'')+(kos.length?esc(kos.join(', '))+' belum punya sales di periode ini.':'')+'</p>':'')+'</div>';}
function skRingkas(d){var F=S.sk.f,L=skSaring(d),G=skGab(d,L),br=!!F.brand,td=skHari(),kmr=skHariIsi(d),blm=L.filter(function(x){var r=d.s[x.t+'|'+kmr];return tkBuka(x.t,kmr)&&!(r&&r.sales!=null);}).length,M=d.bulan===td.slice(0,7)||F.per==='tahun',hr=F.per==='hari',sd=hr?'hari ini':M?'s.d. hari ini':'';
  var h=skBanBaru()+skFilter(d);if(!L.length)return h+'<div class="card empty">Tidak ada toko yang cocok dengan filter ini.</div>';
  h+='<div class="v6-tiles sk-ub">'+skUbin('Sales '+esc(skPer(d)),hr&&!G.hari?'—':skJt(G.sales),hr&&!G.hari?'belum ada yang mengisi':F.brand?esc(F.brand):L.length+' toko')+skUbin('Pencapaian '+sd,skPct(G.achM),G.tMtd?'target '+skJt(G.tMtd):'target belum diisi')+(hr?'':skUbin(F.per==='tahun'?'Dari target setahun':F.per==='rentang'?'Dari target rentang':'Dari target sebulan',skPct(G.ach),G.target?'target '+skJt(G.target):''))
    +(br?'':skUbin('Transaksi',G.trx.toLocaleString('id-ID'),G.tTcM?skPct(G.achTc)+' dari target '+skAngka(G.tTcM):'')+skUbin('AoV',G.aov==null?'—':skRp(G.aov),G.upt?'UPT '+G.upt.toLocaleString('id-ID',{maximumFractionDigits:1})+' pcs':'')+skUbin('SCR (konversi)',G.konversi==null?'—':skPct(G.konversi/100),(G.traffic+G.tcs).toLocaleString('id-ID')+' traffic')+skUbin('Loss sales',G.loss?skJt(G.loss):'—',(G.kl+G.kp)+' komplain')+skUbin('Belum isi',blm+' toko',fmtTgl(kmr)))+'</div>';
  h+='<div class="sk-dua">'+skGrafik(d,L)+skBrandT(d,L,G)+'</div>';
  var K=['Sales','Target '+(sd||''),'Pencapaian'].concat(hr?[]:['% target '+(F.per==='tahun'?'setahun':F.per==='rentang'?'rentang':'sebulan')],br?[]:['Transaksi','% target TC','AoV','SCR','Loss sales','Komplain','Skor KPI']),B=function(o,s){return '<td>'+skAngka(o.sales)+'</td><td>'+skAngka(o.tMtd)+'</td><td>'+skPill(o.achM)+'</td>'+(hr?'':'<td>'+skPct(o.ach)+'</td>')+(br?'':'<td>'+skAngka(o.trx)+'</td><td>'+skPill(o.achTc)+'</td><td>'+skAngka(o.aov)+'</td><td>'+(o.konversi==null?'—':skPct(o.konversi/100))+'</td><td>'+skAngka(o.loss)+'</td><td>'+skAngka(o.kl+o.kp)+'</td><td>'+skPill(s)+'</td>');},th=function(a){return '<thead><tr>'+a.map(function(x){return '<th>'+x+'</th>';}).join('')+'</tr></thead>';};
  var U={},W=[];L.forEach(function(x){var s=skI(d,x.t).spv||'Belum ada SPV';if(!U[s]){U[s]=[];W.push(s);}U[s].push(x);});W.sort(function(a,b){return (skI(d,U[a][0].t).area||'~')<(skI(d,U[b][0].t).area||'~')?-1:1;});var GS={};W.forEach(function(s){GS[s]=skGab(d,U[s]);});
  h+='<h3 class="sk-h">Per SPV</h3><div class="card tbl sk-riw" id="skTSpv"><table>'+th(['SPV'].concat(K))+'<tbody>'+W.map(function(s){var a=skI(d,U[s][0].t).area;return '<tr class="clk" data-spv="'+esc(s)+'" onclick="skF(\'spv\',S.sk.f.spv||this.dataset.spv===\'Belum ada SPV\'?\'\':this.dataset.spv)"><td><b>'+esc(s)+'</b><div class="mu">'+(a?esc(a)+' · ':'')+U[s].length+' toko</div></td>'+B(GS[s],GS[s].skor)+'</tr>';}).join('')+(W.length>1?'<tr class="jml"><td><b>TOTAL</b></td>'+B(G,G.skor)+'</tr>':'')+'</tbody></table></div>';
  L.sort(function(a,b){return (b.o.achM==null?-1:b.o.achM)-(a.o.achM==null?-1:a.o.achM)||b.o.sales-a.o.sales;});
  h+='<h3 class="sk-h">Per toko</h3><div class="card tbl sk-riw" id="skTToko"><table>'+th(['Toko'].concat(K,['Terakhir diisi']))+'<tbody>'+L.map(function(x){return '<tr class="clk" data-t2="'+esc(x.t)+'" onclick="skBuka(\'toko\',this.dataset.t2)"><td><b>'+esc(x.t)+'</b><div class="mu">'+esc(skI(d,x.t).spv)+'</div></td>'+B(x.o,x.k.skor)+'<td>'+(x.o.akhir?fmtTgl(x.o.akhir):tkBuka(x.t)?'<span class="late">belum ada</span>':'<span class="mu">buka '+fmtTgl(tkTgl(x.t))+'</span>')+'</td></tr>';}).join('')+'</tbody></table></div>';
  if(!br){var D=L[0].k.kpi,sel=function(q){return '<td>'+(q.v==null?'<span class="mu">—</span>':skTampil(q.v,q.f.satuan))+(q.a==null?'':' '+skPill(q.a))+'<div class="mu">'+(q.tg==null?'':'target '+skTampil(q.f.satuan==='angka'?Math.ceil(q.tg):q.tg,q.f.satuan))+'</div></td>';};
    h+='<h3 class="sk-h">KPI per toko dan SPV · '+esc(skNmBln(d.bulan))+'</h3><div class="card tbl sk-riw" id="skTKpi"><table>'+th(['Toko'].concat(D.map(function(q){return esc(q.f.nama)+(q.b?' <small>'+q.b.toLocaleString('id-ID')+'%</small>':'');}),['Skor']))+'<tbody>'+W.map(function(s){return '<tr class="jml"><td><b>'+esc(s)+'</b></td>'+GS[s].kpi.map(sel).join('')+'<td>'+skPill(GS[s].skor)+'</td></tr>'+U[s].map(function(x){return '<tr class="clk" data-t2="'+esc(x.t)+'" onclick="skBuka(\'kpi\',this.dataset.t2)"><td>'+esc(x.t)+'</td>'+x.k.kpi.map(sel).join('')+'<td>'+skPill(x.k.skor)+'</td></tr>';}).join('');}).join('')+'</tbody></table></div>';
    h+='<p class="mu">KPI SPV: transaksi dijumlah, AoV dari toko lama saja, biaya ditimbang sales, layanan dan akurasi stok dirata-rata. Skor memakai bulan yang dibuka.</p>';}
  var lu={},nt=0;Object.keys(d.t).forEach(function(k){var t=k.split('|')[0];if(d.t[k]&&d.toko.indexOf(t)<0){lu[t]=1;nt+=d.t[k];}});lu=Object.keys(lu);if(lu.length)h+='<div class="pr-ban wait">'+lu.length+' unit punya target '+d.bulan.slice(0,4)+' (total '+skJt(nt)+') tetapi belum terdaftar sebagai toko aktif, jadi belum masuk angka di atas: '+esc(lu.join(', '))+'. '+(isMaster()?'Tambahkan di tab Pengaturan saat toko dibuka.':'')+'</div>';
  return h;}

// ---------- 4. target setahun (Master) ----------
function skTg(d){var a=d.def.filter(function(f){return f.aktif==='Y'&&f.sumber!=='sales';}).map(function(f){return [f.id,'Target '+f.nama];});return [['SALES','Target sales total (Rp)']].concat(SK_B.map(function(q){return ['B:'+q,'Target sales '+q+' (Rp)'];}),a,[['BOBOT','Pola hari (bobot Senin s.d. Minggu)']]);}
function skTgB(){return S.sk.tg.slice(0,2)==='B:'?S.sk.tg.slice(2):'';}
function skTgSat(d){var f=d.def.filter(function(f){return f.id===S.sk.tg;})[0];return S.sk.tg==='BOBOT'?'bobot':S.sk.tg==='SALES'||!f?'Rp':f.satuan;}
function skTgAmbil(d,t,b){if(S.sk.tg==='SALES')return d.t[t+'|'+b];if(skTgB())return (d.tb[t+'|'+b]||{})[skTgB()];var x=d.k[t+'|'+b+'|'+S.sk.tg];return x?x.target:null;}
function skTgKunci(d,t,b){return S.sk.tg==='SALES'&&Object.keys(d.tb[t+'|'+b]||{}).length>0;}
function skTgJml(d,t,th){var n=null;for(var m=1;m<=12;m++)n=skPlus(n,skTgAmbil(d,t,th+'-'+('0'+m).slice(-2)));return skAngka(n);}
function skPola(d){return '<div class="card"><div class="sk-atas"><label>Yang diisi <select onchange="skSelesaiKetik();S.sk.tg=this.value;skGambar()">'+v10Opt(skTg(d),S.sk.tg)+'</select></label></div><p class="mu">1 = hari biasa. Hari yang lebih ramai diberi angka lebih besar, misalnya 1,2. Target sehari = target sebulan x bobot hari itu / jumlah bobot sebulan, jadi jumlah sebulan tetap sama.</p><div class="tbl sk-tbl"><table><thead><tr><th>Toko</th>'+[1,2,3,4,5,6,0].map(function(i){return '<th>'+SK_HARI[i]+'</th>';}).join('')+'</tr></thead><tbody>'
  +d.toko.map(function(t,i){return '<tr><td><b>'+esc(t)+'</b></td>'+skI(d,t).w.map(function(v,j){return '<td><input inputmode="decimal" autocomplete="off" data-sk="bobot" data-r="'+i+'" data-c="'+(j+1)+'" data-toko="'+esc(t)+'" data-hari="'+(j+1)+'" aria-label="Bobot '+SK_HARI[(j+1)%7]+' '+esc(t)+'" value="'+skTulis(v==null?null:Math.round(v*1e4)/1e4,'bobot')+'"></td>';}).join('')+'</tr>';}).join('')+'</tbody></table></div></div>';}
// Unduh target harian setahun (semua toko)
function skUnduhHarian(){var d=skD(),th=d.bulan.slice(0,4),out=[];d.toko.forEach(function(t){for(var m=1;m<=12;m++){var b=th+'-'+('0'+m).slice(-2),tc=skTcBln(d,t,b);if(skTBln(d,t,b)==null&&tc==null)continue;for(var i=1;i<=skHr(b);i++){var g=skTglKe(b,i),o={'Toko':t,'SPV':skI(d,t).spv,'Tanggal':g,'Hari':SK_HARI[skUD(g)]};SK_B.forEach(function(q){o[q]=Math.round(skTHari(d,t,g,q)||0);});o['TOTAL TARGET HARIAN']=Math.round(skTHari(d,t,g)||0);o['TARGET TC HARIAN']=tc==null?'':Math.round(tc*skPorsi(d,t,g)*10)/10;out.push(o);}}});
  if(!out.length)return toast('Target tahun '+th+' belum diisi',true);return prDownload(out,'TARGET_HARIAN_'+th);}
function skTarget(d){var L=skTg(d),th=d.bulan.slice(0,4),sat;if(!L.some(function(x){return x[0]===S.sk.tg;}))S.sk.tg='SALES';if(S.sk.tg==='BOBOT')return skPola(d);sat=skTgSat(d);var jm=sat==='Rp'&&(S.sk.tg==='SALES'||skTgB())||sat==='angka';var f=d.def.filter(function(f){return f.id===S.sk.tg;})[0],um=S.sk.tg!=='SALES'&&f?skN(f.target_umum):null;
  var h='<div class="card"><div class="sk-atas"><label>Yang diisi <select onchange="skSelesaiKetik();S.sk.tg=this.value;skGambar()">'+v10Opt(L,S.sk.tg)+'</select></label><label>Tahun <select onchange="skBulan(this.value+S.sk.bulan.slice(4))">'+[-1,0,1].map(function(i){var y=String(+skHari().slice(0,4)+i);return '<option'+(y===th?' selected':'')+'>'+y+'</option>';}).join('')+'</select></label><button class="btn s" onclick="skUnduhHarian()">⬇ Target harian setahun</button></div>'
    +'<p class="mu">'+(S.sk.tg==='SALES'?'Total dihitung dari target per brand. Toko yang belum dirinci bisa diisi totalnya di sini. ':'')+'Bisa ditempel langsung dari Excel: salin tabel angka, klik kotak pertama, lalu tempel. Tombol → menyalin angka terakhir di baris itu ke bulan kosong setelahnya.'+(um!=null?' Kotak kosong memakai target umum '+skTampil(um,sat)+'.':'')+'</p><div class="tbl sk-tbl sk-thn"><table><thead><tr><th>Toko</th>';
  for(var m=1;m<=12;m++)h+='<th>'+BULAN[m-1].slice(0,3)+'</th>';h+=(jm?'<th>Setahun</th>':'')+'<th></th></tr></thead><tbody>'+d.toko.map(function(t,i){var r='<tr><td><b>'+esc(t)+'</b></td>';for(var m=1;m<=12;m++){var b=th+'-'+('0'+m).slice(-2);r+='<td><input inputmode="decimal" autocomplete="off" data-sk="target" data-r="'+i+'" data-c="'+m+'" data-toko="'+esc(t)+'" data-bulan="'+b+'" aria-label="'+esc(t)+' '+BULAN[m-1]+'" value="'+skTulis(skTgAmbil(d,t,b),sat)+'"'+(skTgKunci(d,t,b)?' disabled title="Ubah lewat target per brand"':'')+'></td>';}
    return r+(jm?'<td class="tot" data-tot="'+esc(t)+'">'+skTgJml(d,t,th)+'</td>':'')+'<td><button type="button" class="btn s" title="Salin ke bulan kosong setelahnya" aria-label="Salin ke kanan '+esc(t)+'" onclick="skKanan('+i+')">→</button></td></tr>';}).join('')+'</tbody></table></div></div>';return h;}
function skIsiTg(inp,v){var sat=skTgSat(skD()),n=skBaca(v,sat);inp.value=skTulis(n,sat);skOlah(inp);}
function skKanan(i){var a=[].slice.call(document.querySelectorAll('#skIsi [data-sk=target][data-r="'+i+'"]')),v='';a.forEach(function(x){if(x.disabled)return;if(x.value)v=x.value;else if(v)skIsiTg(x,v);});}
// Tempel dari Excel / Google Sheets ke tabel mana pun di menu ini
document.addEventListener('paste',function(e){var t=e.target;if(!t||!t.dataset||!t.dataset.sk||t.dataset.r==null)return;var s=(e.clipboardData||window.clipboardData).getData('text');if(!/[\t\n]/.test(s.trim()))return;e.preventDefault();var n=0,P=S.sk,d=skD(),peta={};P.massal=1;S.sk.ketik=null;
  document.querySelectorAll('#skIsi input[data-r]').forEach(function(x){peta[x.dataset.r+'|'+x.dataset.c]=x;});
  try{s.replace(/\r/g,'').replace(/\n+$/,'').split('\n').forEach(function(l,i){l.split('\t').forEach(function(v,j){var x=peta[(+t.dataset.r+i)+'|'+(+t.dataset.c+j)],k=x&&x.dataset.sk;v=v.trim();if(!x||x.disabled||!v)return;
    if(k==='target')skIsiTg(x,skTempel(v,skTgSat(d)));else if(k==='bobot'){x.value=skTempel(v,'%');skOlah(x);}else if(k==='catatan'||k==='fokus'){x.value=v.replace(/^"|"$/g,'').slice(0,500);skOlah(x);}else{var mi=(k==='qty'||k.indexOf('b:')===0)&&/^\s*(Rp\s*)?[-(]/i.test(v)?'-':'';v=skTempel(v,'Rp');if(v===''||+skBulat(v)===0&&k.indexOf('b:')===0)return;x.value=skTulis(mi+skBulat(v),'angka');skOlah(x);}n++;});});}finally{P.massal=0;}
  skCatat();skGambar();toast(n+' isian ditempel','ok');});
// Angka dari Excel: "Rp 1.500.000,00", "1,500,000", "97,5%"
function skTempel(v,sat){v=String(v).replace(/[^\d.,]/g,'');if(skDes(sat))return v;return v.replace(/[.,]\d{1,2}$/,'');}

// ---------- 5. daftar KPI (Master) ----------
function skAturToko(d){var L=skSpvs(d);return '<div class="card"><h3 class="sk-h" style="margin-top:0">SPV, area, dan tanggal buka toko</h3><p class="mu">Dipakai untuk breakdown SPV dan filter. "Toko lama" ikut dihitung di AoV area.'+(tkAda()?' Toko yang belum buka tidak ditagih sampai tanggal bukanya. Kosongkan bila toko sudah berjalan.':'')+'</p><datalist id="skDlSpv">'+L.map(function(x){return '<option value="'+esc(x)+'">';}).join('')+'</datalist><div class="tbl sk-tbl sk-inf"><table><thead><tr><th>Toko</th><th>SPV</th><th>Area</th><th>AoV area</th>'+(tkAda()?'<th>Tanggal buka</th>':'')+(d.v>=3?'<th></th>':'')+'</tr></thead><tbody>'
  +d.toko.map(function(t){var I=skI(d,t),x='data-toko="'+esc(t)+'"';return '<tr><td><b>'+esc(t)+'</b></td><td><input data-sk="spv" '+x+' list="skDlSpv" maxlength="60" aria-label="SPV '+esc(t)+'" value="'+esc(I.spv)+'"></td><td><input data-sk="area" '+x+' maxlength="30" aria-label="Area '+esc(t)+'" value="'+esc(I.area)+'"></td><td><select data-sk="inti" '+x+' aria-label="Hitung di AoV area '+esc(t)+'">'+v10Opt([['Y','Toko lama'],['N','Tidak dihitung']],I.inti?'Y':'N')+'</select></td>'+(tkAda()?tkKolom(t):'')+(d.v>=3?'<td><button type="button" class="btn s" '+x+' onclick="skTokoNamaUbah(this.dataset.toko)">Ganti nama</button> <button type="button" class="btn s" '+x+' onclick="skTokoAktif(this.dataset.toko,\'N\')">Nonaktifkan</button></td>':'')+'</tr>';}).join('')+'</tbody></table></div></div>';}
function skAtur(d){var tot=d.def.filter(function(f){return f.aktif==='Y';}).reduce(function(s,f){return s+(skN(f.bobot)||0);},0),op=function(o,v){return Object.keys(o).map(function(k){return '<option value="'+k+'"'+(k===v?' selected':'')+'>'+o[k]+'</option>';}).join('');},sat=['%','Rp','angka','skor'];
  var baris=function(f){var s=sat.indexOf(f.satuan)<0&&f.satuan?sat.concat(f.satuan):sat;return '<div class="sk-def'+(f.aktif==='N'?' mati':'')+'" data-def="'+esc(f.id||'')+'" data-urutan="'+(f.urutan||100)+'"><label class="l">Nama KPI<input data-f="nama" maxlength="80" value="'+esc(f.nama||'')+'"></label><label>Bobot (%)<input data-f="bobot" inputmode="decimal" value="'+skTulis(f.bobot,'%')+'"></label><label>Satuan<select data-f="satuan">'+v10Opt(s,f.satuan||'%')+'</select></label>'
    +'<label>Target umum<input data-f="target_umum" inputmode="decimal" value="'+skTulis(f.target_umum,f.satuan||'%')+'" placeholder="opsional"></label><label>Penilaian<select data-f="arah">'+op({naik:'Makin besar makin baik',turun:'Makin kecil makin baik'},f.arah)+'</select></label><label>Sumber realisasi<select data-f="sumber">'+op(SK_SRC,f.sumber)+'</select></label><label>Yang mengisi<select data-f="pengisi">'+op({STORE:'Toko',PUSAT:'SPV / Master'},f.pengisi)+'</select></label>'
    +'<label class="l">Keterangan<input data-f="ket" maxlength="200" value="'+esc(f.ket||'')+'"></label><label>Status<select data-f="aktif">'+op({Y:'Aktif',N:'Nonaktif'},f.aktif||'Y')+'</select></label><button type="button" class="btn p" onclick="skDefSimpan(this)">'+(f.id?'Simpan':'+ Tambah KPI')+'</button></div>';};
  return skAturToko11(d)+skAturToko(d)+skAturBrand(d)+'<div class="card"><h3 class="sk-h" style="margin-top:0">Daftar KPI</h3><p class="mu">Total bobot KPI aktif: '+pill(tot.toLocaleString('id-ID')+'%',Math.abs(tot-100)<.01?'g':'r')+(Math.abs(tot-100)<.01?'':' Sebaiknya 100%.')+' Target per toko dan per bulan diisi di tab Target; bila kosong dipakai target umum.</p>'+d.def.map(baris).join('')+'<h3 class="sk-h">KPI baru</h3>'+baris({})+'</div>';}
function skDefSimpan(b){var r=b.closest('.sk-def'),p={id:r.dataset.def,urutan:r.dataset.urutan},sat=r.querySelector('[data-f=satuan]').value;r.querySelectorAll('[data-f]').forEach(function(x){p[x.dataset.f]=x.value.trim();});p.bobot=skBaca(p.bobot,'%');p.target_umum=skBaca(p.target_umum,sat);
  if(!p.nama)return toast('Isi nama KPI',true);b.disabled=true;prQuiet('skpiDef',{data:p}).then(function(){toast('KPI tersimpan','ok');S.sk.no++;S.sk.data={};return skMuat(S.sk.bulan,1);}).catch(function(e){b.disabled=false;toast((e&&e.message)||String(e),true);});}

// ---------- ketikan -> layar -> antrean ----------
function skOlah(t){var d=skD(),x=t.dataset,k=x.sk,tk=x.toko,P=S.sk;if(!d)return;
  if(k==='target'){var s=skTgSat(d),n=skBaca(t.value,s),lama=skTgAmbil(d,tk,x.bulan),br=skTgB();if((lama==null?'':String(lama))===(n===''?'':String(Number(n))))return;skAntre(P.tg==='SALES'||br?{j:'target',toko:tk,bulan:x.bulan,brand:br,nilai:n}:{j:'kpitarget',toko:tk,bulan:x.bulan,kpi:P.tg,nilai:n});
    if(!P.massal)document.querySelectorAll('#skIsi [data-tot]').forEach(function(e){if(e.dataset.tot===tk)e.textContent=skTgJml(d,tk,d.bulan.slice(0,4));});return;}
  if(k==='bobot'){var w=skBaca(t.value,'%').replace(/\.$/,'');if(w!==''&&Math.abs(Number(w)-Math.round(skI(d,tk).w[x.hari-1]*1e4)/1e4)<1e-9)return;return skAntre({j:'bobot',toko:tk,hari:+x.hari,nilai:w});}
  if(k==='spv'||k==='area'||k==='inti'){var I=skI(d,tk),q={j:'info',toko:tk,spv:I.spv,area:I.area,inti:I.inti?'Y':'N'},nv=k==='inti'?t.value:t.value.trim().toUpperCase();if(q[k]===nv)return;q[k]=nv;return skAntre(q);}
  if(k==='kpi'){var f=d.def.filter(function(f){return f.id===x.kpi;})[0],v=skBaca(t.value,f.satuan),o=d.k[tk+'|'+d.bulan+'|'+f.id]||{};if(v===(o.aktual==null?'':String(o.aktual)))return;skAntre({j:'kpi',toko:tk,bulan:d.bulan,kpi:f.id,nilai:v.replace(/\.$/,''),catatan:o.catatan||''});
    var h=skHitung(d,tk);if($('skSkor'))$('skSkor').innerHTML=skSkor(h);h.kpi.forEach(function(y){var e=document.querySelector('[data-kach="'+y.f.id+'"]');if(e)e.innerHTML=skPill(y.a);});return;}
  var r=d.s[tk+'|'+x.tgl]||{b:{}},op={j:'sales',toko:tk,tanggal:x.tgl,b:{},sales:r.sales==null?'':String(r.sales),catatan:r.catatan||'',fokus:r.fokus||'',bu:'0'},baru,lm,pq=P.q['sales|'+tk+'|'+x.tgl+'|'];if(pq&&pq.bu==='1'&&!P.q['impor|'+tk+'|'+x.tgl+'|'])op.bu='1';SK_BS.forEach(function(q){if(r.b[q]!=null)op.b[q]=String(r.b[q]);});SK_F.forEach(function(f){op[f[0]]=r[f[0]]==null?'':String(r[f[0]]);});
  if(k.indexOf('b:')===0){var q=k.slice(2);op.bu='1';baru=skBulatM(t.value);lm=op.b[q]==null?'':op.b[q];if(baru===lm)return;if(baru==='')delete op.b[q];else op.b[q]=baru;var ks=Object.keys(op.b);op.sales=ks.length?String(ks.reduce(function(a,z){return a+Number(op.b[z]);},0)):'';}
  else{baru=k==='catatan'||k==='fokus'?t.value.trim():k==='qty'?skBulatM(t.value):skBulat(t.value);if(baru===op[k])return;op[k]=baru;}
  skAntre(op);if(P.massal)return;r=d.s[tk+'|'+x.tgl];
  if($('skMaju')){var m=skHitung(d,tk);$('skMaju').innerHTML=skMaju(m,skYtd(d,tk,m));}
  if($('skHasil')){$('skHasil').innerHTML=skHasil(d,tk,x.tgl);var c=document.querySelector('[data-chip="'+x.tgl+'"]');if(c)c.classList.toggle('isi',r.sales!=null);}
  else if($('skBln'))skTabelSegar(d,tk);
  else{var b=t.closest('tr');if(b){b.querySelector('[data-aov]').textContent=skAov(r);b.querySelector('[data-total]').textContent=r.sales==null?'':skTampil(r.sales,'angka');b.querySelector('[data-ach]').innerHTML=skAchH(d,tk,r);}if($('skJml'))$('skJml').textContent=skJmlIsi(d,x.tgl);}}
function skSelesaiKetik(){var t=S.sk.ketik;S.sk.ketik=null;clearTimeout(S.sk.K);if(t&&S.me)skOlah(t);}
document.addEventListener('input',function(e){var t=e.target;if(!t||!t.dataset||!t.dataset.sk)return;var k=t.dataset.sk,d=skD();
  var bulat=['catatan','fokus','spv','area','inti','bobot'].indexOf(k)<0&&(k==='target'?!skDes(skTgSat(d)):k==='kpi'?!skDes(d.def.filter(function(f){return f.id===t.dataset.kpi;})[0].satuan):true);
  if(bulat){var kanan=t.value.slice(t.selectionStart).replace(/\D/g,'').length,mn=k==='qty'||k.indexOf('b:')===0,v=skBulat(t.value),f=(mn&&/^\s*-/.test(t.value)?'-':'')+(v?Number(v).toLocaleString('id-ID'):'');if(f!==t.value){t.value=f;var p=f.length;while(p>0&&f.slice(p).replace(/\D/g,'').length<kanan)p--;try{t.setSelectionRange(p,p);}catch(x){}}}
  S.sk.ketik=t;clearTimeout(S.sk.K);S.sk.K=setTimeout(skSelesaiKetik,500);});
document.addEventListener('change',function(e){if(e.target&&e.target.dataset&&e.target.dataset.sk){S.sk.ketik=e.target;skSelesaiKetik();}});
// Enter pindah ke kotak berikutnya
document.addEventListener('keydown',function(e){var t=e.target;if(e.key!=='Enter'||!t.dataset||!t.dataset.sk)return;e.preventDefault();var a=[].slice.call(document.querySelectorAll('#skIsi input[data-sk]:not(:disabled)')),n=t.closest('.sk-tbl')?a.filter(function(x){return t.dataset.c!=null?x.dataset.c===t.dataset.c:x.dataset.sk===t.dataset.sk;}):a,i=n.indexOf(t);if(n[i+1]){n[i+1].focus();if(n[i+1].select)n[i+1].select();}else t.blur();});

// ---------- unduh Excel ----------
function skExport(){var d=skD(),P=S.sk,out=[];if(!d)return toast('Data belum dimuat',true);skSelesaiKetik();
  if(P.tab==='kpi')d.toko.forEach(function(t){skHitung(d,t).kpi.forEach(function(x){out.push({'Bulan':d.bulan,'Toko':t,'KPI':x.f.nama,'Satuan':x.f.satuan,'Bobot (%)':x.b,'Target':x.tg==null?'':x.tg,'Realisasi':x.v==null?'':x.v,'Pencapaian (%)':x.a==null?'':Math.round(x.a*1000)/10});});});
  else if(P.tab==='target'&&P.tg==='BOBOT')d.toko.forEach(function(t){var o={'Toko':t};skI(d,t).w.forEach(function(v,j){o[SK_HARI[(j+1)%7]]=v;});out.push(o);});
  else if(P.tab==='target')d.toko.forEach(function(t){var o={'Toko':t};for(var m=1;m<=12;m++){var v=skTgAmbil(d,t,d.bulan.slice(0,4)+'-'+('0'+m).slice(-2));o[BULAN[m-1]]=v==null?'':v;}out.push(o);});
  else if(P.tab==='ringkas'&&isMgr())skSaring(d).forEach(function(x){var o=x.o,b=function(v,n){return v==null?'':Math.round(v*(n||1)*10)/10;},z={'Periode':skPer(d),'Toko':x.t,'SPV':skI(d,x.t).spv,'Area':skI(d,x.t).area,'Brand':P.f.brand||'SEMUA','Sales':o.sales,'Target s.d. hari ini':b(o.tMtd),'Pencapaian (%)':b(o.achM,100),'Target penuh':b(o.target),'% target penuh':b(o.ach,100)};if(!P.f.brand){SK_B.forEach(function(q){z[q]=o.b[q];});Object.assign(z,{'Transaksi':o.trx,'Target transaksi':b(o.tTcM),'AoV':b(o.aov),'UPT':b(o.upt),'Traffic store':o.traffic,'Traffic CS':o.tcs,'SCR (%)':b(o.konversi),'Qty':o.qty,'Loss sales':o.loss,'Komplain pelayanan':o.kl,'Komplain produk':o.kp,'Skor KPI (%)':b(x.k.skor,100)});}z['Hari terisi']=o.hari;z['Terakhir diisi']=o.akhir;out.push(z);});
  else (P.tab==='toko'||!isMgr()?[P.toko]:d.toko).forEach(function(t){var T=skTurun(d,t);for(var i=1;i<=skHr(d.bulan);i++){var g=skTglKe(d.bulan,i),r=d.s[t+'|'+g];if(!r&&P.tab!=='toko')continue;r=r||{b:{}};var o={'Toko':t,'SPV':skI(d,t).spv,'Tanggal':g,'Hari':SK_HARI[skUD(g)]},n=function(v){return v==null?'':v;},q=function(v){return v==null?'':Math.round(v);};SK_B.forEach(function(z){o[z]=n(r.b[z]);});if(r.b.LAIN!=null)o['BELUM DIPETAKAN']=r.b.LAIN;o['TOTAL SALES']=n(r.sales);SK_F.forEach(function(f){o[f[1].toUpperCase()]=n(r[f[0]]);});
    o['TARGET HARIAN']=q(skTHari(d,t,g));o['TARGET TC']=T[i-1].tt==='—'?'':T[i-1].tt;o['ATV']=r.sales!=null&&r.transaksi?Math.round(r.sales/r.transaksi):'';o['DAILY REASON']=r.catatan||'';o['FOCUS PERFORMANCE']=r.fokus||'';o['Diisi oleh']=r.oleh||'';out.push(o);}});
  return prDownload(out,'SALES_STORE_'+P.tab.toUpperCase()+'_'+d.bulan);}

// ---------- Weekly / Monthly Sales: target & aktual terisi dari sales harian (tetap bisa diubah) ----------
var skPrForm=prRenderForm;prRenderForm=function(){var r=skPrForm.apply(this,arguments),F=S.pr.form,T=S.pr.type;if(!F||F._sk||S.pr.row||!PR_TYPES[T].sales)return r;F._sk=1;
  var per=prPeriod(prFreq(T),S.pr.start),tk=prStore(),bl=[per.start.slice(0,7)];if(per.end.slice(0,7)!==bl[0])bl.push(per.end.slice(0,7));
  Promise.all(bl.map(function(b){return S.sk.data[b]||skAmbil(b);})).then(function(D){if(S.pr.form!==F||F.payload.target||F.payload.actual)return;var by={},tg=0,ada=0,x={sales:0,transaksi:0,traffic:0},lengkap=1;D.forEach(function(d){by[d.bulan]=d;});
    for(var g=per.start;g<=per.end;g=prAdd(g,1)){var d=by[g.slice(0,7)],t=d&&skTHari(d,tk,g),s=d&&d.s[tk+'|'+g];if(t!=null)tg+=t;else lengkap=0;if(s&&s.sales!=null){ada++;x.sales+=s.sales;x.transaksi+=s.transaksi||0;x.traffic+=(s.traffic||0)+(s.tcs||0);}}
    if(!ada)return;var P=F.payload;P.actual=String(Math.round(x.sales));if(x.transaksi&&!P.transactions)P.transactions=String(x.transaksi);if(x.traffic&&!P.traffic)P.traffic=String(x.traffic);if(tg&&lengkap){P.target=String(Math.round(tg));P.achievement=String(Math.round(x.sales/tg*1000)/10);}
    prRenderForm();var h=document.querySelector('#prContent .pr-form-head');if(h)h.insertAdjacentHTML('afterend','<div class="pr-ban">Target dan aktual diisi otomatis dari '+ada+' hari sales harian. Periksa dulu sebelum dikirim.</div>');
  }).catch(function(){});return r;};
