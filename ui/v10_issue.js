// =======================================================================
// v10.4: menu ISSUE SPV — issue di luar visit yang diinput SPV / Master (toko tidak melihat menu ini)
// =======================================================================
V10_IC.isu='<path d="M12 9v4"/><path d="M12 17h.01"/><path d="M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z"/>';
(function(){var ix=function(id){for(var i=0;i<NAV.length;i++)if(NAV[i][0]===id)return i;return -1;};
  NAV.splice(ix('issues')+1,0,['isu','Issue SPV',V10_IC.isu,'mgr','#dc2626,#f97316']);
  TITLE.isu='Issue SPV — di luar Visit';SHORT.isu='Issue SPV';
  document.querySelector('main').insertAdjacentHTML('beforeend','<section id="pIsu" class="hid"></section>');})();
S.isu={f:{toko:'SEMUA',status:'OPEN',prioritas:'SEMUA',kategori:'SEMUA',week:'',from:'',to:'',q:''},rows:[],form:null};

var v10GoIsu=go;go=function(t){$('pIsu').classList.add('hid');if(t!=='isu'||!S.me||!isMgr())return v10GoIsu.apply(this,arguments);
  S.tab=t;S.sel={};$('pageTitle').textContent=TITLE[t];document.querySelectorAll('[data-t]').forEach(function(b){b.classList.toggle('on',b.dataset.t===t);});
  ['pDash','pCeklis','pDso','pList','pVisit','pIssues','pJadwal','pRutin','pSet','filterCard','pAnalitik','pGaleri'].forEach(function(id){if($(id))$(id).classList.add('hid');});
  document.querySelectorAll('.onlyMs').forEach(function(e){e.classList.add('hid');});$('pIsu').classList.remove('hid');window.scrollTo(0,0);refresh();};
var v10RefreshIsu=refresh;refresh=function(){if(S.tab==='isu')return v10IsuLoad();return v10RefreshIsu.apply(this,arguments);};
var v10ExportIsu=exportActive;exportActive=function(){if(S.tab!=='isu')return v10ExportIsu.apply(this,arguments);
  return call('exportData',{module:'ISSUE',filter:v10IsuFilter()}).then(function(d){downloadCsvV6(d.rows,'ISSUE_SPV_'+S.meta.today,['id','tanggal','toko','kategori','issue','detail','prioritas','pic','dueDate','status','tindakLanjut','tglSelesai','fotoId','buktiSelesai','dibuatOleh','updateTgl','updateOleh']);}).catch(function(){});};

function v10IsuFilter(){var f=Object.assign({},S.isu.f);if(f.week){var r=v10WeekRange(f.week);f.from=r.from;f.to=r.to;}delete f.week;return f;}
function v10IsuSet(k,v){S.isu.f[k]=v;if(k==='week'&&v){S.isu.f.from='';S.isu.f.to='';}if((k==='from'||k==='to')&&v)S.isu.f.week='';v10IsuLoad();}
function v10IsuLoad(){var el=$('pIsu');if(!el)return;if(!S.isu.rows.length)el.innerHTML=v10IsuHead()+'<div class="card"><div class="skel"></div><div class="skel"></div></div>';
  return call('isuList',{filter:v10IsuFilter()}).then(function(rows){S.isu.rows=rows||[];v10IsuRender();}).catch(function(e){el.innerHTML=v10IsuHead()+'<div class="card empty">Issue SPV belum bisa dimuat. Jalankan <b>supabase/migrations/20261209_011_v10_4_issue_lampiran.sql</b> di Supabase SQL Editor.<div class="mu">'+esc(e&&e.message||e)+'</div></div>';});}
