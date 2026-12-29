// =======================================================================
// v10.6: tabel panjang dimuat bertahap, kartu di HP, filter ringkas, menu "Lainnya" di HP,
// validasi DSO beruntun, arsip otomatis & backup Google Drive (Pengaturan > Backup & Arsip).
// =======================================================================
var V6_STEP=60;
S.arsip={};S.fDrive={};S.dsSt='semua';S.dsSel={};

// ---------- Baris arsip: ditandai tanpa ikut ke kolom/export ----------
var v6CallBase=call;
call=function(fn,p){var r=v6CallBase.apply(this,arguments);if(fn!=='list'||!r||!r.then)return r;
  return r.then(function(rows){if(Array.isArray(rows))rows.forEach(function(x){if(x&&x.arsip)Object.defineProperty(x,'arsip',{value:true,enumerable:false});});return rows;});};
function v6Bln(b){return b?V10_BLN[+b.slice(5,7)-1]+' '+b.slice(0,4):'';}
var V6_ARSIP='<span class="pill n" title="Data bulan lama, hanya bisa dibaca">🗄 arsip</span>';

// ---------- Tabel bertahap ----------
// S.v6L = {wrap, n (baris tampil), total, row(i)}
function v6Table(wrap,head,total,row,empty,foot){S.v6L={wrap:wrap,n:0,total:total,row:row};
  $(wrap).innerHTML='<table class="v6-t">'+head+'<tbody></tbody></table>'+(total?'':empty)+'<div class="v6-more"></div>'+(foot||'');v6More(V6_STEP);}
function v6More(k){var L=S.v6L,el=L&&$(L.wrap);if(!el)return;var to=Math.min(L.total,L.n+(k||V6_STEP)),h='';for(var i=L.n;i<to;i++)h+=L.row(i);
  el.querySelector('tbody').insertAdjacentHTML('beforeend',h);L.n=to;var m=el.querySelector('.v6-more');
  m.innerHTML=L.total>L.n?'<span class="mu">Menampilkan '+L.n+' dari '+L.total+' data</span> <button class="btn s" onclick="v6More()">Tampilkan lagi</button>':L.total>V6_STEP?'<span class="mu">Semua '+L.total+' data sudah tampil</span>':'';
  if(window.IntersectionObserver&&L.total>L.n&&!L.io){L.io=new IntersectionObserver(function(e){if(S.v6L!==L){L.io.disconnect();return;}if(e[0].isIntersecting)v6More();},{rootMargin:'500px'});L.io.observe(m);}
  else if(L.io&&L.total<=L.n)L.io.disconnect();}
function v6Td(l,html,cls){return '<td data-l="'+l+'"'+(cls?' class="'+cls+'"':'')+'>'+html+'</td>';}

renderList=function(t){var cols=COLS[t].filter(function(c){return !(c==='toko'&&!isMgr());}),rows=S.rows,isCk=t==='CEKLIS';
  var cnt=function(f){return rows.filter(f).length;},open=function(r){return r.status!=='Selesai'&&r.status!=='Dibatalkan';},box=function(c,l,v){return '<div style="--ac:'+c+'"><span>'+l+'</span><b>'+v+'</b></div>';};
  $('listTitle').textContent=isCk?(S.ckWeek?'Riwayat checklist '+v10WeekLabel(S.ckWeek):'Riwayat checklist 30 hari'):TITLE[t];$('listCount').textContent='('+rows.length+' data)';$('btnAdd').classList.toggle('hid',isCk);$('bulkStWrap').classList.toggle('hid',isCk);
  $('listMini').innerHTML='<div class="mini">'+(isCk?box('#059669','Item',rows.length)+box('#16a34a','Selesai',cnt(function(r){return r.status==='Selesai';}))+box('#4f46e5','Divalidasi',cnt(function(r){return r.validasi==='Y';}))+box('#d97706','Belum divalidasi',cnt(function(r){return r.validasi!=='Y';}))
    :box('#d97706','Total',rows.length)+box('#4f46e5','Open',cnt(open))+box('#dc2626','Terlambat',cnt(isLate))+box('#16a34a','Selesai',cnt(function(r){return r.status==='Selesai';}))+box('#7c3aed','Belum validasi',cnt(function(r){return r.validasi!=='Y';}))
      +box('#db2777','Kritis/Tinggi open',cnt(function(r){return /Kritis|Tinggi/.test(r.prioritas)&&open(r);})))+'</div>';
  var head='<thead><tr><th><input type="checkbox" onclick="selAll(this.checked)" title="Pilih semua '+rows.length+' data"></th>'+cols.map(function(c){return '<th>'+LABEL[c]+'</th>';}).join('')+'<th>Aksi</th></tr></thead>';
  var row=function(idx){var r=rows[idx],ar=r.arsip,h='<tr'+(ar?' class="v6-ar"':'')+'><td class="v6-ck">'+(ar?'':'<input type="checkbox" data-id="'+r.id+'" '+(S.sel[r.id]?'checked':'')+' onclick="selOne(this)">')+'</td>';
    cols.forEach(function(c){var v=r[c],cell;if(c==='status')cell=bdg(v);else if(c==='prioritas')cell=v?'<span class="bdg pr-'+esc(v)+'">'+esc(v)+'</span>':'';
      else if(c==='validasi')cell=v==='Y'?'<span class="ok">✔ '+esc(r.validasiOleh)+'</span>':'<span class="mu">belum</span>';
      else if(c==='fotoId')cell=v?thumbs([v]):(r.linkBukti?'<a href="'+esc(r.linkBukti)+'" target="_blank">link</a>':'');
      else if(c==='dueDate')cell=v?'<span class="'+(isLate(r)?'late':'')+'" style="white-space:nowrap">'+fmtTgl(v)+(isLate(r)?' ⚠':'')+'</span>':'';
      else if(c==='tanggal'||c==='tglSelesai')cell='<span style="white-space:nowrap">'+fmtTgl(v)+'</span>';else if(c==='toko')cell='<span style="font-size:12px;font-weight:600">'+esc(v)+'</span>';else cell=esc(v);
      var emp=cell===''?' v6-0':'';h+=CLAMP.test(c)?v6Td(LABEL[c],'<div onclick="openDetail('+idx+')">'+cell+'</div>','clamp c-'+c+emp):v6Td(LABEL[c],cell,'c-'+c+emp);});
    var ed=!ar&&(isMgr()||r.validasi!=='Y');
    return h+'<td class="v6-act"><button class="btn s" title="Lihat detail" onclick="openDetail('+idx+')">👁</button> '+(ar?V6_ARSIP:ed?'<button class="btn s o" onclick="openForm(\''+r.id+'\')">Edit</button> ':'🔒 ')
      +(!ar&&isMgr()&&r.validasi!=='Y'?'<button class="btn s g" title="Validasi" onclick="quick(\''+r.id+'\',\'validasi\')">✔</button> ':'')+(ed?'<button class="btn s r" title="Hapus" onclick="quick(\''+r.id+'\',\'hapus\')">🗑</button>':'')+'</td></tr>';};
  v6Table('tblWrap',head,rows.length,row,'<div class="empty">Tidak ada data pada filter ini</div>',v6ArsipNote(t));updBulk();};
