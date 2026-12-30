// =====================================================================
// v10 — lapisan perbaikan & fitur (dimuat setelah UI referensi)
//  1. Tanggal otomatis berganti (aplikasi yang terbuka semalaman tidak lagi mengirim laporan bertanggal kemarin)
//  2. Indikator memuat yang jelas saat pindah menu
//  3. Foto: tombol Kamera + Galeri di semua upload, multi-foto, kompres WebP/JPEG 1280px, galeri lightbox
//  4. Assignment Checklist: bukti foto & catatan langsung terlihat (tidak tersembunyi di menu ⋯)
// =====================================================================

// ---------- 1. TANGGAL (WITA, jam server) ----------
function v10Today(){try{if(window.__dcoToday)return window.__dcoToday();}catch(e){}return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Makassar'}).format(new Date());}
S.v10Manual={ck:false,ds:false};S.v10Hidden=0;
function v10CheckDay(){if(!S.me||!S.meta)return;var t=v10Today();if(!t||t===S.meta.today)return;var old=S.meta.today;S.meta.today=t;
  if($('topDate'))$('topDate').textContent=fmtTgl(t);
  [['ckTgl','ck'],['dsTgl','ds']].forEach(function(x){var e=$(x[0]);if(e&&(!e.value||e.value===old||!S.v10Manual[x[1]]))e.value=t;});
  S.v10Manual={ck:false,ds:false};S._v10DateOk={};if(S.dashDate===old)S.dashDate=null;
  var per=$('fPeriode');if(per&&per.value!=='custom'&&per.value!=='semua')setPeriode(per.value);
  toast('📅 Tanggal berganti ke '+fmtTgl(t)+' — data dimuat ulang','ok');try{refresh();loadNotif();}catch(e){}}
setInterval(v10CheckDay,30000);
document.addEventListener('visibilitychange',function(){if(document.hidden){S.v10Hidden=Date.now();return;}v10CheckDay();
  if(S.me&&S.meta&&S.v10Hidden&&Date.now()-S.v10Hidden>4*60000){try{refresh();loadNotif();}catch(e){}}S.v10Hidden=0;});
window.addEventListener('pageshow',v10CheckDay);window.addEventListener('focus',v10CheckDay);
document.addEventListener('change',function(e){if(!e.target)return;if(e.target.id==='ckTgl')S.v10Manual.ck=true;if(e.target.id==='dsTgl')S.v10Manual.ds=true;},true);
// Konfirmasi bila toko mengisi untuk tanggal selain hari ini
S._v10DateOk={};
function v10DateGuard(kind,tgl){if(isMgr()||!tgl)return true;var t=v10Today();if(tgl===t||S._v10DateOk[kind+tgl])return true;
  if(tgl>t){toast('Tanggal '+fmtTgl(tgl)+' belum tiba',true);return false;}
  var ok=confirm('⚠️ Anda mengisi '+kind+' untuk tanggal '+fmtTgl(tgl)+', BUKAN hari ini ('+fmtTgl(t)+').\n\nLanjutkan untuk tanggal '+fmtTgl(tgl)+'?\n(Pilih Batal untuk pindah ke hari ini)');
  if(ok){S._v10DateOk[kind+tgl]=1;return true;}
  var id=kind==='Checklist'?'ckTgl':kind==='Daily Store Operation'?'dsTgl':null;if(id&&$(id)){$(id).value=t;if(id==='ckTgl')loadCeklis();else{S.dsJaw={};loadDso();}}return false;}
var v10DsoKirimBase=dsoKirim;dsoKirim=function(){if(!v10DateGuard('Daily Store Operation',$('dsTgl').value))return;return v10DsoKirimBase.apply(this,arguments);};
var v10CkSendBase=ckSend;ckSend=function(i,p){if(!v10DateGuard('Checklist',$('ckTgl').value))return new Promise(function(){});return v10CkSendBase.apply(this,arguments);};
var v10SaveFormBase=saveForm;saveForm=function(){var el=$('f_tanggal');if(el&&!S.editId&&!isMgr()&&el.value&&el.value!==v10Today()){
  if(el.value>v10Today())return toast('Tanggal briefing belum tiba',true);
  if(!confirm('Tanggal briefing diisi '+fmtTgl(el.value)+', bukan hari ini ('+fmtTgl(v10Today())+'). Lanjutkan?'))return;}return v10SaveFormBase.apply(this,arguments);};

// ---------- 2. INDIKATOR MEMUAT ----------
S._v10pend=0;
var v10CallBase=call;call=function(a,p,silent){var track=['notif','fotoB64','uploadFoto','version'].indexOf(a)<0;
  if(track){S._v10pend++;document.body.setAttribute('data-busy',S.v10BusyMsg||'Memuat data…');document.body.classList.add('v10-busy');}
  var done=function(){if(track){S._v10pend=Math.max(0,S._v10pend-1);if(!S._v10pend){document.body.classList.remove('v10-busy');S.v10BusyMsg='';}}};
  var pr=v10CallBase.apply(this,arguments);pr.then(done,done);return pr;};

// ---------- 3. FOTO ----------
var V10_MAX=1280,V10_CELL=640,V10_TARGET=320*1024;
function v10LoadImgP(f){return new Promise(function(res,rej){var img=new Image(),u=URL.createObjectURL(f);img.onload=function(){URL.revokeObjectURL(u);res(img);};img.onerror=function(){URL.revokeObjectURL(u);rej(new Error('Format foto tidak didukung (gunakan JPG/PNG)'));};img.src=u;});}
loadImg=v10LoadImgP;
// WebP (±30% lebih kecil) bila didukung, selain itu JPEG; kualitas diturunkan bertahap sampai ±320 KB
function v10Encode(c){var webp=c.toDataURL('image/webp',0.5).indexOf('data:image/webp')===0,type=webp?'image/webp':'image/jpeg',qs=webp?[0.74,0.64,0.55,0.46]:[0.8,0.7,0.6,0.5],d='';
  for(var i=0;i<qs.length;i++){d=c.toDataURL(type,qs[i]);if(d.length*0.75<=V10_TARGET)break;}return d;}
function v10Canvas(img,max){var s=Math.min(1,max/Math.max(img.width,img.height)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(img.width*s));c.height=Math.max(1,Math.round(img.height*s));
  var x=c.getContext('2d');x.imageSmoothingEnabled=true;x.imageSmoothingQuality='high';x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(img,0,0,c.width,c.height);return c;}
function v10CompressP(f){return v10LoadImgP(f).then(function(img){return v10Encode(v10Canvas(img,V10_MAX));});}
compress=function(f,cb){if(!f)return;v10CompressP(f).then(cb,function(e){toast(e.message||'Foto gagal diproses',true);});};
// Kolase 2–4 foto jadi 1 gambar 1280px (satu file ringan, tetap jelas)
function v10CollageP(files){var fs=Array.prototype.slice.call(files,0,4);if(fs.length===1)return v10CompressP(fs[0]);
  return Promise.all([Promise.all(fs.map(v10LoadImgP)),capSiap(fs)]).then(function(r){var imgs=r[0];var cell=V10_CELL,cols=2,rows=Math.ceil(imgs.length/cols),c=document.createElement('canvas');c.width=cell*cols;c.height=cell*rows;
    var x=c.getContext('2d');x.imageSmoothingQuality='high';x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);
    imgs.forEach(function(im,i){var s=Math.max(cell/im.width,cell/im.height),w=im.width*s,h=im.height*s,cx=(i%cols)*cell,cy=Math.floor(i/cols)*cell;
      x.save();x.beginPath();x.rect(cx+2,cy+2,cell-4,cell-4);x.clip();x.drawImage(im,cx+(cell-w)/2,cy+(cell-h)/2,w,h);x.restore();if(fs[i].__cap)capGambar(x,fs[i].__cap,cx+2,cy+2,cell-4,cell-4);});
    if(imgs.length===3){x.fillStyle='#f1f5f9';x.fillRect(cell+2,cell+2,cell-4,cell-4);}
    return v10Encode(c);});}
