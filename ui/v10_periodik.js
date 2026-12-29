// =======================================================================
// v10.5: menu LAPORAN PERIODIK — Weekly Sales, Monthly Sales (+ Reason Pencapaian), Weekly Genset, Monthly APAR
//  • Store: isi laporan tokonya sendiri (dikunci di database), lihat status & riwayat tokonya.
//  • SPV / Master: isi untuk toko mana pun, matriks kepatuhan 12 toko, rekap Reason Pencapaian, validasi.
//  Database: supabase/migrations/20261215_012_v10_5_laporan_periodik.sql
// =======================================================================
var PR_TYPES={
  WEEKLY_SALES:{label:'Weekly Sales',short:'W. Sales',freq:'W',icon:'📈',sales:1},
  MONTHLY_SALES:{label:'Monthly Sales',short:'M. Sales',freq:'M',icon:'📊',sales:1},
  WEEKLY_GENSET:{label:'Weekly Genset',short:'Genset',freq:'W',icon:'⚡'},
  MONTHLY_APAR:{label:'Monthly APAR',short:'APAR',freq:'M',icon:'🧯'}};
var PR_ORDER=['WEEKLY_SALES','MONTHLY_SALES','WEEKLY_GENSET','MONTHLY_APAR'];
var PR_GENSET=[['physical','Kondisi fisik & kebersihan genset'],['oil','Level oli & tidak ada kebocoran'],['fuel','Level bahan bakar (solar)'],['cooling','Sistem pendingin / air radiator'],
  ['starter','Aki & sistem starter'],['cables','Kabel, panel & ATS / saklar'],['safety','Area aman (ventilasi, APAR, tidak ada barang)'],['running','Uji running / pemanasan mesin']];
var PR_APAR=[['pressure','Jarum tekanan di area hijau'],['seal','Segel & label kondisi baik'],['pin','Pin pengaman terpasang'],['rust','Tabung bebas karat / penyok / bocor'],
  ['placement','Posisi & tinggi pemasangan sesuai'],['access','Akses tidak terhalang & tanda APAR terlihat']];
var PR_REASON_CAT=['Traffic / pengunjung','Konversi / closing','Stok & produk','Promo / campaign','SDM / staff','Cuaca / faktor eksternal','Kompetitor','Event / musiman','Lainnya'];
var PR_SQL='supabase/migrations/20261215_012_v10_5_laporan_periodik.sql';
var PR_MAXFOTO=6;

V10_IC.period='<path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><path d="M14 2v6h6"/><path d="M8 13h8M8 17h5"/>';
(function(){var ix=function(id){for(var i=0;i<NAV.length;i++)if(NAV[i][0]===id)return i;return -1;};
  NAV.splice(ix('MASALAH')+1,0,['period','Laporan Periodik',V10_IC.period,'','#0f766e,#0ea5e9']);
  TITLE.period='Laporan Periodik — Sales, Genset & APAR';SHORT.period='Laporan';
  if(STORE_TABS.indexOf('period')<0)STORE_TABS.push('period');
  V10_GROUPS.period='Laporan Periodik';
  document.querySelector('main').insertAdjacentHTML('beforeend','<section id="pPeriod" class="hid"></section>');})();
S.pr={tab:'isi',type:'WEEKLY_SALES',start:'',toko:'',row:null,form:null,busy:false,
  hist:{type:'SEMUA',toko:'SEMUA',status:'',from:'',to:'',q:'',rows:[],total:0,offset:0,hasMore:false},
  reason:{freq:'W',start:'',rows:[]},sum:{date:'',items:[]},dash:null};

// ---------- utilitas tanggal & periode (ISO week, Senin–Minggu; WITA) ----------
function prUD(s){return new Date(String(s).slice(0,10)+'T00:00:00Z');}
function prUS(d){return d.toISOString().slice(0,10);}
function prAdd(s,n){var d=prUD(s);d.setUTCDate(d.getUTCDate()+n);return prUS(d);}
function prToday(){return (S.meta&&S.meta.today)||v10Today();}
function prIsoWeek(s){var d=prUD(s),day=(d.getUTCDay()+6)%7;d.setUTCDate(d.getUTCDate()-day+3);var y=d.getUTCFullYear(),j=new Date(Date.UTC(y,0,4));
  return {y:y,w:1+Math.round(((d-j)/864e5-3+((j.getUTCDay()+6)%7))/7)};}
function prPeriod(freq,s){s=String(s||prToday()).slice(0,10);
  if(freq==='W'){var d=prUD(s),st=prAdd(s,-((d.getUTCDay()+6)%7)),en=prAdd(st,6),iw=prIsoWeek(st);
    return {start:st,end:en,key:iw.y+'-W'+('0'+iw.w).slice(-2),label:'W'+iw.w+' · '+fmtTgl(st)+' – '+fmtTgl(en)};}
  var y=+s.slice(0,4),m=+s.slice(5,7),last=new Date(Date.UTC(y,m,0)).getUTCDate(),st2=s.slice(0,8)+'01';
  return {start:st2,end:s.slice(0,8)+('0'+last).slice(-2),key:s.slice(0,7),label:BULAN[m-1]+' '+y};}
function prFreq(type){return (PR_TYPES[type]||{}).freq||'W';}
function prPeriodOpts(freq,sel,n){var out=[],cur=prPeriod(freq,prToday());for(var i=0;i<(n||16);i++){out.push(cur);cur=prPeriod(freq,prAdd(cur.start,-1));}
  if(sel&&!out.some(function(p){return p.start===sel;}))out.push(prPeriod(freq,sel));
  return out.map(function(p,i){return '<option value="'+p.start+'"'+(p.start===sel?' selected':'')+'>'+esc(p.label)+(i===0?' (berjalan)':'')+'</option>';}).join('');}
function prNum(v){var n=Number(String(v==null?'':v).replace(/[^\d.-]/g,''));return isFinite(n)?n:0;}
function prRp(v){var s=String(v==null?'':v).replace(/[^\d]/g,'');return s?'Rp '+Number(s).toLocaleString('id-ID'):'—';}
function prPct(v){var s=String(v==null?'':v).trim();if(s==='')return '—';var n=Number(s.replace(',','.'));return isFinite(n)?(Math.round(n*10)/10)+'%':esc(s);}
function prAchStatus(v){var n=Number(String(v==null?'':v).replace(',','.'));if(String(v==null?'':v).trim()===''||!isFinite(n))return '';return n>=100?'Tercapai':n>=90?'Hampir tercapai':'Tidak tercapai';}
function prAchTone(v){var s=prAchStatus(v);return s==='Tercapai'?'g':s==='Hampir tercapai'?'y':s?'r':'n';}
function prIds(v){if(v==null)return [];if(Array.isArray(v))return v10Ids(v.join(','));var s=String(v).trim();
  if(s.charAt(0)==='['){try{var a=JSON.parse(s);if(Array.isArray(a))return v10Ids(a.join(','));}catch(e){}}return v10Ids(s);}
