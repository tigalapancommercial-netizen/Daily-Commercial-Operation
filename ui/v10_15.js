// =======================================================================
// v10.15: STATUS PENGISIAN. Panel di dashboard utama (SPV/Master), peringatan di semua menu (toko), isi lonceng, dan tombol notifikasi HP.
//  Satu panggilan server (dco_isian) untuk semua toko, dibaca di belakang layar. Daftar "belum diisi" disusun src/isian.js.
// =======================================================================
S.isi={d:null,t:0,j:0,err:'',buka:false};
function isiAmbil(paksa){var P=S.isi;if(!S.me||!window.__dcoApi||P.j||(!paksa&&Date.now()-P.t<60000))return;var u=S.me.username;P.j=1;P.t=Date.now();
  prQuiet('isian',{}).then(function(d){P.j=0;if(!S.me||S.me.username!==u)return;P.d=d;P.err='';isiGambar();},function(e){P.j=0;if(!S.me||S.me.username!==u)return;P.err=prSqlMissing(e)||/dco_isian/.test(String(e&&e.message))?'sql':'sinyal';isiGambar();});}
function isiGambar(){isiPanel();isiBan();if(S.notif&&$('nList'))renderNotif();isiLonceng();}
function isiButir(t){var d=S.isi.d;return window.__dcoIsian&&d?window.__dcoIsian.butir(t,d.jam):[];}
function isiSemua(){var d=S.isi.d,o=[];if(d)d.toko.forEach(function(t){o=o.concat(isiButir(t));});return o;}
// Buka menu untuk mengisi satu butir
function isiKe(k,toko,x){x=x||{};$('notifBox').classList.remove('on');
  if(k==='sales'||k==='kpi'){var P=S.sk;if(k==='kpi'){P.bulan=x.bulan||P.bulan;}else{P.tgl=x.tgl||prAdd(prToday(),-1);P.bulan=P.tgl.slice(0,7);}return skBuka(k==='kpi'?'kpi':isMgr()&&!toko?'harian':isMgr()?'toko':'harian',toko||undefined);}
  if(k==='dso')return goWith('dso',{tanggal:prToday(),toko:toko,form:x.form});
  if(k==='ceklis')return goWith('ceklis',{tanggal:prToday(),toko:toko});
  if(k==='briefing')return goWith('MASALAH',{periode:'hari',toko:toko||'SEMUA',tambah:isMgr()?0:1});
  if(isMgr()){S.pr.tab='kepatuhan';S.pr.sum.date='';return go('period');}
  go(x.jenis&&STORE_TABS.indexOf('pr_'+x.jenis)>=0?'pr_'+x.jenis:'period');}
function isiTekan(el){var b=isiSemua()[+el.dataset.i];if(b)isiKe(b.k,b.toko,b);}
// Dipanggil src/notif.js saat notifikasi HP ditekan
function isiBuka(tab){if(tab==='skpi'){var b=isiSemua().filter(function(x){return x.k==='sales'||x.k==='kpi';})[0];return isiKe(b?b.k:'sales',isMgr()?'':undefined,b);}
  if(isMgr())return go('dash');if(tab==='MASALAH')return isiKe('briefing');if(TITLE[tab])go(tab);}

// ---------- toko: peringatan di atas setiap menu ----------
function isiBan(){var el=$('isBan'),L;if(!S.me||isMgr()){if(el)el.remove();return;}
  if(!el){document.querySelector('main').insertAdjacentHTML('afterbegin','<div id="isBan" role="status"></div>');el=$('isBan');}
  L=S.isi.d?isiSemua():[];var h='';
  if(L.length)h='<div class="is-ban"><b>⚠ Belum diisi</b><div class="is-chips">'+L.map(function(b,i){return '<button type="button" class="is-chip r" data-i="'+i+'" onclick="isiTekan(this)">'+esc(b.teks)+' ›</button>';}).join('')+'</div></div>';
  h+=isiAjak();if(el._h!==h){el._h=h;el.innerHTML=h;}}