selAll=function(on){S.rows.forEach(function(r){if(on&&!r.arsip)S.sel[r.id]=1;else delete S.sel[r.id];});document.querySelectorAll('#tblWrap input[data-id]').forEach(function(c){c.checked=on;});updBulk();};
// "Semua waktu" memuat data aktif saja; arsip bisa ditambahkan dengan satu ketukan
function v6ArsipNote(t){var b=S.arsip[t];if(t!=='MASALAH'||!b||S.v6All||$('fFrom').value||$('fTo').value)return '';
  return '<div class="v6-note">Data lama yang sudah tuntas (sampai '+v6Bln(b)+') tersimpan di arsip agar aplikasi tetap ringan. <button class="btn s" onclick="S.v6All=1;refresh()">Muat juga arsip</button></div>';}
var v6FilterBase=filter;filter=function(){var f=v6FilterBase.apply(this,arguments);if(S.v6All&&S.tab==='MASALAH'&&!f.from&&!f.to)f.arsip=true;return f;};
var v6DetBase=openDetail;openDetail=function(idx){v6DetBase.apply(this,arguments);if(S.rows[idx]&&S.rows[idx].arsip)$('dBtn').innerHTML=V6_ARSIP+' <button class="btn" onclick="closeM(\'mDetail\')">Tutup</button>';};

// ---------- DSO: riwayat ringan, saringan status, validasi banyak & beruntun ----------
var V6_DS=[['semua','Semua',function(){return true;}],['menunggu','Menunggu validasi',function(r){return !r.validasi;}],['ditolak','Ditolak',function(r){return r.validasi==='Rejected';}],
  ['ok','Approved',function(r){return r.validasi==='Approved';}],['telat','Submit terlambat',function(r){return r.slaSubmit==='Terlambat';}]];
var v6LoadDsoBase=loadDso;
loadDso=function(){if(S.dsMode!=='riwayat')return v6LoadDsoBase.apply(this,arguments);
  $('dsModeA').classList.remove('on');$('dsModeB').classList.add('on');$('pList').classList.add('hid');
  var tk=isMgr()?$('dsToko').value:'',f=S.dsSt==='menunggu'&&!S.dsWeek?{pending:true}:{from:addDays($('dsTgl').value,-30),to:$('dsTgl').value};
  return call('list',{type:'DSO',filter:Object.assign({toko:tk,ringkas:1},f)}).then(function(rows){S.dsAll=rows;S.dsSel={};v6DsFilter();});};
function v6DsSet(k){var re=(k==='menunggu')!==(S.dsSt==='menunggu');S.dsSt=k;if(re)loadDso();else v6DsFilter();}
function v6DsFilter(){var f=V6_DS.filter(function(x){return x[0]===S.dsSt;})[0]||V6_DS[0];S.rows=(S.dsAll||[]).filter(f[2]);renderDsoRiwayat();}
renderDsoRiwayat=function(){var rows=S.rows,all=S.dsAll||rows,mgr=isMgr(),pend=rows.filter(function(r){return !r.validasi&&!r.arsip;}),only=S.dsSt==='menunggu'&&!S.dsWeek;
  var h='<div class="v6-chips">'+V6_DS.map(function(x){var n=only&&x[0]!=='menunggu'?'':' <b>'+all.filter(x[2]).length+'</b>';return '<button class="'+(S.dsSt===x[0]?'on':'')+'" onclick="v6DsSet(\''+x[0]+'\')">'+x[1]+n+'</button>';}).join('')
    +'<span class="mu">'+(only?'semua tanggal':S.dsWeek?v10WeekLabel(S.dsWeek):'30 hari s/d '+fmtTgl($('dsTgl').value))+'</span></div>';
  if(mgr&&pend.length)h+='<div class="v6-bar"><button class="btn g" onclick="v6DsNext()">▶ Periksa & validasi satu per satu ('+pend.length+')</button><button class="btn" id="v6DsBulk" onclick="v6DsBulk()" disabled>✔ Approve terpilih</button></div>';
  $('dsBody').innerHTML=h+'<div class="card tbl" id="v6Ds" style="padding:0"></div>';
  var head='<thead><tr>'+(mgr?'<th><input type="checkbox" title="Pilih semua yang menunggu validasi" onclick="v6DsAll(this.checked)"></th>':'')+'<th>Tanggal</th>'+(mgr?'<th>Toko</th>':'')+'<th>Form</th><th>Submit</th><th>Pengisi</th><th>SLA submit</th><th>Validasi</th><th>SLA validasi</th><th>Aksi</th></tr></thead>';
  v6Table('v6Ds',head,rows.length,function(i){var r=rows[i],w=!r.validasi&&!r.arsip;
    return '<tr'+(r.arsip?' class="v6-ar"':'')+'>'+(mgr?'<td class="v6-ck">'+(w?'<input type="checkbox" data-ds="'+r.id+'" '+(S.dsSel[r.id]?'checked':'')+' onclick="v6DsOne(this)">':'')+'</td>':'')+v6Td('Tanggal',fmtTgl(r.tanggal),'v6-nw')+(mgr?v6Td('Toko','<b>'+esc(r.toko)+'</b>'):'')+v6Td('Form',esc(formById(r.form).nama))
      +v6Td('Submit',esc(String(r.waktuSubmit).slice(11)))+v6Td('Pengisi',esc(r.oleh))+v6Td('SLA submit',bdg(r.slaSubmit))+v6Td('Validasi',bdg(dsoStatus(r))+(r.validasiOleh?'<div class="mu">'+esc(r.validasiOleh)+'</div>':''))+v6Td('SLA validasi',r.slaValidasi?bdg(r.slaValidasi):'',r.slaValidasi?'':'v6-0')
      +'<td class="v6-act"><button class="btn s o" onclick="dsoDetail('+i+')">'+(mgr&&w?'Periksa':'Lihat')+'</button> '+(r.arsip?V6_ARSIP:mgr||r.validasi!=='Approved'?'<button class="btn s r" title="Hapus" onclick="dsoHapus(\''+r.id+'\')">🗑</button>':'')+'</td></tr>';},'<div class="empty">'+(S.dsSt==='menunggu'?'✅ Tidak ada laporan yang menunggu validasi':'Tidak ada laporan pada pilihan ini')+'</div>');};