function prStore(){return isMgr()?(S.pr.toko||(S.meta.toko||[])[0]||''):S.me.toko;}
function prWita(ts){if(!ts)return '';try{return new Intl.DateTimeFormat('id-ID',{timeZone:'Asia/Makassar',day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}).format(new Date(ts));}catch(e){return String(ts);}}
function prWitaDate(ts){try{return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Makassar'}).format(new Date(ts));}catch(e){return '';}}
function prValPill(v){return v==='Approved'?pill('✔ Approved','g'):v==='Rejected'?pill('✕ Perlu revisi','r'):v==='Pending'?pill('⏳ Menunggu validasi','y'):pill('Belum submit','n');}
function prSumPill(s){var c={'Selesai':'g','Menunggu Validasi':'y','Perlu Revisi':'r','Terlewat':'r','Belum Submit':'n'}[s]||'n';return pill(esc(s),c);}
function prLate(r){return r&&r.submitted_at&&prWitaDate(r.submitted_at)>r.period_end;}
// panggilan senyap (tanpa toast error) untuk kartu dashboard & badge
function prQuiet(a,p){if(!window.__dcoApi||!S.me)return Promise.reject(new Error('belum siap'));return window.__dcoApi(a,p||{},S.me.token).then(function(r){r=JSON.parse(r);if(!r.ok)throw new Error(r.error);return r.data;});}
function prSqlMissing(e){return /dco_period|belum terpasang|Could not find|period_reports/i.test(String((e&&e.message)||e||''));}
function prSqlHint(e){return '<div class="card empty pr-sql">⚠️ Menu Laporan Periodik belum aktif di database. Master: jalankan <b>'+PR_SQL+'</b> di Supabase → SQL Editor, lalu muat ulang aplikasi.<div class="mu" style="margin-top:6px">'+esc((e&&e.message)||e||'')+'</div></div>';}

// ---------- integrasi menu ----------
var prGoBase=go;go=function(t){var el=$('pPeriod');if(el)el.classList.add('hid');if(t!=='period'||!S.me)return prGoBase.apply(this,arguments);
  S.tab=t;S.sel={};$('pageTitle').textContent=TITLE[t];document.querySelectorAll('[data-t]').forEach(function(b){b.classList.toggle('on',b.dataset.t===t);});
  ['pDash','pCeklis','pDso','pList','pVisit','pIssues','pJadwal','pRutin','pSet','filterCard','pAnalitik','pGaleri','pIsu'].forEach(function(id){if($(id))$(id).classList.add('hid');});
  document.querySelectorAll('.onlyMs').forEach(function(e){e.classList.add('hid');});el.classList.remove('hid');window.scrollTo(0,0);refresh();};
var prRefreshBase=refresh;refresh=function(manual){if(S.tab==='period')return prLoad(manual);return prRefreshBase.apply(this,arguments);};
var prExportBase=exportActive;exportActive=function(){if(S.tab!=='period')return prExportBase.apply(this,arguments);return prExport();};
var prBootBase=boot;boot=function(){var r=prBootBase.apply(this,arguments);S.pr.toko='';S.pr.start='';S.pr.dash=null;setTimeout(prBadge,2500);return r;};
var prRenderDashBase=renderDash;renderDash=function(){var r=prRenderDashBase.apply(this,arguments);try{prDashCard();}catch(e){}return r;};

function prLoad(manual){if(!S.meta)return Promise.resolve();if(!S.pr.toko)S.pr.toko=isMgr()?((S.meta.toko||[])[0]||''):S.me.toko;
  if(!S.pr.start)S.pr.start=prPeriod(prFreq(S.pr.type),prToday()).start;
  var p=S.pr.tab==='kepatuhan'?prLoadSum():S.pr.tab==='reason'?prLoadReason():S.pr.tab==='riwayat'?prLoadHist(true):prLoadForm();
  return Promise.resolve(p).then(function(){if(manual)toast('Data diperbarui','ok');});}
function prTabs(){var t=S.pr.tab,b=function(k,l){return '<button class="'+(t===k?'on':'')+'" onclick="prTab(\''+k+'\')">'+l+'</button>';};
  return '<div class="tabs pr-tabs">'+b('isi','📝 Isi Laporan')+b('kepatuhan','✅ Kepatuhan Toko')+b('reason','🎯 Reason Pencapaian')+b('riwayat','🗂 Riwayat & Validasi')+'</div>';}
function prTab(k){S.pr.tab=k;prLoad();}
function prShell(inner){var el=$('pPeriod');if(el)el.innerHTML=prTabs()+inner;}

// =================== 1. ISI LAPORAN ===================
// Ganti jenis: periode baru = periode yang memuat akhir periode lama (maks. hari ini) — tidak bergeser mundur
function prSetType(v){if(!PR_TYPES[v])return;var td=prToday(),ref=td;if(S.pr.start){var old=prPeriod(prFreq(S.pr.type),S.pr.start);ref=old.end<td?old.end:td;}
  S.pr.type=v;S.pr.start=prPeriod(prFreq(v),ref).start;return prLoadForm();}
function prSetPeriod(v){S.pr.start=v;return prLoadForm();}
function prSetToko(v){S.pr.toko=v;return prLoadForm();}
function prOpen(type,toko,start){S.pr.tab='isi';S.pr.type=type;if(toko&&isMgr())S.pr.toko=toko;S.pr.start=prPeriod(prFreq(type),start||prToday()).start;if(S.tab!=='period')go('period');else prLoad();}
function prBar(){var T=S.pr.type,opts=PR_ORDER.map(function(k){return '<option value="'+k+'"'+(k===T?' selected':'')+'>'+PR_TYPES[k].icon+' '+PR_TYPES[k].label+'</option>';}).join('');
  return '<div class="card pr-bar"><div class="row">'
   +'<div style="flex:1 1 210px"><label>Jenis laporan</label><select id="prType" onchange="prSetType(this.value)">'+opts+'</select></div>'
   +'<div style="flex:1 1 230px"><label>Periode</label><select id="prPeriod" onchange="prSetPeriod(this.value)">'+prPeriodOpts(prFreq(T),S.pr.start)+'</select></div>'
   +(isMgr()?'<div style="flex:1 1 220px"><label>Toko</label><select id="prToko" onchange="prSetToko(this.value)">'+v10Opt(S.meta.toko,prStore())+'</select></div>':'<div style="flex:1 1 220px"><label>Toko</label><input value="'+esc(S.me.toko)+'" disabled></div>')
   +'</div></div>';}
function prLoadForm(){var T=S.pr.type,per=prPeriod(prFreq(T),S.pr.start),tk=prStore(),seq=(S.pr._seq=(S.pr._seq||0)+1);
  if(!$('prContent'))prShell(prBar()+'<div id="prContent"><div class="card"><div class="skel"></div><div class="skel"></div></div></div>');
  return call('periodList',{type:T,toko:tk,from:per.start,to:per.start,limit:5},true).then(function(d){if(seq!==S.pr._seq)return;
    var row=((d&&d.rows)||[]).filter(function(r){return r.toko===tk&&r.report_type===T&&String(r.period_start).slice(0,10)===per.start;})[0]||null;
    S.pr.row=row;S.pr.form={payload:Object.assign({},row?row.payload:{}),evidence:{}};
    if(row)Object.keys(row.evidence||{}).forEach(function(k){S.pr.form.evidence[k]=prIds(row.evidence[k]).join(',');});
    prShell(prBar()+'<div id="prContent"></div>');prRenderForm();
  }).catch(function(e){if(seq!==S.pr._seq)return;S.pr.row=null;prShell(prBar()+'<div id="prContent">'+(prSqlMissing(e)?prSqlHint(e):'<div class="card empty">Data gagal dimuat. '+esc((e&&e.message)||e)+'</div>')+'</div>');});}
function prLocked(){var r=S.pr.row;return !!(r&&r.validation_status==='Approved'&&!isMaster());}
function prDis(){return prLocked()?' disabled':'';}
function prV(k){var v=S.pr.form&&S.pr.form.payload[k];return v==null?'':String(v);}
function prIn(k,label,o){o=o||{};return '<div class="'+(o.full?'full':'')+'"><label>'+label+(o.req?' <b class="pr-req">*</b>':'')+'</label><input data-pr-field="'+k+'" type="'+(o.type||'text')+'"'
  +(o.num?' inputmode="numeric"':'')+(o.ph?' placeholder="'+esc(o.ph)+'"':'')+(o.max?' max="'+o.max+'"':'')+' value="'+esc(o.num?prFmtNum(prV(k)):prV(k))+'"'+prDis()+'>'+(o.hint?'<div class="mu pr-hint">'+o.hint+'</div>':'')+'</div>';}
function prTa(k,label,o){o=o||{};return '<div class="full"><label>'+label+(o.req?' <b class="pr-req">*</b>':'')+'</label><textarea data-pr-field="'+k+'" rows="'+(o.rows||3)+'"'+(o.ph?' placeholder="'+esc(o.ph)+'"':'')+prDis()+'>'+esc(prV(k))+'</textarea>'+(o.hint?'<div class="mu pr-hint">'+o.hint+'</div>':'')+'</div>';}
function prSel(k,label,list,o){o=o||{};var v=prV(k);return '<div class="'+(o.full?'full':'')+'"><label>'+label+(o.req?' <b class="pr-req">*</b>':'')+'</label><select data-pr-field="'+k+'"'+prDis()+'>'
  +'<option value="">'+esc(o.blank||'— pilih —')+'</option>'+list.map(function(x){var val=Array.isArray(x)?x[0]:x,l=Array.isArray(x)?x[1]:x;return '<option value="'+esc(val)+'"'+(val===v?' selected':'')+'>'+esc(l)+'</option>';}).join('')+'</select></div>';}
function prFmtNum(v){var s=String(v||'').replace(/[^\d]/g,'');return s?Number(s).toLocaleString('id-ID'):'';}
function prEv(key,label,req){var ids=v10Ids(S.pr.form.evidence[key]||''),lock=prLocked();
  return '<div class="pr-ev'+(req&&!ids.length?' need':'')+'" data-ev="'+key+'"><div class="pr-ev-h"><span>📎 '+esc(label)+(req?' <b class="pr-req">*</b>':' <span class="mu">(opsional)</span>')+'</span>'
   +(lock||ids.length>=PR_MAXFOTO?'':v10PhotoBtns("prPhoto(this,'"+key+"')",{icon:1}))+'</div>'
   +(ids.length?'<div class="pr-ev-list">'+ids.map(function(id){return '<span class="pr-ev-item">'+thumbs([id],64)+(lock?'':'<button type="button" class="pr-ev-x" title="Hapus foto" onclick="prDelPhoto(\''+key+'\',\''+esc(id)+'\')">✕</button>')+'</span>';}).join('')+'</div>'
     :'<div class="mu pr-ev-empty">'+(req?'Belum ada foto — wajib diunggah.':'Belum ada foto.')+'</div>')+'</div>';}
function prPhoto(inp,key){var files=v10Files(inp);if(!files.length)return;var F=S.pr.form,cur=v10Ids(F.evidence[key]||'');
  if(cur.length+files.length>PR_MAXFOTO){toast('Maksimal '+PR_MAXFOTO+' foto per poin',true);files=files.slice(0,Math.max(0,PR_MAXFOTO-cur.length));if(!files.length)return;}
  S.pr.busy=true;var b=$('prSubmit');if(b)b.disabled=true;
  v10UploadMany(files,'periodik_'+key).then(function(ids){S.pr.busy=false;if(S.pr.form!==F)return;if(ids.length)F.evidence[key]=v10Join(F.evidence[key],ids.join(','),PR_MAXFOTO);prRenderForm();});}
function prDelPhoto(key,id){var F=S.pr.form;F.evidence[key]=v10Ids(F.evidence[key]||'').filter(function(x){return x!==id;}).join(',');prRenderForm();}

function prRenderForm(){var c=$('prContent');if(!c||!S.pr.form)return;var T=S.pr.type,info=PR_TYPES[T],per=prPeriod(info.freq,S.pr.start),r=S.pr.row,lock=prLocked(),h='';
  h+='<div class="card pr-form"><div class="pr-form-head"><div><span class="pr-ico">'+info.icon+'</span><b>'+esc(info.label)+'</b> · '+esc(per.label)+'<div class="mu">'+esc(prStore())+' · periode '+fmtTgl(per.start)+' s/d '+fmtTgl(per.end)+'</div></div>'
   +'<div class="pr-head-st">'+prValPill(r?r.validation_status:'')+(prLate(r)?' '+pill('Terlambat submit','r'):'')+'</div></div>';
  if(r){h+='<div class="pr-ban '+(r.validation_status==='Approved'?'ok':r.validation_status==='Rejected'?'bad':'wait')+'">'
     +(r.validation_status==='Approved'?'✔ Sudah di-approve oleh <b>'+esc(r.validated_by)+'</b> ('+prWita(r.validated_at)+').'+(lock?' Laporan terkunci — hubungi Master bila perlu revisi.':' Master dapat mengubah & mengirim ulang.')
       :r.validation_status==='Rejected'?'✕ Perlu revisi — catatan <b>'+esc(r.validated_by)+'</b>: “'+esc(r.validation_note||'-')+'”. Perbaiki lalu kirim ulang.'
       :'⏳ Terkirim oleh <b>'+esc(r.submitted_by)+'</b> ('+prWita(r.submitted_at)+'), menunggu validasi SPV / Master. Anda masih dapat memperbarui lalu kirim ulang.')
     +(isMgr()?'<div class="pr-ban-act">'+prValBtns(r)+'</div>':'')+'</div>';}
  if(per.start>prToday())h+='<div class="pr-ban bad">Periode ini belum dimulai.</div>';
  h+='<div class="v10-isu-grid pr-grid">'+(info.sales?prFormSales():T==='WEEKLY_GENSET'?prFormGenset():prFormApar())+'</div>';
  h+='<div class="pr-foot"><span class="mu"><b class="pr-req">*</b> wajib diisi. '+(info.freq==='W'?'1 laporan per toko per minggu (Senin–Minggu).':'1 laporan per toko per bulan.')+' Kirim ulang = memperbarui laporan periode yang sama.</span>'
   +(lock?'':'<button class="btn g" id="prSubmit" onclick="submitPeriodReport()"'+(S.pr.busy?' disabled':'')+'>'+(r?'💾 Kirim ulang / perbarui':'📤 Kirim laporan')+'</button>')+'</div></div>';
  c.innerHTML=h;}
function prFormSales(){var ach=prV('achievement'),st=prAchStatus(ach),T=S.pr.type,w=PR_TYPES[T].freq==='W';
  return '<div class="full pr-sec">💰 Pencapaian sales '+(w?'minggu':'bulan')+' ini</div>'
   +prIn('target','Target sales (Rp)',{num:1,ph:'contoh 150.000.000'})
   +prIn('actual','Aktual / realisasi sales (Rp)',{num:1,ph:'contoh 138.000.000'})
   +prIn('achievement','Achievement (%)',{req:1,ph:'otomatis dari target & aktual',hint:'Terisi otomatis bila target & aktual diisi; boleh diisi manual.'})
   +'<div><label>Status pencapaian</label><div class="pr-ach" id="prAchSt">'+(st?pill(st,prAchTone(ach)):'<span class="mu">—</span>')+'</div></div>'
   +prIn('transactions','Jumlah transaksi / struk',{num:1,ph:'opsional'})
   +prIn('traffic','Traffic / pengunjung',{num:1,ph:'opsional'})
   +'<div class="full pr-sec">🎯 Reason pencapaian</div>'
   +prSel('reason_category','Faktor utama',PR_REASON_CAT,{blank:'— pilih faktor utama (opsional) —'})
   +'<div></div>'
   +prTa('reason','Reason pencapaian — kenapa target tercapai / tidak tercapai',{req:1,rows:4,ph:'Contoh: Traffic turun 15% karena hujan sepanjang minggu; konversi baik berkat bundling kaos + celana; stok size L habis sejak Rabu.'})
   +prTa('issues','Issue operasional '+(w?'minggu':'bulan')+' ini',{req:1,ph:'Isi NIHIL bila tidak ada'})
   +prTa('followup','Follow-up issue periode sebelumnya',{req:1,ph:'Isi NIHIL bila tidak ada'})
   +prTa('action_plan','Action plan periode berikutnya',{ph:'Langkah konkret + PIC + target (opsional)'})
   +'<div class="full">'+prEv('sales_report','Screenshot / foto laporan sales',false)+'</div>';}
function prFormGenset(){var has=prV('has_genset'),h='<div class="full pr-sec">⚡ Pemeriksaan genset mingguan</div>'
   +prSel('has_genset','Apakah toko memiliki genset?',['Ada Genset','Tidak ada Genset'],{req:1});
  if(has==='Ada Genset'){h+=prIn('hour_meter','Hour meter / jam operasi',{ph:'opsional, contoh 1250 jam'})
     +'<div class="full mu">Setiap poin: pilih status + unggah foto bukti. Poin <b>Perlu Perbaikan</b> wajib diberi catatan.</div>';
    PR_GENSET.forEach(function(g,i){var st=prV(g[0]+'_status');
      h+='<div class="full pr-check'+(st==='Perlu Perbaikan'?' bad':st==='OK'?' ok':'')+'"><div class="pr-check-h"><b>'+(i+1)+'. '+esc(g[1])+'</b>'
        +'<select data-pr-field="'+g[0]+'_status"'+prDis()+'><option value="">— status —</option><option value="OK"'+(st==='OK'?' selected':'')+'>✔ OK</option><option value="Perlu Perbaikan"'+(st==='Perlu Perbaikan'?' selected':'')+'>⚠ Perlu Perbaikan</option></select></div>'
        +'<input data-pr-field="'+g[0]+'_note" placeholder="Catatan'+(st==='Perlu Perbaikan'?' (wajib: kerusakan & tindak lanjut)':' (opsional)')+'" value="'+esc(prV(g[0]+'_note'))+'"'+prDis()+'>'
        +prEv(g[0],'Foto '+g[1].toLowerCase(),true)+'</div>';});
    h+=prTa('notes','Catatan umum / tindak lanjut',{ph:'opsional'});}
  else if(has==='Tidak ada Genset')h+='<div class="full mu">Toko tanpa genset tidak perlu foto pemeriksaan. Tetap kirim laporan ini setiap minggu sebagai konfirmasi.</div>'+prTa('notes','Keterangan',{ph:'opsional, contoh: backup listrik memakai UPS kasir'});
  return h;}
function prFormApar(){var h='<div class="full pr-sec">🧯 Pemeriksaan APAR bulanan</div>'
   +prIn('apar_count','Jumlah unit APAR',{num:1,ph:'contoh 2'})+prIn('location','Lokasi APAR',{ph:'contoh: dekat kasir & gudang'})
   +prIn('expired_date','Tanggal kedaluwarsa / isi ulang berikutnya',{type:'date',req:1})+prIn('last_refill','Tanggal isi ulang terakhir',{type:'date'});
  var exp=prV('expired_date'),td=prToday();if(exp&&exp<td)h+='<div class="full pr-ban bad">⚠️ APAR sudah kedaluwarsa ('+fmtTgl(exp)+') — segera isi ulang.</div>';else if(exp&&exp<=prAdd(td,30))h+='<div class="full pr-ban wait">APAR kedaluwarsa dalam 30 hari ('+fmtTgl(exp)+').</div>';
  h+='<div class="full mu">Pilih <b>Sesuai</b> atau <b>Tidak sesuai</b> untuk setiap poin. Poin tidak sesuai wajib dijelaskan di catatan.</div>';
  PR_APAR.forEach(function(a,i){var v=prV(a[0]);h+='<div class="full pr-check'+(v==='0'?' bad':v==='1'?' ok':'')+'"><div class="pr-check-h"><b>'+(i+1)+'. '+esc(a[1])+'</b><select data-pr-field="'+a[0]+'"'+prDis()+'><option value="">— pilih —</option><option value="1"'+(v==='1'?' selected':'')+'>✔ Sesuai</option><option value="0"'+(v==='0'?' selected':'')+'>✕ Tidak sesuai</option></select></div></div>';});
  h+=prTa('notes','Catatan / tindak lanjut',{ph:'Wajib bila ada poin tidak sesuai'})+'<div class="full">'+prEv('attachment','Foto APAR (label tekanan, segel & tanggal)',true)+'</div>';
  return h;}
// Simpan ketikan ke state; render ulang hanya saat pilihan berubah (fokus input tidak hilang)
document.addEventListener('input',function(e){var t=e.target;if(!t||!t.dataset||!t.dataset.prField||!S.pr.form||!t.closest('#pPeriod'))return;var k=t.dataset.prField,v=t.value;
  if(k==='target'||k==='actual'||k==='transactions'||k==='traffic'||k==='apar_count'){v=v.replace(/[^\d]/g,'');var f=prFmtNum(v);if(t.value!==f){t.value=f;}}
  S.pr.form.payload[k]=v;
  if(k==='target'||k==='actual'){var tg=prNum(S.pr.form.payload.target),ac=prNum(S.pr.form.payload.actual);if(tg>0&&String(S.pr.form.payload.actual||'')!==''){var a=String(Math.round(ac/tg*1000)/10);S.pr.form.payload.achievement=a;var ai=document.querySelector('#pPeriod [data-pr-field=achievement]');if(ai)ai.value=a;}}
  if(k==='target'||k==='actual'||k==='achievement'){var st=$('prAchSt'),ach=S.pr.form.payload.achievement,s=prAchStatus(ach);if(st)st.innerHTML=s?pill(s,prAchTone(ach)):'<span class="mu">—</span>';}},true);
document.addEventListener('change',function(e){var t=e.target;if(!t||!t.dataset||!t.dataset.prField||!S.pr.form||!t.closest('#pPeriod'))return;
  if(t.dataset.prField==='target'||t.dataset.prField==='actual'||t.dataset.prField==='transactions'||t.dataset.prField==='traffic'||t.dataset.prField==='apar_count')S.pr.form.payload[t.dataset.prField]=t.value.replace(/[^\d]/g,'');else S.pr.form.payload[t.dataset.prField]=t.value;
  if(t.tagName==='SELECT'||t.type==='date')prRenderForm();},true);

function prCheck(){var T=S.pr.type,P=S.pr.form.payload,E=S.pr.form.evidence,need=function(k){return !String(P[k]==null?'':P[k]).trim();};
  if(PR_TYPES[T].sales){if(need('achievement'))return 'Isi Achievement (%) — atau isi Target & Aktual';if(isNaN(Number(String(P.achievement).replace(',','.'))))return 'Achievement harus berupa angka (contoh 92.5)';
    if(String(P.reason||'').trim().length<5)return 'Isi Reason Pencapaian (alasan tercapai / tidak tercapai)';if(need('issues'))return 'Isi Issue operasional (boleh NIHIL)';if(need('followup'))return 'Isi Follow-up issue sebelumnya (boleh NIHIL)';}
  else if(T==='WEEKLY_GENSET'){if(!P.has_genset)return 'Pilih apakah toko memiliki genset';
    if(P.has_genset==='Ada Genset')for(var i=0;i<PR_GENSET.length;i++){var g=PR_GENSET[i];if(!P[g[0]+'_status'])return 'Pilih status poin genset: '+g[1];
      if(P[g[0]+'_status']==='Perlu Perbaikan'&&need(g[0]+'_note'))return 'Isi catatan untuk poin yang perlu perbaikan: '+g[1];if(!v10Ids(E[g[0]]).length)return 'Unggah foto poin genset: '+g[1];}}
  else{for(var j=0;j<PR_APAR.length;j++){if(P[PR_APAR[j][0]]!=='1'&&P[PR_APAR[j][0]]!=='0')return 'Pilih Sesuai / Tidak sesuai: '+PR_APAR[j][1];}
    if(!/^\d{4}-\d{2}-\d{2}$/.test(P.expired_date||''))return 'Isi tanggal kedaluwarsa APAR';
    if(PR_APAR.some(function(a){return P[a[0]]==='0';})&&need('notes'))return 'Jelaskan poin APAR yang tidak sesuai di Catatan';
    if(!v10Ids(E.attachment).length)return 'Unggah foto bukti APAR';}
  return '';}
function submitPeriodReport(){if(!S.pr.form||prLocked())return;if(S.pr.busy)return toast('Tunggu foto selesai diunggah',true);
  var T=S.pr.type,per=prPeriod(prFreq(T),S.pr.start),td=prToday(),tk=prStore();
  if(per.start>td)return toast('Periode ini belum dimulai',true);if(!tk)return toast('Pilih toko',true);
  var err=prCheck();if(err)return toast(err,true);
  var P=Object.assign({},S.pr.form.payload);Object.keys(P).forEach(function(k){if(typeof P[k]==='string')P[k]=P[k].trim();});
  if(PR_TYPES[T].sales){P.achievement=String(P.achievement).replace(',','.');P.achievement_status=prAchStatus(P.achievement);}
  if(T==='WEEKLY_GENSET'&&P.has_genset!=='Ada Genset')PR_GENSET.forEach(function(g){delete P[g[0]+'_status'];delete P[g[0]+'_note'];});
  var E={};Object.keys(S.pr.form.evidence).forEach(function(k){var ids=v10Ids(S.pr.form.evidence[k]);if(T==='WEEKLY_GENSET'&&P.has_genset!=='Ada Genset'&&k!=='sales_report')return;if(ids.length)E[k]=ids.join(',');});
  var b=$('prSubmit');if(b)b.disabled=true;
  return call('periodSubmit',{type:T,toko:tk,date:per.end<td?per.end:td,payload:P,evidence:E}).then(function(){toast('✔ '+PR_TYPES[T].label+' '+per.label+' terkirim — menunggu validasi','ok');S.pr.dash=null;prBadge();return prLoadForm();},function(){var b2=$('prSubmit');if(b2)b2.disabled=false;});}

// =================== validasi (SPV / Master) ===================
function prValBtns(r){if(!isMgr()||!r)return '';var id=esc(r.id),v=r.validation_status;
  if(v==='Approved')return isMaster()?'<button class="btn s" onclick="prValidate(\''+id+'\',\'Pending\')">↺ Batal validasi</button>':'';
  return '<button class="btn s g" onclick="prValidate(\''+id+'\',\'Approved\')">✔ Approve</button> <button class="btn s r" onclick="prValidate(\''+id+'\',\'Rejected\')">✕ Reject / revisi</button>'
    +(v==='Rejected'?' <button class="btn s" onclick="prValidate(\''+id+'\',\'Pending\')">↺ Batal reject</button>':'');}
function prValidate(id,action){var title=action==='Approved'?'✔ Approve laporan':action==='Rejected'?'✕ Reject — minta revisi':'↺ Batalkan validasi';
  var m=document.createElement('div');m.className='v10-mdl';m.id='prValMdl';
  m.innerHTML='<div class="v10-mdl-box" role="dialog" aria-modal="true"><h3>'+title+'</h3><label class="v10-mdl-lb">Catatan'+(action==='Rejected'?' (wajib — apa yang harus diperbaiki toko)':' (opsional)')+'</label>'
   +'<textarea id="prValNote" rows="3" style="width:100%" placeholder="'+(action==='Rejected'?'Contoh: foto oli tidak jelas, ulangi foto dipstick':'')+'"></textarea>'
   +'<div class="row" style="margin-top:12px;justify-content:flex-end"><div style="flex:0"><button class="btn" onclick="$(\'prValMdl\').remove()">Batal</button></div><div style="flex:0"><button class="btn '+(action==='Rejected'?'r':'g')+'" id="prValGo">Simpan</button></div></div></div>';
  document.body.appendChild(m);$('prValGo').onclick=function(){var note=$('prValNote').value.trim();if(action==='Rejected'&&!note)return toast('Isi catatan revisi',true);this.disabled=true;
    call('periodValidate',{id:id,action:action,note:note}).then(function(){m.remove();toast('Validasi tersimpan','ok');S.pr.dash=null;var dm=$('prDetMdl');if(dm)dm.remove();prLoad();},function(){var g=$('prValGo');if(g)g.disabled=false;});};
  setTimeout(function(){var t=$('prValNote');if(t)t.focus();},50);}

// =================== 2. KEPATUHAN TOKO ===================
function prLoadSum(){var d=S.pr.sum.date||prToday();S.pr.sum.date=d;
  if(!$('prSumBody'))prShell(prSumBar()+'<div id="prSumBody"><div class="card"><div class="skel"></div><div class="skel"></div></div></div>');
  return call('periodSummary',{date:d},true).then(function(x){S.pr.sum.items=(x&&x.items)||[];prShell(prSumBar()+'<div id="prSumBody"></div>');prRenderSum();},
    function(e){prShell(prSumBar()+'<div id="prSumBody">'+(prSqlMissing(e)?prSqlHint(e):'<div class="card empty">'+esc((e&&e.message)||e)+'</div>')+'</div>');});}
function prSumBar(){var d=S.pr.sum.date||prToday(),w=prPeriod('W',d),m=prPeriod('M',d);
  return '<div class="card pr-bar"><div class="row"><div style="flex:0 1 190px"><label>Tanggal acuan</label><input type="date" max="'+prToday()+'" value="'+d+'" onchange="S.pr.sum.date=this.value||prToday();prLoadSum()"></div>'
   +'<div style="flex:1 1 300px" class="mu pr-sum-info">Minggu: <b>'+esc(w.label)+'</b><br>Bulan: <b>'+esc(m.label)+'</b></div>'
   +'<div style="flex:0"><button class="btn" onclick="S.pr.sum.date=prAdd(S.pr.sum.date||prToday(),-7);prLoadSum()">◀ Minggu lalu</button></div>'
   +'<div style="flex:0"><button class="btn" onclick="S.pr.sum.date=prToday();prLoadSum()">Hari ini</button></div></div></div>';}
function prRenderSum(){var el=$('prSumBody');if(!el)return;var items=S.pr.sum.items,by={},stores=[];
  items.forEach(function(x){if(!by[x.toko]){by[x.toko]={};stores.push(x.toko);}by[x.toko][x.type]=x;});
  var h='<div class="v6-overview" style="margin-bottom:12px">'+PR_ORDER.map(function(k){var arr=items.filter(function(x){return x.type===k;}),done=arr.filter(function(x){return x.status==='Selesai'||x.status==='Menunggu Validasi';}).length;
    return v6Stat(PR_TYPES[k].icon+' '+PR_TYPES[k].label,done+' / '+arr.length+' toko','#0ea5e9');}).join('')+'</div>';
  if(!stores.length){el.innerHTML=h+'<div class="card empty">Belum ada toko aktif.</div>';return;}
  h+='<div class="card tbl" style="padding:0"><table class="pr-mtx"><thead><tr><th>Toko</th>'+PR_ORDER.map(function(k){return '<th>'+PR_TYPES[k].icon+' '+PR_TYPES[k].label+'</th>';}).join('')+'</tr></thead><tbody>';
  stores.forEach(function(t){h+='<tr><td><b>'+esc(t)+'</b></td>'+PR_ORDER.map(function(k){var x=by[t][k];if(!x)return '<td>—</td>';
      return '<td class="clk" title="Buka laporan" onclick="prOpen(\''+k+'\',\''+esc(t).replace(/&#39;/g,"\\'")+'\',\''+String(x.periodStart).slice(0,10)+'\')">'+prSumPill(x.status)
        +(x.achievement!=null&&x.achievement!==''?'<div class="mu">Ach. '+prPct(x.achievement)+'</div>':'')+(x.submittedAt?'<div class="mu">'+prWita(x.submittedAt)+'</div>':'')+'</td>';}).join('')+'</tr>';});
  el.innerHTML=h+'</tbody></table></div><p class="mu">Klik sel untuk membuka / mengisi / memvalidasi laporan. Hijau = selesai, kuning = menunggu validasi, merah = perlu revisi / terlewat.</p>';}

// =================== 3. REASON PENCAPAIAN (rekap sales semua toko) ===================
function prLoadReason(){var R=S.pr.reason;if(!R.start)R.start=prPeriod(R.freq,prToday()).start;var per=prPeriod(R.freq,R.start),T=R.freq==='W'?'WEEKLY_SALES':'MONTHLY_SALES';
  if(!$('prRsBody'))prShell(prReasonBar()+'<div id="prRsBody"><div class="card"><div class="skel"></div><div class="skel"></div></div></div>');
  return call('periodList',{type:T,toko:'SEMUA',from:per.start,to:per.start,limit:200},true).then(function(d){R.rows=(d&&d.rows)||[];prShell(prReasonBar()+'<div id="prRsBody"></div>');prRenderReason();},
    function(e){prShell(prReasonBar()+'<div id="prRsBody">'+(prSqlMissing(e)?prSqlHint(e):'<div class="card empty">'+esc((e&&e.message)||e)+'</div>')+'</div>');});}
function prReasonBar(){var R=S.pr.reason;
  return '<div class="card pr-bar"><div class="row"><div style="flex:0 1 200px"><label>Laporan</label><select onchange="S.pr.reason.freq=this.value;S.pr.reason.start=\'\';prLoadReason()"><option value="W"'+(R.freq==='W'?' selected':'')+'>📈 Weekly Sales</option><option value="M"'+(R.freq==='M'?' selected':'')+'>📊 Monthly Sales</option></select></div>'
   +'<div style="flex:1 1 240px"><label>Periode</label><select onchange="S.pr.reason.start=this.value;prLoadReason()">'+prPeriodOpts(R.freq,R.start)+'</select></div>'
   +'<div style="flex:0"><button class="btn" onclick="exportActive()">⬇ Export</button></div></div></div>';}
function prReasonRows(){var R=S.pr.reason,per=prPeriod(R.freq,R.start),by={};R.rows.forEach(function(r){by[r.toko]=r;});
  var stores=isMgr()?(S.meta.toko||[]).filter(function(t){return tkBuka(t,per.end);}):[S.me.toko];R.rows.forEach(function(r){if(stores.indexOf(r.toko)<0)stores.push(r.toko);});
  return stores.map(function(t){var r=by[t]||null,p=(r&&r.payload)||{};return {toko:t,r:r,p:p,per:per};});}
function prRenderReason(){var el=$('prRsBody');if(!el)return;var list=prReasonRows(),sub=list.filter(function(x){return x.r;}),
    achs=sub.map(function(x){return Number(String(x.p.achievement||'').replace(',','.'));}).filter(function(n){return isFinite(n)&&String(n)!=='';}),
    avg=achs.length?Math.round(achs.reduce(function(a,b){return a+b;},0)/achs.length*10)/10:null,
    tg=sub.reduce(function(a,x){return a+prNum(x.p.target);},0),ac=sub.reduce(function(a,x){return a+prNum(x.p.actual);},0),
    hit=sub.filter(function(x){return prAchStatus(x.p.achievement)==='Tercapai';}).length,cats={};
  sub.forEach(function(x){if(x.p.reason_category)cats[x.p.reason_category]=(cats[x.p.reason_category]||0)+1;});
  var h='<div class="v6-overview" style="margin-bottom:12px">'+v6Stat('Toko submit',sub.length+' / '+list.length,'#0ea5e9')+v6Stat('Rata-rata achievement',avg==null?'—':avg+'%','#16a34a')
    +v6Stat('Toko tercapai (≥100%)',hit,'#059669')+v6Stat('Total aktual vs target',tg?Math.round(ac/tg*1000)/10+'%':'—','#7c3aed')+'</div>';
  var ck=Object.keys(cats).sort(function(a,b){return cats[b]-cats[a];});
  if(ck.length)h+='<div class="card pr-cats"><b>Faktor utama pencapaian</b> '+ck.map(function(k){return '<span class="pr-chip">'+esc(k)+' <b>'+cats[k]+'</b></span>';}).join(' ')+'</div>';
  h+='<div class="card tbl" style="padding:0"><table class="pr-rs"><thead><tr><th>Toko</th><th>Target</th><th>Aktual</th><th>Ach.</th><th>Reason pencapaian</th><th>Issue & follow-up</th><th>Action plan</th><th>Status</th></tr></thead><tbody>';
  list.sort(function(a,b){return (b.r?1:0)-(a.r?1:0)||Number(String(b.p.achievement||-1))-Number(String(a.p.achievement||-1));}).forEach(function(x){
    var p=x.p,T=S.pr.reason.freq==='W'?'WEEKLY_SALES':'MONTHLY_SALES',o='prOpen(\''+T+'\',\''+esc(x.toko).replace(/&#39;/g,"\\'")+'\',\''+x.per.start+'\')';
    if(!x.r){h+='<tr><td><b>'+esc(x.toko)+'</b></td><td colspan="6" class="mu">Belum submit '+esc(x.per.label)+'</td><td><button class="btn s o" onclick="'+o+'">'+(isMgr()||x.toko===S.me.toko?'Isi':'Buka')+'</button></td></tr>';return;}
    h+='<tr><td><b>'+esc(x.toko)+'</b><div class="mu">'+esc(x.r.submitted_by)+'</div></td><td>'+prRp(p.target)+'</td><td>'+prRp(p.actual)+'</td>'
      +'<td>'+pill(prPct(p.achievement),prAchTone(p.achievement))+'<div class="mu">'+esc(prAchStatus(p.achievement))+'</div></td>'
      +'<td class="pr-txt">'+(p.reason_category?'<span class="pr-chip">'+esc(p.reason_category)+'</span> ':'')+esc(p.reason||'')+'</td>'
      +'<td class="pr-txt"><b>Issue:</b> '+esc(p.issues||'-')+'<br><b>Follow-up:</b> '+esc(p.followup||'-')+'</td><td class="pr-txt">'+esc(p.action_plan||'—')+'</td>'
      +'<td>'+prValPill(x.r.validation_status)+'<div style="margin-top:4px"><button class="btn s o" onclick="'+o+'">Buka</button></div></td></tr>';});
  el.innerHTML=h+'</tbody></table></div>';}

// =================== 4. RIWAYAT & VALIDASI ===================
function prHistBar(){var H=S.pr.hist;
  return '<div class="card pr-bar"><div class="row">'
   +'<div><label>Jenis</label><select onchange="S.pr.hist.type=this.value;prLoadHist(true)">'+v10Opt(PR_ORDER.map(function(k){return [k,PR_TYPES[k].label];}),H.type,['SEMUA','Semua laporan'])+'</select></div>'
   +(isMgr()?'<div><label>Toko</label><select onchange="S.pr.hist.toko=this.value;prLoadHist(true)">'+v10Opt(S.meta.toko,H.toko,['SEMUA','Semua toko'])+'</select></div>':'')
   +'<div><label>Validasi</label><select onchange="S.pr.hist.status=this.value;prLoadHist(true)">'+v10Opt([['Pending','Menunggu validasi'],['Approved','Approved'],['Rejected','Perlu revisi']],H.status,['','Semua'])+'</select></div>'
   +'<div><label>Periode dari</label><input type="date" value="'+esc(H.from)+'" onchange="S.pr.hist.from=this.value;prLoadHist(true)"></div>'
   +'<div><label>Sampai</label><input type="date" value="'+esc(H.to)+'" onchange="S.pr.hist.to=this.value;prLoadHist(true)"></div>'
   +'<div style="flex:1 1 160px"><label>Cari</label><input value="'+esc(H.q)+'" placeholder="toko, reason, catatan…" onkeydown="if(event.key===\'Enter\'){S.pr.hist.q=this.value;prLoadHist(true);}" onchange="S.pr.hist.q=this.value;prLoadHist(true)"></div>'
   +'<div style="flex:0"><button class="btn" onclick="exportActive()">⬇ Export</button></div></div></div>';}
function prHistQuery(off){var H=S.pr.hist;return {type:H.type,toko:isMgr()?H.toko:S.me.toko,status:H.status,from:H.from,to:H.to,q:H.q,limit:100,offset:off||0};}
function prLoadHist(reset){var H=S.pr.hist;if(reset){H.offset=0;H.rows=[];}
  if(!$('prHsBody'))prShell(prHistBar()+'<div id="prHsBody"><div class="card"><div class="skel"></div><div class="skel"></div></div></div>');
  return call('periodList',prHistQuery(H.offset),true).then(function(d){var rows=(d&&d.rows)||[];H.rows=reset?rows:H.rows.concat(rows);H.total=d.total||0;H.hasMore=!!d.hasMore;H.offset=H.rows.length;
      prShell(prHistBar()+'<div id="prHsBody"></div>');prRenderHist();},
    function(e){prShell(prHistBar()+'<div id="prHsBody">'+(prSqlMissing(e)?prSqlHint(e):'<div class="card empty">'+esc((e&&e.message)||e)+'</div>')+'</div>');});}
function prSummaryText(r){var p=r.payload||{},T=r.report_type;
  if(PR_TYPES[T]&&PR_TYPES[T].sales)return 'Ach. <b>'+prPct(p.achievement)+'</b> · '+esc(String(p.reason||'').slice(0,140));
  if(T==='WEEKLY_GENSET'){if(p.has_genset!=='Ada Genset')return esc(p.has_genset||'—');var bad=PR_GENSET.filter(function(g){return p[g[0]+'_status']==='Perlu Perbaikan';});
    return 'Ada genset · '+(bad.length?'<span class="late">'+bad.length+' poin perlu perbaikan</span>':'semua poin OK');}
  if(T==='MONTHLY_APAR'){var no=PR_APAR.filter(function(a){return p[a[0]]==='0';}).length;return 'Exp. '+fmtTgl(p.expired_date)+' · '+(no?'<span class="late">'+no+' poin tidak sesuai</span>':'semua poin sesuai');}
  return '';}
function prRenderHist(){var el=$('prHsBody'),H=S.pr.hist;if(!el)return;var rows=H.rows;
  var pend=rows.filter(function(r){return r.validation_status==='Pending';}).length,rej=rows.filter(function(r){return r.validation_status==='Rejected';}).length;
  var h='<div class="v6-overview" style="margin-bottom:12px">'+v6Stat('Laporan ditemukan',H.total,'#6366f1')+v6Stat('Menunggu validasi',pend,'#f59e0b')+v6Stat('Perlu revisi',rej,'#dc2626')+v6Stat('Approved',rows.filter(function(r){return r.validation_status==='Approved';}).length,'#16a34a')+'</div>';
  if(!rows.length){el.innerHTML=h+'<div class="card empty">Belum ada laporan untuk filter ini.</div>';return;}
  h+='<div class="card tbl" style="padding:0"><table><thead><tr><th>Periode</th><th>Laporan</th><th>Toko</th><th>Ringkasan</th><th>Dikirim</th><th>Validasi</th><th>Aksi</th></tr></thead><tbody>';
  rows.forEach(function(r,i){var t=PR_TYPES[r.report_type]||{label:r.report_type,icon:''},per=prPeriod(t.freq||'W',String(r.period_start).slice(0,10));
    h+='<tr><td><b>'+esc(per.label)+'</b></td><td>'+t.icon+' '+esc(t.label)+'</td><td>'+esc(r.toko)+'</td><td class="pr-txt">'+prSummaryText(r)+'</td>'
     +'<td>'+esc(r.submitted_by)+'<div class="mu">'+prWita(r.submitted_at)+'</div>'+(prLate(r)?pill('Terlambat','r'):'')+'</td>'
     +'<td>'+prValPill(r.validation_status)+(r.validation_note?'<div class="mu">“'+esc(r.validation_note)+'”</div>':'')+(r.validated_by?'<div class="mu">'+esc(r.validated_by)+'</div>':'')+'</td>'
     +'<td style="white-space:nowrap"><button class="btn s o" onclick="prDetail('+i+')">👁 Detail</button>'+(isMgr()&&r.validation_status==='Pending'?' <button class="btn s g" onclick="prValidate(\''+esc(r.id)+'\',\'Approved\')">✔</button> <button class="btn s r" onclick="prValidate(\''+esc(r.id)+'\',\'Rejected\')">✕</button>':'')+'</td></tr>';});
  h+='</tbody></table></div>'+(H.hasMore?'<button class="btn w" style="margin-top:10px" onclick="prLoadHist(false)">Muat lebih banyak ('+rows.length+' dari '+H.total+')</button>':'');
  el.innerHTML=h;}
function prDetailRows(r){var p=r.payload||{},T=r.report_type,out=[],e=r.evidence||{},add=function(l,v){out.push([l,v]);};
  if(PR_TYPES[T]&&PR_TYPES[T].sales){add('Target',prRp(p.target));add('Aktual',prRp(p.actual));add('Achievement',pill(prPct(p.achievement),prAchTone(p.achievement))+' '+esc(prAchStatus(p.achievement)));
    if(p.transactions)add('Transaksi',esc(prFmtNum(p.transactions)));if(p.traffic)add('Traffic',esc(prFmtNum(p.traffic)));if(p.reason_category)add('Faktor utama',esc(p.reason_category));
    add('Reason pencapaian',esc(p.reason||''));add('Issue operasional',esc(p.issues||''));add('Follow-up',esc(p.followup||''));if(p.action_plan)add('Action plan',esc(p.action_plan));if(prIds(e.sales_report).length)add('Bukti',thumbs([prIds(e.sales_report).join(',')],64));}
  else if(T==='WEEKLY_GENSET'){add('Genset',esc(p.has_genset||'—'));if(p.hour_meter)add('Hour meter',esc(p.hour_meter));
    if(p.has_genset==='Ada Genset')PR_GENSET.forEach(function(g){add(g[1],(p[g[0]+'_status']==='OK'?pill('OK','g'):p[g[0]+'_status']?pill(esc(p[g[0]+'_status']),'r'):'—')+(p[g[0]+'_note']?' <span class="mu">'+esc(p[g[0]+'_note'])+'</span>':'')+'<div>'+thumbs([prIds(e[g[0]]).join(',')],56)+'</div>');});
    if(p.notes)add('Catatan',esc(p.notes));}
  else if(T==='MONTHLY_APAR'){if(p.apar_count)add('Jumlah unit',esc(p.apar_count));if(p.location)add('Lokasi',esc(p.location));add('Kedaluwarsa',fmtTgl(p.expired_date));if(p.last_refill)add('Isi ulang terakhir',fmtTgl(p.last_refill));
    PR_APAR.forEach(function(a){add(a[1],p[a[0]]==='1'?pill('Sesuai','g'):p[a[0]]==='0'?pill('Tidak sesuai','r'):'—');});if(p.notes)add('Catatan',esc(p.notes));add('Foto APAR',thumbs([prIds(e.attachment).join(',')],64));}
  return out;}
function prDetail(i){var r=S.pr.hist.rows[i];if(!r)return;var t=PR_TYPES[r.report_type]||{label:r.report_type,icon:'',freq:'W'},per=prPeriod(t.freq,String(r.period_start).slice(0,10));
  var m=document.createElement('div');m.className='v10-mdl';m.id='prDetMdl';m.onclick=function(ev){if(ev.target===m)m.remove();};
  m.innerHTML='<div class="v10-mdl-box pr-det" role="dialog" aria-modal="true"><h3>'+t.icon+' '+esc(t.label)+' · '+esc(per.label)+'</h3><div class="mu" style="margin-bottom:10px">'+esc(r.toko)+' · dikirim '+esc(r.submitted_by)+' · '+prWita(r.submitted_at)+'</div>'
   +'<div style="margin-bottom:10px">'+prValPill(r.validation_status)+(r.validation_note?' <span class="mu">“'+esc(r.validation_note)+'” — '+esc(r.validated_by)+'</span>':'')+'</div>'
   +'<table class="pr-dt">'+prDetailRows(r).map(function(x){return '<tr><th>'+esc(x[0])+'</th><td>'+x[1]+'</td></tr>';}).join('')+'</table>'
   +'<div class="row" style="margin-top:14px;justify-content:flex-end;gap:6px"><div style="flex:1 1 auto">'+prValBtns(r)+'</div>'
   +'<div style="flex:0"><button class="btn s o" onclick="$(\'prDetMdl\').remove();prOpen(\''+r.report_type+'\',\''+esc(r.toko).replace(/&#39;/g,"\\'")+'\',\''+String(r.period_start).slice(0,10)+'\')">✏️ Buka form</button></div>'
   +'<div style="flex:0"><button class="btn s" onclick="$(\'prDetMdl\').remove()">Tutup</button></div></div></div>';
  document.body.appendChild(m);}

// =================== export ===================
function prFlat(r){var p=r.payload||{},e=r.evidence||{},t=PR_TYPES[r.report_type]||{label:r.report_type,freq:'W'},per=prPeriod(t.freq,String(r.period_start).slice(0,10)),o={
  'Periode':per.label,'Kode periode':r.period_key,'Jenis laporan':t.label,'Toko':r.toko,'Tanggal laporan':String(r.report_date||'').slice(0,10),'Dikirim oleh':r.submitted_by,'Waktu kirim (WITA)':prWita(r.submitted_at),
  'Terlambat':prLate(r)?'Ya':'','Status validasi':r.validation_status,'Catatan validasi':r.validation_note,'Divalidasi oleh':r.validated_by,'Waktu validasi (WITA)':prWita(r.validated_at)};
  if(t.sales){o['Target (Rp)']=p.target||'';o['Aktual (Rp)']=p.actual||'';o['Achievement (%)']=p.achievement||'';o['Status pencapaian']=prAchStatus(p.achievement);o['Transaksi']=p.transactions||'';o['Traffic']=p.traffic||'';
    o['Faktor utama']=p.reason_category||'';o['Reason pencapaian']=p.reason||'';o['Issue operasional']=p.issues||'';o['Follow-up']=p.followup||'';o['Action plan']=p.action_plan||'';}
  if(r.report_type==='WEEKLY_GENSET'){o['Punya genset']=p.has_genset||'';o['Hour meter']=p.hour_meter||'';PR_GENSET.forEach(function(g){o['Genset: '+g[1]]=(p[g[0]+'_status']||'')+(p[g[0]+'_note']?' — '+p[g[0]+'_note']:'');});}
  if(r.report_type==='MONTHLY_APAR'){o['Jumlah APAR']=p.apar_count||'';o['Lokasi APAR']=p.location||'';o['APAR kedaluwarsa']=p.expired_date||'';o['Isi ulang terakhir']=p.last_refill||'';PR_APAR.forEach(function(a){o['APAR: '+a[1]]=p[a[0]]==='1'?'Sesuai':p[a[0]]==='0'?'Tidak sesuai':'';});}
  if(p.notes)o['Catatan']=p.notes;
  o['Foto bukti']=Object.keys(e).map(function(k){return prIds(e[k]).map(function(id){return fotoUrl(id,1200);}).join(' ');}).filter(String).join(' ');
  return o;}
function prDownload(objs,name){if(!objs.length)return toast('Tidak ada data untuk diekspor',true);var cols=[];objs.forEach(function(o){Object.keys(o).forEach(function(k){if(cols.indexOf(k)<0)cols.push(k);});});
  downloadCsvV6(objs.map(function(o){var x={};cols.forEach(function(c){x[c]=o[c]==null?'':o[c];});return x;}),name,cols);}
function prExport(){var tab=S.pr.tab,td=prToday();
  if(tab==='kepatuhan')return prDownload(S.pr.sum.items.map(function(x){return {'Toko':x.toko,'Laporan':(PR_TYPES[x.type]||{}).label,'Periode':x.periodKey,'Status':x.status,'Achievement (%)':x.achievement||'','Dikirim oleh':x.submittedBy||'','Waktu kirim (WITA)':prWita(x.submittedAt)};}),'KEPATUHAN_LAPORAN_PERIODIK_'+(S.pr.sum.date||td));
  if(tab==='reason')return prDownload(prReasonRows().map(function(x){return x.r?prFlat(x.r):{'Periode':x.per.label,'Toko':x.toko,'Status validasi':'Belum submit'};}),'REASON_PENCAPAIAN_'+prPeriod(S.pr.reason.freq,S.pr.reason.start).key);
  // riwayat (dan isi): ambil SEMUA halaman sesuai filter
  var all=[],step=function(off){return call('periodList',Object.assign(prHistQuery(off),{limit:200}),true).then(function(d){all=all.concat(d.rows||[]);if(d.hasMore&&all.length<20000)return step(all.length);});};
  return step(0).then(function(){prDownload(all.map(prFlat),'LAPORAN_PERIODIK_'+td);}).catch(function(){});}

// =================== Dashboard (SPV/Master) & badge toko ===================
function prDashCard(){if(!S.me||!isMgr()||S.tab!=='dash')return;var host=$('pDash');if(!host)return;var old=$('prDash');if(old)old.remove();
  host.insertAdjacentHTML('beforeend','<div id="prDash" class="card pr-dash"><div class="skel"></div></div>');
  var use=function(items){var el=$('prDash');if(!el)return;var cnt=function(k,st){return items.filter(function(x){return x.type===k&&(!st||st.indexOf(x.status)>=0);}).length;};
    el.innerHTML='<div class="pr-dash-h"><b>📝 Laporan Periodik — periode berjalan</b><button class="btn s o" onclick="S.pr.tab=\'kepatuhan\';S.pr.sum.date=\'\';go(\'period\')">Lihat matriks →</button></div><div class="pr-dash-g">'
      +PR_ORDER.map(function(k){var n=cnt(k),ok=cnt(k,['Selesai']),w=cnt(k,['Menunggu Validasi']),bad=cnt(k,['Perlu Revisi','Terlewat']),miss=cnt(k,['Belum Submit']);
        return '<div class="pr-dash-i clk" onclick="S.pr.tab=\'kepatuhan\';go(\'period\')"><span>'+PR_TYPES[k].icon+' '+PR_TYPES[k].label+'</span><strong>'+(ok+w)+' / '+n+'</strong><div class="bar"><i style="width:'+(n?Math.round((ok+w)*100/n):0)+'%"></i></div>'
          +'<small>'+ok+' approved · '+w+' menunggu · '+(miss+bad)+' belum / revisi</small></div>';}).join('')+'</div>';};
  if(S.pr.dash&&Date.now()-S.pr.dash.t<60000)return use(S.pr.dash.items);
  prQuiet('periodSummary',{}).then(function(x){S.pr.dash={t:Date.now(),items:(x&&x.items)||[]};use(S.pr.dash.items);},function(e){var el=$('prDash');if(!el)return;
    if(prSqlMissing(e)&&isMaster())el.innerHTML='<b>📝 Laporan Periodik</b><div class="mu">Belum aktif: jalankan <b>'+PR_SQL+'</b> di Supabase SQL Editor.</div>';else el.remove();});}
function prBadge(){if(!S.me||!S.meta)return;prQuiet('periodSummary',{}).then(function(x){var items=(x&&x.items)||[],n=items.filter(function(i){return (isMgr()?i.status==='Menunggu Validasi':(i.status==='Belum Submit'||i.status==='Perlu Revisi'));}).length;
    document.querySelectorAll('[data-t=period]').forEach(function(b){var s=b.querySelector('.pr-badge');if(!s){s=document.createElement('span');s.className='pr-badge';b.appendChild(s);}s.textContent=n;s.style.display=n?'':'none';
      s.title=isMgr()?n+' laporan menunggu validasi':n+' laporan periode ini belum dikirim / perlu revisi';});},function(){});}
