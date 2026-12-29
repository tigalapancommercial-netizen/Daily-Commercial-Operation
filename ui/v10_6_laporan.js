// =======================================================================
// v10.6: tiap laporan periodik punya menu sendiri (Weekly Sales, Monthly Sales, Weekly Genset, Monthly APAR).
//  Submenu tiap laporan: Isi Laporan · Status Toko (toko x periode) · Reason Pencapaian (khusus sales) · Riwayat & Validasi.
//  Menu "Semua Laporan" merangkum keempatnya. S.pr.menu = jenis laporan yang dibuka, '' = Semua Laporan.
// =======================================================================
S.pr.menu='';S.pr.st={n:0,rows:[]};
(function(){var ix=-1;NAV.forEach(function(n,i){if(n[0]==='period')ix=i;});
  var ic={WEEKLY_SALES:'<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',MONTHLY_SALES:'<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>',WEEKLY_GENSET:'<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',MONTHLY_APAR:'<path d="M9 8h6v12a2 2 0 01-2 2h-2a2 2 0 01-2-2zM10 8V5h4v3M14 5l5-2M10 13h4"/>'},
    cl={WEEKLY_SALES:'#2563eb,#0ea5e9',MONTHLY_SALES:'#4f46e5,#8b5cf6',WEEKLY_GENSET:'#d97706,#f59e0b',MONTHLY_APAR:'#dc2626,#f97316'};
  NAV[ix][1]='Semua Laporan';TITLE.period='Semua Laporan Periodik';
  NAV.splice.apply(NAV,[ix+1,0].concat(PR_ORDER.map(function(k){var id='pr_'+k;TITLE[id]=PR_TYPES[k].label;SHORT[id]=PR_TYPES[k].short;STORE_TABS.push(id);return [id,PR_TYPES[k].label,ic[k],'',cl[k]];})));})();
function prNavOn(){var id=S.pr.menu?'pr_'+S.pr.menu:'period';document.querySelectorAll('[data-t]').forEach(function(b){b.classList.toggle('on',b.dataset.t===id);});$('pageTitle').textContent=TITLE[id];}
var prGo6Base=go;go=function(t){var id=String(t||''),k=id.indexOf('pr_')===0?id.slice(3):'';
  if(!PR_TYPES[k]){if(t==='period'){if(S.pr.menu){S.pr.reason.freq='W';S.pr.reason.start='';}S.pr.menu='';if(S.pr.tab==='isi'||S.pr.tab==='status')S.pr.tab='kepatuhan';}var r=prGo6Base.apply(this,arguments);if(t==='period'){prNavOn();v6NavOn();}return r;}
  if(S.pr.menu!==k||S.tab!=='period'){if(S.pr.menu!==k&&!S.pr._open)S.pr.tab='isi';prPakai(k);}S.pr._open=0;
  var o=prGo6Base.call(this,'period_');return o;};
// 'period_' = buka halaman laporan tanpa mengubah menu jenis yang dipilih
var prGo6Page=prGo6Base;prGo6Base=function(t){if(t!=='period_')return prGo6Page.apply(this,arguments);var r=prGo6Page.call(this,'period');prNavOn();v6NavOn();return r;};
// Pilih jenis; periode baru = periode yang memuat akhir periode lama (maks. hari ini)
function prPakai(k){if(S.pr.type!==k){var td=prToday(),ref=td;if(S.pr.start){var old=prPeriod(prFreq(S.pr.type),S.pr.start);ref=old.end<td?old.end:td;}S.pr.start=prPeriod(prFreq(k),ref).start;}
  S.pr.menu=k;S.pr.type=k;S.pr.hist.type=k;if(PR_TYPES[k].sales&&S.pr.reason.freq!==prFreq(k)){S.pr.reason.freq=prFreq(k);S.pr.reason.start='';}}
