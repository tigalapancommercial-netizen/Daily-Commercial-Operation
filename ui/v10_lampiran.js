// =======================================================================
// v10.4: LAMPIRAN (foto + PDF + Excel/CSV + Word + PowerPoint + TXT) — semua dikompres sebelum diunggah
//        EXPORT di semua menu: Excel (.xlsx) / CSV / Salin tabel
//        KOMPRES ULANG foto lama yang besar (Master, panel Storage)
// =======================================================================
var V10_ATT_RE=/^\d{4}-\d{2}\/[0-9a-f]{32}_[A-Za-z0-9]{4,16}\.(jpg|jpeg|png|webp|pdf|xlsx|xls|csv|docx|doc|pptx|txt)$/;
var V10_ATT_G=/\d{4}-\d{2}\/[0-9a-f]{32}_[A-Za-z0-9]{4,16}\.(?:jpg|jpeg|png|webp|pdf|xlsx|xls|csv|docx|doc|pptx|txt)(?![A-Za-z0-9])/g;
var V10_ACCEPT_FILE='application/pdf,.pdf,.xlsx,.xls,.csv,.docx,.doc,.pptx,.txt,text/csv,text/plain';
var V10_FILE_IC={pdf:['📕','PDF'],xlsx:['📊','Excel'],xls:['📊','Excel'],csv:['📊','CSV'],docx:['📄','Word'],doc:['📄','Word'],pptx:['📽️','PPT'],txt:['📝','TXT']};
V10_TARGET=200*1024;   // dipakai encoder lama; v10_6.js memilih kualitas per foto
validId=function(id){id=String(id||'');return !!id&&(/^[\w-]{10,}$/.test(id)||V10_ATT_RE.test(id));};
function v10Ext(id){return ((String(id).match(/\.([a-z0-9]+)$/i)||[])[1]||'').toLowerCase();}
function v10IsFile(id){return V10_ATT_RE.test(String(id))&&!/\.(jpg|jpeg|png|webp)$/i.test(String(id));}
function v10Size2(n){n=Number(n)||0;return n>=1048576?(n/1048576).toFixed(1).replace('.',',')+' MB':Math.max(1,Math.round(n/1024))+' KB';}
function v10FileChip(id,i){var e=v10Ext(id),ic=V10_FILE_IC[e]||['📎',e.toUpperCase()];
  return '<a class="v10-file" href="'+esc(window.__dcoFileUrl?window.__dcoFileUrl(id,e==='pdf'?'':'Lampiran_'+((i||0)+1)+'.'+e):'#')+'" target="_blank" rel="noopener" title="Buka / unduh '+ic[1]+'" onclick="event.stopPropagation()">'+ic[0]+' '+ic[1]+'</a>';}

// Thumbnail: foto tampil sebagai gambar, lampiran lain sebagai tombol (📕 PDF, 📊 Excel, …)
var v10ThumbsImg=thumbs;
thumbs=function(ids,w){var list=[];(ids||[]).forEach(function(x){v10Ids(x).forEach(function(i){if(list.indexOf(i)<0)list.push(i);});});
  var imgs=list.filter(function(i){return !v10IsFile(i);}),files=list.filter(v10IsFile);
  return (imgs.length?v10ThumbsImg([imgs.join(',')],w):'')+(files.length?(imgs.length?' ':'')+files.map(v10FileChip).join(' '):'');};
// Lightbox hanya untuk foto
var v10LbOpenImg=v10LbOpen;v10LbOpen=function(list,i,caps){var L=[],C=[],j=0;(list||[]).forEach(function(x,k){if(v10IsFile(x)){if(k<i)j++;return;}L.push(x);C.push((caps||[])[k]);});
  if(v10IsFile((list||[])[i])){window.open(window.__dcoFileUrl(list[i]),'_blank','noopener');return;}if(!L.length)return;return v10LbOpenImg(L,Math.max(0,(i||0)-j),C);};