collage=function(files,cb){v10CollageP(files).then(cb,function(e){toast(e.message||'Foto gagal diproses',true);});};
function v10Ids(v){var out=[];String(v||'').split(',').forEach(function(x){x=x.trim();if(validId(x)&&out.indexOf(x)<0)out.push(x);});return out;}
function v10Files(inp){var f=Array.prototype.slice.call((inp&&inp.files)||[]);try{inp.value='';}catch(e){}return f;}
// Kompres + unggah beberapa foto berurutan, dengan progres
function v10UploadMany(files,prefix){var ids=[],n=files.length;return files.reduce(function(p,f,i){return p.then(function(){
    toast('📤 Mengunggah foto '+(i+1)+'/'+n+'…');return v10CompressP(f).then(function(d){return call('uploadFoto',{dataUrl:d,nama:prefix},true).then(function(r){ids.push(r.id);});});
  }).catch(function(e){toast((e&&e.message)||String(e),true);});},Promise.resolve()).then(function(){if(ids.length)toast('✔ '+ids.length+' foto tersimpan','ok');return ids;});}
function v10Join(a,b,max){return v10Ids(a).concat(v10Ids(b)).filter(function(x,i,arr){return arr.indexOf(x)===i;}).slice(0,max||8).join(',');}
// Thumbnail: mendukung daftar ID (dipisah koma) + galeri
thumbs=function(ids,w){var list=[];(ids||[]).forEach(function(x){v10Ids(x).forEach(function(i){if(list.indexOf(i)<0)list.push(i);});});var g=list.join(',');
  return list.map(function(id){return '<img class="thumb" loading="lazy" style="width:'+(w||40)+'px;height:'+(w||40)+'px" src="'+fotoUrl(id,300)+'" data-id="'+id+'" data-group="'+g+'" onclick="lightbox(this)" onerror="fotoFallback(this)">';}).join(' ');};
