// =======================================================================
// v10.1: Backup & Hapus — konfirmasi di dalam aplikasi (tanpa prompt bawaan browser),
// arsip sebagian (data open tetap aktif), kata konfirmasi tidak peka huruf besar/kecil,
// daftar backup dengan ukuran & tombol hapus, pesan hasil yang jelas.
// =======================================================================
var V10_BK_LABEL={MASALAH:'Rekap Masalah',TUGAS:'Tugas',CEKLIS:'Checklist Harian',DSO:'Daily Store Operation',VISIT:'Visiting',VISIT_ISSUE:'Issue Visit',JADWAL:'Jadwal Visit'};
function v10Norm(s){return String(s||'').trim().toUpperCase().replace(/\s+/g,' ');}
function v10Size(n){n=Number(n)||0;return n>=1048576?(n/1048576).toFixed(1)+' MB':Math.max(1,Math.round(n/1024))+' KB';}
function v10Sum(o){return Object.keys(o||{}).reduce(function(a,k){return a+(Number(o[k])||0);},0);}

// Modal konfirmasi: o={title,html,okText,okClass,cancelText,input:{label,match},check,noCancel} -> Promise<boolean>
function v10Modal(o){return new Promise(function(res){
  var m=document.createElement('div');m.className='v10-mdl';
  m.innerHTML='<div class="v10-mdl-box" role="dialog" aria-modal="true"><h3>'+esc(o.title||'')+'</h3><div class="v10-mdl-body">'+(o.html||'')+'</div>'
   +(o.input?'<label class="v10-mdl-lb">'+esc(o.input.label)+'</label><input class="v10-mdl-in" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" placeholder="'+esc(o.input.match)+'">':'')
   +(o.check?'<label class="v10-mdl-ck"><input type="checkbox"> <span>'+esc(o.check)+'</span></label>':'')
   +'<div class="v10-mdl-act">'+(o.noCancel?'':'<button class="btn" data-x="0">'+esc(o.cancelText||'Batal')+'</button>')+'<button class="btn '+(o.okClass||'p')+'" data-x="1">'+esc(o.okText||'Lanjutkan')+'</button></div></div>';
  document.body.appendChild(m);
  var inp=m.querySelector('.v10-mdl-in'),ck=m.querySelector('.v10-mdl-ck input'),ok=m.querySelector('[data-x="1"]');
  function valid(){var v=true;if(inp)v=v10Norm(inp.value)===o.input.match;if(ck)v=v&&ck.checked;ok.disabled=!v;return v;}
  function close(r){if(r&&o.onOk)o.onOk(m);document.removeEventListener('keydown',key,true);m.remove();res(r);}
  function key(e){if(e.key==='Escape'){e.preventDefault();close(false);}else if(e.key==='Enter'&&inp&&document.activeElement===inp&&valid()){e.preventDefault();close(true);}}
  if(inp)inp.addEventListener('input',valid);if(ck)ck.addEventListener('change',valid);valid();
  m.addEventListener('click',function(e){var b=e.target.closest('[data-x]');if(b){if(b.disabled)return;close(b.dataset.x==='1');}else if(e.target===m&&!o.noCancel)close(false);});
  document.addEventListener('keydown',key,true);
  setTimeout(function(){(inp||ok).focus();},30);
});}

function v10BkRange(from,to){return from||to?((from?fmtTgl(from):'awal')+' s/d '+(to?fmtTgl(to):'hari ini')):'<b>Semua waktu</b>';}
function v10BkTable(counts,extra){var ks=Object.keys(counts||{}).filter(function(k){return counts[k]||(extra&&extra[k]);});
  if(!ks.length)return '';
  return '<table class="v10-bkt"><tr><th>Data</th><th>Baris</th>'+(extra?'<th>'+esc(extra._label)+'</th>':'')+'</tr>'+ks.map(function(k){return '<tr><td>'+esc(V10_BK_LABEL[k]||k)+'</td><td>'+(counts[k]||0)+'</td>'+(extra?'<td>'+(extra[k]||0)+'</td>':'')+'</tr>';}).join('')+'</table>';}
function v10BkCheckRange(from,to){if(from&&to&&from>to){toast('Tanggal "Dari" tidak boleh melewati "Sampai"',true);return false;}return true;}

