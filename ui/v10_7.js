// ===================================================================================================
// v10.7: Daily Routine punya masa berlaku (mulai - berakhir), nonaktif otomatis, tombol Nonaktifkan
// ===================================================================================================
S.rtSt='aktif';S.rtSel={};
// Status dihitung dari tanggal hari ini, jadi routine yang periodenya habis berhenti tanpa perlu disentuh
function rtStatus(r){var t=S.meta.today;if(r.akhir&&r.akhir<t&&r.aktif!=='N')return 'berakhir';if(r.aktif==='N')return 'nonaktif';return r.mulai&&r.mulai>t?'akan':'aktif';}
var RT_ST={aktif:['Aktif','g'],akan:['Belum mulai','b'],berakhir:['Periode selesai','n'],nonaktif:['Nonaktif','r']};
function rtMasa(r){var t=S.meta.today,m=r.mulai&&r.frekuensi!=='Periodik'?fmtTgl(r.mulai):'';if(!r.akhir)return m&&r.mulai>t?'mulai '+m:'';
  var n=Math.round((new Date(r.akhir+'T00:00:00Z')-new Date(t+'T00:00:00Z'))/864e5);return (m?m+' – ':'s.d. ')+fmtTgl(r.akhir)+(rtStatus(r)==='aktif'&&n<=7?' · '+(n?n+' hari lagi':'hari terakhir'):'');}
renderRutin=function(){var n={aktif:0,akan:0,berakhir:0,nonaktif:0};S.rutin.forEach(function(r){n[rtStatus(r)]++;});var tab=[['aktif','Aktif',n.aktif+n.akan],['berakhir','Periode selesai',n.berakhir],['nonaktif','Nonaktif',n.nonaktif],['semua','Semua',S.rutin.length]];
  var rows=S.rutin.map(function(r,i){return {r:r,i:i,s:rtStatus(r)};}).filter(function(x){return S.rtSt==='semua'||x.s===S.rtSt||(S.rtSt==='aktif'&&x.s==='akan');}),bisa=rows.filter(function(x){return x.s!=='nonaktif'&&x.s!=='berakhir';});
  $('rtMini').innerHTML='<div class="v10-tabs">'+tab.map(function(x){return '<button class="'+(S.rtSt===x[0]?'on':'')+'" onclick="S.rtSt=\''+x[0]+'\';S.rtSel={};renderRutin()">'+x[1]+' <span class="n">'+x[2]+'</span></button>';}).join('')+'</div>'
    +'<div class="row rt-bulk" id="rtBulk" hidden><b></b><button class="btn s r" onclick="rtAktif(Object.keys(S.rtSel),false)">Nonaktifkan terpilih</button></div>';
  if(S.rutin.length&&S.rutin[0].akhir===undefined)$('rtMini').insertAdjacentHTML('beforeend','<div class="v10-msg warn">Tanggal berakhir belum aktif. Master perlu menjalankan file <b>supabase/migrations/20261229_014_v10_7_routine.sql</b> di Supabase SQL Editor. Tombol Nonaktifkan tetap bisa dipakai.</div>');
  var h='<table><thead><tr>'+(bisa.length?'<th style="width:34px"><input type="checkbox" aria-label="Pilih semua" onchange="rtPilihSemua(this.checked)"></th>':'')+'<th>Judul</th><th>Jadwal</th><th>Kategori</th><th>Prioritas</th><th>PIC</th><th>Toko</th><th>Status</th><th></th></tr></thead><tbody>';
  rows.forEach(function(x){var r=x.r,i=x.i,st=RT_ST[x.s],mt=rtMasa(r),hidup=x.s==='aktif'||x.s==='akan';
    h+='<tr>'+(bisa.length?'<td>'+(hidup?'<input type="checkbox" aria-label="Pilih '+esc(r.judul)+'" data-rt="'+esc(r.id)+'" onchange="rtPilih(this)">':'')+'</td>':'')
      +'<td class="clamp"><div onclick="openRutin('+i+')"><b>'+esc(r.judul)+'</b>'+(r.deskripsi?'<br><span class="mu">'+esc(r.deskripsi)+'</span>':'')+'</div></td><td>'+pill(esc(r.frekuensi),'b')+'<div class="mu">'+esc(fraseRutin(r))+'</div>'+(mt?'<div class="rt-masa">'+esc(mt)+'</div>':'')+'</td><td>'+esc(r.kategori)+'</td><td>'
      +(r.prioritas?'<span class="bdg pr-'+esc(r.prioritas)+'">'+esc(r.prioritas)+'</span>':'')+'</td><td>'+esc(r.pic)+'</td><td style="font-size:12px">'+esc(r.toko==='SEMUA'?'Semua toko':String(r.toko).split('|').join(', '))+'</td><td>'+pill(st[0],st[1])+'</td><td style="white-space:nowrap"><button class="btn s o" onclick="openRutin('+i+')">Edit</button> '
      +(hidup?'<button class="btn s" onclick="rtAktif([\''+r.id+'\'],false)">Nonaktifkan</button> ':'<button class="btn s g" onclick="rtAktif([\''+r.id+'\'],true)">Aktifkan</button> ')+'<button class="btn s r" title="Hapus" aria-label="Hapus" onclick="hapusRutin(\''+r.id+'\')">🗑</button></td></tr>';});
  if(!rows.length)h+='<tr><td colspan="9" class="empty">'+(S.rutin.length?'Tidak ada routine pada pilihan ini.':'Belum ada Daily Routine.')+'</td></tr>';$('rutinTbl').innerHTML=h+'</tbody></table>';rtBulk();};