// Tombol foto standar: Kamera (langsung) + Galeri (boleh banyak)
function v10PhotoBtns(handler,opt){opt=opt||{};var cls='btn s v10-pbtn';return '<span class="v10-pbtns">'
  +'<label class="'+cls+' cam" title="Ambil foto langsung">📷'+(opt.icon?'':' Kamera')+'<input type="file" accept="image/*" capture="environment" data-v10="1" style="display:none" onchange="'+handler+'"></label>'
  +'<label class="'+cls+' gal" title="Pilih dari galeri (bisa lebih dari 1)">🖼️'+(opt.icon?'':' Galeri')+'<input type="file" accept="image/*" multiple data-v10="1" style="display:none" onchange="'+handler+'"></label></span>';}
// Semua input foto lama: tambahkan tombol Kamera, input lama menjadi Galeri (multi)
function v10EnhanceInputs(){document.querySelectorAll('input[type=file][accept^="image"]:not([data-v10])').forEach(function(inp){inp.dataset.v10='1';
  var oc=inp.getAttribute('onchange')||'',lab=inp.closest('label');if(!lab)return;inp.removeAttribute('capture');inp.multiple=true;
  if(lab.classList.contains('ph')){var it=lab.closest('.dsoit'),box=it&&it.querySelector('.m');if(box&&!it.querySelector('.v10-pbtns'))box.insertAdjacentHTML('afterend','<div class="v10-dsobtn">'+v10PhotoBtns(oc.replace(/this\)/,'this)'))+'</div>');return;}
  if(!lab.classList.contains('btn'))return;var iconOnly=(lab.textContent||'').trim()==='📷';
  Array.prototype.slice.call(lab.childNodes).forEach(function(n){if(n.nodeType===3)n.remove();});lab.insertBefore(document.createTextNode(iconOnly?'🖼️':'🖼️ Galeri'),inp);lab.title='Pilih dari galeri (bisa lebih dari 1)';lab.classList.add('v10-pbtn','gal');
  var cam=document.createElement('label');cam.className=lab.className.replace(' gal','')+' cam';cam.title='Ambil foto langsung';cam.innerHTML=(iconOnly?'📷':'📷 Kamera')+'<input type="file" accept="image/*" capture="environment" data-v10="1" style="display:none">';
  cam.querySelector('input').setAttribute('onchange',oc);lab.parentNode.insertBefore(cam,lab);});}
var v10ObsT=null;new MutationObserver(function(){clearTimeout(v10ObsT);v10ObsT=setTimeout(v10EnhanceInputs,30);}).observe(document.body,{childList:true,subtree:true});

// Handler foto lama -> multi foto
ckFoto=function(i,inp){var files=v10Files(inp);if(!files.length)return;var r=S.ckRows[i];if(!v10DateGuard('Checklist',$('ckTgl').value))return;
  v10UploadMany(files,'CK_'+$('ckTgl').value).then(function(ids){if(ids.length)return ckSend(i,{fotoId:v10Join(r.fotoId,ids.join(','))});});};