// ---------- SPV & Master: panel di dashboard ----------
function isiChip(cls,teks,k,toko,x){return '<button type="button" class="is-chip '+cls+'" onclick=\'isiKe('+esc(JSON.stringify(k))+','+esc(JSON.stringify(toko))+','+esc(JSON.stringify(x||{}))+')\'>'+esc(teks)+'</button>';}
function isiBaris(t){var B=isiButir(t),j=function(k){return B.filter(function(b){return b.k===k;})[0];},s=t.sales,sj=j('sales'),dj=j('dso'),pj=j('periodik'),n=t.dso.filter(function(f){return f.isi;}).length,pn=t.periodik.filter(function(p){return p.isi;}).length,ck=t.ceklis,h;
  h=isiChip(sj?'r':'g',sj?sj.teks+' kosong'+(sj.n>1?' ('+sj.n+' hari)':''):'Sales ✓','sales',t.toko,sj)+isiChip(dj?'r':n>=t.dso.length?'g':'n','DSO '+n+'/'+t.dso.length,'dso',t.toko,dj)
   +(ck.total?isiChip(ck.isi>=ck.total?'g':j('ceklis')?'r':'n','Checklist '+ck.isi+'/'+ck.total,'ceklis',t.toko):'')+isiChip(t.briefing?'g':j('briefing')?'r':'n',t.briefing?'Briefing ✓':'Briefing belum','briefing',t.toko)
   +isiChip(pj?'r':pn>=t.periodik.length?'g':'n','Periodik '+pn+'/'+t.periodik.length,'periodik',t.toko);
  if(t.kpi&&t.kpi.total)h+=isiChip(t.kpi.kurang?'r':'g','KPI bulan lalu '+(t.kpi.total-t.kpi.kurang)+'/'+t.kpi.total,'kpi',t.toko,{bulan:t.kpi.bulan});
  if(B.length)h+='<button type="button" class="is-chip wa" aria-label="Salin ke WA '+esc(t.toko)+'" onclick=\'waBuka('+esc(JSON.stringify(t.toko))+')\'>📋 Salin</button>';
  return '<div class="is-br'+(B.length?' x':'')+'"><div class="is-tk"><b>'+esc(t.toko)+'</b><span>Kemarin <b>'+(s.kemarin==null?'belum ada':skRp(s.kemarin))+'</b></span><span>Bulan ini <b>'+(s.bulan==null?'—':skRp(s.bulan))+'</b>'+(s.target&&s.bulan!=null?' · '+skPct(s.bulan/s.target)+' target':'')+'</span></div><div class="is-chips">'+h+'</div></div>';}