// ---------- Siapkan file: foto -> WebP/JPEG 1280px ±200 KB; PDF/Excel/CSV/Word -> dikompres (modul terpisah) ----------
function v10IsImgFile(f){return (/^image\//.test(f.type||'')&&!/svg/.test(f.type||''))||/\.(jpe?g|png|webp|gif|bmp|heic|heif)$/i.test(f.name||'');}
function v10B64(u8,mime){return new Promise(function(ok,no){var fr=new FileReader();fr.onload=function(){ok(String(fr.result));};fr.onerror=function(){no(new Error('File gagal dibaca'));};fr.readAsDataURL(new Blob([u8],{type:mime}));});}
function v10Prep(f){
  if(v10IsImgFile(f))return v10CompressP(f).then(function(d){return {dataUrl:d,before:f.size,after:Math.round((d.length-d.indexOf(',')-1)*0.75),label:'foto'};});
  if(f.size>40*1024*1024)return Promise.reject(new Error('"'+f.name+'" terlalu besar ('+v10Size2(f.size)+'). Maks 40 MB sebelum dikompres.'));
  if(!window.__dcoShrink)return Promise.reject(new Error('Lampiran file belum didukung di versi ini'));
  return window.__dcoShrink(f).then(function(r){return v10B64(r.bytes,r.mime).then(function(d){return {dataUrl:d,before:r.before,after:r.after,label:(V10_FILE_IC[r.ext]||['',r.ext.toUpperCase()])[1]+(r.note?' ('+r.note+')':'')};});});}
v10UploadMany=function(files,prefix){var ids=[],n=files.length,b=0,a=0,err=0;return files.reduce(function(p,f,i){return p.then(function(){
    toast('🗜️ Mengompres '+(n>1?(i+1)+'/'+n+' ':'')+'“'+String(f.name||'foto').slice(0,40)+'” ('+v10Size2(f.size)+')…');
    return v10Prep(f).then(function(x){toast('📤 Mengunggah '+(n>1?(i+1)+'/'+n+' · ':'')+x.label+' '+v10Size2(x.before)+' → '+v10Size2(x.after)+'…');
      return call('uploadFoto',{dataUrl:x.dataUrl,nama:prefix},true).then(function(r){ids.push(r.id);b+=x.before;a+=x.after;});});
  }).catch(function(e){err++;toast((e&&e.message)||String(e),true);});},Promise.resolve()).then(function(){
    if(ids.length)setTimeout(function(){toast('✔ '+ids.length+' lampiran tersimpan · '+v10Size2(b)+' → '+v10Size2(a)+(b>a?' (hemat '+Math.round((1-a/b)*100)+'%)':''),'ok');},err?2600:0);return ids;});};

// Tombol lampiran: Kamera + Galeri (foto) + 📎 File (PDF/Excel/Word/CSV/TXT)
var v10PhotoBtnsImg=v10PhotoBtns;
v10PhotoBtns=function(handler,opt){opt=opt||{};var h=v10PhotoBtnsImg(handler,opt);if(opt.noFile)return h;
  return h.replace(/<\/span>$/,'<label class="btn s v10-pbtn file" title="Lampirkan PDF / Excel / Word / CSV (dikompres otomatis)">📎'+(opt.icon?'':' File')+'<input type="file" accept="'+V10_ACCEPT_FILE+'" multiple data-v10="1" style="display:none" onchange="'+handler+'"></label></span>');};
function v10AddFileBtns(){document.querySelectorAll('label.v10-pbtn.gal').forEach(function(gal){
  var box=gal.parentNode;if(!box||box.querySelector('.v10-pbtn.file')||gal.closest('.dsoit,.v10-dsobtn'))return;var inp=gal.querySelector('input');if(!inp)return;
  var lb=document.createElement('label');lb.className=gal.className.replace(' gal','')+' file';lb.title='Lampirkan PDF / Excel / Word / CSV (dikompres otomatis)';
  lb.innerHTML=((gal.textContent||'').trim()==='🖼️'?'📎':'📎 File')+'<input type="file" accept="'+V10_ACCEPT_FILE+'" multiple data-v10="1" style="display:none">';
  lb.querySelector('input').setAttribute('onchange',inp.getAttribute('onchange')||'');gal.insertAdjacentElement('afterend',lb);});}
var v10EnhImg=v10EnhanceInputs;v10EnhanceInputs=function(){v10EnhImg();try{v10AddFileBtns();}catch(e){}};
// Pratinjau lampiran form Rekap Masalah / Tugas
v10RenderFotoTmp=function(){var el=$('fotoPrev');if(!el)return;var ids=v10Ids(S.fotoTmp);el.innerHTML=ids.length?ids.map(function(id){return '<span class="v10-th">'+thumbs([id],70)+'<button type="button" onclick="v10DelFotoTmp(\''+id+'\')">✕</button></span>';}).join('')+'<span class="ok"> '+ids.length+' lampiran</span>':'<span class="mu">tidak ada lampiran</span>';};

// ---------- Galeri: lampiran non-foto tampil sebagai kartu file ----------
var v10GalRenderImg=v10RenderGaleri;v10RenderGaleri=function(){var r=v10GalRenderImg.apply(this,arguments);
  document.querySelectorAll('#pGaleri figure img[data-id]').forEach(function(img){var id=img.dataset.id;if(!v10IsFile(id))return;var e=v10Ext(id),ic=V10_FILE_IC[e]||['📎',e];
    var d=document.createElement('div');d.className='v10-galfile';d.innerHTML='<span>'+ic[0]+'</span><b>'+ic[1]+'</b>';img.replaceWith(d);});return r;};

// ---------- EXPORT di semua menu: Excel / CSV / Salin ----------
function v10ExpCell(v){if(v==null)return '';if(typeof v==='object')v=JSON.stringify(v);v=String(v);
  return v.indexOf('/')>0?v.replace(V10_ATT_G,function(p){return window.__dcoFileUrl?window.__dcoFileUrl(p):p;}):v;}
var v10CsvBase=downloadCsvV6;
downloadCsvV6=function(rows,name,columns){if(!rows||!rows.length){toast('Tidak ada data untuk diekspor',true);return;}
  columns=columns||Object.keys(rows[0]);var head=columns.map(function(c){return LABEL[c]||c;}),data=rows.map(function(r){return columns.map(function(c){return v10ExpCell(r[c]);});});
  var m=document.createElement('div');m.className='v10-mdl';
  m.innerHTML='<div class="v10-mdl-box" role="dialog" aria-modal="true"><h3>⬇ Export / Salin</h3><p><b>'+esc(name)+'</b><br><span class="mu">'+rows.length+' baris · '+columns.length+' kolom</span></p>'
    +'<div class="v10-exp-prev"><table class="v10-bkt"><tr>'+head.slice(0,6).map(function(h){return '<th>'+esc(h)+'</th>';}).join('')+(head.length>6?'<th>…</th>':'')+'</tr>'
    +data.slice(0,3).map(function(r){return '<tr>'+r.slice(0,6).map(function(c){return '<td>'+esc(String(c).slice(0,40))+'</td>';}).join('')+(r.length>6?'<td>…</td>':'')+'</tr>';}).join('')+'</table></div>'
    +'<div class="v10-exp-btns"><button class="btn p" data-k="xlsx">📊 Excel (.xlsx)</button><button class="btn" data-k="csv">📄 CSV</button><button class="btn" data-k="copy">📋 Salin tabel</button></div>'
    +'<p class="mu" style="margin-top:8px">Salin = tempel langsung ke Excel, Google Sheets, atau WhatsApp. Foto & lampiran ditulis sebagai link.</p>'
    +'<div class="v10-mdl-act"><button class="btn" data-k="x">Tutup</button></div></div>';
  document.body.appendChild(m);
  function close(){document.removeEventListener('keydown',key,true);m.remove();}
  function key(e){if(e.key==='Escape'){e.preventDefault();close();}}
  document.addEventListener('keydown',key,true);
  m.addEventListener('click',function(e){var b=e.target.closest('[data-k]');if(!b){if(e.target===m)close();return;}var k=b.dataset.k;
    if(k==='x')return close();
    if(k==='xlsx'){try{window.__dcoXlsx([{name:String(name).replace(/[\[\]:*?\/\\]/g,' ').slice(0,31)||'Data',rows:[head].concat(data)}],name+'.xlsx');toast(rows.length+' baris diekspor ke Excel','ok');}catch(err){toast('Export Excel gagal: '+(err.message||err),true);}return close();}
    if(k==='csv'){v10CsvBase(data.map(function(d){var o={};columns.forEach(function(c,i){o[c]=d[i];});return o;}),name,columns);return close();}
    if(k==='copy'){var tsv=[head].concat(data).map(function(r){return r.map(function(c){return String(c).replace(/[\t\r\n]+/g,' ');}).join('\t');}).join('\n');
      v10Copy(tsv).then(function(){toast(rows.length+' baris disalin — tempel di Excel / Sheets / WA','ok');},function(){toast('Gagal menyalin; gunakan Excel / CSV',true);});return close();}});
  setTimeout(function(){var b=m.querySelector('[data-k="xlsx"]');if(b)b.focus();},30);};
function v10Copy(text){if(navigator.clipboard&&window.isSecureContext)return navigator.clipboard.writeText(text);
  return new Promise(function(ok,no){var t=document.createElement('textarea');t.value=text;t.style.position='fixed';t.style.opacity='0';document.body.appendChild(t);t.select();
    var r=false;try{r=document.execCommand('copy');}catch(e){}t.remove();r?ok():no();});}
// Tombol "Export CSV" lama di daftar Rekap Masalah / Tugas -> jendela export yang sama
exportCsv=function(onlySel){var rows=onlySel?S.rows.filter(function(r){return S.sel[r.id];}):S.rows;if(!rows||!rows.length)return toast('Tidak ada data',true);
  downloadCsvV6(rows,curType()+'_'+($('fFrom').value||'semua'),Object.keys(rows[0]));};
Object.assign(LABEL,{issue:'Issue',detail:'Detail / Kronologi',tindakLanjut:'Tindak Lanjut / Solusi',buktiSelesai:'Bukti Selesai',fotoId:'Lampiran',dibuatOleh:'Dibuat Oleh',
  updateTgl:'Update Terakhir',updateOleh:'Update Oleh',dueDate:'Due Date',tglSelesai:'Tanggal Selesai'});

// ---------- KOMPRES ULANG foto lama yang besar (Master) ----------
S.v10Rc=null;
function v10RcStart(){if(S.v10Rc&&S.v10Rc.run)return;S.v10Rc={run:true,stop:false,done:0,skip:0,saved:0,err:0,total:null};v10RcDraw();v10RcStep();}
function v10RcStop(){if(S.v10Rc){S.v10Rc.stop=true;v10RcDraw();}}
function v10RcDraw(msg){var el=$('v10Rc'),R=S.v10Rc;if(!el||!R)return;var tot=R.total||0,pr=tot?Math.min(100,Math.round((R.done+R.skip)/tot*100)):0;
  el.innerHTML='<div class="v10-sbar"><div class="v10-sbar-h"><span>'+(R.run?(R.stop?'Menghentikan…':'🗜️ Mengompres ulang foto lama…'):'✅ Selesai')+'</span><b>'+(R.done+R.skip)+(tot?' / '+tot:'')+' · hemat '+v10Size2(R.saved)+'</b></div><div class="v10-sbar-t"><i style="width:'+pr+'%"></i></div></div>'
    +'<div class="mu">'+R.done+' foto diperkecil · '+R.skip+' sudah optimal'+(R.err?' · '+R.err+' gagal':'')+(msg?' · '+esc(msg):'')+'</div>'
    +(R.run&&!R.stop?'<button class="btn s" style="margin-top:6px" onclick="v10RcStop()">⏹ Hentikan</button>':'');}
function v10RcStep(){var R=S.v10Rc;if(!R||R.stop){R.run=false;v10RcDraw();v10StorLoad();return;}
  call('recompressList',{minKb:150,limit:10},true).then(function(r){if(R.total==null)R.total=r.sisa;var items=r.items||[];
    if(!items.length){R.run=false;v10RcDraw();v10StorLoad();return;}
    return items.reduce(function(p,it){return p.then(function(){if(R.stop)return;
      return fetch(window.__dcoFileUrl(it.name)).then(function(res){if(!res.ok)throw new Error('unduh '+res.status);return res.blob();})
        .then(function(bl){return v10CompressP(bl);}).then(function(d){var after=Math.round((d.length-d.indexOf(',')-1)*0.75);
          if(after>it.size*0.85)return call('recompressSkip',{name:it.name},true).then(function(){R.skip++;});
          return call('replacePath',{old:it.name,dataUrl:d,before:it.size},true).then(function(){R.done++;R.saved+=it.size-after;});})
        .catch(function(e){R.err++;return call('recompressSkip',{name:it.name},true).catch(function(){});})
        .then(function(){v10RcDraw();});});},Promise.resolve()).then(function(){setTimeout(v10RcStep,50);});
  }).catch(function(e){R.run=false;v10RcDraw(e&&e.message||String(e));});}
var v10StorLoadLamp=v10StorLoad;v10StorLoad=function(){var r=v10StorLoadLamp.apply(this,arguments);var body=$('v10StorBody');
  if(body&&!$('v10RcBox')){var obs=new MutationObserver(function(){if(!$('v10StorBtn')||$('v10RcBox'))return;obs.disconnect();
      $('v10StorBtn').closest('.row').insertAdjacentHTML('afterend','<div id="v10RcBox" class="v10-rcbox"><div><b>🗜️ Kompres ulang foto lama</b><div class="mu">Foto lama di atas 150 KB yang masih dipakai diperkecil (1280 px, kualitas dipilih agar detail tetap jelas) lalu file lamanya dihapus. Data & link otomatis diganti ke file baru. Bisa dihentikan kapan saja.</div></div><button class="btn" onclick="v10RcStart()">Mulai kompres</button><div id="v10Rc"></div></div>');if(S.v10Rc)v10RcDraw();});
    obs.observe(body,{childList:true,subtree:true});}return r;};

// Tombol export di bilah atas
var v10BootLamp=boot;boot=function(){var r=v10BootLamp.apply(this,arguments);var b=$('topExport');if(b){b.textContent='⬇ Export';b.title='Export Excel / CSV atau salin tabel menu ini';}return r;};