prSetType=function(v){if(PR_TYPES[v]){S.pr._open=1;prPakai(v);go('pr_'+v);}};
prOpen=function(type,toko,start){if(toko&&isMgr())S.pr.toko=toko;prPakai(type);S.pr.tab='isi';S.pr.start=prPeriod(prFreq(type),start||prToday()).start;S.pr._open=1;go('pr_'+type);};
prLoad=function(manual){if(!S.meta)return Promise.resolve();var P=S.pr;if(!P.toko)P.toko=isMgr()?((S.meta.toko||[])[0]||''):S.me.toko;if(!P.start)P.start=prPeriod(prFreq(P.type),prToday()).start;
  if(!P.menu){if(P.tab==='isi'||P.tab==='status')P.tab='kepatuhan';P.hist.type=P.hist.semua||'SEMUA';}else{P.hist.type=P.menu;if(P.tab==='kepatuhan')P.tab='status';if(P.tab==='reason'&&!PR_TYPES[P.menu].sales)P.tab='isi';}
  var p=P.tab==='kepatuhan'?prLoadSum():P.tab==='status'?prLoadStatus():P.tab==='reason'?prLoadReason():P.tab==='riwayat'?prLoadHist(true):prLoadForm();
  return Promise.resolve(p).then(function(){if(manual)toast('Data diperbarui','ok');});};
prTabs=function(){var t=S.pr.tab,m=S.pr.menu,b=function(k,l){return '<button class="'+(t===k?'on':'')+'" onclick="prTab(\''+k+'\')">'+l+'</button>';};
  return '<div class="tabs pr-tabs">'+(m?b('isi','📝 Isi Laporan')+b('status','✅ Status Toko'):b('kepatuhan','✅ Kepatuhan Toko'))+(!m||PR_TYPES[m].sales?b('reason','🎯 Reason Pencapaian'):'')+b('riwayat','🗂 Riwayat & Validasi')+'</div>';};
// Bilah isi laporan: jenis sudah dipilih dari menu
prBar=function(){var T=S.pr.type;return '<div class="card pr-bar"><div class="row"><div><label>Periode</label><select id="prPeriod" onchange="prSetPeriod(this.value)">'+prPeriodOpts(prFreq(T),S.pr.start)+'</select></div>'
  +(isMgr()?'<div><label>Toko</label><select id="prToko" onchange="prSetToko(this.value)">'+v10Opt(S.meta.toko,prStore())+'</select></div>':'<div><label>Toko</label><input value="'+esc(S.me.toko)+'" disabled></div>')+'</div></div>';};
var prReasonBar6=prReasonBar;prReasonBar=function(){var h=prReasonBar6();return S.pr.menu?h.replace(/<div style="flex:0 1 200px"><label>Laporan<\/label>.*?<\/select><\/div>/,''):h;};
var prHistBar6=prHistBar;prHistBar=function(){var h=prHistBar6();return S.pr.menu?h.replace(/<div><label>Jenis<\/label>.*?<\/select><\/div>/,''):h.replace('S.pr.hist.type=this.value;','S.pr.hist.type=S.pr.hist.semua=this.value;');};
// Semua Laporan: kartu ringkas menjadi pintasan ke tiap laporan
var prRenderSum6=prRenderSum;prRenderSum=function(){prRenderSum6();var g=$('prSumBody')&&$('prSumBody').querySelector('.v6-overview');if(!g)return;
  [].slice.call(g.children).forEach(function(c,i){var k=PR_ORDER[i];if(!k)return;c.classList.add('clk');c.tabIndex=0;c.setAttribute('role','button');c.title='Buka '+PR_TYPES[k].label;c.onclick=function(){go('pr_'+k);};c.onkeydown=function(e){if(e.key==='Enter')go('pr_'+k);};c.insertAdjacentHTML('beforeend','<small>Buka laporan ›</small>');});};