function rtBulk(){var n=Object.keys(S.rtSel).length,b=$('rtBulk');if(!b)return;b.hidden=!n;b.firstElementChild.textContent=n+' dipilih';}
function rtPilih(c){if(c.checked)S.rtSel[c.dataset.rt]=1;else delete S.rtSel[c.dataset.rt];rtBulk();}
function rtPilihSemua(on){document.querySelectorAll('#rutinTbl [data-rt]').forEach(function(c){c.checked=on;rtPilih(c);});}
function rtAktif(ids,on){var L=S.rutin.filter(function(r){return ids.indexOf(r.id)>=0;});if(!L.length)return;
  v10Modal({title:on?'Aktifkan routine?':'Nonaktifkan '+(L.length>1?L.length+' routine':'routine')+'?',okText:on?'Aktifkan':'Nonaktifkan',html:'<p><b>'+L.slice(0,5).map(function(r){return esc(r.judul);}).join('<br>')+(L.length>5?'<br>dan '+(L.length-5)+' lainnya':'')+'</b></p><p>'
    +(on?'Routine muncul lagi di checklist toko sesuai jadwalnya, tanpa tanggal berakhir. Tanggal berakhir bisa diisi lewat Edit.':'Mulai hari ini routine tidak muncul lagi di checklist toko. Riwayat dan skor hari sebelumnya tetap ada.')+'</p>'}).then(function(ok){if(!ok)return;
    call('rutinAktif',{ids:ids,aktif:on}).then(function(r){S.rtSel={};toast(r.jumlah+' routine '+(on?'diaktifkan':'dinonaktifkan'),'ok');refresh();},function(){});});}

// ---------- Form ----------
var rtFormBase=renderRutinForm;renderRutinForm=function(){rtFormBase();var r=S.rt,s=$('r_aktif');S.rt._f=r.frekuensi;
  // Pilihan Status dulu tidak punya nilai, sehingga "Nonaktif" selalu tersimpan sebagai Aktif
  s.innerHTML='<option value="Y">Aktif</option><option value="N">Nonaktif</option>';s.value=r.aktif==='N'?'N':'Y';v7Pilihan($('r_kategori'),r.kategori);v7Pilihan($('r_prioritas'),r.prioritas);
  $('r_prev').insertAdjacentHTML('beforebegin',($('r_mulai')?'':'<div><span class="lbl">Mulai tanggal</span><input id="r_mulai" type="date" value="'+esc(r.mulai||'')+'" onchange="rtSync();rtPrev()"></div>')
    +'<div><span class="lbl">Berakhir tanggal</span><input id="r_akhir" type="date" value="'+esc(r.akhir||'')+'" onchange="rtSync();rtPrev()"><small class="mu">Lewat tanggal ini nonaktif otomatis. Kosongkan bila seterusnya.</small></div>');};