function isiKartu(l,a,n,k,sub){return '<button type="button" class="is-k '+(a>=n?'g':'r')+'" onclick="isiKe(\''+k+'\',\'\')"><span>'+l+'</span><b>'+a+'<small> / '+n+' toko</small></b><i>'+sub+'</i></button>';}
function isiPanel(){var old=$('isPan');if(!S.me||!isMgr()||S.tab!=='dash'||!$('pDash')||(S.dashTab&&S.dashTab!=='ringkasan')){if(old)old.remove();return;}
  var P=S.isi,d=P.d,h='',n;
  if(!d)h='<div class="is-h"><b>Status pengisian toko</b></div>'+(P.err==='sql'?'<div class="mu">Belum aktif: file <b>20261229_018_v10_15_pengingat.sql</b> belum dijalankan di Supabase.</div>':P.err?'<div class="mu">Belum bisa memuat. <button type="button" class="btn s" onclick="isiAmbil(1)">Coba lagi</button></div>':'<div class="skel"></div>');
  else{n=d.toko.filter(function(t){return !t.belum;}).length;var hit=function(f){return d.toko.filter(function(t){return !t.belum&&f(t);}).length;},sum=function(k){return d.toko.reduce(function(a,t){return a+(Number(t.sales[k])||0);},0);},TB=d.toko.filter(function(t){return t.belum;}),DT=d.toko.filter(function(t){return !t.belum;}),L=DT.map(function(t,i){return {t:t,n:isiButir(t).length,i:i};}).sort(function(a,b){return b.n-a.n||a.i-b.i;}),bm=L.filter(function(x){return x.n;}).length,tg=sum('target'),kmr=prAdd(d.hari,-1);
    h='<div class="is-h"><b>Status pengisian toko</b><span class="is-n '+(bm?'r':'g')+'">'+(bm?bm+' toko perlu mengisi':'Semua sudah terisi')+'</span><span class="mu">Diperbarui '+esc(d.jam)+' WITA</span><button type="button" class="btn is-wa" onclick="waBuka()">📋 Salin ke WA</button></div>'
     +'<div class="is-ks">'+isiKartu('Sales '+fmtTgl(kmr).replace(/ \d{4}$/,''),hit(function(t){return t.sales.kemarin!=null;}),n,'sales',skRp(sum('kemarin')))
     +isiKartu('DSO hari ini lengkap',hit(function(t){return t.dso.every(function(f){return f.isi;});}),n,'dso',hit(function(t){return t.dso.some(function(f){return f.telat;});})+' toko lewat batas jam')
     +isiKartu('Briefing hari ini',hit(function(t){return t.briefing;}),n,'briefing','sudah lapor')
     +'<button type="button" class="is-k nt" onclick="skBuka(\'ringkas\')"><span>Sales bulan ini</span><b>'+skRp(sum('bulan'))+'</b><i>'+(tg?skPct(sum('bulan')/tg)+' dari target bulan':'target belum diisi')+'</i></button></div>'
     +'<div class="is-l">'+L.slice(0,P.buka?n:5).map(function(x){return isiBaris(x.t);}).join('')+'</div>'+(TB.length?'<div class="mu is-bk">Belum buka, tidak ditagih: '+TB.map(function(t){return esc(t.toko)+' ('+fmtTgl(t.buka)+')';}).join(', ')+'</div>':'')+(n>5?'<button type="button" class="btn is-all" onclick="S.isi.buka=!S.isi.buka;isiPanel()">'+(P.buka?'Ringkas':'Lihat semua '+n+' toko')+'</button>':'')+isiAjak();}
  if(old){if(old._h!==h){old._h=h;old.innerHTML=h;}if(old!==$('pDash').firstElementChild)$('pDash').insertBefore(old,$('pDash').firstChild);return;}
  $('pDash').insertAdjacentHTML('afterbegin','<div id="isPan" class="card">'+h+'</div>');$('isPan')._h=h;}

// ---------- notifikasi HP ----------
function isiSt(){return window.__dcoNotif?window.__dcoNotif.status():'tidak';}
function isiTunda(){try{return Date.now()<+(localStorage.getItem('opr_ajak')||0);}catch(e){return false;}}
function isiNanti(){try{localStorage.setItem('opr_ajak',Date.now()+7*86400000);}catch(e){}isiGambar();}
function isiTombol(){var s=isiSt(),w=window.__dcoNotif&&window.__dcoNotif.sibuk();
  if(s==='pasang')return '<button type="button" class="btn p" data-pasang>Cara pasang</button>';
  return s==='mati'?'<button type="button" class="btn p" data-notif="nyala"'+(w?' disabled':'')+'>'+(w?'Menyalakan…':'Nyalakan')+'</button>':'';}
function isiAjak(){var s=isiSt();if(!S.isi.d||!S.isi.d.kunci||(s!=='mati'&&s!=='pasang')||isiTunda())return '';
  return '<div class="is-aj"><span>🔔 '+(s==='pasang'?'Pasang aplikasi ke layar utama iPhone dulu supaya bisa menerima pengingat di HP.':'Terima pengingat di HP ini bila ada isian yang belum lengkap.')+'</span>'+isiTombol()+'<button type="button" class="btn" onclick="isiNanti()">Nanti</button></div>';}