function v10Opt(list,sel,first){return (first?'<option value="'+esc(first[0])+'">'+esc(first[1])+'</option>':'')+list.map(function(x){var v=Array.isArray(x)?x[0]:x,l=Array.isArray(x)?x[1]:x;return '<option value="'+esc(v)+'"'+(v===sel?' selected':'')+'>'+esc(l)+'</option>';}).join('');}
function v10IsuHead(){var f=S.isu.f,c=cfg();
  return '<div class="card v10-isu-bar"><div class="row">'
    +'<div><label>Toko</label><select onchange="v10IsuSet(\'toko\',this.value)">'+v10Opt(S.meta.toko,f.toko,['SEMUA','Semua toko'])+'</select></div>'
    +'<div><label>Status</label><select onchange="v10IsuSet(\'status\',this.value)">'+v10Opt([['OPEN','Belum selesai'],['OVERDUE','Terlambat (lewat due date)'],['SEMUA','Semua status']].concat(c.status),f.status)+'</select></div>'
    +'<div><label>Prioritas</label><select onchange="v10IsuSet(\'prioritas\',this.value)">'+v10Opt(c.prioritas,f.prioritas,['SEMUA','Semua'])+'</select></div>'
    +'<div><label>Kategori</label><select onchange="v10IsuSet(\'kategori\',this.value)">'+v10Opt(c.kategori,f.kategori,['SEMUA','Semua'])+'</select></div>'
    +'<div><label>Week</label>'+v10WeekSel('',f.week,'v10IsuSet(\'week\',this.value)','Semua minggu')+'</div>'
    +'<div><label>Dari</label><input type="date" value="'+esc(f.from)+'" onchange="v10IsuSet(\'from\',this.value)"></div>'
    +'<div><label>Sampai</label><input type="date" value="'+esc(f.to)+'" onchange="v10IsuSet(\'to\',this.value)"></div>'
    +'<div style="flex:1 1 180px"><label>Cari</label><input placeholder="Issue, toko, PIC…" value="'+esc(f.q)+'" onkeydown="if(event.key===\'Enter\')v10IsuSet(\'q\',this.value)" onchange="v10IsuSet(\'q\',this.value)"></div>'
    +'</div><div class="row v10-isu-act"><div style="flex:0"><button class="btn p" id="v10IsuAdd" onclick="v10IsuForm()">＋ Tambah Issue</button></div><div style="flex:0"><button class="btn" onclick="exportActive()">⬇ Export / Salin</button></div>'
    +'<div class="mu" style="flex:1 1 240px">Issue di luar visit (temuan harian, eskalasi ke HRD / GA / IT / Finance, keluhan pelanggan, dll.). Lampiran foto, PDF, Excel, Word — dikompres otomatis.</div></div></div>';}
function v10IsuRender(){var rows=S.isu.rows,td=S.meta.today,el=$('pIsu');
  var open=rows.filter(function(r){return r.status!=='Selesai'&&r.status!=='Dibatalkan';}),over=open.filter(function(r){return r.dueDate&&r.dueDate<td;}),
      hi=open.filter(function(r){return r.prioritas==='Kritis'||r.prioritas==='Tinggi';}),done=rows.filter(function(r){return r.status==='Selesai';});
  var h=v10IsuHead()+'<div class="v6-overview" style="margin-bottom:12px">'+v6Stat('Issue ditampilkan',rows.length,'#6366f1')+v6Stat('Belum selesai',open.length,'#f59e0b')+v6Stat('Terlambat',over.length,'#dc2626')+v6Stat('Kritis / Tinggi',hi.length,'#db2777')+v6Stat('Selesai',done.length,'#10b981')+'</div>';
  if(!rows.length){el.innerHTML=h+'<div class="card empty">Belum ada issue untuk filter ini. Tekan <b>＋ Tambah Issue</b> untuk mencatat issue baru.</div>';return;}
  h+='<div class="card tbl" style="padding:0"><table><thead><tr><th>ID / Tgl</th><th>Toko</th><th>Issue</th><th>PIC</th><th>Due date</th><th>Prioritas</th><th>Status</th><th>Lampiran</th><th>Aksi</th></tr></thead><tbody>';
  rows.slice(0,300).forEach(function(r,i){var late=r.dueDate&&r.dueDate<td&&r.status!=='Selesai'&&r.status!=='Dibatalkan';
    h+='<tr><td><b>'+esc(r.id)+'</b><div class="mu">'+fmtTgl(r.tanggal)+'</div></td><td>'+esc(r.toko)+'<div class="mu">'+esc(r.kategori||'')+'</div></td>'
      +'<td style="min-width:260px"><b>'+esc(r.issue)+'</b>'+(r.detail?'<div class="mu">'+esc(r.detail)+'</div>':'')+(r.tindakLanjut?'<div class="v10-isu-tl">↳ '+esc(r.tindakLanjut)+'</div>':'')+'<div class="mu">oleh '+esc(r.dibuatOleh||'—')+'</div></td>'
      +'<td>'+esc(r.pic||'—')+'</td><td class="'+(late?'late':'')+'">'+(r.dueDate?fmtTgl(r.dueDate):'—')+(late?'<div class="mu">terlambat '+daysBetween(r.dueDate,td)+' hr</div>':'')+'</td>'
      +'<td>'+bdg(r.prioritas)+'</td><td>'+bdg(r.status)+(r.tglSelesai?'<div class="mu">'+fmtTgl(r.tglSelesai)+'</div>':'')+'</td>'
      +'<td style="min-width:120px">'+thumbs([r.fotoId],34)+(r.buktiSelesai?'<div class="mu" style="margin-top:4px">Bukti selesai:</div>'+thumbs([r.buktiSelesai],34):'')+'</td>'
      +'<td style="white-space:nowrap"><button class="btn s o" onclick="v10IsuForm('+i+')">✏️ Edit</button> <button class="btn s r" onclick="v10IsuDel('+i+')" title="Hapus">✕</button></td></tr>';});
  h+='</tbody></table></div>'+(rows.length>300?'<p class="mu">Menampilkan 300 dari '+rows.length+' — persempit filter atau gunakan Export.</p>':'');
  el.innerHTML=h;}
