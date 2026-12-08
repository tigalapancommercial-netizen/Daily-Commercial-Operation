// =======================================================================
// v10.2: Filter per MINGGU (week ISO 8601: Senin–Minggu, W1 = minggu yang memuat 4 Januari).
// Ada di: filter utama (Dashboard, Rekap Masalah, Visit), Dashboard scorecard, Checklist & DSO (riwayat),
// Pending Matter, Jadwal, Analitik, Galeri, Backup & Hapus.
// =======================================================================
var V10_BLN=['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
function v10UD(s){var p=String(s).split('-');return new Date(Date.UTC(+p[0],+p[1]-1,+p[2]));}
function v10US(d){return d.toISOString().slice(0,10);}
function v10IsoWeek(s){var d=v10UD(s),day=(d.getUTCDay()+6)%7;d.setUTCDate(d.getUTCDate()-day+3);var y=d.getUTCFullYear(),j4=new Date(Date.UTC(y,0,4));
  return {y:y,w:1+Math.round(((d-j4)/864e5-3+((j4.getUTCDay()+6)%7))/7)};}
function v10WeekKey(s){var k=v10IsoWeek(s);return k.y+'-W'+('0'+k.w).slice(-2);}
function v10WeekRange(key){var m=/^(\d{4})-W(\d{2})$/.exec(String(key||''));if(!m)return null;var j4=new Date(Date.UTC(+m[1],0,4)),mon=new Date(j4);
  mon.setUTCDate(j4.getUTCDate()-((j4.getUTCDay()+6)%7)+(+m[2]-1)*7);var sun=new Date(mon);sun.setUTCDate(mon.getUTCDate()+6);return {from:v10US(mon),to:v10US(sun)};}
// Rentang untuk data: akhir minggu dipotong di hari ini (minggu berjalan)
function v10WeekData(key){var r=v10WeekRange(key),td=v10Today();if(!r)return null;return {from:r.from,to:r.to>td?td:r.to};}
function v10WeekNo(key){return 'W'+(+String(key).slice(6));}
function v10WeekLabel(key,noYear){var r=v10WeekRange(key);if(!r)return '';var a=r.from.split('-'),b=r.to.split('-'),cy=v10Today().slice(0,4);
  var rng=a[1]===b[1]?(+a[2])+'–'+(+b[2])+' '+V10_BLN[+b[1]-1]:(+a[2])+' '+V10_BLN[+a[1]-1]+'–'+(+b[2])+' '+V10_BLN[+b[1]-1];
  return v10WeekNo(key)+' · '+rng+(noYear||b[0]===cy?'':' '+b[0]);}
function v10WeekList(n){var t=v10Today(),cur=v10WeekRange(v10WeekKey(t)).from,out=[];for(var i=0;i<(n||53);i++)out.push(v10WeekKey(addDays(cur,-7*i)));return out;}
function v10WeekOpts(sel,blank){var cur=v10WeekKey(v10Today()),last=v10WeekKey(addDays(v10Today(),-7));
  return '<option value="">'+(blank||'— Pilih week —')+'</option>'+v10WeekList(53).map(function(k){return '<option value="'+k+'"'+(k===sel?' selected':'')+'>'+v10WeekLabel(k)+(k===cur?' (minggu ini)':k===last?' (minggu lalu)':'')+'</option>';}).join('');}
function v10WeekSel(id,sel,onch,blank){return '<select '+(id?'id="'+id+'" ':'')+'class="v10-wksel" onchange="'+onch+'">'+v10WeekOpts(sel,blank)+'</select>';}

// ---------- Filter utama (Dashboard / Rekap Masalah / Visit) ----------
S.trkWeek='';
function v10FilterWeekInit(){var p=$('fPeriode');if(!p||$('fWeek'))return;
  p.querySelector('option[value="hari"]').insertAdjacentHTML('afterend','<option value="w0">Minggu ini</option><option value="w1">Minggu lalu</option><option value="week">Per week (pilih)…</option>');
  p.parentNode.insertAdjacentHTML('afterend','<div style="flex:1 1 170px"><label>Week</label>'+v10WeekSel('fWeek','','v10SetWeek(this.value)')+'</div>');
  ['fFrom','fTo'].forEach(function(id){$(id).addEventListener('change',function(){$('fWeek').value='';S.trkWeek='';});});}
function v10ApplyWeek(key,per){var r=v10WeekRange(key);if(!r)return;$('fFrom').value=r.from;$('fTo').value=r.to;if($('fWeek'))$('fWeek').value=key;$('fPeriode').value=per||'week';S.trkWeek=key;}
function v10SetWeek(key){if(!key){setPeriode('bulan');refresh();return;}var cur=v10WeekKey(v10Today()),last=v10WeekKey(addDays(v10Today(),-7));
  v10ApplyWeek(key,key===cur?'w0':key===last?'w1':'week');refresh();}
var v10SetPeriodeBase=setPeriode;
setPeriode=function(v){if(v==='w0'||v==='w1'){v10ApplyWeek(v10WeekKey(addDays(v10Today(),v==='w1'?-7:0)),v);return;}
  if(v==='week'){var k=($('fWeek')&&$('fWeek').value)||v10WeekKey(v10Today());v10ApplyWeek(k,'week');return;}
  if($('fWeek'))$('fWeek').value='';S.trkWeek='';return v10SetPeriodeBase.apply(this,arguments);};

// ---------- Checklist / DSO (mode riwayat) & Pending Matter ----------
S.ckWeek='';S.dsWeek='';S.isWeek='';
function v10PageWeekInit(){
  [['ckTgl','ckWeek','v10PageWeek(\'ck\',this.value)'],['dsTgl','dsWeek','v10PageWeek(\'ds\',this.value)']].forEach(function(x){var el=$(x[0]);if(!el||$(x[1]+'Sel'))return;
    el.parentNode.insertAdjacentHTML('afterend','<div style="flex:0 1 210px"><label>Week (riwayat)</label>'+v10WeekSel(x[1]+'Sel','',x[2],'— 30 hari s/d tanggal —')+'</div>');});
  var q=$('isQ');if(q&&!$('isWeekSel'))q.parentNode.insertAdjacentHTML('beforebegin','<div><label>Week (tgl visit)</label>'+v10WeekSel('isWeekSel','','S.isWeek=this.value;loadIssues()','Semua minggu')+'</div>');}
function v10PageWeek(p,key){if(p==='ck'){S.ckWeek=key;if(key){S.ckMode='riwayat';}loadCeklis();}else{S.dsWeek=key;if(key){S.dsMode='riwayat';}loadDso();}}
var v10IssuesRenderBase=renderIssues;
renderIssues=function(){if(S.isWeek&&S.issues){var r=v10WeekRange(S.isWeek);S.issues=S.issues.filter(function(x){var t=String(x.tanggal||'').slice(0,10);return t>=r.from&&t<=r.to;});}return v10IssuesRenderBase.apply(this,arguments);};

// ---------- Jadwal: label week + lompat ke week ----------
var v10LoadJadwalBase=loadJadwal;
loadJadwal=function(){var r=v10LoadJadwalBase.apply(this,arguments);var k=v10WeekKey(S.jdStart);$('jdRange').textContent=v10WeekNo(k)+' · '+$('jdRange').textContent;
  var box=$('jdRange').parentNode;if(!$('jdWeekSel'))box.insertAdjacentHTML('beforeend','<div style="margin-top:6px">'+v10WeekSel('jdWeekSel','','if(this.value){S.jdStart=v10WeekRange(this.value).from;loadJadwal();}','Lompat ke week…')+'</div>');
  $('jdWeekSel').value=$('jdWeekSel').querySelector('option[value="'+k+'"]')?k:'';return r;};

// ---------- Semua permintaan data mengikuti week yang dipilih ----------
var v10CallWeekBase=call;
call=function(fn,p){var a=[].slice.call(arguments);
  if(p&&typeof p==='object'&&S.me){var r=null;
    if(fn==='tracking'&&S.tab==='dash'&&S.trkWeek)r=v10WeekData(S.trkWeek),a[1]=Object.assign({},p,r);
    if(fn==='tracking')S.lastTrk={from:a[1].from,to:a[1].to};
    else if(fn==='list'&&p.type==='CEKLIS'&&S.tab==='ceklis'&&S.ckMode==='riwayat'&&S.ckWeek)r=v10WeekRange(S.ckWeek),a[1]=Object.assign({},p,{filter:Object.assign({},p.filter,r)});
    else if(fn==='list'&&p.type==='DSO'&&S.tab==='dso'&&S.dsMode==='riwayat'&&S.dsWeek)r=v10WeekRange(S.dsWeek),a[1]=Object.assign({},p,{filter:Object.assign({},p.filter,r)});}
  return v10CallWeekBase.apply(this,a);};

// ---------- Dashboard: pilihan week di scorecard + label periode ----------
var v10SetTrkBase=setTrk;setTrk=function(n){S.trkWeek='';if($('fWeek')&&$('fWeek').value){$('fWeek').value='';setPeriode('bulan');}return v10SetTrkBase.apply(this,arguments);};
function v10DashWeekUi(){var d=$('pDash');if(!d)return;var b=d.querySelector('button[onclick^="setTrk("]');
  if(b&&!d.querySelector('.v10-wksel')){b.parentNode.insertAdjacentHTML('afterend',v10WeekSel('','', 'v10SetWeek(this.value)','Week…'));}
  var sel=d.querySelector('.v10-wksel');if(sel)sel.value=S.trkWeek||'';
  if(!S.trkWeek)return;d.querySelectorAll('button[onclick^="setTrk("]').forEach(function(x){x.classList.remove('on');});
  var lbl=v10WeekLabel(S.trkWeek),N=S.trkDays,w=document.createTreeWalker(d,NodeFilter.SHOW_TEXT),n,list=[];while((n=w.nextNode()))list.push(n);
  list.forEach(function(t){if(t.parentNode&&t.parentNode.closest&&t.parentNode.closest('button,select'))return;var v=t.nodeValue,o=v;
    v=v.replace(new RegExp('\\b'+N+' hari terakhir','g'),lbl).replace(new RegExp('Visiting '+N+' hari','g'),'Visiting '+lbl).replace(new RegExp('^'+N+' hari · '),lbl+' · ');if(v!==o)t.nodeValue=v;});}
var v10RenderDashWk=renderDash;renderDash=function(){var r=v10RenderDashWk.apply(this,arguments);try{v10DashWeekUi();}catch(e){}return r;};

// ---------- Analitik & Galeri ----------
function v10AnRange(a){if(a.week)return v10WeekData(a.week);var to=v10Today();return {from:addDays(to,-(a.days-1)),to:to};}
function v10AnLbl(a){return a.week?v10WeekLabel(a.week):a.days+' hari';}
S.an.week='';S.gal.week='';
var v10AnSetBase=v10AnSet;v10AnSet=function(k,v){if(k==='days')S.an.week='';if(k==='week'){S.an.week=v;S.anData=null;v10LoadAnalitik();return;}return v10AnSetBase.apply(this,arguments);};
var v10GalSetBase=v10GalSet;v10GalSet=function(k,v){if(k==='days')S.gal.week='';if(k==='week'){S.gal.week=v;v10LoadGaleri();return;}return v10GalSetBase.apply(this,arguments);};

// ---------- Backup & Hapus: isi Dari/Sampai dari week ----------
function v10BkWeek(pre,key){var r=v10WeekRange(key);$(pre+'From').value=r?r.from:'';$(pre+'To').value=r?r.to:'';}
function v10BkWeekInit(){[['bk','bkWeekSel'],['w','wWeekSel']].forEach(function(x){var f=$(x[0]+'From');if(!f||$(x[1]))return;
  f.parentNode.insertAdjacentHTML('beforebegin','<div><label>Week</label>'+v10WeekSel(x[1],'','v10BkWeek(\''+x[0]+'\',this.value)','— atau pilih week —')+'</div>');
  [x[0]+'From',x[0]+'To'].forEach(function(id){$(id).addEventListener('change',function(){$(x[1]).value='';});});});}
var v10RenderSetWk=renderSet;renderSet=function(){var r=v10RenderSetWk.apply(this,arguments);if(S.setTab==='backup')v10BkWeekInit();return r;};

// ---------- Chip "W50" di samping pemilih tanggal harian ----------
function v10WeekChip(inp){if(!inp||!inp.value)return;var c=inp.nextElementSibling;if(!c||!c.classList.contains('v10-wkchip')){inp.insertAdjacentHTML('afterend','<span class="v10-wkchip"></span>');c=inp.nextElementSibling;}
  var k=v10WeekKey(inp.value);c.textContent=v10WeekNo(k);c.title='Minggu '+v10WeekLabel(k)+' (ISO)';}
function v10WeekChips(){['ckTgl','dsTgl','matrixDate'].forEach(function(id){v10WeekChip($(id));});}
document.addEventListener('change',function(e){if(e.target&&['ckTgl','dsTgl','matrixDate'].indexOf(e.target.id)>=0)v10WeekChip(e.target);},true);

var v10BootWk=boot;boot=function(){var r=v10BootWk.apply(this,arguments);try{v10FilterWeekInit();v10PageWeekInit();setTimeout(v10WeekChips,400);}catch(e){}return r;};
var v10GoWk=go;go=function(){var r=v10GoWk.apply(this,arguments);setTimeout(v10WeekChips,300);return r;};