// Pengaturan notifikasi selalu ada di bagian bawah lonceng
function isiLonceng(){var b=$('notifBox');if(!b)return;var el=$('isLo'),s=isiSt(),d=S.isi.d,j=d&&d.jalan,h;if(!el){b.insertAdjacentHTML('beforeend','<div id="isLo"></div>');el=$('isLo');}
  h=(d&&isMgr()?'<div class="is-lo"><div><b>Pemberitahuan toko</b><span>Daftar yang belum lapor, siap tempel ke WhatsApp</span></div><button type="button" class="btn" onclick="waBuka()">📋 Salin ke WA</button></div>':'')+'<div class="is-lo"><div><b>Notifikasi HP</b><span>'+({aktif:'Menyala di perangkat ini, sekitar jam 10.00 dan 20.00 WITA',mati:'Belum menyala di perangkat ini',blokir:'Diblokir. Izinkan notifikasi di pengaturan HP atau browser',pasang:'iPhone: pasang aplikasi ke layar utama dulu',tidak:'Browser ini tidak mendukung notifikasi'}[s])+'</span>'
    +(j?'<span>Pengingat terakhir '+esc(new Intl.DateTimeFormat('id-ID',{timeZone:'Asia/Makassar',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}).format(new Date(+j.waktu)))+': '+j.terkirim+' terkirim'+(+j.gagal?', '+j.gagal+' gagal':'')+' · '+j.pengguna+' akun aktif'+(Date.now()-j.waktu>2*86400000?'. <b class="is-m">Pengirim berhenti, periksa tab Actions di GitHub.</b>':'')+'</span>':'')+'</div>'
    +(s==='aktif'?'<button type="button" class="btn" data-notif="mati">Matikan</button>':d&&!d.kunci?'':isiTombol())+'</div>';if(el._h!==h){el._h=h;el.innerHTML=h;}}
document.addEventListener('opr-notif',function(){if(S.me)isiGambar();});
var isiNotifBase=renderNotif;renderNotif=function(){var n=S.notif;if(n&&n.items){n.items=n.items.filter(function(i){if(i.isi){n.total-=i.n;return false;}return true;});
    if(S.isi.d){var L=isiSemua(),T=function(k){var o={};L.forEach(function(b){if(b.k===k)o[b.toko]=b;});return Object.keys(o).map(function(t){return o[t];});};
      [['kpi','KPI bulan lalu belum lengkap'],['periodik','Laporan periodik jatuh tempo'],['sales','Sales belum diisi']].forEach(function(x){var a=T(x[0]);if(!a.length)return;n.items.unshift({n:a.length,teks:x[1]+': '+(isMgr()?a.map(function(b){return b.toko;}).join(', '):L.filter(function(b){return b.k===x[0];}).map(function(b){return b.teks;}).join(', ')),tab:'isi',lvl:'danger',isi:a[0]});n.total+=a.length;});}}
  return isiNotifBase.apply(this,arguments);};
var isiGoBase=notifGo;notifGo=function(i){var x=S.notif.items[i];if(x&&x.isi)return isiKe(x.isi.k,isMgr()?'':x.isi.toko,x.isi);return isiGoBase.apply(this,arguments);};

// ---------- kapan dibaca ulang ----------
var isiDash=renderDash;renderDash=function(){var r=isiDash.apply(this,arguments);try{isiPanel();}catch(e){}return r;};
var isiNav=go;go=function(){var r=isiNav.apply(this,arguments);try{if(S.tab!=='dash')isiPanel();isiAmbil();}catch(e){}return r;};
var isiBoot=boot;boot=function(){S.isi={d:null,t:0,j:0,err:'',buka:false};var b=$('isBan');if(b)b.remove();b=$('isPan');if(b)b.remove();var r=isiBoot.apply(this,arguments);var n=0,T=setInterval(function(){n++;if(S.meta&&window.__dcoApi){clearInterval(T);isiLonceng();isiAmbil(1);}else if(n>100)clearInterval(T);},300);return r;};
setInterval(function(){if(S.me&&S.meta&&!document.hidden)isiAmbil(Date.now()-S.isi.t>5*60000);},30000);
document.addEventListener('visibilitychange',function(){if(!document.hidden&&S.me&&S.meta)isiAmbil();});
// Setelah ada isian yang tersimpan, status dibaca ulang supaya peringatan langsung hilang
window.__dcoIsi=function(){clearTimeout(S.isi.T);S.isi.T=setTimeout(function(){if(S.isi.j)return window.__dcoIsi();isiAmbil(1);},900);};
