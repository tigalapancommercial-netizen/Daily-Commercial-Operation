// =======================================================================
// v10.9: menu SALES & KPI — sales harian, target toko, KPI toko, ringkasan.
//  • Store: hanya tokonya (dikunci di database). SPV: semua toko + koreksi. Master: + target & daftar KPI.
//  • Tanpa tombol simpan: isian langsung tampil di layar dan dicatat di HP, lalu dikirim di belakang secara bergabung.
//    Sinyal putus atau aplikasi ditutup: isian tetap ada di HP dan terkirim saat aplikasi terhubung lagi.
//  • Satu bulan data = satu panggilan server; pindah tab / toko / tanggal tidak menunggu server.
//  Database: supabase/migrations/20261229_015_v10_9_sales_kpi.sql
// =======================================================================
var SK_SQL='supabase/migrations/20261229_015_v10_9_sales_kpi.sql';
var SK_F=[['sales','Sales (Rp)','Sales'],['transaksi','Transaksi','Transaksi'],['traffic','Traffic (pengunjung)','Traffic'],['qty','Qty terjual (pcs)','Qty']];
var SK_SRC={manual:'Diisi manual',sales:'Otomatis: total sales',transaksi:'Otomatis: jumlah transaksi',aov:'Otomatis: AoV',traffic:'Otomatis: total traffic',konversi:'Otomatis: konversi (%)'};
var SK_CAP=1.2;   // pencapaian satu KPI dihitung paling tinggi 120%, sama dengan KPI Operation di dashboard Commercial
S.sk={tab:'',bulan:'',tgl:'',toko:'',data:{},q:{},no:0,kirim:0,gagal:0,err:'',tg:'SALES'};
(function(){var ix=-1;NAV.forEach(function(n,i){if(n[0]==='MASALAH')ix=i;});
  NAV.splice(ix+1,0,['skpi','Sales & KPI','<path d="M12 1v22"/><path d="M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6"/>','','#047857,#22c55e']);
  TITLE.skpi='Sales, Target & KPI Toko';SHORT.skpi='Sales';STORE_TABS.push('skpi');V6_MAIN.splice(1,0,'skpi');
  document.querySelector('main').insertAdjacentHTML('beforeend','<section id="pSkpi" class="hid"></section>');})();

// ---------- angka & tanggal ----------
function skN(v){if(v==null||v==='')return null;var n=Number(v);return isFinite(n)?n:null;}
function skBulat(s){return String(s==null?'':s).replace(/[^\d]/g,'').replace(/^0+(?=\d)/,'');}
// Nilai KPI: Rp & angka = bilangan bulat (titik ribuan); %, skor, dll = boleh desimal dengan koma atau titik
function skDes(sat){return !(sat==='Rp'||sat==='angka');}
function skBaca(s,sat){s=String(s==null?'':s).trim();if(!skDes(sat))return skBulat(s);s=s.replace(/[^\d.,]/g,'').replace(',','.');var p=s.split('.');return p.length>1?(p[0]||'0')+'.'+p.slice(1).join('').slice(0,4):s;}
function skTulis(v,sat){var n=skN(v);if(n==null)return '';return skDes(sat)?String(n).replace('.',','):Math.round(n).toLocaleString('id-ID');}
function skTampil(v,sat){var n=skN(v);if(n==null)return '—';if(sat==='Rp')return 'Rp '+Math.round(n).toLocaleString('id-ID');if(sat==='angka')return Math.round(n).toLocaleString('id-ID');
  return n.toLocaleString('id-ID',{maximumFractionDigits:2})+(sat==='%'?'%':sat&&sat!=='skor'?' '+sat:'');}
function skRp(v){return skTampil(v,'Rp');}
function skJt(v){var n=skN(v);if(n==null)return '—';return n>=1e9?(n/1e9).toLocaleString('id-ID',{maximumFractionDigits:2})+' M':n>=1e6?(n/1e6).toLocaleString('id-ID',{maximumFractionDigits:1})+' jt':Math.round(n).toLocaleString('id-ID');}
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
function skAntre(op){op.t=Date.now();var id=[op.j,op.toko,op.tanggal||op.bulan,op.kpi||''].join('|');S.sk.q[id]=op;S.sk.no++;skPakai(op);skCatat();skStatus();clearTimeout(S.sk.T);S.sk.T=setTimeout(skKirim,700);}
// Terapkan satu isian ke data di layar
function skPakai(o){Object.keys(S.sk.data).forEach(function(b){var d=S.sk.data[b],k;
  if(o.j==='sales'){if(o.tanggal.slice(0,7)!==b)return;k=o.toko+'|'+o.tanggal;d.s[k]={sales:skN(o.sales),transaksi:skN(o.transaksi),traffic:skN(o.traffic),qty:skN(o.qty),catatan:o.catatan||'',oleh:S.me.username,waktu:o.t};}
  else{if(o.bulan.slice(0,4)!==b.slice(0,4))return;k=o.toko+'|'+o.bulan;
    if(o.j==='target')d.t[k]=skN(o.nilai);else{k+='|'+o.kpi;var x=d.k[k]=d.k[k]||{target:null,aktual:null,catatan:''};if(o.j==='kpitarget')x.target=skN(o.nilai);else{x.aktual=skN(o.nilai);x.catatan=o.catatan||'';x.oleh=S.me.username;x.waktu=o.t;}}}});}