function v6DsBtn(){var b=$('v6DsBulk'),n=Object.keys(S.dsSel).length;if(b){b.disabled=!n;b.textContent='✔ Approve terpilih'+(n?' ('+n+')':'');}}
function v6DsOne(c){if(c.checked)S.dsSel[c.dataset.ds]=1;else delete S.dsSel[c.dataset.ds];v6DsBtn();}
function v6DsAll(on){S.dsSel={};if(on)S.rows.forEach(function(r){if(!r.validasi&&!r.arsip)S.dsSel[r.id]=1;});document.querySelectorAll('[data-ds]').forEach(function(c){c.checked=on;});v6DsBtn();}
function v6DsBulk(){var ids=Object.keys(S.dsSel);if(!ids.length)return;v10Modal({title:'Approve '+ids.length+' laporan DSO?',okText:'Approve',okClass:'g',html:'<p>Semua laporan terpilih ditandai <b>Approved</b> atas nama '+esc(S.me.nama)+'. Bila fotonya belum dilihat, pakai <b>Periksa & validasi satu per satu</b>.</p>'}).then(function(ok){if(!ok)return;
  S.v10BusyMsg='Memvalidasi '+ids.length+' laporan…';call('dsoValidasiBulk',{ids:ids}).then(function(r){toast(r.jumlah+' laporan di-approve'+(r.gagal.length?' · '+r.gagal.length+' gagal':''),r.gagal.length?true:'ok');loadDso();loadNotif();}).catch(function(){});});}
// Buka laporan: foto baru diambil saat dibuka
var v6DsoDetBase=dsoDetail;
dsoDetail=function(i){var r=S.rows[i];if(!r)return;var show=function(){S.v6Ds=r.id;v6DsoDetBase(i);var b=$('dBtn');
    if(r.arsip){b.innerHTML=V6_ARSIP+' <button class="btn" onclick="closeM(\'mDetail\')">Tutup</button>';return;}
    if(isMgr()&&!r.validasi){var n=S.rows.filter(function(x){return !x.validasi&&!x.arsip;}).length-1;b.insertAdjacentHTML('afterbegin','<span class="mu" style="margin-right:auto">'+(n?n+' laporan lain menunggu':'laporan terakhir')+'</span>'+(n?'<button class="btn" onclick="v6DsNext(\''+r.id+'\')">Lewati ›</button>':''));}};
  if(r.jawaban)return show();
  return call('list',{type:'DSO',filter:{ids:[r.id],from:r.tanggal,to:r.tanggal}}).then(function(x){if(!x[0]){toast('Laporan sudah tidak ada, muat ulang data',true);return;}r.jawaban=x[0].jawaban||{};show();}).catch(function(){});};
function v6DsNext(after){var a=S.rows,s=0;if(after){for(var k=0;k<a.length;k++)if(a[k].id===after)s=k+1;}
  for(var j=0;j<a.length;j++){var i=(s+j)%a.length;if(!a[i].validasi&&!a[i].arsip&&a[i].id!==after)return dsoDetail(i);}closeM('mDetail');toast('Semua laporan sudah diperiksa 🎉','ok');}
var v6DsoValBase=dsoVal;
dsoVal=function(id,v){if(S.tab!=='dso'||S.dsMode!=='riwayat'||!v||!$('mDetail').classList.contains('on'))return v6DsoValBase.apply(this,arguments);
  var r=S.rows.filter(function(x){return x.id===id;})[0],baru=r&&!r.validasi;if(!baru)return v6DsoValBase.apply(this,arguments);
  var ket=$('dsKetSpv')?$('dsKetSpv').value.trim():'';if(v==='Rejected'&&!ket)return toast('Isi keterangan alasan penolakan',true);
  call('dsoValidasi',{id:id,validasi:v,ketSpv:ket}).then(function(n){Object.assign(r,{validasi:n.validasi,validasiOleh:n.validasiOleh,validasiTgl:n.validasiTgl,slaValidasi:n.slaValidasi,ketSpv:n.ketSpv});toast('Tersimpan: '+v,'ok');loadNotif();
    var sisa=S.rows.some(function(x){return !x.validasi&&!x.arsip;});if(sisa)v6DsNext(id);else{closeM('mDetail');loadDso();}S.v6Dirty=sisa;}).catch(function(){});};
var v6CloseBase=closeM;closeM=function(id){var r=v6CloseBase.apply(this,arguments);if(id==='mDetail'&&S.v6Dirty){S.v6Dirty=false;if(S.tab==='dso')loadDso();}return r;};
var v6GoWithBase=goWith;goWith=function(tab,f){if(tab==='dso'&&f&&f.riwayat){S.dsWeek='';if($('dsWeekSel'))$('dsWeekSel').value='';S.dsSt=f.st||'semua';if(!f.toko&&isMgr())$('dsToko').value='SEMUA';}return v6GoWithBase.apply(this,arguments);};
var v6NotifGoBase=notifGo;notifGo=function(idx){var i=S.notif.items[idx];if(i&&i.tab==='dso'&&i.f&&i.f.riwayat){$('notifBox').classList.remove('on');return goWith('dso',{riwayat:1,st:'menunggu',toko:'SEMUA'});}return v6NotifGoBase.apply(this,arguments);};