function v10CkDelFoto(i,id){var r=S.ckRows[i];if(!confirm('Hapus lampiran ini dari checklist?'))return;ckSend(i,{fotoId:v10Ids(r.fotoId).filter(function(x){return x!==id;}).join(',')});}
pickFoto=function(inp){var files=v10Files(inp);if(!files.length)return;$('fotoPrev').insertAdjacentHTML('beforeend','<span class="mu v10-up">⏳ mengunggah '+files.length+' foto…</span>');
  v10UploadMany(files,(typeof curType==='function'?curType():'FOTO')+'_'+Date.now()).then(function(ids){S.fotoTmp=v10Join(S.fotoTmp,ids.join(','));v10RenderFotoTmp();});};
function v10RenderFotoTmp(){var el=$('fotoPrev');if(!el)return;var ids=v10Ids(S.fotoTmp);el.innerHTML=ids.length?ids.map(function(id){return '<span class="v10-th">'+thumbs([id],70)+'<button type="button" onclick="v10DelFotoTmp(\''+id+'\')">✕</button></span>';}).join('')+'<span class="ok"> '+ids.length+' foto</span>':'<span class="mu">tidak ada foto</span>';}
function v10DelFotoTmp(id){S.fotoTmp=v10Ids(S.fotoTmp).filter(function(x){return x!==id;}).join(',');v10RenderFotoTmp();}
var v10OpenFormBase=openForm;openForm=function(){var r=v10OpenFormBase.apply(this,arguments);setTimeout(v10RenderFotoTmp,0);return r;};
issuePickFoto=function(inp){var files=v10Files(inp);if(!files.length)return;v10UploadMany(files,'ISSUE_'+Date.now()).then(function(ids){S.issueFotoTemp=v10Join(S.issueFotoTemp,ids.join(','));if($('issuePrev'))$('issuePrev').innerHTML=thumbs([S.issueFotoTemp],52);});};
visitIssuePhoto=function(i,inp){var files=v10Files(inp);if(!files.length)return;v10UploadMany(files,'VISIT_ISSUE_'+S.vis.tanggal).then(function(ids){var it=S.vis.issuesList[i];it.fotoId=v10Join(it.fotoId,ids.join(','));renderVisit();});};
visitPointFoto=function(id,inp){var files=v10Files(inp);if(!files.length)return;v10UploadMany(files,'VISIT_POINT_'+id+'_'+S.vis.tanggal).then(function(ids){S.vis.foto[id]=v10Join(S.vis.foto[id],ids.join(','));renderVisit();});};
// DSO: foto kamera dikumpulkan jadi kolase (maks 4) per item; galeri boleh pilih beberapa sekaligus
S.v10Src={};
dsoFoto=function(itemId,inp){var files=v10Files(inp);if(!files.length)return;if(!v10DateGuard('Daily Store Operation',$('dsTgl').value))return;
  var d=(S.meta.formDef||[]).filter(function(x){return x.id===itemId;})[0]||{},key=(S.dsJaw._key||'')+'|'+itemId,acc=(S.v10Src[key]||[]).concat(files);
  if(d.multi!=='Y'&&files.length===1)acc=files;acc=acc.slice(-4);S.v10Src[key]=acc;toast('Memproses '+acc.length+' foto…');
  v10CollageP(acc).then(function(data){S.dsPrev[itemId]=data;S.dsJaw[itemId]='…';renderDso();
    return call('uploadFoto',{dataUrl:data,nama:'DSO_'+S.dsForm+'_'+$('dsTgl').value},true).then(function(r){S.dsJaw[itemId]=r.id;var cur=dsoCur();
      if(cur)return call('dsoPatch',{id:cur.id,itemId:itemId,fotoId:r.id},true).then(function(c){cur.jawaban=c.jawaban;});}).then(function(){renderDso();
      toast('✔ Foto tersimpan ('+kb(data)+(acc.length>1?', kolase '+acc.length+' foto':'')+')','ok');},function(){delete S.dsJaw[itemId];delete S.dsPrev[itemId];renderDso();});
  },function(e){toast(e.message||'Foto gagal diproses',true);});};
var v10DsoHapusFotoBase=dsoHapusFoto;dsoHapusFoto=function(id){Object.keys(S.v10Src).forEach(function(k){if(k.slice(-id.length-1)==='|'+id)delete S.v10Src[k];});return v10DsoHapusFotoBase.apply(this,arguments);};