function skKirim(){var P=S.sk,ids=Object.keys(P.q).slice(0,200);clearTimeout(P.T);if(P.kirim||!ids.length||!S.me||!window.__dcoApi)return;
  var ops=ids.map(function(i){return P.q[i];}),kini=Date.now(),siapa=S.me.username;P.kirim=1;skStatus();
  prQuiet('skpiSave',{perangkat:skAlat(),ops:ops.map(function(o){var x=Object.assign({},o,{umur:Math.max(0,kini-o.t)});delete x.t;return x;})}).then(function(r){P.kirim=0;if(!S.me||S.me.username!==siapa)return;P.gagal=0;P.err='';var ulang=0,salah='';
    ids.forEach(function(id,i){var h=r.hasil[i]||{},o=ops[i];if(P.q[id]===o)delete P.q[id];else return;   // diketik lagi saat dikirim: versi barunya menyusul
      if(!h.ok)salah=h.error||'Isian ditolak';if(!h.ok||h.basi)ulang=1;});
    P.no++;skCatat();skStatus();
    if(salah)toast(salah,true);else if(ulang)toast('Ada isian yang lebih baru dari perangkat lain. Data terbaru dimuat.');
    if(ulang)skMuat(P.bulan,1);if(Object.keys(P.q).length)skKirim();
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
function skSusun(r){var d={bulan:r.bulan,buka:r.buka,toko:r.toko,def:r.def,lalu:r.lalu||{},s:{},t:{},k:{},t0:Date.now()};
  r.sales.forEach(function(x){d.s[x[0]+'|'+x[1]]={sales:skN(x[2]),transaksi:skN(x[3]),traffic:skN(x[4]),qty:skN(x[5]),catatan:x[6]||'',oleh:x[7],waktu:x[8]};});
  r.target.forEach(function(x){d.t[x[0]+'|'+x[1]]=skN(x[2]);});
  r.kpi.forEach(function(x){d.k[x[0]+'|'+x[1]+'|'+x[2]]={target:skN(x[3]),aktual:skN(x[4]),catatan:x[5]||'',oleh:x[6],waktu:x[7]};});return d;}
function skAmbil(b){var P=S.sk,no=P.no,siapa=S.me&&S.me.username;return prQuiet('skpiLoad',{bulan:b}).then(function(r){if(!S.me||S.me.username!==siapa)throw new Error('batal');
  if(no!==P.no&&P.data[b])return P.data[b];   // ada isian baru selama menunggu: data di layar lebih baru
  P.data[b]=skSusun(r);Object.keys(P.q).forEach(function(i){skPakai(P.q[i]);});return P.data[b];});}
function skMuat(b,paksa){var P=S.sk,ada=P.data[b];if(ada&&!paksa)skGambar();else if(!ada)skRangka();
  if(ada&&!paksa&&Date.now()-ada.t0<20000)return Promise.resolve();
  return skAmbil(b).then(function(){if(S.tab==='skpi'&&P.bulan===b&&(paksa||!skSibuk()))skGambar();},function(e){if(S.tab!=='skpi'||P.bulan!==b||ada)return;var m=String((e&&e.message)||e),el=$('skIsi');if(!el)return;
    el.innerHTML='<div class="card empty">'+(prSqlMissing(e)||/dco_skpi/.test(m)?'⚠️ Menu ini belum aktif di database. Master: jalankan <b>'+SK_SQL+'</b> di Supabase → SQL Editor, lalu muat ulang aplikasi.':esc(m)+'<div style="margin-top:10px"><button class="btn" onclick="skMuat(S.sk.bulan,1)">Coba lagi</button></div>')+'</div>';});}
function skSibuk(){var a=document.activeElement;return !!(a&&a.closest&&a.closest('#skIsi')&&/INPUT|SELECT|TEXTAREA/.test(a.tagName));}

// ---------- hitungan (di perangkat, tanpa server) ----------
function skHitung(d,tk){var o={hari:0,sales:0,trx:0,traffic:0,qty:0,akhir:''},sA=0,tA=0,tK=0,kK=0,n=skHr(d.bulan),i,k,r;
  for(i=1;i<=n;i++){k=d.bulan+'-'+('0'+i).slice(-2);r=d.s[tk+'|'+k];if(!r||r.sales==null&&r.transaksi==null&&r.traffic==null&&r.qty==null)continue;
    if(r.sales!=null){o.hari++;o.sales+=r.sales;o.akhir=k;}o.trx+=r.transaksi||0;o.traffic+=r.traffic||0;o.qty+=r.qty||0;
    if(r.sales!=null&&r.transaksi){sA+=r.sales;tA+=r.transaksi;}if(r.traffic&&r.transaksi!=null){kK+=r.transaksi;tK+=r.traffic;}}
  o.aov=tA?sA/tA:null;o.konversi=tK?kK*100/tK:null;o.target=d.t[tk+'|'+d.bulan];if(o.target==null)o.target=null;o.ach=o.target?o.sales/o.target:null;
  var td=skHari(),jalan=d.bulan===td.slice(0,7);o.jalan=jalan;o.proy=o.hari>=5||(!jalan&&o.hari)?o.sales/o.hari*n:null;o.proyAch=o.target&&o.proy!=null?o.proy/o.target:null;
  o.sisa=jalan?n-(+td.slice(8))+(o.akhir===td?0:1):0;o.perlu=o.target&&o.sisa>0?Math.max(0,o.target-o.sales)/o.sisa:null;
  o.lalu=skN(d.lalu[tk]);o.tumbuh=o.lalu?o.sales/o.lalu-1:null;
  var W=0,sk=0;o.kpi=d.def.filter(function(f){return f.aktif==='Y';}).map(function(f){var x=d.k[tk+'|'+d.bulan+'|'+f.id]||{},v=f.sumber==='manual'?skN(x.aktual):f.sumber==='sales'?(o.hari?o.sales:null):f.sumber==='transaksi'?o.trx||null:f.sumber==='traffic'?o.traffic||null:o[f.sumber],
      tg=f.sumber==='sales'?o.target:x.target!=null?x.target:skN(f.target_umum),a=null;
    if(v!=null&&tg)a=f.arah==='turun'?(v<=0?SK_CAP:tg/v):v/tg;var b=skN(f.bobot)||0;if(a!=null&&b){W+=b;sk+=Math.min(SK_CAP,Math.max(0,a))*b;}
    return {f:f,v:v,tg:tg,a:a,b:b,x:x};});
  o.skor=W?sk/W:null;o.bobot=W;return o;}

// ---------- kerangka ----------
var skGo=go;go=function(t){if(S.tab==='skpi'){skSelesaiKetik();skKirim();}var el=$('pSkpi');el.classList.add('hid');if(t!=='skpi'||!S.me)return skGo.apply(this,arguments);
  v8Nav();S.v6No++;S.tab=t;S.sel={};$('pageTitle').textContent=TITLE[t];document.querySelectorAll('[data-t]').forEach(function(b){b.classList.toggle('on',b.dataset.t===t);});v6NavOn();
  document.querySelectorAll('main>section').forEach(function(e){e.classList.add('hid');});$('filterCard').classList.add('hid');document.querySelectorAll('.onlyMs').forEach(function(e){e.classList.add('hid');});
  el.classList.remove('hid');window.scrollTo(0,0);var b=document.querySelector('#sideNav button.on');if(b&&b.offsetParent)b.scrollIntoView({block:'nearest'});refresh();};
var skRefresh=refresh;refresh=function(manual){if(S.tab!=='skpi')return skRefresh.apply(this,arguments);if(!S.meta)return Promise.resolve();skSiap();skKirim();
  if(manual)return skMuat(S.sk.bulan,1).then(function(){toast('Data diperbarui','ok');});return skMuat(S.sk.bulan);};
var skExp=exportActive;exportActive=function(){return S.tab==='skpi'?skExport():skExp.apply(this,arguments);};
var skBoot=boot;boot=function(){var r;S.sk.data={};S.sk.tab='';S.sk.bulan='';S.sk.tgl='';S.sk.toko='';S.sk.kirim=0;S.sk.gagal=0;S.sk.err='';skPulih();r=skBoot.apply(this,arguments);
  // setelah masuk: kirim isian yang tertinggal, lalu siapkan bulan berjalan supaya menu terbuka seketika
  clearTimeout(S.sk.B);S.sk.B=setTimeout(function(){if(!S.me||!S.meta)return;skSiap();skKirim();if(!skD())skAmbil(S.sk.bulan).catch(function(){});},900);return r;};
var skLogout=logout;logout=function(){skSelesaiKetik();S.sk.data={};S.sk.q={};clearTimeout(S.sk.T);clearTimeout(S.sk.B);$('pSkpi').innerHTML='';return skLogout.apply(this,arguments);};
function skSiap(){var P=S.sk;if(!P.tgl)P.tgl=skHari();if(!P.bulan)P.bulan=skHari().slice(0,7);if(!P.tab)P.tab=isMgr()?'ringkas':'harian';if(!P.toko)P.toko=isMgr()?((S.meta.toko||[])[0]||''):S.me.toko;}
function skTab(k){skSelesaiKetik();S.sk.tab=k;var kini=skHari().slice(0,7);if(k!=='target'&&k!=='kpi'&&S.sk.bulan>kini)return skBulan(kini);skGambar();}
function skLangkah(n){skBulan(skGeser(S.sk.bulan,S.sk.tab==='target'?n*12:n));}
function skBulan(b){if(!b||b>skGeser(skHari().slice(0,7),13))return;skSelesaiKetik();var P=S.sk;P.bulan=b;P.tgl=b===skHari().slice(0,7)?skHari():b+'-'+('0'+skHr(b)).slice(-2);skMuat(b);}
function skToko(t){skSelesaiKetik();S.sk.toko=t;skGambar();}
function skKepala(){var P=S.sk,t=function(k,l){return '<button class="'+(P.tab===k?'on':'')+'" onclick="skTab(\''+k+'\')">'+l+'</button>';};
  return '<div class="tabs sk-tabs">'+(isMgr()?t('ringkas','📊 Ringkasan')+t('harian','✍️ Sales Harian')+t('kpi','🎯 KPI Toko'):t('harian','✍️ Sales Harian')+t('kpi','🎯 KPI Toko')+t('ringkas','📊 Ringkasan'))+(isMaster()?t('target','🏁 Target')+t('atur','⚙️ Daftar KPI'):'')+'</div>'
   +'<div class="card sk-bar"><button class="btn ic" aria-label="Sebelumnya" onclick="skLangkah(-1)">◀</button><b>'+(P.tab==='target'?'Tahun '+P.bulan.slice(0,4):esc(skNmBln(P.bulan)))+'</b><button class="btn ic" aria-label="Berikutnya" onclick="skLangkah(1)">▶</button><span id="skSt" class="sk-st" role="status" aria-live="polite"></span></div>';}
function skRangka(){$('pSkpi').innerHTML=skKepala()+'<div id="skIsi"><div class="card"><div class="skel"></div><div class="skel"></div></div></div>';skStatus();}
function skGambar(){var d=skD(),P=S.sk;if(S.tab!=='skpi')return;if(!d)return skRangka();if(P.tab==='target'||P.tab==='atur'){if(!isMaster())P.tab='ringkas';}
  if(isMgr()&&d.toko.indexOf(P.toko)<0)P.toko=d.toko[0]||'';
  $('pSkpi').innerHTML=skKepala()+'<div id="skIsi">'+(P.tab==='harian'?isMgr()?skHarianSemua(d):skHarian(d):P.tab==='kpi'?skKpi(d):P.tab==='target'?skTarget(d):P.tab==='atur'?skAtur(d):isMgr()?skRingkas(d):skRingkasToko(d,S.me.toko))+'</div>';skStatus();}

// ---------- 1. sales harian ----------
function skKunci(d){return !isMgr()&&!d.buka;}
function skInp(f,tk,tgl,v,lbl,dis){return '<input inputmode="numeric" autocomplete="off" data-sk="'+f+'" data-toko="'+esc(tk)+'" data-tgl="'+tgl+'" aria-label="'+esc(lbl)+'" value="'+skTulis(v,'angka')+'" placeholder="–"'+(dis?' disabled':'')+'>';}
function skHarian(d){var P=S.sk,tk=P.toko,n=skHr(d.bulan),td=skHari(),dis=skKunci(d),r=d.s[tk+'|'+P.tgl]||{},h='',chip='';
  if(d.bulan>td.slice(0,7))return '<div class="card empty">Bulan ini belum berjalan.</div>';
  for(var i=1;i<=n;i++){var g=d.bulan+'-'+('0'+i).slice(-2);if(g>td)break;var x=d.s[tk+'|'+g];chip+='<button type="button" data-chip="'+g+'" class="'+(g===P.tgl?'on ':'')+(x&&x.sales!=null?'isi':'')+'" onclick="skPilih(\''+g+'\')"><small>'+['Min','Sen','Sel','Rab','Kam','Jum','Sab'][prUD(g).getUTCDay()]+'</small>'+i+'</button>';}
  h+='<div class="card"><div class="sk-chips" id="skChips">'+chip+'</div>'+(dis?'<div class="pr-ban wait">Bulan ini sudah dikunci. Hubungi SPV atau Master bila ada koreksi.</div>':'')
    +'<h3 class="sk-h">'+fmtTgl(P.tgl)+(P.tgl===td?' · hari ini':'')+'</h3><div class="sk-form">'+SK_F.map(function(f){return '<label class="'+(f[0]==='sales'?'besar':'')+'"><span>'+f[1]+'</span>'+skInp(f[0],tk,P.tgl,r[f[0]],f[1],dis)+'</label>';}).join('')
    +'<label class="penuh"><span>Catatan (opsional)</span><input data-sk="catatan" data-toko="'+esc(tk)+'" data-tgl="'+P.tgl+'" maxlength="500" value="'+esc(r.catatan||'')+'" placeholder="contoh: hujan sejak sore"'+(dis?' disabled':'')+'></label></div><div id="skHasil">'+skHasil(d,tk,P.tgl)+'</div></div>'
    +'<div class="card" id="skMaju">'+skMaju(skHitung(d,tk))+'</div>';
  setTimeout(function(){var c=document.querySelector('#skChips .on');if(c)c.parentNode.scrollLeft=c.offsetLeft-c.parentNode.clientWidth/2;},0);return h;}
function skPilih(g){skSelesaiKetik();S.sk.tgl=g;skGambar();}
function skHasil(d,tk,g){var r=d.s[tk+'|'+g]||{},t=d.t[tk+'|'+d.bulan],hr=t?t/skHr(d.bulan):null,a=[];
  if(r.sales!=null&&hr)a.push('Target harian '+skRp(hr)+' '+skPill(r.sales/hr));if(r.sales!=null&&r.transaksi)a.push('AoV <b>'+skRp(r.sales/r.transaksi)+'</b>');if(r.traffic&&r.transaksi!=null)a.push('Konversi <b>'+skPct(r.transaksi/r.traffic)+'</b>');
  return a.length?'<div class="sk-hasil">'+a.map(function(x){return '<span>'+x+'</span>';}).join('')+'</div>':'';}
function skMaju(o){var p=o.ach==null?0:Math.min(100,o.ach*100);
  return '<div class="sk-maju"><div><span class="mu">Sales bulan ini</span><b>'+skRp(o.hari?o.sales:0)+'</b></div><div><span class="mu">Target</span><b>'+(o.target?skRp(o.target):'belum diisi')+'</b></div><div><span class="mu">Pencapaian</span><b>'+skPct(o.ach)+'</b></div></div>'
   +'<div class="sk-prog"><i style="width:'+p.toFixed(1)+'%"></i></div>'+(o.perlu!=null?'<div class="mu">'+(o.perlu>0?'Perlu rata-rata <b>'+skRp(o.perlu)+'</b> per hari untuk '+o.sisa+' hari tersisa.':'Target bulan ini sudah tercapai.')+'</div>':'');}
function skHarianSemua(d){var P=S.sk,g=P.tgl,td=skHari(),n=0;if(d.bulan>td.slice(0,7))return '<div class="card empty">Bulan ini belum berjalan.</div>';d.toko.forEach(function(t){var r=d.s[t+'|'+g];if(r&&r.sales!=null)n++;});
  return '<div class="card"><div class="sk-atas"><label>Tanggal <input type="date" id="skTgl" value="'+g+'" max="'+td+'" onchange="skTglSemua(this.value)"></label><span class="mu" id="skJml">'+n+' dari '+d.toko.length+' toko sudah mengisi</span></div>'
   +'<div class="tbl sk-tbl"><table><thead><tr><th>Toko</th>'+SK_F.map(function(f){return '<th>'+f[2]+'</th>';}).join('')+'<th>AoV</th><th>Target harian</th></tr></thead><tbody>'+d.toko.map(function(t){var r=d.s[t+'|'+g]||{};
     return '<tr data-baris="'+esc(t)+'"><td><b>'+esc(t)+'</b>'+(r.oleh?'<div class="mu">'+esc(r.oleh)+(r.catatan?' · '+esc(r.catatan):'')+'</div>':'')+'</td>'+SK_F.map(function(f){return '<td>'+skInp(f[0],t,g,r[f[0]],f[2]+' '+t)+'</td>';}).join('')+'<td data-aov>'+skAov(r)+'</td><td data-ach>'+skAchH(d,t,r)+'</td></tr>';}).join('')+'</tbody></table></div></div>';}
function skAov(r){return r.sales!=null&&r.transaksi?skRp(r.sales/r.transaksi):'—';}
function skAchH(d,t,r){var x=d.t[t+'|'+d.bulan];return r.sales!=null&&x?skPill(r.sales/(x/skHr(d.bulan))):'—';}
function skTglSemua(v){if(!v||v>skHari())return;skSelesaiKetik();S.sk.tgl=v;if(v.slice(0,7)!==S.sk.bulan){S.sk.bulan=v.slice(0,7);return skMuat(S.sk.bulan);}skGambar();}

// ---------- 2. KPI ----------
function skPilihToko(d){return isMgr()?'<div class="sk-atas"><label>Toko <select onchange="skToko(this.value)">'+v10Opt(d.toko,S.sk.toko)+'</select></label></div>':'';}
function skSkor(o){return '<div class="sk-skor '+skTone(o.skor)+'"><b>'+skPct(o.skor)+'</b><span>'+(o.skor==null?'Skor KPI muncul setelah bobot, target, dan realisasi terisi':'Skor KPI dari '+o.bobot.toLocaleString('id-ID')+'% bobot yang sudah terisi')+'</span></div>';}
function skKpi(d){var P=S.sk,tk=P.toko,o=skHitung(d,tk),depan=d.bulan>skHari().slice(0,7);
  return '<div class="card">'+skPilihToko(d)+(skKunci(d)&&!depan?'<div class="pr-ban wait">Bulan ini sudah dikunci. Hubungi SPV atau Master bila ada koreksi.</div>':'')+'<div id="skSkor">'+skSkor(o)+'</div><div class="sk-kpis">'+o.kpi.map(function(x){var f=x.f,man=f.sumber==='manual',boleh=man&&!depan&&!skKunci(d)&&(isMgr()||f.pengisi==='STORE');
    return '<div class="sk-kpi"><div class="sk-kpi-h"><div><b>'+esc(f.nama)+'</b><div class="mu">'+esc(f.ket)+(f.arah==='turun'?' · makin kecil makin baik':'')+(x.b?' · bobot '+x.b.toLocaleString('id-ID')+'%':'')+'</div></div><span data-kach="'+f.id+'">'+skPill(x.a)+'</span></div>'
     +'<div class="sk-kpi-v"><div><span class="mu">Target</span><b>'+skTampil(x.tg,f.satuan)+'</b></div><div><span class="mu">Realisasi'+(man&&!boleh&&f.pengisi==='PUSAT'&&!isMgr()?' (diisi SPV / Master)':man?'':' (otomatis)')+'</span>'
     +(boleh?'<div class="sk-sat"><input inputmode="decimal" autocomplete="off" data-sk="kpi" data-kpi="'+f.id+'" data-toko="'+esc(tk)+'" aria-label="Realisasi '+esc(f.nama)+'" value="'+skTulis(x.v,f.satuan)+'" placeholder="belum diisi"><i>'+esc(f.satuan)+'</i></div>':'<b>'+skTampil(x.v,f.satuan)+'</b>')+'</div></div></div>';}).join('')+'</div></div>';}

// ---------- 3. ringkasan ----------
function skUbin(l,v,s){return '<div class="v6-tile"><span>'+l+'</span><b>'+v+'</b>'+(s?'<small>'+s+'</small>':'')+'</div>';}
function skRingkasToko(d,tk){var o=skHitung(d,tk),n=skHr(d.bulan),h='<div class="card" id="skMaju">'+skMaju(o)+'</div><div class="v6-tiles">'+skUbin('Proyeksi akhir bulan',skJt(o.proy),o.proyAch!=null?skPct(o.proyAch)+' dari target':o.proy==null?'muncul setelah 5 hari terisi':'')+skUbin('AoV',o.aov==null?'—':skRp(o.aov),o.trx.toLocaleString('id-ID')+' transaksi')+skUbin('Konversi',o.konversi==null?'—':skPct(o.konversi/100),o.traffic.toLocaleString('id-ID')+' pengunjung')+skUbin('Skor KPI',skPct(o.skor),'')+'</div>';
  h+='<div class="card tbl sk-riw" style="padding:0"><table><thead><tr><th>Tanggal</th><th>Sales</th><th>Transaksi</th><th>AoV</th><th>Target harian</th></tr></thead><tbody>';var ada=0;
  for(var i=n;i>0;i--){var g=d.bulan+'-'+('0'+i).slice(-2),r=d.s[tk+'|'+g];if(g>skHari())continue;ada=1;h+='<tr class="clk" onclick="S.sk.tgl=\''+g+'\';skTab(\'harian\')"><td>'+fmtTgl(g)+'</td><td>'+(r&&r.sales!=null?skRp(r.sales):'<span class="late">belum diisi</span>')+'</td><td>'+(r?skTampil(r.transaksi,'angka'):'—')+'</td><td>'+(r?skAov(r):'—')+'</td><td>'+(r?skAchH(d,tk,r):'—')+'</td></tr>';}
  return h+(ada?'':'<tr><td colspan="5" class="empty">Bulan ini belum berjalan.</td></tr>')+'</tbody></table></div>';}
function skRingkas(d){var L=d.toko.map(function(t){return {t:t,o:skHitung(d,t)};}),J=function(k,f){return L.filter(f||function(){return true;}).reduce(function(s,x){return s+(x.o[k]||0);},0);},T=J('target'),A=J('sales'),AT=J('sales',function(x){return x.o.target;}),trx=J('trx'),td=skHari(),kmr=d.bulan===td.slice(0,7)?prAdd(td,-1):'';
  if(kmr&&kmr.slice(0,7)!==d.bulan)kmr='';var blm=kmr?L.filter(function(x){var r=d.s[x.t+'|'+kmr];return !(r&&r.sales!=null);}).length:null;
  var h='<div class="v6-tiles">'+skUbin('Sales '+esc(skNmBln(d.bulan)),skJt(A),T?'target '+skJt(T):'target belum diisi')+skUbin('Pencapaian',T?skPct(AT/T):'—',L.filter(function(x){return x.o.ach!=null&&x.o.ach>=1;}).length+' toko sudah 100%')+skUbin('Transaksi',trx.toLocaleString('id-ID'),'')+skUbin(kmr?'Belum isi kemarin':'Toko',kmr?blm+' toko':L.length,kmr?fmtTgl(kmr):'')+'</div>';
  L.sort(function(a,b){return (b.o.ach==null?-1:b.o.ach)-(a.o.ach==null?-1:a.o.ach)||b.o.sales-a.o.sales;});
  h+='<div class="card tbl sk-riw" style="padding:0"><table><thead><tr><th>Toko</th><th>Sales</th><th>Target</th><th>Pencapaian</th><th>Proyeksi</th><th title="Dibanding tanggal yang sama bulan lalu">vs bulan lalu</th><th>Transaksi</th><th>AoV</th><th>Konversi</th><th>Skor KPI</th><th>Terakhir diisi</th></tr></thead><tbody>'+L.map(function(x){var o=x.o;
    return '<tr class="clk" data-t2="'+esc(x.t)+'" onclick="S.sk.toko=this.dataset.t2;skTab(\'kpi\')"><td><b>'+esc(x.t)+'</b></td><td>'+(o.hari?skRp(o.sales):'—')+'</td><td>'+skRp(o.target)+'</td><td>'+skPill(o.ach)+'</td><td>'+(o.proy==null?'—':skJt(o.proy)+(o.proyAch!=null?' <span class="mu">'+skPct(o.proyAch)+'</span>':''))+'</td><td>'+(o.tumbuh==null?'—':(o.tumbuh>=0?'+':'')+skPct(o.tumbuh))+'</td><td>'+(o.trx?o.trx.toLocaleString('id-ID'):'—')+'</td><td>'+(o.aov==null?'—':skRp(o.aov))+'</td><td>'+(o.konversi==null?'—':skPct(o.konversi/100))+'</td><td>'+skPill(o.skor)+'</td><td>'+(o.akhir?fmtTgl(o.akhir):'<span class="late">belum ada</span>')+'</td></tr>';}).join('')+'</tbody></table></div><p class="mu">Klik toko untuk melihat dan mengisi KPI-nya.</p>';return h;}

// ---------- 4. target setahun (Master) ----------
function skTg(d){var a=d.def.filter(function(f){return f.aktif==='Y'&&f.sumber!=='sales';}).map(function(f){return [f.id,'Target '+f.nama];});return [['SALES','Target sales (Rp)']].concat(a);}
function skTgSat(d){var f=d.def.filter(function(f){return f.id===S.sk.tg;})[0];return S.sk.tg==='SALES'||!f?'Rp':f.satuan;}
function skTgAmbil(d,t,b){if(S.sk.tg==='SALES')return d.t[t+'|'+b];var x=d.k[t+'|'+b+'|'+S.sk.tg];return x?x.target:null;}
function skTarget(d){var L=skTg(d),th=d.bulan.slice(0,4),sat;if(!L.some(function(x){return x[0]===S.sk.tg;}))S.sk.tg='SALES';sat=skTgSat(d);var f=d.def.filter(function(f){return f.id===S.sk.tg;})[0],um=S.sk.tg!=='SALES'&&f?skN(f.target_umum):null;
  var h='<div class="card"><div class="sk-atas"><label>Yang diisi <select onchange="skSelesaiKetik();S.sk.tg=this.value;skGambar()">'+v10Opt(L,S.sk.tg)+'</select></label><label>Tahun <select onchange="skBulan(this.value+S.sk.bulan.slice(4))">'+[-1,0,1].map(function(i){var y=String(+skHari().slice(0,4)+i);return '<option'+(y===th?' selected':'')+'>'+y+'</option>';}).join('')+'</select></label></div>'
    +'<p class="mu">Bisa ditempel langsung dari Excel: salin tabel angka, klik kotak pertama, lalu tempel. Tombol → menyalin angka terakhir di baris itu ke bulan kosong setelahnya.'+(um!=null?' Kotak kosong memakai target umum '+skTampil(um,sat)+'.':'')+'</p><div class="tbl sk-tbl sk-thn"><table><thead><tr><th>Toko</th>';
  for(var m=1;m<=12;m++)h+='<th>'+BULAN[m-1].slice(0,3)+'</th>';h+='<th></th></tr></thead><tbody>'+d.toko.map(function(t,i){var r='<tr><td><b>'+esc(t)+'</b></td>';for(var m=1;m<=12;m++){var b=th+'-'+('0'+m).slice(-2);r+='<td><input inputmode="decimal" autocomplete="off" data-sk="target" data-r="'+i+'" data-c="'+m+'" data-toko="'+esc(t)+'" data-bulan="'+b+'" aria-label="'+esc(t)+' '+BULAN[m-1]+'" value="'+skTulis(skTgAmbil(d,t,b),sat)+'"></td>';}
    return r+'<td><button type="button" class="btn s" title="Salin ke bulan kosong setelahnya" aria-label="Salin ke kanan '+esc(t)+'" onclick="skKanan('+i+')">→</button></td></tr>';}).join('')+'</tbody></table></div></div>';return h;}
function skIsiTg(inp,v){var sat=skTgSat(skD()),n=skBaca(v,sat);inp.value=skTulis(n,sat);skOlah(inp);}
function skKanan(i){var a=[].slice.call(document.querySelectorAll('#skIsi [data-sk=target][data-r="'+i+'"]')),v='';a.forEach(function(x){if(x.value)v=x.value;else if(v)skIsiTg(x,v);});}
document.addEventListener('paste',function(e){var t=e.target;if(!t||!t.dataset||t.dataset.sk!=='target')return;var s=(e.clipboardData||window.clipboardData).getData('text');if(!/[\t\n]/.test(s.trim()))return;e.preventDefault();var n=0;
  s.replace(/\r/g,'').replace(/\n+$/,'').split('\n').forEach(function(l,i){l.split('\t').forEach(function(v,j){var x=document.querySelector('#skIsi [data-sk=target][data-r="'+(+t.dataset.r+i)+'"][data-c="'+(+t.dataset.c+j)+'"]');if(!x||!v.trim())return;skIsiTg(x,skTempel(v,skTgSat(skD())));n++;});});toast(n+' angka ditempel','ok');});
// Angka dari Excel: "Rp 1.500.000,00", "1,500,000", "97,5%"
function skTempel(v,sat){v=String(v).replace(/[^\d.,]/g,'');if(skDes(sat))return v;return v.replace(/[.,]\d{1,2}$/,'');}

// ---------- 5. daftar KPI (Master) ----------
function skAtur(d){var tot=d.def.filter(function(f){return f.aktif==='Y';}).reduce(function(s,f){return s+(skN(f.bobot)||0);},0),op=function(o,v){return Object.keys(o).map(function(k){return '<option value="'+k+'"'+(k===v?' selected':'')+'>'+o[k]+'</option>';}).join('');},sat=['%','Rp','angka','skor'];
  var baris=function(f){var s=sat.indexOf(f.satuan)<0&&f.satuan?sat.concat(f.satuan):sat;return '<div class="sk-def'+(f.aktif==='N'?' mati':'')+'" data-def="'+esc(f.id||'')+'" data-urutan="'+(f.urutan||100)+'"><label class="l">Nama KPI<input data-f="nama" maxlength="80" value="'+esc(f.nama||'')+'"></label><label>Bobot (%)<input data-f="bobot" inputmode="decimal" value="'+skTulis(f.bobot,'%')+'"></label><label>Satuan<select data-f="satuan">'+v10Opt(s,f.satuan||'%')+'</select></label>'
    +'<label>Target umum<input data-f="target_umum" inputmode="decimal" value="'+skTulis(f.target_umum,f.satuan||'%')+'" placeholder="opsional"></label><label>Penilaian<select data-f="arah">'+op({naik:'Makin besar makin baik',turun:'Makin kecil makin baik'},f.arah)+'</select></label><label>Sumber realisasi<select data-f="sumber">'+op(SK_SRC,f.sumber)+'</select></label><label>Yang mengisi<select data-f="pengisi">'+op({STORE:'Toko',PUSAT:'SPV / Master'},f.pengisi)+'</select></label>'
    +'<label class="l">Keterangan<input data-f="ket" maxlength="200" value="'+esc(f.ket||'')+'"></label><label>Status<select data-f="aktif">'+op({Y:'Aktif',N:'Nonaktif'},f.aktif||'Y')+'</select></label><button type="button" class="btn p" onclick="skDefSimpan(this)">'+(f.id?'Simpan':'+ Tambah KPI')+'</button></div>';};
  return '<div class="card"><p class="mu">Total bobot KPI aktif: '+pill(tot.toLocaleString('id-ID')+'%',Math.abs(tot-100)<.01?'g':'r')+(Math.abs(tot-100)<.01?'':' Sebaiknya 100%.')+' Target per toko dan per bulan diisi di tab Target; bila kosong dipakai target umum.</p>'+d.def.map(baris).join('')+'<h3 class="sk-h">KPI baru</h3>'+baris({})+'</div>';}
function skDefSimpan(b){var r=b.closest('.sk-def'),p={id:r.dataset.def,urutan:r.dataset.urutan},sat=r.querySelector('[data-f=satuan]').value;r.querySelectorAll('[data-f]').forEach(function(x){p[x.dataset.f]=x.value.trim();});p.bobot=skBaca(p.bobot,'%');p.target_umum=skBaca(p.target_umum,sat);
  if(!p.nama)return toast('Isi nama KPI',true);b.disabled=true;prQuiet('skpiDef',{data:p}).then(function(){toast('KPI tersimpan','ok');S.sk.no++;S.sk.data={};return skMuat(S.sk.bulan,1);}).catch(function(e){b.disabled=false;toast((e&&e.message)||String(e),true);});}

// ---------- ketikan -> layar -> antrean ----------
function skOlah(t){var d=skD(),x=t.dataset,k=x.sk,tk=x.toko;if(!d)return;
  if(k==='target'){var s=skTgSat(d),n=skBaca(t.value,s),lama=skTgAmbil(d,tk,x.bulan);if((lama==null?'':String(lama))===(n===''?'':String(Number(n))))return;return skAntre(S.sk.tg==='SALES'?{j:'target',toko:tk,bulan:x.bulan,nilai:n}:{j:'kpitarget',toko:tk,bulan:x.bulan,kpi:S.sk.tg,nilai:n});}
  if(k==='kpi'){var f=d.def.filter(function(f){return f.id===x.kpi;})[0],v=skBaca(t.value,f.satuan),o=d.k[tk+'|'+d.bulan+'|'+f.id]||{};if(v===(o.aktual==null?'':String(o.aktual)))return;skAntre({j:'kpi',toko:tk,bulan:d.bulan,kpi:f.id,nilai:v.replace(/\.$/,''),catatan:o.catatan||''});
    var h=skHitung(d,tk);if($('skSkor'))$('skSkor').innerHTML=skSkor(h);h.kpi.forEach(function(y){var e=document.querySelector('[data-kach="'+y.f.id+'"]');if(e)e.innerHTML=skPill(y.a);});return;}
  var r=d.s[tk+'|'+x.tgl]||{},op={j:'sales',toko:tk,tanggal:x.tgl};SK_F.forEach(function(f){op[f[0]]=r[f[0]]==null?'':String(r[f[0]]);});op.catatan=r.catatan||'';
  var baru=k==='catatan'?t.value.trim():skBulat(t.value);if(baru===op[k])return;op[k]=baru;skAntre(op);r=d.s[tk+'|'+x.tgl];
  if($('skHasil')){$('skHasil').innerHTML=skHasil(d,tk,x.tgl);$('skMaju').innerHTML=skMaju(skHitung(d,tk));var c=document.querySelector('[data-chip="'+x.tgl+'"]');if(c)c.classList.toggle('isi',r.sales!=null);}
  else{var b=t.closest('tr');if(b){b.querySelector('[data-aov]').textContent=skAov(r);b.querySelector('[data-ach]').innerHTML=skAchH(d,tk,r);}if($('skJml'))$('skJml').textContent=d.toko.filter(function(q){var z=d.s[q+'|'+x.tgl];return z&&z.sales!=null;}).length+' dari '+d.toko.length+' toko sudah mengisi';}}
function skSelesaiKetik(){var t=S.sk.ketik;S.sk.ketik=null;clearTimeout(S.sk.K);if(t&&S.me)skOlah(t);}
document.addEventListener('input',function(e){var t=e.target;if(!t||!t.dataset||!t.dataset.sk)return;var k=t.dataset.sk,d=skD();
  var bulat=k!=='catatan'&&(k==='target'?!skDes(skTgSat(d)):k==='kpi'?!skDes(d.def.filter(function(f){return f.id===t.dataset.kpi;})[0].satuan):true);
  if(bulat){var kanan=t.value.slice(t.selectionStart).replace(/\D/g,'').length,v=skBulat(t.value),f=v?Number(v).toLocaleString('id-ID'):'';if(f!==t.value){t.value=f;var p=f.length;while(p>0&&f.slice(p).replace(/\D/g,'').length<kanan)p--;try{t.setSelectionRange(p,p);}catch(x){}}}
  S.sk.ketik=t;clearTimeout(S.sk.K);S.sk.K=setTimeout(skSelesaiKetik,500);});
document.addEventListener('change',function(e){if(e.target&&e.target.dataset&&e.target.dataset.sk){S.sk.ketik=e.target;skSelesaiKetik();}});
// Enter pindah ke kotak berikutnya
document.addEventListener('keydown',function(e){var t=e.target;if(e.key!=='Enter'||!t.dataset||!t.dataset.sk)return;e.preventDefault();var a=[].slice.call(document.querySelectorAll('#skIsi input[data-sk]:not(:disabled)')),n=t.closest('.sk-tbl')?a.filter(function(x){return t.dataset.sk==='target'?x.dataset.c===t.dataset.c:x.dataset.sk===t.dataset.sk;}):a,i=n.indexOf(t);if(n[i+1]){n[i+1].focus();n[i+1].select();}else t.blur();});

// ---------- unduh Excel ----------
function skExport(){var d=skD(),P=S.sk,out=[];if(!d)return toast('Data belum dimuat',true);skSelesaiKetik();
  if(P.tab==='kpi')d.toko.forEach(function(t){skHitung(d,t).kpi.forEach(function(x){out.push({'Bulan':d.bulan,'Toko':t,'KPI':x.f.nama,'Satuan':x.f.satuan,'Bobot (%)':x.b,'Target':x.tg==null?'':x.tg,'Realisasi':x.v==null?'':x.v,'Pencapaian (%)':x.a==null?'':Math.round(x.a*1000)/10});});});
  else if(P.tab==='target')d.toko.forEach(function(t){var o={'Toko':t};for(var m=1;m<=12;m++){var v=skTgAmbil(d,t,d.bulan.slice(0,4)+'-'+('0'+m).slice(-2));o[BULAN[m-1]]=v==null?'':v;}out.push(o);});
  else if(P.tab==='ringkas'&&isMgr())d.toko.forEach(function(t){var o=skHitung(d,t),b=function(v,n){return v==null?'':Math.round(v*(n||1)*10)/10;};out.push({'Bulan':d.bulan,'Toko':t,'Sales':o.sales,'Target':b(o.target),'Pencapaian (%)':b(o.ach,100),'Proyeksi':b(o.proy),'Transaksi':o.trx,'AoV':b(o.aov),'Traffic':o.traffic,'Konversi (%)':b(o.konversi),'Qty':o.qty,'Skor KPI (%)':b(o.skor,100),'Hari terisi':o.hari,'Terakhir diisi':o.akhir});});
  else Object.keys(d.s).sort(function(a,b){return a.split('|')[1]<b.split('|')[1]?-1:a.split('|')[1]>b.split('|')[1]?1:a<b?-1:1;}).forEach(function(k){var r=d.s[k],p=k.split('|');out.push({'Tanggal':p[1],'Toko':p[0],'Sales':r.sales==null?'':r.sales,'Transaksi':r.transaksi==null?'':r.transaksi,'Traffic':r.traffic==null?'':r.traffic,'Qty':r.qty==null?'':r.qty,'Catatan':r.catatan,'Diisi oleh':r.oleh});});
  return prDownload(out,'SALES_KPI_'+P.tab.toUpperCase()+'_'+d.bulan);}

// ---------- Weekly / Monthly Sales: target & aktual terisi dari sales harian (tetap bisa diubah) ----------
var skPrForm=prRenderForm;prRenderForm=function(){var r=skPrForm.apply(this,arguments),F=S.pr.form,T=S.pr.type;if(!F||F._sk||S.pr.row||!PR_TYPES[T].sales)return r;F._sk=1;
  var per=prPeriod(prFreq(T),S.pr.start),tk=prStore(),bl=[per.start.slice(0,7)];if(per.end.slice(0,7)!==bl[0])bl.push(per.end.slice(0,7));
  Promise.all(bl.map(function(b){return S.sk.data[b]||skAmbil(b);})).then(function(D){if(S.pr.form!==F||F.payload.target||F.payload.actual)return;var by={},tg=0,ada=0,x={sales:0,transaksi:0,traffic:0},lengkap=1;D.forEach(function(d){by[d.bulan]=d;});
    for(var g=per.start;g<=per.end;g=prAdd(g,1)){var d=by[g.slice(0,7)],t=d&&d.t[tk+'|'+d.bulan],s=d&&d.s[tk+'|'+g];if(t)tg+=t/skHr(d.bulan);else lengkap=0;if(s&&s.sales!=null){ada++;x.sales+=s.sales;x.transaksi+=s.transaksi||0;x.traffic+=s.traffic||0;}}
    if(!ada)return;var P=F.payload;P.actual=String(Math.round(x.sales));if(x.transaksi&&!P.transactions)P.transactions=String(x.transaksi);if(x.traffic&&!P.traffic)P.traffic=String(x.traffic);if(tg&&lengkap){P.target=String(Math.round(tg));P.achievement=String(Math.round(x.sales/tg*1000)/10);}
    prRenderForm();var h=document.querySelector('#prContent .pr-form-head');if(h)h.insertAdjacentHTML('afterend','<div class="pr-ban">Target dan aktual diisi otomatis dari '+ada+' hari sales harian. Periksa dulu sebelum dikirim.</div>');
  }).catch(function(){});return r;};