function daysBetween(a,b){return Math.round((Date.parse(b+'T00:00:00Z')-Date.parse(a+'T00:00:00Z'))/864e5);}

// ---------- Form tambah / ubah ----------
function v10IsuForm(i){var r=i==null?null:S.isu.rows[i],c=cfg(),td=S.meta.today;
  S.isu.form={id:r?r.id:'',fotoId:r?r.fotoId:'',buktiSelesai:r?r.buktiSelesai:''};
  var m=document.createElement('div');m.className='v10-mdl';m.id='v10IsuMdl';
  m.innerHTML='<div class="v10-mdl-box v10-isu-form" role="dialog" aria-modal="true"><h3>'+(r?'✏️ Ubah '+esc(r.id):'＋ Issue baru')+'</h3><div class="v10-isu-grid">'
    +'<div><label>Tanggal *</label><input type="date" id="iTgl" max="'+td+'" value="'+esc(r?r.tanggal:td)+'"></div>'
    +'<div><label>Toko *</label><select id="iToko">'+v10Opt(['SEMUA (umum / semua toko)'].concat(S.meta.toko).map(function(x){return x.indexOf('SEMUA')===0?['SEMUA',x]:x;}),r?r.toko:'',['','— pilih toko —'])+'</select></div>'
    +'<div><label>Kategori</label><select id="iKat">'+v10Opt(c.kategori,r?r.kategori:c.kategori[0])+'</select></div>'
    +'<div><label>Prioritas</label><select id="iPrio">'+v10Opt(c.prioritas,r?r.prioritas:'Sedang')+'</select></div>'
    +'<div class="full"><label>Issue *</label><input id="iIssue" maxlength="300" placeholder="Contoh: AC area kasir mati sejak pagi" value="'+esc(r?r.issue:'')+'"></div>'
    +'<div class="full"><label>Detail / kronologi</label><textarea id="iDetail" rows="2" placeholder="Apa yang terjadi, dampak ke operasional / pelanggan…">'+esc(r?r.detail:'')+'</textarea></div>'
    +'<div><label>PIC / Departemen</label><input id="iPic" list="v10PicList" placeholder="mis. GA, HRD, IT, Kepala Toko" value="'+esc(r?r.pic:'')+'"><datalist id="v10PicList">'+['GA','HRD','IT','Finance','Merchandise','Warehouse','Marketing','SPV Area','Kepala Toko'].map(function(x){return '<option value="'+x+'">';}).join('')+'</datalist></div>'
    +'<div><label>Due date</label><input type="date" id="iDue" value="'+esc(r?r.dueDate:'')+'"></div>'
    +'<div><label>Status</label><select id="iStatus">'+v10Opt(c.status,r?r.status:'Open')+'</select></div>'
    +'<div class="full"><label>Tindak lanjut / solusi</label><textarea id="iTl" rows="2" placeholder="Langkah yang diambil / rencana penyelesaian…">'+esc(r?r.tindakLanjut:'')+'</textarea></div>'
    +'<div class="full"><label>Lampiran issue (foto / PDF / Excel / Word)</label><div id="iFoto" class="v10-isu-att"></div>'+v10PhotoBtns('v10IsuUp(\'fotoId\',this)')+'</div>'
    +'<div class="full"><label>Bukti penyelesaian</label><div id="iBukti" class="v10-isu-att"></div>'+v10PhotoBtns('v10IsuUp(\'buktiSelesai\',this)')+'</div>'
    +'</div><div class="v10-mdl-act"><button class="btn" data-x="0">Batal</button><button class="btn p" data-x="1" id="iSave">💾 Simpan</button></div></div>';
  document.body.appendChild(m);v10IsuAtt();
  m.addEventListener('click',function(e){var b=e.target.closest('[data-x]');if(!b)return;if(b.dataset.x==='0'){if(S.isu.up&&!confirm('Lampiran sedang diunggah. Tutup?'))return;m.remove();return;}v10IsuSave();});
  setTimeout(function(){var e=$(r?'iTl':'iToko');if(e)e.focus();},40);}