// Lightbox galeri: geser / panah, unduh, keterangan
(function(){var lb=document.createElement('div');lb.id='v10lb';lb.className='v10-lb';
  lb.innerHTML='<div class="v10-lb-top"><span id="v10lbCap"></span><span id="v10lbNum"></span><a id="v10lbDl" target="_blank" rel="noopener" title="Buka ukuran penuh">⤢</a><button type="button" onclick="v10LbClose()" title="Tutup">✕</button></div>'
   +'<button type="button" class="v10-lb-nav prev" onclick="v10LbGo(-1)">‹</button><img id="v10lbImg" alt=""><button type="button" class="v10-lb-nav next" onclick="v10LbGo(1)">›</button>';
  document.body.appendChild(lb);lb.addEventListener('click',function(e){if(e.target===lb)v10LbClose();});
  var x0=null;lb.addEventListener('touchstart',function(e){x0=e.touches[0].clientX;},{passive:true});lb.addEventListener('touchend',function(e){if(x0==null)return;var dx=e.changedTouches[0].clientX-x0;if(Math.abs(dx)>50)v10LbGo(dx<0?1:-1);x0=null;});
  document.addEventListener('keydown',function(e){if(!lb.classList.contains('on'))return;if(e.key==='Escape')v10LbClose();if(e.key==='ArrowRight')v10LbGo(1);if(e.key==='ArrowLeft')v10LbGo(-1);});})();
S.v10Lb={list:[],i:0,caps:[]};
function v10LbShow(){var L=S.v10Lb,id=L.list[L.i],img=$('v10lbImg'),data=String(id).indexOf('data:')===0;img.onerror=null;img.src=data?id:fotoUrl(id,1600);
  img.onerror=function(){img.onerror=null;if(data||!validId(id))return;call('fotoB64',{id:id},true).then(function(b){if(b)img.src=b;});};
  $('v10lbNum').textContent=L.list.length>1?(L.i+1)+' / '+L.list.length:'';$('v10lbCap').textContent=L.caps[L.i]||'';$('v10lbDl').href=data?id:fotoUrl(id,2000);
  document.querySelectorAll('.v10-lb-nav').forEach(function(b){b.style.display=L.list.length>1?'':'none';});}
function v10LbOpen(list,i,caps){S.v10Lb={list:list,i:i||0,caps:caps||[]};v10LbShow();$('v10lb').classList.add('on');}
function v10LbGo(n){var L=S.v10Lb;if(L.list.length<2)return;L.i=(L.i+n+L.list.length)%L.list.length;v10LbShow();}
function v10LbClose(){$('v10lb').classList.remove('on');}
lightbox=function(img){if(!img)return;var isData=img.src&&String(img.src).indexOf('data:')===0&&!(img.dataset&&validId(img.dataset.id));
  if(isData)return v10LbOpen([img.src],0);var id=img.dataset?img.dataset.id:img;if(!validId(id))return;
  var g=(img.dataset&&img.dataset.group)?v10Ids(img.dataset.group):[id],caps=img.dataset&&img.dataset.caps?JSON.parse(img.dataset.caps):[];if(g.indexOf(id)<0)g=[id];v10LbOpen(g,g.indexOf(id),caps);};