previewBackup=function(danger){var pre=danger?'w':'bk',scope=$(pre+'Scope').value,from=$(pre+'From').value,to=$(pre+'To').value;
  if(!v10BkCheckRange(from,to))return Promise.resolve(null);
  return call('archivePreview',{scope:scope,from:from,to:to}).then(function(p){var open=v10Sum(p.blocked);
    v10Modal({title:'Pratinjau data '+(danger?'yang akan dihapus':'backup'),noCancel:true,okText:'Tutup',
      html:'<p class="mu">Rentang: '+v10BkRange(from,to)+'</p>'+(p.total?v10BkTable(p.counts):'<p>Tidak ada data pada rentang ini.</p>')
        +'<p><b>Total: '+p.total+' baris</b>'+(open?' · '+open+' masalah/issue masih open':'')+'</p>'});return p;});};

doBackup=function(){var scope=$('bkScope').value,from=$('bkFrom').value,to=$('bkTo').value,hapus=$('bkHapus').value==='1',allTime=!from&&!to;
  if(!v10BkCheckRange(from,to))return;
  call('archivePreview',{scope:scope,from:from,to:to}).then(function(p){
    if(!p||!p.total)return toast('Tidak ada data pada rentang tersebut',true);
    var open=v10Sum(p.blocked);
    var html='<p class="mu">Rentang: '+v10BkRange(from,to)+'</p>'+v10BkTable(p.counts)+'<p><b>Total: '+p.total+' baris</b></p>';
    var hapusFoto=false;
    if(hapus){html+='<div class="v10-msg warn">Setelah file backup dibuat &amp; diverifikasi, data di atas <b>dihapus dari aplikasi</b> (diarsipkan).</div>'
      +'<label class="v10-mdl-opt"><input type="checkbox" id="v10BkFoto"> <span><b>Hapus juga foto bukti dari storage</b> (hemat ruang). Bila tidak dicentang, foto disimpan agar link foto di file backup tetap bisa dibuka; foto ikut terhapus saat file backup dihapus.</span></label>';
      if(open)html+='<div class="v10-msg info">'+open+' masalah/issue masih <b>open</b> → tetap di aplikasi (tidak diarsipkan), tetapi ikut tersalin di file backup. Visit yang issue-nya masih open juga tetap aktif.</div>';}
    else html+='<div class="v10-msg ok">Mode salin: data di aplikasi <b>tidak berubah</b>.</div>';
    return v10Modal({title:hapus?'Backup & arsipkan data?':'Buat backup data?',html:html,okText:hapus?'Backup & arsipkan':'Buat backup',okClass:hapus?'r':'p',
      input:hapus&&allTime?{label:'Semua waktu akan diarsipkan. Ketik ARSIP untuk melanjutkan:',match:'ARSIP'}:null,
      onOk:function(m){var c=m.querySelector('#v10BkFoto');hapusFoto=!!(c&&c.checked);}}).then(function(ok){
      if(!ok)return;S.v10BusyMsg='Membuat & memverifikasi backup…';
      return call('backup',{scope:scope,from:from,to:to,hapus:hapus,skipOpen:true,hapusFoto:hapusFoto}).then(function(out){
        if(out.id&&window.__dcoBackup)window.__dcoBackup(out.id);
        v10BackupDone(out);renderSet();loadNotif();});
    });
  }).catch(function(){});};

function v10BackupDone(out){var del=v10Sum(out.deleted),kept=v10Sum(out.kept);
  var html='<p><b>'+esc(out.nama)+'</b><br><span class="mu">'+v10Size(out.size)+' · tersimpan di database & diunduh sebagai file .xlsx</span></p>'+v10BkTable(out.counts,out.dihapus?Object.assign({_label:'Diarsipkan'},out.deleted):null);
  if(out.dihapus)html+='<div class="v10-msg '+(del?'ok':'info')+'">'+(del?del+' baris diarsipkan (dihapus dari aplikasi).':'Tidak ada baris yang diarsipkan.')+(kept?' '+kept+' data masih open tetap aktif.':'')
    +(out.fotoDihapus?' '+out.fotoDihapus+' foto dihapus dari storage.':out.fotoDisimpan?' '+out.fotoDisimpan+' foto disimpan untuk file backup.':'')+'</div>';
  else html+='<div class="v10-msg ok">Data aktif tetap tersedia di aplikasi.</div>';
  html+='<p class="mu" style="margin-top:8px">File tidak terunduh? Tekan <b>Unduh ulang</b> atau buka dari Daftar backup.</p>';
  v10Modal({title:'✅ Backup berhasil diverifikasi',html:html,okText:'⬇ Unduh ulang',okClass:'',cancelText:'Tutup'}).then(function(again){if(again&&window.__dcoBackup)window.__dcoBackup(out.id);});}