// ---------- HP: filter ringkas ----------
function v6FilterBar(){var c=$('filterCard');if(!c)return;if(!$('v6Fb')){c.insertAdjacentHTML('afterbegin','<button type="button" class="v6-fb" id="v6Fb" onclick="this.parentNode.classList.toggle(\'open\')"><span>⚙ Filter</span><b id="v6FbT"></b><i>▾</i></button>');}
  var o=function(id){var e=$(id);return e&&e.selectedIndex>=0?e.options[e.selectedIndex].text:'';},a=[];if(isMgr())a.push(o('fToko'));
  a.push($('fPeriode').value==='custom'?($('fFrom').value?fmtTgl($('fFrom').value):'awal')+' – '+($('fTo').value?fmtTgl($('fTo').value):'kini'):o('fPeriode'));
  if(S.tab==='MASALAH'){if($('fStatus').value!=='SEMUA')a.push(o('fStatus'));if($('fVal').value)a.push('Validasi: '+o('fVal'));if($('fKhusus').value)a.push(o('fKhusus'));if($('fQ').value)a.push('“'+$('fQ').value+'”');}
  $('v6FbT').textContent=a.join(' · ');}
var v6RefreshBase=refresh;refresh=function(){try{if(S.meta)v6FilterBar();}catch(e){}return v6RefreshBase.apply(this,arguments);};

// ---------- HP: 4 menu utama + "Menu" (semua menu, Ganti PIN, Keluar) ----------
var V6_MAIN=['dash','ceklis','dso','MASALAH','period'];
function v6Nav(){var b=$('bnav');if(!b)return;var all=[].slice.call(b.querySelectorAll('button[data-t]')),main=isMgr()?V6_MAIN.slice(0,5):V6_MAIN;
  all.forEach(function(x){x.classList.toggle('v6-x',main.indexOf(x.dataset.t)<0);});
  if(!$('v6MnB'))b.insertAdjacentHTML('beforeend','<button id="v6MnB" onclick="v6Sheet(true)"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 6h16M4 12h16M4 18h16"/></svg>Menu</button>');v6NavOn();}
function v6NavOn(){var b=$('bnav'),m=$('v6MnB'),x=b.querySelector('button.on.v6-x'),p=b.querySelector('button[data-t=period]:not(.v6-x)');if(x&&p&&x.dataset.t.indexOf('pr_')===0){p.classList.add('on');x=null;}if(m)m.classList.toggle('on',!!x);}
function v6Sheet(on){var s=$('v6Sheet');if(!on){if(s)s.remove();return;}if(s)return;
  var bt=[].slice.call($('sideNav').children).map(function(e){return e.id==='skSub'?'':e.tagName==='BUTTON'?'<button data-t="'+e.dataset.t+'" class="'+(e.classList.contains('on')?'on':'')+'" style="'+esc(e.getAttribute('style')||'')+'" onclick="v6Sheet(false);go(\''+e.dataset.t+'\')">'+e.innerHTML+'</button>':'<h4>'+esc(e.textContent)+'</h4>';}).join('');
  document.body.insertAdjacentHTML('beforeend','<div id="v6Sheet" class="v6-sheet" onclick="if(event.target===this)v6Sheet(false)"><div role="dialog" aria-label="Semua menu"><div class="v6-sh"><b>'+esc(S.me.nama)+'</b><button class="btn s" onclick="v6Sheet(false)">Tutup ✕</button></div><div class="v6-sg">'+bt+'</div>'
    +'<div class="v6-sf"><button class="btn" onclick="v6Sheet(false);openPin()">🔑 Ganti PIN</button><button class="btn r" onclick="v6Sheet(false);logout()">Keluar</button></div><div class="vs-dua"><button type="button" class="vs-btn" data-versi>Versi '+esc((window.DCO_VERSI||'').slice(1))+'</button><button type="button" class="vs-btn" data-pasang>Pasang aplikasi</button></div></div></div>');}
var v6GoBase=go;go=function(t){if(t!==S.tab)S.v6All=0;var c=$('filterCard');if(c)c.classList.remove('open');var r=v6GoBase.apply(this,arguments);try{v6NavOn();}catch(e){}return r;};

// ---------- Foto yang sudah pindah ke Google Drive ----------
// Hanya lokasi yang ditemukan yang diingat; foto yang belum pindah dicek lagi pada kesempatan berikutnya
var v6Q={},v6QT=null;
function v6Lokasi(id){if(S.fDrive[id])return Promise.resolve(S.fDrive[id]);return new Promise(function(res){(v6Q[id]=v6Q[id]||[]).push(res);clearTimeout(v6QT);v6QT=setTimeout(function(){var q=v6Q,ks=Object.keys(q);v6Q={};
  for(var i=0;i<ks.length;i+=1000)(function(k){var end=function(m){k.forEach(function(x){var f=(m&&m[x])||'';if(f)S.fDrive[x]=f;q[x].forEach(function(g){g(f);});});};call('fotoLokasi',{paths:k},true).then(end,function(){end(null);});})(ks.slice(i,i+1000));},60);});}
var v6FotoUrlBase=window.fotoUrl;fotoUrl=function(id,w){var d=S.fDrive[id];return d?v6FotoUrlBase(d,w):v6FotoUrlBase(id,w);};
function v6DriveUrl(f){return 'https://drive.google.com/file/d/'+encodeURIComponent(f)+'/view';}
// Urutan: Supabase -> gambar Drive -> alamat gambar Drive kedua (bila Drive sedang membatasi) -> gagal(f)
function v6DariDrive(img,id,w,gagal){v6Lokasi(id).then(function(f){if(!f)return gagal('');var utama=v6FotoUrlBase(f,w),dua=function(){img.onerror=function(){img.onerror=null;gagal(f);};img.src='https://lh3.googleusercontent.com/d/'+encodeURIComponent(f)+'=w'+w;};
  if(img.src===utama)return dua();img.onerror=dua;img.src=utama;});}