function v10IsuAtt(){var F=S.isu.form;if(!F)return;[['fotoId','iFoto'],['buktiSelesai','iBukti']].forEach(function(x){var el=$(x[1]);if(!el)return;var ids=v10Ids(F[x[0]]);
  el.innerHTML=ids.length?ids.map(function(id){return '<span class="v10-th">'+thumbs([id],56)+'<button type="button" title="Hapus lampiran" onclick="v10IsuDelAtt(\''+x[0]+'\',\''+id+'\')">✕</button></span>';}).join(''):'<span class="mu">belum ada</span>';});}
function v10IsuDelAtt(k,id){S.isu.form[k]=v10Ids(S.isu.form[k]).filter(function(x){return x!==id;}).join(',');v10IsuAtt();}
function v10IsuUp(k,inp){var files=v10Files(inp);if(!files.length)return;S.isu.up=(S.isu.up||0)+1;$('iSave').disabled=true;
  v10UploadMany(files,'ISSUE_SPV').then(function(ids){if(S.isu.form&&ids.length)S.isu.form[k]=v10Join(S.isu.form[k],ids.join(','),12);v10IsuAtt();})
    .then(function(){S.isu.up--;if($('iSave'))$('iSave').disabled=S.isu.up>0;});}
function v10IsuSave(){var F=S.isu.form,d={id:F.id,tanggal:$('iTgl').value,toko:$('iToko').value,kategori:$('iKat').value,prioritas:$('iPrio').value,issue:$('iIssue').value.trim(),
    detail:$('iDetail').value.trim(),pic:$('iPic').value.trim(),dueDate:$('iDue').value,status:$('iStatus').value,tindakLanjut:$('iTl').value.trim(),fotoId:F.fotoId||'',buktiSelesai:F.buktiSelesai||''};
  if(!d.toko)return toast('Pilih toko',true);if(!d.issue)return toast('Isi issue',true);if(!d.tanggal)return toast('Isi tanggal',true);
  if(d.dueDate&&d.dueDate<d.tanggal)return toast('Due date tidak boleh sebelum tanggal issue',true);
  $('iSave').disabled=true;call('isuSave',{data:d}).then(function(r){toast((F.id?'Issue diperbarui: ':'Issue tersimpan: ')+r.id,'ok');var m=$('v10IsuMdl');if(m)m.remove();S.isu.form=null;v10IsuLoad();})
    .catch(function(){if($('iSave'))$('iSave').disabled=false;});}
function v10IsuDel(i){var r=S.isu.rows[i];v10Modal({title:'Hapus '+r.id+'?',okText:'Hapus',okClass:'r',html:'<p><b>'+esc(r.issue)+'</b><br><span class="mu">'+esc(r.toko)+' · '+fmtTgl(r.tanggal)+'</span></p><div class="v10-msg bad">Issue & lampirannya dihapus permanen dari database dan storage.</div>'})
  .then(function(ok){if(!ok)return;return call('isuHapus',{id:r.id}).then(function(){toast(r.id+' dihapus','ok');v10IsuLoad();});}).catch(function(){});}

// Backup / Arsip / Hapus: tambah pilihan "Issue SPV"
var v10RenderSetIsu=renderSet;renderSet=function(){var r=v10RenderSetIsu.apply(this,arguments);if(S.setTab!=='backup')return r;
  ['bkScope','wScope'].forEach(function(id){var sel=$(id);if(sel&&!Array.from(sel.options).some(function(o){return o.value==='ISSUE';})){var o=document.createElement('option');o.value='ISSUE';o.textContent='Issue SPV';sel.appendChild(o);}});return r;};
V10_BK_LABEL.ISSUE='Issue SPV';
// Label tombol export lama "⬇ CSV" -> "⬇ Export"
var v10BootIsu=boot;boot=function(){var r=v10BootIsu.apply(this,arguments);document.querySelectorAll('button').forEach(function(b){if((b.textContent||'').trim()==='⬇ CSV')b.textContent='⬇ Export';});return r;};