wipe=function(){var scope=$('wScope').value,from=$('wFrom').value,to=$('wTo').value,typed=v10Norm($('wConfirm').value),allTime=!from&&!to,foto=true;
  if(!v10BkCheckRange(from,to))return;
  if(typed!=='HAPUS PERMANEN'){toast('Ketik HAPUS PERMANEN di kolom konfirmasi',true);$('wConfirm').focus();return;}
  call('archivePreview',{scope:scope,from:from,to:to}).then(function(p){
    if(!p||!p.total)return toast('Tidak ada data yang bisa dihapus pada rentang tersebut',true);
    var html='<p class="mu">Rentang: '+v10BkRange(from,to)+'</p>'+v10BkTable(p.counts)+'<p><b>Total: '+p.total+' baris</b></p>'
      +'<div class="v10-msg bad">Dihapus <b>permanen tanpa backup</b> dan tidak bisa dipulihkan. '+(foto?'Foto bukti ikut dihapus.':'Foto bukti tidak dihapus.')+'</div>';
    return v10Modal({title:'Hapus permanen '+p.total+' baris?',html:html,okText:'Hapus permanen',okClass:'r',
      check:allTime?'Saya paham SEMUA WAKTU untuk data ini akan dihapus':'Saya paham data tidak bisa dipulihkan'}).then(function(ok){
      if(!ok)return;S.v10BusyMsg='Menghapus data…';
      return call('wipe',{scope:scope,from:from,to:to,hapusFoto:foto,confirm:'HAPUS PERMANEN',allTime:allTime}).then(function(r){
        toast(r.jumlah+' baris dihapus'+(foto?' · '+(r.fotoTrashed||0)+' foto dihapus':''),'ok');
        if(foto&&r.fotoErrors)setTimeout(function(){toast(r.fotoErrors+' foto tidak bisa dihapus dari Storage (data tetap terhapus)',true);},2600);
        $('wConfirm').value='';renderSet();});
    });
  }).catch(function(){});};

function v10BkList(){var el=$('v10BkList');if(!el)return;
  call('backupList',{},true).then(function(l){if(!el.isConnected)return;
    el.innerHTML=l.length?'<table class="v10-bkt"><tr><th>Tanggal</th><th>File</th><th>Ukuran</th><th></th></tr>'+l.map(function(b){var i=b.info||{},mode=i.mode==='ARSIP'?'<span class="pill r">arsip</span>':'<span class="pill g">salin</span>';
      return '<tr><td style="white-space:nowrap">'+esc(b.tgl)+'</td><td><a href="'+esc(b.url)+'">'+esc(b.nama)+'</a> '+mode+(b.oleh?'<div class="mu">oleh '+esc(b.oleh)+(i.total?' · '+i.total+' baris':'')+'</div>':'')+'</td><td style="white-space:nowrap">'+v10Size(b.size)+'</td>'
        +'<td style="white-space:nowrap"><button class="btn s" onclick="window.__dcoBackup('+Number(b.id)+')">⬇ Unduh</button> <button class="btn s r" onclick="v10BkDel('+Number(b.id)+')" title="Hapus file backup">✕</button></td></tr>';}).join('')+'</table>'
      :'<span class="mu">Belum ada backup</span>';
  }).catch(function(e){if(el.isConnected)el.innerHTML='<span class="mu">Daftar backup gagal dimuat: '+esc(e&&e.message||e)+'</span>';});}
function v10BkDel(id){v10Modal({title:'Hapus file backup ini?',html:'<p>File backup dihapus dari database, dan foto bukti milik arsip ini (yang tidak dipakai data aktif) ikut dihapus dari storage. Data aktif di aplikasi tidak berubah. Pastikan file .xlsx sudah Anda simpan bila masih dibutuhkan.</p>',okText:'Hapus file',okClass:'r'}).then(function(ok){
  if(!ok)return;call('backupDelete',{id:id}).then(function(){toast('File backup dihapus','ok');v10BkList();setTimeout(v10StorLoad,3500);}).catch(function(){});});}