// ---------- Status Toko: satu jenis laporan, semua toko x 6 periode terakhir ----------
var PR_STN=6;
function prStPer(){var f=prFreq(S.pr.menu),out=[],p=prPeriod(f,prToday());for(var i=0;i<(S.pr.st.n+1)*PR_STN;i++){if(i>=S.pr.st.n*PR_STN)out.push(p);p=prPeriod(f,prAdd(p.start,-1));}return out.reverse();}
function prLoadStatus(){var k=S.pr.menu,ps=prStPer(),bar='<div class="card pr-bar"><div class="row"><div class="pr-st-inf"><b>'+esc(ps[0].label)+'</b> s/d <b>'+esc(ps[ps.length-1].label)+'</b></div><div class="v6-btns"><button class="btn" onclick="S.pr.st.n++;prLoadStatus()">◀ Sebelumnya</button><button class="btn"'+(S.pr.st.n?'':' disabled')+' onclick="S.pr.st.n--;prLoadStatus()">Berikutnya ▶</button><button class="btn" onclick="exportActive()">⬇ Export</button></div></div></div>';
  if(!$('prStBody'))prShell(bar+'<div id="prStBody"><div class="card"><div class="skel"></div><div class="skel"></div></div></div>');
  return call('periodList',{type:k,toko:isMgr()?'SEMUA':S.me.toko,from:ps[0].start,to:ps[ps.length-1].start,limit:200},true).then(function(d){if(S.pr.menu!==k||S.pr.tab!=='status')return;S.pr.st.rows=(d&&d.rows)||[];prShell(bar+'<div id="prStBody">'+prStHtml(ps)+'</div>');},
    function(e){prShell(bar+'<div id="prStBody">'+(prSqlMissing(e)?prSqlHint(e):'<div class="card empty">'+esc((e&&e.message)||e)+'</div>')+'</div>');});}
function prStCells(ps){var by={},td=prToday(),T=isMgr()?(S.meta.toko||[]).slice():[S.me.toko];S.pr.st.rows.forEach(function(r){by[r.toko+'|'+String(r.period_start).slice(0,10)]=r;if(T.indexOf(r.toko)<0)T.push(r.toko);});
  return T.map(function(t){return {toko:t,c:ps.map(function(p){var r=by[t+'|'+p.start],v=r&&r.validation_status;return {p:p,r:r,s:r?(v==='Approved'?'Selesai':v==='Rejected'?'Perlu Revisi':'Menunggu Validasi'):!tkBuka(t,p.end)?'Belum Buka':p.end<td?'Terlewat':'Belum Submit'};})};}).filter(function(x){return x.c.some(function(c){return c.s!=='Belum Buka';});});}
