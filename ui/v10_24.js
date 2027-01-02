// =======================================================================
// v10.24: SALIN KE WA. Menyusun daftar toko yang belum lengkap menjadi teks siap tempel ke WhatsApp (SPV & Master). Isi dari S.isi, disusun src/isian.js.
// =======================================================================
var WA={susun:'toko',jenis:null,toko:'',ubah:false};
function waMasalah(){var sc=S.tr&&S.tr.score,d=S.isi.d,o={};if(!sc||!d)return null;var T=d.toko.filter(function(t){return !t.belum;});
  if(!T.every(function(t){return sc[t.toko];}))return null;T.forEach(function(t){if(sc[t.toko].msOverdue)o[t.toko]=sc[t.toko].msOverdue;});return o;}   // dashboard sedang difilter: tidak lengkap, jadi tidak ditawarkan
function waSusun(){var d=S.isi.d,m=waMasalah();return window.__dcoIsian.teksWa(d,{toko:WA.toko?[WA.toko]:null,jenis:WA.jenis,susun:WA.susun,masalah:m,link:location.origin+location.pathname});}
function waIsi(paksa){var t=$('waT');if(!t||(WA.ubah&&!paksa))return;WA.ubah=false;t.value=waSusun().teks;waLink();}
function waLink(){$('waB').href='https://wa.me/?text='+encodeURIComponent($('waT').value);}
function waBuka(toko){var d=S.isi.d;if(!d||!isMgr())return;$('notifBox').classList.remove('on');var m=waMasalah(),malam=d.jam>=window.__dcoIsian.MALAM;
  WA.toko=toko||'';WA.ubah=false;WA.jenis={sales:1,dso:1,periodik:1,kpi:1,ceklis:malam?1:0,briefing:malam?1:0,masalah:m?1:0};
  v10Modal({title:'Salin pemberitahuan ke WhatsApp',okText:'Tutup',okClass:'wa-t',noCancel:true,html:'<div class="wa-f"><label><span>Toko</span><select id="waK" onchange="WA.toko=this.value;waPilih()"><option value="">Semua toko</option>'
      +d.toko.filter(function(t){return !t.belum;}).map(function(t){return '<option'+(t.toko===toko?' selected':'')+'>'+esc(t.toko)+'</option>';}).join('')+'</select></label>'
      +'<label id="waS"><span>Urutkan</span><select onchange="WA.susun=this.value;waPilih()"><option value="toko">Per toko</option><option value="jenis"'+(WA.susun==='jenis'?' selected':'')+'>Per jenis laporan</option></select></label></div>'
      +'<div class="wa-j" role="group" aria-label="Jenis yang ikut">'+window.__dcoIsian.JENIS.filter(function(j){return j[0]!=='masalah'||m;}).map(function(j){return '<label><input type="checkbox" value="'+j[0]+'"'+(WA.jenis[j[0]]?' checked':'')+' onchange="WA.jenis[this.value]=this.checked?1:0;waPilih()"> '+esc(j[1])+'</label>';}).join('')+'</div>'
      +(malam?'':'<p class="mu">Checklist dan briefing belum dicentang karena baru ditagih mulai 19.30. Centang bila tetap ingin disertakan.</p>')
      +'<textarea id="waT" aria-label="Teks pemberitahuan" oninput="WA.ubah=true;waLink()"></textarea><div class="wa-a"><button type="button" class="btn p" onclick="waSalin()">📋 Salin teks</button><a class="btn" id="waB" target="_blank" rel="noopener">Buka WhatsApp</a></div>'});
  waPilih();isiAmbil();}
function waPilih(){$('waS').hidden=!!WA.toko;waIsi(1);}
function waSalin(){var t=$('waT'),ya=function(){toast('Teks disalin, tinggal tempel di WhatsApp','ok');},cara=function(){t.focus();t.select();t.setSelectionRange(0,t.value.length);var k=false;try{k=document.execCommand('copy');}catch(e){}if(k)ya();else toast('Belum tersalin. Teks sudah dipilih, tekan lama lalu Salin',true);};
  if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(t.value).then(ya,cara);else cara();}
var waGambar=isiGambar;isiGambar=function(){var r=waGambar.apply(this,arguments);waIsi();return r;};