var v10RenderSetBase=renderSet;
renderSet=function(){v10RenderSetBase.apply(this,arguments);if(S.setTab!=='backup')return;
  var c=$('wConfirm');if(c){c.setAttribute('autocomplete','off');c.setAttribute('autocapitalize','characters');c.setAttribute('spellcheck','false');
    var lb=c.parentNode.querySelector('label');if(lb)lb.textContent='Ketik HAPUS PERMANEN';}
  var old=$('bkList');if(old&&!$('v10BkList')){old.style.display='none';old.insertAdjacentHTML('afterend','<div id="v10BkList" class="mu">memuat…</div>');}
  var wf=$('wFoto');if(wf){wf.value='1';wf.parentNode.style.display='none';}
  var w=$('wConfirm');if(w&&!$('v10WNote')){var card=w.closest('.card');if(card)card.insertAdjacentHTML('beforeend','<div id="v10WNote" class="mu" style="margin-top:6px">Data dihapus permanen dari database, foto buktinya ikut dihapus dari storage.</div>');}
  var bs=$('bkScope');if(bs&&!$('v10Stor')){var c1=bs.closest('.card');if(c1)c1.insertAdjacentHTML('beforebegin',v10StorCard());}
  v10BkList();v10StorLoad();};

// ---------- v10.2: Penyimpanan (Storage) & Database ----------
var V10_CAP={storage:1073741824,db:524288000};   // kuota paket Free Supabase: 1 GB file, 500 MB database
function v10MB(b){b=Number(b)||0;return b>=1073741824?(b/1073741824).toFixed(2)+' GB':b>=1048576?(b/1048576).toFixed(1)+' MB':Math.max(0,Math.round(b/1024))+' KB';}
function v10SBar(label,used,cap){var pct=Math.min(100,Math.round((Number(used)||0)/cap*100));
  return '<div class="v10-sbar"><div class="v10-sbar-h"><span>'+label+'</span><b>'+v10MB(used)+' / '+v10MB(cap)+' · '+pct+'%</b></div><div class="v10-sbar-t"><i class="'+(pct>=90?'bad':pct>=70?'warn':'')+'" style="width:'+pct+'%"></i></div></div>';}
function v10StorCard(){return '<div class="card" id="v10Stor"><h3>💾 Penyimpanan (Storage) &amp; Database</h3><div id="v10StorBody" class="mu">memuat…</div></div>';}
function v10StorLoad(){var el=$('v10StorBody');if(!el)return;
  call('storageUsage',{},true).then(function(u){if(!el.isConnected)return;S.v10Stor=u;var f=u.foto||{},bk=u.backups||{},tot=0,legacy=null;
    (u.buckets||[]).forEach(function(b){tot+=Number(b.bytes)||0;if(b.bucket==='store-evidence')legacy=b;});
    var h=v10SBar('File storage (semua bucket)',tot,V10_CAP.storage)+v10SBar('Database',u.db_bytes,V10_CAP.db);
    h+='<table class="v10-bkt" style="margin-top:10px"><tr><th>Foto aplikasi (bucket dco-foto)</th><th>File</th><th>Ukuran</th></tr>'
      +'<tr><td>✅ Dipakai data aktif</td><td>'+(f.used_files||0)+'</td><td>'+v10MB(f.used_bytes)+'</td></tr>'
      +'<tr><td>🗄 Disimpan untuk file backup arsip</td><td>'+(f.kept_files||0)+'</td><td>'+v10MB(f.kept_bytes)+'</td></tr>'
      +'<tr><td><b>🧹 Foto yatim — tidak dipakai, siap dibersihkan</b></td><td><b>'+(f.orphan_files||0)+'</b></td><td><b>'+v10MB(f.orphan_bytes)+'</b></td></tr>'
      +(f.recent_files?'<tr><td class="mu">Baru diunggah (&lt; 1 jam, belum disimpan ke data)</td><td>'+f.recent_files+'</td><td></td></tr>':'')
      +(u.gc_queue?'<tr><td class="mu">Antrean hapus otomatis</td><td>'+u.gc_queue+'</td><td></td></tr>':'')+'</table>';
    var other=(u.buckets||[]).filter(function(b){return b.bucket!=='dco-foto';});
    if(other.length)h+='<table class="v10-bkt"><tr><th>Bucket lain</th><th>File</th><th>Ukuran</th><th></th></tr>'+other.map(function(b){return '<tr><td>'+esc(b.bucket)+(b.bucket==='store-evidence'?'<div class="mu">foto aplikasi versi lama (sebelum v9) — tidak dipakai aplikasi ini</div>':'<div class="mu">bukan milik aplikasi ini — tidak disentuh</div>')+'</td><td>'+b.files+'</td><td>'+v10MB(b.bytes)+'</td><td>'+(b.bucket==='store-evidence'&&b.files?'<button class="btn s r" onclick="v10StorLegacy()">Kosongkan</button>':'')+'</td></tr>';}).join('')+'</table>';
    h+='<div class="row" style="margin-top:10px;align-items:center"><div style="flex:0"><button class="btn p" id="v10StorBtn" onclick="v10StorClean()">🧹 Bersihkan storage sekarang</button></div><div style="flex:0"><button class="btn" onclick="v10StorLoad()">↻ Hitung ulang</button></div>'
      +'<div class="mu" style="flex:1 1 260px">Backup tersimpan: '+(bk.count||0)+' file ('+v10MB(bk.bytes)+') — hapus file backup lama di Daftar backup untuk mengurangi Database.</div></div>'
      +'<div class="v10-msg info">Menghapus data di aplikasi kini otomatis menghapus foto buktinya dari storage. Angka di dashboard Supabase diperbarui berkala (bisa beberapa jam); ruang Database dari data yang dihapus dipakai ulang otomatis sehingga angkanya tidak langsung turun.</div>';
    el.innerHTML=h;
  }).catch(function(e){if(!el.isConnected)return;var m=String(e&&e.message||e),lama=/terlalu lama|timeout/i.test(m),belum=/belum terpasang|Could not find/i.test(m);
    el.innerHTML='<div class="v10-msg '+(lama||belum?'warn':'bad')+'">Pemakaian storage belum bisa dihitung. '+(lama||belum?'Jalankan (ulang) file <b>supabase/migrations/20261208_010_v10_2_storage.sql</b> dari paket terbaru (v10.3) di Supabase SQL Editor, lalu tekan Hitung ulang.':'')+'<div class="mu" style="margin-top:4px">'+esc(m)+'</div></div><div style="margin-top:8px"><button class="btn" onclick="v10StorLoad()">↻ Hitung ulang</button></div>';});}