var v6FbBase=fotoFallback;
fotoFallback=function(img){var id=img.dataset.id||'';if(!/^\d{4}-\d{2}\//.test(id))return v6FbBase(img);if(img._d)return;img._d=1;
  v6DariDrive(img,id,img.id?1600:400,function(f){if(f)v6DriveChip(img,f);else v6FbBase(img);});};
// Tampil sebagai tombol bila gambar Drive tidak bisa ditampilkan di aplikasi
function v6DriveChip(img,f){img.style.display='none';if(f&&!(img.nextSibling&&img.nextSibling.className==='v6-dv'))img.insertAdjacentHTML('afterend','<a class="v6-dv" target="_blank" rel="noopener" href="'+v6DriveUrl(f)+'" onclick="event.stopPropagation()">📁 Buka di Drive</a>');}
// Foto layar penuh: geser ke foto yang belum sempat dimuat pun tetap terbuka dari Drive
var v6LbBase=v10LbShow;v10LbShow=function(){v6LbBase();var L=S.v10Lb,id=String(L.list[L.i]),img=$('v10lbImg');if(!/^\d{4}-\d{2}\//.test(id))return;var masih=function(){return String(S.v10Lb.list[S.v10Lb.i])===id;};
  img.onerror=function(){img.onerror=null;v6DariDrive({set src(u){if(masih())img.src=u;},get src(){return img.src;},set onerror(f){if(masih())img.onerror=f;}},id,1600,function(f){if(masih())$('v10lbCap').textContent=f?'Foto ada di Google Drive. Tekan ⤢ untuk membukanya.':'Foto tidak ditemukan';});
    v6Lokasi(id).then(function(f){if(f&&masih())$('v10lbDl').href=v6DriveUrl(f);});};
  if(S.fDrive[id])$('v10lbDl').href=v6DriveUrl(S.fDrive[id]);};
// Lampiran PDF/Excel/Word: cek lokasinya dulu saat dibuka
function v6BukaFile(id,asli){var w=window.open('','_blank');v6Lokasi(id).then(function(f){var u=f?v6DriveUrl(f):asli||window.__dcoFileUrl(id);if(w)w.location=u;else location.href=u;});}
document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('a[href*="/object/public/dco-foto/"]');if(!a||!S.me||!S.meta)return;var m=a.href.match(/dco-foto\/(\d{4}-\d{2}\/[0-9a-f]{32}_[A-Za-z0-9]+\.\w+)/);if(!m)return;
  e.preventDefault();e.stopPropagation();v6BukaFile(m[1],a.href);},true);