function prStHtml(ps){var k=S.pr.menu,L=prStCells(ps),last=ps.length-1,cnt=function(a){return L.filter(function(x){return a.indexOf(x.c[last].s)>=0;}).length;},sales=PR_TYPES[k].sales;
  var h='<div class="v6-overview" style="margin-bottom:12px">'+v6Stat('Sudah kirim · '+(prFreq(k)==='W'?ps[last].label.split(' · ')[0]:ps[last].label),cnt(['Selesai','Menunggu Validasi','Perlu Revisi'])+' / '+L.length,'#0ea5e9')+v6Stat('Menunggu validasi',cnt(['Menunggu Validasi']),'#f59e0b')+v6Stat('Perlu revisi',cnt(['Perlu Revisi']),'#dc2626')+v6Stat('Belum kirim',cnt(['Belum Submit','Terlewat']),'#64748b')+'</div>';
  h+='<div class="card tbl" style="padding:0"><table class="pr-mtx pr-st"><thead><tr><th>Toko</th>'+ps.map(function(p,i){var w=prFreq(k)==='W';return '<th'+(i===last&&!S.pr.st.n?' class="kini"':'')+'>'+(w?esc(p.label.split(' · ')[0])+'<small>'+fmtTgl(p.start).replace(/ \d{4}$/,'')+' – '+fmtTgl(p.end).replace(/ \d{4}$/,'')+'</small>':esc(p.label))+'</th>';}).join('')+'<th>Kepatuhan</th></tr></thead><tbody>';
  L.forEach(function(x){var n=x.c.filter(function(c){return c.r;}).length,nb=x.c.filter(function(c){return c.s!=='Belum Buka';}).length;
    h+='<tr><td><b>'+esc(x.toko)+'</b></td>'+x.c.map(function(c){return '<td class="clk" title="Buka laporan" onclick="prOpen(\''+k+'\',\''+esc(x.toko).replace(/&#39;/g,"\\'")+'\',\''+c.p.start+'\')">'+prSumPill(c.s)+(sales&&c.r&&(c.r.payload||{}).achievement?'<div class="mu">Ach. '+prPct(c.r.payload.achievement)+'</div>':'')+(c.r&&prLate(c.r)?'<div class="late" style="font-size:11px">terlambat</div>':'')+'</td>';}).join('')
      +'<td><b>'+n+'/'+nb+'</b></td></tr>';});
  return h+'</tbody></table></div><p class="mu">Klik kotak untuk mengisi, membuka, atau memvalidasi laporan toko pada periode itu.</p>';}
var prExport6=prExport;prExport=function(){var k=S.pr.menu;if(S.pr.tab!=='status')return prExport6();
  return prDownload([].concat.apply([],prStCells(prStPer()).map(function(x){return x.c.map(function(c){return {'Laporan':PR_TYPES[k].label,'Periode':c.p.label,'Toko':x.toko,'Status':c.s,'Achievement (%)':(c.r&&(c.r.payload||{}).achievement)||'','Dikirim oleh':c.r?c.r.submitted_by:'','Waktu kirim (WITA)':c.r?prWita(c.r.submitted_at):''};});})),'STATUS_'+k+'_'+prToday());};
// Dashboard: kartu langsung ke status laporan terkait
var prDashCard6=prDashCard;prDashCard=function(){var r=prDashCard6.apply(this,arguments),el=$('prDash');if(el&&!el._v6){el._v6=1;el.addEventListener('click',function(e){var c=e.target.closest('.pr-dash-i');if(!c)return;e.stopPropagation();var k=PR_ORDER[[].indexOf.call(c.parentNode.children,c)];prPakai(k);S.pr.tab='status';S.pr.st.n=0;S.pr._open=1;go('pr_'+k);},true);}return r;};
// Angka merah di tiap menu laporan
prBadge=function(){if(!S.me||!S.meta)return;prQuiet('periodSummary',{}).then(function(x){var it=((x&&x.items)||[]).filter(function(i){return isMgr()?i.status==='Menunggu Validasi':(i.status==='Belum Submit'||i.status==='Perlu Revisi');});
    ['period'].concat(PR_ORDER).forEach(function(k){var n=k==='period'?it.length:it.filter(function(i){return i.type===k;}).length;document.querySelectorAll('[data-t="'+(k==='period'?k:'pr_'+k)+'"]').forEach(function(b){var s=b.querySelector('.pr-badge');if(!s){s=document.createElement('span');s.className='pr-badge';b.appendChild(s);}
      s.textContent=n;s.style.display=n?'':'none';s.title=isMgr()?n+' laporan menunggu validasi':n+' laporan periode ini belum dikirim / perlu revisi';});});},function(){});};

// ---------- Pindah menu cepat: jawaban server yang terlambat tidak menimpa layar yang sedang dibuka ----------
// Tiap pemuatan layar mendapat nomor; hanya hasil dari pemuatan terakhir yang boleh digambar.
S.v6No=0;var v6Muat=0;
var v6CallAkhir=call;call=function(){var no=v6Muat,r=v6CallAkhir.apply(this,arguments);if(!no||!r||!r.then)return r;
  return new Promise(function(ok,gagal){r.then(function(x){if(no===S.v6No)ok(x);},function(e){if(no===S.v6No)gagal(e);});});};
function v6Jaga(fn){return function(){var lama=v6Muat;v6Muat=++S.v6No;var ic=$('refIc');if(ic)ic.classList.remove('spin');try{return fn.apply(this,arguments);}finally{v6Muat=lama;}};}
refresh=v6Jaga(refresh);loadCeklis=v6Jaga(loadCeklis);loadDso=v6Jaga(loadDso);loadIssues=v6Jaga(loadIssues);prLoad=v6Jaga(prLoad);
// Menu aktif selalu terlihat di sidebar; layar sempit memakai sidebar ikon kecuali pengguna membukanya sendiri
var v6GoAkhir=go;go=function(){var r=v6GoAkhir.apply(this,arguments),b=document.querySelector('#sideNav button.on');if(b&&b.offsetParent)b.scrollIntoView({block:'nearest'});return r;};
var v6BootAkhir=boot;boot=function(){var r=v6BootAkhir.apply(this,arguments);try{if(localStorage.getItem('ac_col')===null&&innerWidth>900&&innerWidth<1250)$('vApp').classList.add('col');}catch(e){}return r;};