function v10StorClean(){var f=(S.v10Stor&&S.v10Stor.foto)||{},bk=(S.v10Stor&&S.v10Stor.backups)||{};
  v10Modal({title:'Bersihkan storage?',okText:'Bersihkan',html:'<p>Yang dihapus hanya foto <b>yatim</b>: tidak dipakai data mana pun dan bukan milik file backup arsip (upload yang batal, foto yang sudah diganti / di-✕, sisa data yang sudah dihapus).</p>'
    +'<p><b>Perkiraan: '+(f.orphan_files||0)+' foto · '+v10MB(f.orphan_bytes)+'</b></p>'+((bk.perlu_daftar||[]).length?'<p class="mu">'+bk.perlu_daftar.length+' file backup lama diperiksa dulu agar foto arsipnya tetap aman.</p>':'')}).then(function(ok){
    if(!ok)return;S.v10BusyMsg='Membersihkan storage…';
    return call('storageClean',{}).then(function(r){
      v10Modal({title:r.error?'⚠️ Pembersihan belum tuntas':'✅ Storage dibersihkan',noCancel:true,okText:'Tutup',html:'<p><b>'+r.deleted+' file foto dihapus</b>'+(r.bytes?' (± '+v10MB(r.bytes)+')':'')+'.</p>'
        +(r.registered?'<p class="mu">'+r.registered+' file backup lama didaftarkan fotonya.</p>':'')+(r.error?'<div class="v10-msg bad">'+esc(r.error)+'</div>':'')});v10StorLoad();});
  }).catch(function(){});}
function v10StorLegacy(){var b=((S.v10Stor&&S.v10Stor.buckets)||[]).filter(function(x){return x.bucket==='store-evidence';})[0]||{};
  v10Modal({title:'Kosongkan bucket lama "store-evidence"?',okText:'Kosongkan',okClass:'r',input:{label:'Ketik HAPUS BUCKET LAMA untuk melanjutkan:',match:'HAPUS BUCKET LAMA'},
    html:'<p>Bucket ini berisi <b>'+(b.files||0)+' file ('+v10MB(b.bytes)+')</b> dari aplikasi versi lama (sebelum v9). Aplikasi sekarang tidak memakainya.</p><div class="v10-msg bad">File dihapus permanen. Unduh dulu dari dashboard Supabase bila masih diperlukan.</div>'}).then(function(ok){
    if(!ok)return;S.v10BusyMsg='Mengosongkan bucket lama…';
    return call('storageLegacy',{confirm:'HAPUS BUCKET LAMA'}).then(function(r){toast(r.deleted+' file bucket lama dihapus ('+v10MB(r.bytes)+')',r.error?true:'ok');if(r.error)setTimeout(function(){toast(r.error,true);},2600);v10StorLoad();});
  }).catch(function(){});}