// Isi yang sudah diketik tidak hilang saat frekuensi diganti
var rtSyncBase=rtSync;rtSync=function(){var r=S.rt,v=function(id){return $(id)?$(id).value:null;};rtSyncBase();if(r._f!==r.frekuensi)r.hari='';r.mulai=v('r_mulai')||'';r.akhir=v('r_akhir')||'';if(r.frekuensi==='Periodik'){r.interval=r.interval||7;r.mulai=r.mulai||S.meta.today;}
  ['judul','deskripsi','kategori','prioritas','pic','aktif'].forEach(function(k){var x=v('r_'+k);if(x!=null)r[k]=x;});
  if($('r_semua'))r.toko=$('r_semua').checked?'SEMUA':Array.prototype.map.call(document.querySelectorAll('#r_tokoChk input:checked'),function(c){return c.value;}).join('|');};
var berlakuBase=berlakuLokal;berlakuLokal=function(r,tgl){return !(r.akhir&&tgl>r.akhir)&&berlakuBase(r,tgl);};
var saveRutinBase=saveRutin;saveRutin=function(){rtSync();var r=S.rt;
  var lama=S.rutin.filter(function(x){return x.id===S.editId;})[0]||{};
  if(r.aktif!=='N'&&r.mulai&&r.akhir&&r.akhir<r.mulai)return toast('Tanggal berakhir harus sesudah tanggal mulai',true);
  if(r.aktif!=='N'&&r.akhir&&r.akhir<S.meta.today&&(lama.aktif==='N'||lama.akhir!==r.akhir))return toast('Tanggal berakhir sudah lewat. Kosongkan, isi tanggal baru, atau pilih status Nonaktif.',true);
  return saveRutinBase();};

// ---------- Pilihan lama tetap ada ----------
// Nilai yang sudah dihapus dari daftar pilihan (kategori, status, PIC, toko nonaktif) tidak berubah diam-diam saat datanya diedit
function v7Pilihan(sel,v){if(!sel||sel.tagName!=='SELECT'||v==null||v===''||[].some.call(sel.options,function(o){return o.value===String(v);}))return;var o=new Option(v+' (lama)',v);sel.add(o);sel.value=String(v);}
var v7Form=openForm;openForm=function(id){var x=v7Form.apply(this,arguments),r=id&&S.rows.filter(function(y){return y.id===id;})[0];if(r)FIELDS[curType()].forEach(function(f){if(f.t==='sel')v7Pilihan($('f_'+f.k),r[f.k]);});return x;};
var v7Gen=gen;gen=function(t,fields){var x=v7Gen.apply(this,arguments);fields.forEach(function(f){if(f.t==='sel')v7Pilihan($('g_'+f.k),f.v);});return x;};
var v7Isu=v10IsuForm;v10IsuForm=function(i){v7Isu(i);var r=i==null?null:S.isu.rows[i];if(r)[['iToko','toko'],['iKat','kategori'],['iPrio','prioritas'],['iStatus','status']].forEach(function(k){v7Pilihan($(k[0]),r[k[1]]);});};

// Status, Validasi, dan Khusus hanya tampil di Rekap Masalah. Di menu lain nilainya diabaikan, supaya Visiting & Dashboard tidak kosong tanpa sebab
var v7Filter=filter;filter=function(){var f=v7Filter();if(S.tab!=='MASALAH'){f.status='SEMUA';f.validasi='';f.khusus='';var q=$('fQ');if(q&&q.offsetParent===null&&S.tab!=='visit')f.q='';if(q&&q.closest('.onlyMs'))f.q='';}return f;};