var v6LbOpenBase=v10LbOpen;v10LbOpen=function(list,i){var id=(list||[])[i||0];if(v10IsFile(id))return v6BukaFile(id);return v6LbOpenBase.apply(this,arguments);};
// Export: link foto diganti ke alamat Drive untuk foto yang sudah pindah
var v6ExpBase=downloadCsvV6;
downloadCsvV6=function(rows,name,columns){var arg=arguments,me=this,teks=JSON.stringify(rows||[]),ids={};(teks.match(V10_ATT_G)||[]).forEach(function(p){ids[p]=1;});ids=Object.keys(ids);if(!ids.length)return v6ExpBase.apply(me,arg);
  Promise.all(ids.map(v6Lokasi)).then(function(L){var m={};ids.forEach(function(p,i){if(L[i])m[p]=v6DriveUrl(L[i]);});
    var ganti=function(v){if(v==null)return v;var t=typeof v==='object'?JSON.stringify(v):v;if(typeof t!=='string'||t.indexOf('/')<0)return v;
      return t.replace(/(https?:\/\/[^\s"',]*\/object\/public\/dco-foto\/)?(\d{4}-\d{2}\/[0-9a-f]{32}_[A-Za-z0-9]{4,16}\.[a-z]{3,4})/g,function(s,u,p){return m[p]||(u?p:s);});};
    v6ExpBase.call(me,rows.map(function(r){var o={};Object.keys(r).forEach(function(k){o[k]=ganti(r[k]);});return o;}),name,columns||Object.keys(rows[0]));});};

// ---------- Pembersihan otomatis di latar belakang ----------
function v6Auto(n){if(!S.me)return;v6CallBase('autoRun',{},true).then(function(r){S.arsip=(r&&r.arsip)||{};if(r&&r.sisa&&n<12)setTimeout(function(){v6Auto(n+1);},15000);},function(){});}
var v6BootBase=boot;boot=function(){var r=v6BootBase.apply(this,arguments);v6Nav();clearTimeout(S.v6AT);S.v6AT=setTimeout(function(){v6Auto(0);},4000);return r;};
// panggilan latar belakang tidak memunculkan toast galat (mis. SQL 013 belum dijalankan)
var v6Diam={autoRun:1,fotoLokasi:1};
var v6CallBase0=v6CallBase;v6CallBase=function(fn){if(!v6Diam[fn])return v6CallBase0.apply(this,arguments);return window.__dcoApi(fn,arguments[1]||{},S.me&&S.me.token).then(function(t){var r=JSON.parse(t);if(!r.ok)throw r.error;return r.data;});};

// ---------- Pengaturan > Backup & Arsip: kartu otomatis ----------
var V6_J={CEKLIS:'Checklist',DSO:'DSO',MASALAH:'Masalah',TUGAS:'Tugas'};
function v6AutoLoad(){var el=$('v6AutoB');if(!el)return;call('arsipStatus',{},true).then(function(s){S.v6S=s;if(el.isConnected)el.innerHTML=v6AutoHtml(s);}).catch(function(e){if(el.isConnected)el.innerHTML='<div class="v10-msg warn">Fitur otomatis belum aktif. Jalankan file <b>supabase/migrations/20261223_013_v10_6_ringan.sql</b> di Supabase SQL Editor, lalu muat ulang halaman ini.<div class="mu">'+esc(e&&e.message||e)+'</div></div>';});}
function v6Tile(l,v,k,t){return '<div class="v6-tile '+(t||'')+'"><span>'+l+'</span><b>'+v+'</b><small>'+k+'</small></div>';}
function v6AutoHtml(s){var c=s.cfg,d=s.drive,f=s.foto,akt=v10Sum(s.aktif),bl={};s.arsip.forEach(function(a){(bl[a.bulan]=bl[a.bulan]||[]).push(a);});
  var belum=s.arsip.filter(function(a){return !a.drive;}).length,dOk=d.aktif&&d.punya_kunci&&!d.telat,mb=Math.round(s.foto_bytes/1048576);
  var lgs=c.fotoAktif&&c.fotoLangsung,total=Number(f.tersalin)+Number(s.foto_belum),eta=f.per_jam>0?Math.ceil(s.foto_belum/f.per_jam):0,tutup=/BELUM dilepas/.test(d.catatan||'');
  var h='<div class="v6-tiles">'+v6Tile('Data aktif',akt.toLocaleString('id-ID'),'baris · '+v10MB(s.aktif_bytes),'ok')+v6Tile('Arsip ringkas',Number(s.arsip_n).toLocaleString('id-ID'),'baris · '+v10MB(s.arsip_bytes),'ok')
    +v6Tile('Foto di Supabase',mb+' MB',lgs?'dilepas begitu tersalin':'batas '+c.fotoMB+' MB',mb>(lgs?900:c.fotoMB)?'bad':'ok')+v6Tile('Foto di Google Drive',Number(f.tersalin).toLocaleString('id-ID'),f.dilepas?v10MB(f.hemat)+' dilepas dari Supabase':Number(s.foto_belum).toLocaleString('id-ID')+' menunggu disalin',f.tersalin||!s.foto_belum?'ok':'warn')+'</div>';
  h+='<div class="v10-msg '+(c.aktif?'ok':'warn')+'">'+(c.aktif?'Pembersihan data <b>aktif</b>. Bulan yang sudah lewat lebih dari <b>'+c.dataHari+' hari</b> dipindah ke arsip ringkas. Masalah yang masih open dan laporan yang menunggu validasi tidak ikut. Skor, tracking, dan riwayat tetap terbaca dengan memilih tanggalnya.':'Pembersihan data <b>dimatikan</b>. Aplikasi akan makin berat seiring bertambahnya data.')+(s.last_run?' <span class="mu">Terakhir jalan '+esc(s.last_run)+(s.cron?' · terjadwal tiap jam':'')+'.</span>':'')+'</div>';
  h+='<div class="v6-set"><label>Pembersihan data<select id="v6A"><option value="1">Aktif</option><option value="0"'+(c.aktif?'':' selected')+'>Mati</option></select></label><label>Data aktif disimpan (hari)<input id="v6D" type="number" min="30" max="730" value="'+c.dataHari+'"></label>'
    +'<label>Foto yang sudah tersalin ke Drive<select id="v6F" onchange="v6FotoMode()"><option value="langsung">Langsung dilepas</option><option value="nanti"'+(c.fotoAktif&&!c.fotoLangsung?' selected':'')+'>Dilepas nanti</option><option value="tidak"'+(c.fotoAktif?'':' selected')+'>Tetap di Supabase</option></select></label>'
    +'<label class="v6-nt"'+(c.fotoAktif&&!c.fotoLangsung?'':' hidden')+'>Umur foto di Supabase (hari)<input id="v6H" type="number" min="7" max="730" value="'+c.fotoHari+'"></label>'
    +'<label class="v6-nt"'+(c.fotoAktif&&!c.fotoLangsung?'':' hidden')+'>Batas foto di Supabase (MB)<input id="v6M" type="number" min="100" value="'+c.fotoMB+'"></label><button class="btn p" onclick="v6CfgSave()">Simpan</button><button class="btn" onclick="v6RunNow()">Jalankan sekarang</button></div>';
  h+='<h4 class="v6-h4">☁️ Backup otomatis ke Google Drive '+(d.aktif?dOk?'<span class="pill g">berjalan</span>':'<span class="pill y">'+(d.last_run?'terhenti':'menunggu dipasang')+'</span>':'<span class="pill r">belum aktif</span>')+'</h4>'
    +(d.last_run?'<p class="mu">Terakhir jalan '+esc(d.last_run)+(d.catatan?' · '+esc(d.catatan):'')+(belum?' · '+belum+' paket arsip menunggu disalin':'')+(s.foto_belum?' · '+s.foto_belum+' foto menunggu disalin':'')+'</p>':'<p class="mu">Setiap jam menyalin arsip bulanan, data aktif harian (14 hari terakhir), dan foto bukti ke folder Drive. Foto dilepas dari Supabase setelah isi salinannya cocok, dan tetap terbuka dari aplikasi.</p>')
    +'<div class="v6-set"><label class="v6-w">Link folder Google Drive<input id="v6L" placeholder="https://drive.google.com/drive/folders/…" value="'+(d.folder?'https://drive.google.com/drive/folders/'+esc(d.folder):'')+'"></label><button class="btn p" onclick="v6Drive('+(d.punya_kunci?'false':'true')+')">'+(d.aktif?'Simpan':'Aktifkan')+'</button>'
    +(d.punya_kunci?'<button class="btn" onclick="v6Drive(true)">Buat kode baru</button>':'')+(d.aktif?'<button class="btn" onclick="v6DriveOff()">Matikan</button>':'')+(d.folder?'<a class="btn" target="_blank" rel="noopener" href="https://drive.google.com/drive/folders/'+esc(d.folder)+'">Buka folder ↗</a>':'')+'</div>';
  if(d.aktif&&s.foto_belum&&f.tersalin)h+='<div class="v10-sbar"><div class="v10-sbar-h"><span>Foto tersalin ke Drive</span><b>'+Number(f.tersalin).toLocaleString('id-ID')+' / '+total.toLocaleString('id-ID')+'</b></div><div class="v10-sbar-t"><i style="width:'+Math.round(f.tersalin/total*100)+'%"></i></div></div>'
    +(f.per_jam?'<p class="mu">'+Number(f.per_jam).toLocaleString('id-ID')+' foto tersalin dalam 1 jam terakhir'+(eta>1?', sisanya kira-kira '+(eta<48?eta+' jam':Math.ceil(eta/24)+' hari')+' lagi':'')+'.</p>':'');
  if(tutup)h+='<div class="v10-msg warn">Foto belum dilepas karena folder Drive belum bisa dilihat lewat link. Buka folder, tekan <b>Bagikan</b>, lalu ubah akses umum menjadi <b>Siapa saja yang memiliki link: Pelihat</b>.</div>';
  if(f.ditahan)h+='<div class="v10-msg warn">'+Number(f.ditahan).toLocaleString('id-ID')+' foto sudah ada di Drive tetapi masih dipakai file backup manual. Hapus backup lama di <b>Daftar backup</b> bila tidak diperlukan lagi.</div>';
  var ks=Object.keys(bl).sort().reverse();
  h+='<h4 class="v6-h4">🗄 Arsip per bulan</h4>'+(ks.length?ks.map(function(b){var a=bl[b],n=a.reduce(function(x,y){return x+y.n;},0),g=a.filter(function(x){return x.drive;}).length;
    return '<details class="v6-ab"><summary><b>'+v6Bln(b)+'</b><span class="mu">'+n.toLocaleString('id-ID')+' baris</span>'+(g===a.length?'<span class="pill g">di Drive</span>':'<span class="pill n">di database</span>')+'<button class="btn s" onclick="event.preventDefault();v6Excel(\''+b+'\')">⬇ Excel</button></summary><table class="v10-bkt"><tr><th>Toko</th><th>Data</th><th>Baris</th><th></th></tr>'
      +a.map(function(x){return '<tr><td>'+esc(x.toko)+'</td><td>'+V6_J[x.jenis]+'</td><td>'+x.n+'</td><td style="white-space:nowrap">'+(x.url&&x.drive?'<a class="btn s" target="_blank" rel="noopener" href="'+esc(x.url)+'">Drive ↗</a> ':'')+'<button class="btn s" onclick="v6Back('+x.id+')">Kembalikan</button></td></tr>';}).join('')+'</table></details>';}).join(''):'<p class="mu">Belum ada bulan yang cukup lama untuk diarsipkan.</p>');
  h+='<details class="v6-ab"><summary><b>Catatan aktivitas</b><span class="mu">'+s.log.length+' terakhir</span></summary>'+(s.log.length?'<table class="v10-bkt">'+s.log.map(function(l){return '<tr><td style="white-space:nowrap">'+esc(l.at)+'</td><td><span class="pill '+(/GAGAL/.test(l.kejadian)?'r':'n')+'">'+esc(l.kejadian)+'</span></td><td>'+esc(l.pesan)+'</td></tr>';}).join('')+'</table>':'<p class="mu">Belum ada aktivitas.</p>')+'</details>';
  return h;}
function v6CfgSave(){var n=function(id,lo){return Math.max(lo,Math.round(+$(id).value)||lo);};call('cfgSave',{key:'otomatis',value:{aktif:$('v6A').value==='1',dataHari:n('v6D',30),fotoAktif:$('v6F').value!=='tidak',fotoLangsung:$('v6F').value!=='nanti',fotoHari:n('v6H',7),fotoMB:n('v6M',100)}}).then(function(){toast('Pengaturan otomatis tersimpan','ok');v6AutoLoad();}).catch(function(){});}
function v6FotoMode(){document.querySelectorAll('.v6-nt').forEach(function(l){l.hidden=$('v6F').value!=='nanti';});}
function v6RunNow(k){S.v10BusyMsg='Merapikan data lama…';call('autoRun',{paksa:true}).then(function(r){if(r.gagal){toast(r.gagal,true);v6AutoLoad();return;}if(r.sisa&&(k||0)<40)return v6RunNow((k||0)+1);toast('Data lama sudah dirapikan','ok');v6AutoLoad();}).catch(function(e){toast(String(e&&e.message||e),true);});}
function v6Drive(baru){var u=$('v6L').value.trim();if(!u)return toast('Tempel link folder Google Drive',true);
  var jalan=function(){call('driveSetup',{folder:u,aktif:true,kunciBaru:baru}).then(function(r){if(!r.kunci){toast('Tersimpan','ok');v6AutoLoad();return;}
    return call('driveScript',{kunci:r.kunci}).then(function(kode){v6AutoLoad();v6Kode(kode);});}).catch(function(){});};
  if(baru&&S.v6S&&S.v6S.drive.punya_kunci)v10Modal({title:'Buat kode baru?',okText:'Buat kode baru',html:'<p>Kode yang sekarang terpasang di Apps Script langsung tidak berlaku. Kode baru harus ditempel ulang.</p>'}).then(function(ok){if(ok)jalan();});else jalan();}
function v6DriveOff(){call('driveSetup',{folder:$('v6L').value.trim(),aktif:false}).then(function(){toast('Backup Drive dimatikan','ok');v6AutoLoad();}).catch(function(){});}
function v6Kode(kode){v10Modal({title:'Pasang di Google Apps Script (sekali saja)',okText:'Selesai',noCancel:true,html:'<ol class="v6-ol"><li>Tekan <b>Salin kode</b>. Kode ini berisi kunci rahasia dan hanya tampil sekali, jadi jangan dibagikan.</li><li>Buka <a href="https://script.google.com/home" target="_blank" rel="noopener">script.google.com ↗</a> dengan akun Google pemilik folder Drive. Buka proyek backup yang sudah ada, atau buat <b>Project baru</b> bila belum ada.</li><li>Hapus isi <b>Code.gs</b>, tempel kodenya, lalu simpan.</li><li>Di sebelah kiri, tekan <b>+</b> pada <b>Layanan (Services)</b>, pilih <b>Drive API</b>, lalu <b>Tambahkan</b>. Ini yang membuat penyalinan foto cepat.</li><li>Pilih fungsi <b>setup</b>, tekan <b>Jalankan</b>, dan izinkan akses.</li></ol>'
    +'<textarea id="v6K" class="v6-kode" readonly></textarea><button class="btn p" onclick="v6Salin()">📋 Salin kode</button>'}).then(function(){});$('v6K').value=kode;}
function v6Salin(){var t=$('v6K');t.select();var ok=function(){toast('Kode disalin','ok');};if(navigator.clipboard)navigator.clipboard.writeText(t.value).then(ok,function(){document.execCommand('copy');ok();});else{document.execCommand('copy');ok();}}
function v6Excel(b){S.v10BusyMsg='Menyiapkan Excel…';call('arsipExcel',{bulan:b}).then(function(r){toast(r.baris+' baris diunduh','ok');}).catch(function(){});}
function v6Back(id){var a=S.v6S.arsip.filter(function(x){return x.id===id;})[0];v10Modal({title:'Kembalikan arsip ke data aktif?',okText:'Kembalikan',html:'<p><b>'+V6_J[a.jenis]+' · '+esc(a.toko)+' · '+v6Bln(a.bulan)+'</b> ('+a.n+' baris) bisa diedit lagi. Setelah 3 hari data ini diarsipkan kembali secara otomatis.</p>'}).then(function(ok){if(!ok)return;call('arsipKembalikan',{id:id}).then(function(r){toast(r.baris+' baris dikembalikan','ok');v6AutoLoad();}).catch(function(){});});}
var v6SetBase=renderSet;renderSet=function(){v6SetBase.apply(this,arguments);if(S.setTab!=='backup'||$('v6Auto'))return;var first=$('v10Stor')||($('bkScope')&&$('bkScope').closest('.card'));
  if(first)first.insertAdjacentHTML('beforebegin','<div class="card" id="v6Auto"><h3>🤖 Backup & pembersihan otomatis</h3><div id="v6AutoB" class="mu">memuat…</div></div>');v6AutoLoad();};

// ---------- Kompres foto adaptif: sekecil mungkin selama detailnya masih jelas ----------
// Kualitas dipilih per foto. Hasil kompres dibuka lagi lalu dibandingkan dengan aslinya per kotak 8x8 (SSIM);
// yang dinilai adalah kotak berdetail yang paling rusak (tulisan, label harga, tepi barang), bukan rata-rata foto.
var V6_JELAS=0.85,V6_QMAX=0.82,V6_BATAS=200*1024;
function v6Luma(src,w,h){var c=document.createElement('canvas');c.width=w;c.height=h;var x=c.getContext('2d',{willReadFrequently:true});x.drawImage(src,0,0);var d=x.getImageData(0,0,w,h).data,o=new Uint8Array(w*h);
  for(var i=0,j=0;j<o.length;i+=4,j++)o[j]=(d[i]*77+d[i+1]*150+d[i+2]*29)>>8;return o;}
function v6Jelas(a,b,w,h){var out=[];for(var y=0;y+8<=h;y+=8)for(var x=0;x+8<=w;x+=8){var sa=0,sb=0,aa=0,bb=0,ab=0;
    for(var j=0;j<8;j++){var k=(y+j)*w+x;for(var i=0;i<8;i++,k++){var p=a[k],q=b[k];sa+=p;sb+=q;aa+=p*p;bb+=q*q;ab+=p*q;}}
    var ma=sa/64,mb=sb/64,va=aa/64-ma*ma,vb=bb/64-mb*mb,cv=ab/64-ma*mb;if(va<100)continue;
    out.push((2*ma*mb+6.5)*(2*cv+58.5)/((ma*ma+mb*mb+6.5)*(va+vb+58.5)));}
  if(out.length<20)return 1;out.sort(function(m,n){return m-n;});var n=Math.max(10,Math.round(out.length*0.1)),t=0;for(var z=0;z<n;z++)t+=out[z];return t/n;}
function v6Blob(c,type,q){return new Promise(function(ok,no){c.toBlob(function(b){b?ok(b):no(new Error('Foto gagal dikompres'));},type,q);});}
function v6Buka(b){return typeof createImageBitmap==='function'?createImageBitmap(b):v10LoadImgP(b);}
v10Encode=function(c){var w=c.width,h=c.height,asli=v6Luma(c,w,h);return v6Blob(c,'image/webp',0.5).then(function(b){var type=b.type==='image/webp'?'image/webp':'image/jpeg',lo=type==='image/webp'?0.4:0.5,hi=V6_QMAX,best=null;
    var uji=function(q){return v6Blob(c,type,q).then(function(b){return v6Buka(b).then(function(im){var s=v6Jelas(asli,v6Luma(im,w,h),w,h);if(im.close)im.close();return {b:b,q:q,s:s};});});};
    var cari=function(n){if(!n)return best||v6Blob(c,type,hi).then(function(b){return {b:b,q:hi};});var q=(lo+hi)/2;return uji(q).then(function(r){if(r.s>=V6_JELAS||r.b.size>V6_BATAS){best=r;hi=q;}else lo=q;return cari(n-1);});};
    // foto yang sangat ramai: kualitas tidak dinaikkan lagi bila sudah di atas 200 KB
    return uji(lo).then(function(r){return r.s>=V6_JELAS||r.b.size>V6_BATAS?r:cari(4);});})
  .then(function(r){S.v6Foto={kb:Math.round(r.b.size/1024),q:r.q,s:r.s};return new Promise(function(ok,no){var f=new FileReader();f.onload=function(){ok(String(f.result));};f.onerror=function(){no(new Error('Foto gagal dibaca'));};f.readAsDataURL(r.b);});});};

// ---------- HP: tabel di menu lain juga menjadi kartu (label kolom diambil dari judul tabel) ----------
var V6_TBL='#visitTbl table,#issueTbl table,#rutinTbl table,#pIsu .card.tbl table,#jdBody .card.tbl table,#prHsBody table,#prRsBody table,#setBody .card.tbl table';
function v6Label(){document.querySelectorAll(V6_TBL).forEach(function(t){if(t.dataset.v6)return;t.dataset.v6=1;var hd=t.rows[0];if(!hd||!hd.querySelector('th')||hd.cells.length<4)return;t.classList.add('v6-t');hd.classList.add('v6-hd');
  var L=[].map.call(hd.cells,function(c){return c.textContent.trim();}),n=L.length;[].slice.call(t.rows,1).forEach(function(r){[].forEach.call(r.cells,function(c,i){if(r.cells.length!==n){c.classList.add('v6-full');return;}
    if(i===n-1&&c.querySelector('button,a')){c.classList.add('v6-act');return;}if(L[i])c.dataset.l=L[i];var x=c.textContent.trim();if((x===''||x==='–'||x==='-')&&!c.querySelector('img,input,select'))c.classList.add('v6-0');if(x.length>34||c.classList.contains('pr-txt'))c.classList.add('v6-full');});});});}
new MutationObserver(function(){if(!S._v6L){S._v6L=1;requestAnimationFrame(function(){S._v6L=0;v6Label();});}}).observe(document.querySelector('main'),{childList:true,subtree:true});