// ---------- 4. ASSIGNMENT CHECKLIST: bukti foto terlihat ----------
renderCeklis=function(){var rows=S.ckRows||[],done=rows.filter(function(r){return r.status==='Selesai';}).length,pct=rows.length?Math.round(done*100/rows.length):0,
    val=rows.filter(function(r){return r.validasi==='Y';}).length,foto=rows.filter(function(r){return v10Ids(r.fotoId).length;}).length,all=rows.length&&done===rows.length,tgl=$('ckTgl').value,today=v10Today();
  var h='<div class="card v10-ckhero '+(all?'done':'')+'"><div class="v10-ring" style="--p:'+pct+'"><b>'+pct+'%</b></div><div style="flex:1;min-width:0"><div class="v10-ck-title">'+(all?'🎉 Semua checklist selesai!':'Checklist '+fmtTgl(tgl)+(isMgr()?' · '+esc($('ckToko').value):''))+'</div>'
    +(tgl!==today?'<div class="v10-warn">⚠️ Tanggal yang dibuka '+fmtTgl(tgl)+' — bukan hari ini. <a onclick="$(\'ckTgl\').value=\''+today+'\';S.v10Manual.ck=false;loadCeklis()">Buka hari ini</a></div>':'')
    +'<div class="v10-chips"><span class="c1">✔ '+done+' selesai</span><span class="c2">○ '+(rows.length-done)+' belum</span><span class="c3">📷 '+foto+' ada bukti</span><span class="c4">🛡 '+val+' divalidasi</span></div></div></div>'
    +'<div class="v10-cktools"><div class="seg">'+[['semua','Semua'],['belum','Belum'],['selesai','Selesai']].map(function(x){return '<button class="'+(S.ckFilter===x[0]?'on':'')+'" onclick="S.ckFilter=\''+x[0]+'\';renderCeklis()">'+x[1]+'</button>';}).join('')+'</div>'
    +(rows.length&&!all?'<button class="btn s g" onclick="ckAll()">✔ Tandai semua selesai</button>':'')+'</div>';
  if(!rows.length)h+='<div class="card empty">Tidak ada Daily Routine untuk tanggal / toko ini'+(isMgr()?'. Tambahkan di menu <b>Daily Routine</b>.':'.')+'</div>';
  var order=rows.map(function(r,i){return i;}).filter(function(i){var d=rows[i].status==='Selesai';return S.ckFilter==='semua'||(S.ckFilter==='belum'?!d:d);}).sort(function(a,b){return (rows[a].status==='Selesai')-(rows[b].status==='Selesai');});
  order.forEach(function(i){var r=rows[i],lock=r.validasi==='Y'&&!isMgr(),d=r.status==='Selesai',ids=v10Ids(r.fotoId);
    h+='<div class="ckrow v10-ckrow '+(d?'done':'')+(lock?' lock':'')+'" id="ck'+i+'"><div class="cb" role="button" tabindex="0" onclick="'+(lock?'toast(\'Sudah divalidasi SPV, tidak bisa diubah\',true)':'ckToggle('+i+')')+'">'+(d?'✓':'')+'</div><div class="v10-ckbody">'
      +'<div class="t">'+esc(r.judul)+'</div><div class="m">'+(r.prioritas?'<span class="bdg pr-'+esc(r.prioritas)+'">'+esc(r.prioritas)+'</span> ':'')+esc(r.frekuensi)+(r.kategori?' · '+esc(r.kategori):'')+(r.pic?' · PIC '+esc(r.pic):'')+(r.jam?' · ✔ '+r.jam:'')+(r.validasi==='Y'?' · <span class="ok">🛡 Validasi '+esc(r.validasiOleh)+'</span>':'')+'</div>'
      +(r.deskripsi?'<div class="m">'+esc(r.deskripsi)+'</div>':'')
      +'<div class="v10-proof"><div class="v10-proof-lbl">Bukti foto / lampiran '+(ids.length?'<b>'+ids.length+'</b>':'<span class="mu">belum ada</span>')+'</div><div class="v10-proof-row">'
      +ids.map(function(id){var img=ids.filter(function(x){return !(window.v10IsFile&&v10IsFile(x));});return '<span class="v10-th">'+(window.v10IsFile&&v10IsFile(id)?v10FileChip(id):'<img class="thumb" loading="lazy" src="'+fotoUrl(id,300)+'" data-id="'+id+'" data-group="'+img.join(',')+'" onclick="lightbox(this)" onerror="fotoFallback(this)">')+(lock?'':'<button type="button" title="Hapus lampiran" onclick="v10CkDelFoto('+i+',\''+id+'\')">✕</button>')+'</span>';}).join('')
      +(lock?'':v10PhotoBtns('ckFoto('+i+',this)'))+'</div>'
      +'<input class="v10-note" placeholder="📝 Catatan (opsional)…" value="'+esc(r.catatan)+'" '+(lock?'disabled':'onchange="ckNote('+i+',this.value)"')+'></div>'
      +(isMgr()&&r.id?'<div class="v10-ckval">'+(r.validasi==='Y'?'<button class="btn s" onclick="ckValid('+i+',\'batalValidasi\')">Batal validasi</button>':'<button class="btn s g" onclick="ckValid('+i+',\'validasi\')">✔ Validasi</button>')+'</div>':'')
      +'</div></div>';});
  $('ckIsi').innerHTML=h;};

// Toko: saat membuka menu Checklist / DSO tanggal otomatis hari ini (kecuali dipilih manual)
function v10StoreDates(t){if(!S.meta)return;var td=v10Today();if(t==='ceklis'&&!S.v10Manual.ck&&$('ckTgl'))$('ckTgl').value=td;if(t==='dso'&&!S.v10Manual.ds&&$('dsTgl')){if($('dsTgl').value!==td)S.dsJaw={};$('dsTgl').value=td;}}
