// =====================================================================
// v10 — menu baru: Analitik & Indikator, Galeri Bukti; navigasi berkelompok; strip "Hari ini" di Dashboard
// =====================================================================
var V10_IC={analitik:'<path d="M3 3v18h18"/><path d="M7 15l4-5 3 3 5-7"/>',galeri:'<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/>'};
(function(){var ix=function(id){for(var i=0;i<NAV.length;i++)if(NAV[i][0]===id)return i;return -1;};
  NAV.splice(ix('dash')+1,0,['analitik','Analitik & Indikator',V10_IC.analitik,'mgr','#7c3aed,#db2777']);
  NAV.splice(ix('issues')+1,0,['galeri','Galeri Bukti Foto',V10_IC.galeri,'mgr','#ea580c,#f59e0b']);
  TITLE.analitik='Analitik & Indikator';TITLE.galeri='Galeri Bukti Foto';SHORT.analitik='Analitik';SHORT.galeri='Galeri';
  var main=document.querySelector('main');main.insertAdjacentHTML('beforeend','<section id="pAnalitik" class="hid"></section><section id="pGaleri" class="hid"></section>');})();
var V10_GROUPS={dash:'Ringkasan',ceklis:'Operasional Toko',jadwal:'Kunjungan & Audit',rutin:'Pengaturan'};
function v10NavGroups(){var nav=$('sideNav');if(!nav)return;nav.querySelectorAll('.v10-navgrp').forEach(function(e){e.remove();});
  nav.querySelectorAll('button[data-t]').forEach(function(b){var g=V10_GROUPS[b.dataset.t];if(g)b.insertAdjacentHTML('beforebegin','<div class="v10-navgrp">'+g+'</div>');});}
var v10BootBase=boot;boot=function(){var r=v10BootBase.apply(this,arguments);v10NavGroups();setTimeout(v10VersionCheck,1500);return r;};
// Versi database yang dibutuhkan aplikasi ini (dco_ping.version dari migrasi terakhir)
var V10_DB='v10.2';
function v10VersionCheck(){if(!S.me||!isMaster())return;call('version',{},true).then(function(v){if(v&&v.version===V10_DB&&v.photoIndex&&v.lampiran&&v.ringan)return;if($('v10Ban'))return;
  var all=['20261208_008_v10.sql','20261208_009_v10_1_backup.sql','20261208_010_v10_2_storage.sql','20261209_011_v10_4_issue_lampiran.sql','20261215_012_v10_5_laporan_periodik.sql','20261223_013_v10_6_ringan.sql','20261229_014_v10_7_routine.sql'],files=v&&v.lampiran?all.slice(4):v&&v.version==='v10.2'&&v.photoIndex?all.slice(3):v&&(v.version==='v10.1'||v.version==='v10.2')?all.slice(2):v&&v.version==='v10'?all.slice(1):all;
  document.querySelector('main').insertAdjacentHTML('afterbegin','<div id="v10Ban" class="v10-ban">⚠️ Database Supabase belum versi terbaru ('+V10_DB+'). Jalankan di Supabase SQL Editor (berurutan): '+files.map(function(f){return '<b>supabase/migrations/'+f+'</b>';}).join(' lalu ')+'. Tanpa ini fitur baru (Issue SPV, lampiran PDF/Excel, Galeri, Backup, laporan periodik, pembersihan & backup otomatis) bisa gagal. <button class="btn s" onclick="this.parentNode.remove()">Tutup</button></div>');},function(){});}

var v10GoBase=go;go=function(t){if(S.me&&!isMgr()&&STORE_TABS.indexOf(t)<0)t='ceklis';['pAnalitik','pGaleri'].forEach(function(id){$(id).classList.add('hid');});
  if(t!=='analitik'&&t!=='galeri'){if(!isMgr())v10StoreDates(t);return v10GoBase(t);}
  S.tab=t;S.sel={};$('pageTitle').textContent=TITLE[t];document.querySelectorAll('[data-t]').forEach(function(b){b.classList.toggle('on',b.dataset.t===t);});
  ['pDash','pCeklis','pDso','pList','pVisit','pIssues','pJadwal','pRutin','pSet','filterCard'].forEach(function(id){if($(id))$(id).classList.add('hid');});
  document.querySelectorAll('.onlyMs').forEach(function(e){e.classList.add('hid');});$(t==='analitik'?'pAnalitik':'pGaleri').classList.remove('hid');window.scrollTo(0,0);refresh();};
var v10RefreshBase=refresh;refresh=function(manual){if(S.tab==='analitik')return v10LoadAnalitik(manual);if(S.tab==='galeri')return v10LoadGaleri(manual);return v10RefreshBase.apply(this,arguments);};
var v10ExportBase=exportActive;exportActive=function(){if(S.tab==='analitik')return v10AnExport();if(S.tab==='galeri')return v10GalExport();return v10ExportBase.apply(this,arguments);};

// ---------- grafik ringan (SVG / HTML, tanpa library) ----------
function v10Pct(a,b){return b?Math.round(a*100/b):null;}
function v10Avg(a){a=a.filter(function(x){return x!=null&&isFinite(x);});return a.length?Math.round(a.reduce(function(s,x){return s+x;},0)/a.length):null;}
function v10Tone(v){return v==null?'na':v>=85?'hi':v>=70?'md':'lo';}
function v10Line(series,labels){var W=660,H=210,L=34,R=12,T=14,B=28,n=labels.length,x=function(i){return L+(n<=1?(W-L-R)/2:i*(W-L-R)/(n-1));},y=function(v){return T+(100-v)*(H-T-B)/100;};
  var g='<svg viewBox="0 0 '+W+' '+H+'" class="v10-line">';[0,25,50,75,100].forEach(function(v){g+='<line x1="'+L+'" x2="'+(W-R)+'" y1="'+y(v)+'" y2="'+y(v)+'" class="gl"/><text x="'+(L-6)+'" y="'+(y(v)+4)+'" text-anchor="end">'+v+'</text>';});
  var step=Math.max(1,Math.ceil(n/8));labels.forEach(function(l,i){if(i%step===0||i===n-1)g+='<text x="'+x(i)+'" y="'+(H-8)+'" text-anchor="middle">'+(+l.slice(8))+'/'+(+l.slice(5,7))+'</text>';});
  series.forEach(function(s,k){var pts=s.data.map(function(v,i){return v==null?null:[x(i),y(v)];}).filter(Boolean);if(!pts.length)return;
    if(k===0)g+='<path d="M'+pts[0][0]+','+y(0)+' L'+pts.map(function(p){return p.join(',');}).join(' L')+' L'+pts[pts.length-1][0]+','+y(0)+' Z" fill="'+s.color+'" opacity=".09"/>';
    g+='<polyline points="'+pts.map(function(p){return p.join(',');}).join(' ')+'" fill="none" stroke="'+s.color+'" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>';
    s.data.forEach(function(v,i){if(v!=null)g+='<circle cx="'+x(i)+'" cy="'+y(v)+'" r="3.4" fill="#fff" stroke="'+s.color+'" stroke-width="2"><title>'+esc(s.name)+' '+fmtTgl(labels[i])+': '+v+'%</title></circle>';});});
  return g+'</svg><div class="v10-legend">'+series.map(function(s){return '<span><i style="background:'+s.color+'"></i>'+esc(s.name)+'</span>';}).join('')+'</div>';}
function v10Spark(data,color){var w=96,h=26,n=data.length,pts=data.map(function(v,i){return v==null?null:[(n<=1?w/2:i*w/(n-1)).toFixed(1),(h-2-(v*(h-4)/100)).toFixed(1)];}).filter(Boolean);
  return '<svg viewBox="0 0 '+w+' '+h+'" class="v10-spark"><polyline points="'+pts.map(function(p){return p.join(',');}).join(' ')+'" fill="none" stroke="'+(color||'#6366f1')+'" stroke-width="2" stroke-linejoin="round"/></svg>';}
function v10Bars(items,opt){opt=opt||{};var max=Math.max.apply(null,items.map(function(i){return i.value;}).concat([1]));
  return '<div class="v10-bars">'+(items.length?items.map(function(i){return '<div class="v10-bar'+(i.go?' v10-clk':'')+'" '+(i.go?'onclick="'+i.go+'"':'')+'><span class="v10-bl" title="'+esc(i.label)+'">'+esc(i.label)+'</span><span class="tr"><i style="width:'+Math.max(2,Math.round(i.value*100/max))+'%;background:'+(i.color||'linear-gradient(90deg,#6366f1,#a855f7)')+'"></i></span><b>'+(opt.fmt?opt.fmt(i):i.value)+'</b></div>';}).join(''):'<p class="mu">Tidak ada data</p>')+'</div>';}
function v10Donut(segs,center){var tot=segs.reduce(function(s,x){return s+x.value;},0)||1,r=44,C=2*Math.PI*r,off=0;
  var g='<div class="v10-donut"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="'+r+'" fill="none" stroke="#eef2f7" stroke-width="16"/>';
  segs.forEach(function(s){var len=s.value/tot*C;if(len>0)g+='<circle cx="60" cy="60" r="'+r+'" fill="none" stroke="'+s.color+'" stroke-width="16" stroke-dasharray="'+len+' '+(C-len)+'" stroke-dashoffset="'+(-off)+'" transform="rotate(-90 60 60)"><title>'+esc(s.label)+': '+s.value+'</title></circle>';off+=len;});
  return g+'<text x="60" y="58" text-anchor="middle" class="big">'+(center!=null?center:tot)+'</text><text x="60" y="75" text-anchor="middle" class="sm">total</text></svg><div class="v10-legend col">'+segs.map(function(s){return '<span><i style="background:'+s.color+'"></i>'+esc(s.label)+' <b>'+s.value+'</b></span>';}).join('')+'</div></div>';}
function v10Kpi(label,val,sub,tone,icon,go){return '<div class="v10-kpi t-'+(tone||'n')+(go?' v10-clk':'')+'" '+(go?'onclick="'+go+'"':'')+'><div class="k-top"><span>'+esc(label)+'</span><i>'+(icon||'')+'</i></div><b>'+val+'</b><small>'+(sub||'')+'</small></div>';}
function v10Pc(v){return v==null?'–':v+'%';}

// ---------- ANALITIK ----------
S.an={days:7,toko:'SEMUA',tab:'ringkasan'};S.anData=null;
function v10AnSet(k,v){S.an[k]=v;if(k==='tab'&&S.anData&&(v!=='kualitas'||S.anData.dq)){v10RenderAnalitik();return;}v10LoadAnalitik();}
function v10LoadAnalitik(){var a=S.an,rg=v10AnRange(a),to=rg.to,from=rg.from,el=$('pAnalitik'),key=(a.week||a.days)+'|'+a.toko;
  if(!S.anData||S.anData.key!==key)el.innerHTML=v10AnHead()+'<div class="v10-kpis">'+'<div class="skel"></div>'.repeat(4)+'</div><div class="skel" style="height:220px"></div>';
  var reqs=[call('tracking',{from:from,to:to,toko:a.toko},true),call('list',{type:'MASALAH',filter:{toko:a.toko,openFrom:from,cols:['tanggal','toko','masalah','status','due_date','tgl_selesai','kategori','prioritas','pic']}},true),call('issueList',{filter:{toko:a.toko,status:'Pending'}},true)];
  if(a.tab==='kualitas')reqs.push(call('dataCheck',{from:addDays(to,-45),to:to},true).catch(function(e){return {err:String(e)};}));
  return Promise.all(reqs).then(function(r){S.anData={key:key,tr:r[0],ms:r[1]||[],iss:r[2]||[],dq:r[3]||null,from:from,to:to};S.anCalc=v10AnCalc(S.anData);v10RenderAnalitik();});}
function v10AnHead(){var a=S.an,tabs=[['ringkasan','📊 Ringkasan'],['toko','🏬 Per Toko'],['masalah','⚠️ Masalah'],['dso','⏱ DSO & SLA'],['kualitas','🩺 Kualitas Data']];
  return '<div class="card v10-toolbar"><div class="seg">'+[7,14,30].map(function(d){return '<button class="'+(!a.week&&a.days===d?'on':'')+'" onclick="v10AnSet(\'days\','+d+')">'+d+' hari</button>';}).join('')+'</div>'+v10WeekSel('',a.week,'v10AnSet(\'week\',this.value)','Week…')
    +'<select onchange="v10AnSet(\'toko\',this.value)"><option value="SEMUA">Semua toko ('+S.meta.toko.length+')</option>'+S.meta.toko.map(function(t){return '<option '+(a.toko===t?'selected':'')+' value="'+esc(t)+'">'+esc(t)+'</option>';}).join('')+'</select>'
    +'<span class="mu v10-range">'+(S.anData?fmtTgl(S.anData.from)+' – '+fmtTgl(S.anData.to):'')+'</span></div>'
    +'<div class="v10-tabs">'+tabs.map(function(t){return '<button class="'+(a.tab===t[0]?'on':'')+'" onclick="v10AnSet(\'tab\',\''+t[0]+'\')">'+t[1]+'</button>';}).join('')+'</div>';}
function v10AnCalc(d){var tr=d.tr,td=v10Today(),dates=tr.dates.filter(function(x){return x<=td;}),forms=tr.forms.map(function(f){return f.id;}),T=tr.toko,ms=d.ms;
  var daily=dates.map(function(dt){var o={dt:dt,ckD:0,ckT:0,sent:0,ot:0,ap:0,rej:0,br:0};T.forEach(function(t){var g=tr.grid[t][dt];o.ckD+=g.ckDone;o.ckT+=g.ckTot;if(g.msLapor)o.br++;
      forms.forEach(function(f){var v=g.dso[f];if(v){o.sent++;if(v.indexOf('!')<0)o.ot++;if(v[0]==='A')o.ap++;if(v[0]==='R')o.rej++;}});});
    o.exp=forms.length*T.length;o.ck=v10Pct(o.ckD,o.ckT);o.dso=v10Pct(o.sent,o.exp);o.otp=v10Pct(o.ot,o.sent);o.brp=v10Pct(o.br,T.length);return o;});
  var sum=function(k){return daily.reduce(function(s,o){return s+o[k];},0);};
  var per=T.map(function(t){var sc=tr.score[t]||{},series=dates.map(function(dt){var g=tr.grid[t][dt],a=[];if(g.ckTot)a.push(g.ckDone*100/g.ckTot);a.push(Object.keys(g.dso).length*100/(forms.length||1));a.push(g.msLapor?100:0);return v10Avg(a);});
    var late=0,sent=0,rej=0;dates.forEach(function(dt){forms.forEach(function(f){var v=tr.grid[t][dt].dso[f];if(v){sent++;if(v.indexOf('!')>=0)late++;if(v[0]==='R')rej++;}});});
    return {toko:t,sc:sc,series:series,sent:sent,late:late,rej:rej};}).sort(function(a,b){return (b.sc.total||0)-(a.sc.total||0);});
  var from=d.from,inP=function(x){return x&&x>=from&&x<=td;},open=ms.filter(function(r){return r.status!=='Selesai'&&r.status!=='Dibatalkan';}),
    over=open.filter(function(r){return r.dueDate&&r.dueDate<td;}),baru=ms.filter(function(r){return inP(r.tanggal)&&!/^nihil$/i.test(String(r.masalah).trim());}),
    selesai=ms.filter(function(r){return r.status==='Selesai'&&inP(r.tglSelesai||'');}),res=selesai.map(function(r){return Math.max(0,Math.round((Date.parse(r.tglSelesai)-Date.parse(r.tanggal))/864e5));}).filter(function(x){return isFinite(x);}).sort(function(a,b){return a-b;});
  var age=function(r){return Math.max(0,Math.round((Date.parse(td)-Date.parse(r.tanggal))/864e5));},buckets=[['0–3 hari',0,3,'#22c55e'],['4–7 hari',4,7,'#84cc16'],['8–14 hari',8,14,'#f59e0b'],['15–30 hari',15,30,'#f97316'],['> 30 hari',31,1e9,'#ef4444']].map(function(b){return {label:b[0],value:open.filter(function(r){var a=age(r);return a>=b[1]&&a<=b[2];}).length,color:b[3]};});
  var group=function(rows,k){var m={};rows.forEach(function(r){var v=r[k]||'(kosong)';m[v]=(m[v]||0)+1;});return Object.keys(m).map(function(x){return {label:x,value:m[x]};}).sort(function(a,b){return b.value-a.value;});};
  var vis=T.filter(function(t){return (tr.score[t]||{}).visitN>0;}).length,iss=d.iss.filter(function(x){return x.status!=='Dibatalkan'&&(x.status!=='Selesai'||x.validasi!=='Y');});
  var last=daily[daily.length-1]||{},formStat=tr.forms.map(function(f){var s=0,o=0,a=0;dates.forEach(function(dt){T.forEach(function(t){var v=tr.grid[t][dt].dso[f.id];if(v){s++;if(v.indexOf('!')<0)o++;if(v[0]==='A')a++;}});});return {f:f,sent:s,ot:o,ap:a,exp:dates.length*T.length};});
  return {dates:dates,daily:daily,per:per,T:T,forms:forms,formStat:formStat,today:last.dt===td?last:null,
    k:{ck:v10Pct(sum('ckD'),sum('ckT')),dso:v10Pct(sum('sent'),sum('exp')),ot:v10Pct(sum('ot'),sum('sent')),ap:v10Pct(sum('ap'),sum('sent')),br:v10Pct(sum('br'),T.length*dates.length),rej:sum('rej'),
       skor:v10Avg(per.map(function(p){return p.sc.total;})),vis:vis,visAvg:tr.visit&&tr.visit.avg,open:open.length,over:over.length,baru:baru.length,selesai:selesai.length,
       resAvg:res.length?Math.round(res.reduce(function(s,x){return s+x;},0)/res.length*10)/10:null,resMed:res.length?res[Math.floor(res.length/2)]:null,old:open.filter(function(r){return age(r)>14;}).length,iss:iss.length,
       kritis:open.filter(function(r){return /Kritis|Tinggi/.test(r.prioritas);}).length},
    buckets:buckets,kat:group(baru.length?baru:open,'kategori'),prio:group(open,'prioritas'),status:group(ms.filter(function(r){return inP(r.tanggal);}),'status'),
    picOver:group(over,'pic').slice(0,6),tokoOpen:group(open,'toko').slice(0,12)};}
function v10RenderAnalitik(){var a=S.an,c=S.anCalc,el=$('pAnalitik');if(!c)return;var h=v10AnHead(),k=c.k,td=c.today;
  if(a.tab==='ringkasan'){
    h+='<div class="v10-sec"><h3>Hari ini · '+fmtTgl(v10Today())+'</h3><div class="v10-kpis six">'
      +(td?v10Kpi('DSO terkirim',td.sent+'<small>/'+td.exp+'</small>',v10Pc(td.dso)+' dari target','',  '📨',"goWith('dso',{})")
        +v10Kpi('DSO tepat waktu',v10Pc(td.otp),td.ot+' tepat · '+(td.sent-td.ot)+' terlambat',v10Tone(td.otp),'⏱',"goWith('dso',{riwayat:1})")
        +v10Kpi('Checklist toko',v10Pc(td.ck),td.ckD+'/'+td.ckT+' item selesai',v10Tone(td.ck),'✅',"goWith('ceklis',{})")
        +v10Kpi('Lapor briefing',td.br+'<small>/'+c.T.length+'</small>',v10Pc(td.brp)+' toko sudah lapor',v10Tone(td.brp),'📣',"goWith('MASALAH',{periode:'hari'})")
        +v10Kpi('DSO ditolak',td.rej,'perlu dikirim ulang toko',td.rej?'lo':'hi','↩',"goWith('dso',{riwayat:1})")
        +v10Kpi('Masalah overdue',k.over,'melewati due date',k.over?'lo':'hi','⏰',"goWith('MASALAH',{periode:'semua',khusus:'terlambat'})")
      :'<p class="mu">Data hari ini belum tersedia.</p>')+'</div></div>';
    h+='<div class="v10-sec"><h3>Periode '+v10AnLbl(a)+'</h3><div class="v10-kpis">'
      +v10Kpi('Skor rata-rata toko',v10Pc(k.skor),'gabungan berbobot',v10Tone(k.skor),'🏆',"v10AnSet('tab','toko')")
      +v10Kpi('Kepatuhan checklist',v10Pc(k.ck),'item selesai / item wajib',v10Tone(k.ck),'✅')
      +v10Kpi('DSO terkirim',v10Pc(k.dso),'laporan masuk / target',v10Tone(k.dso),'📨',"v10AnSet('tab','dso')")
      +v10Kpi('DSO tepat waktu',v10Pc(k.ot),'dari laporan terkirim',v10Tone(k.ot),'⏱',"v10AnSet('tab','dso')")
      +v10Kpi('DSO approved SPV',v10Pc(k.ap),k.rej+' laporan ditolak',v10Tone(k.ap),'🛡')
      +v10Kpi('Lapor briefing',v10Pc(k.br),'hari-toko dengan laporan',v10Tone(k.br),'📣')
      +v10Kpi('Coverage visit',k.vis+'<small>/'+c.T.length+'</small>','toko dikunjungi'+(k.visAvg!=null?' · skor '+k.visAvg+'%':''),v10Tone(v10Pct(k.vis,c.T.length)),'📍',"goWith('visit',{periode:'semua'})")
      +v10Kpi('Issue visit pending',k.iss,'belum tuntas / validasi',k.iss?'md':'hi','🔎',"goIssues('pending')")
      +v10Kpi('Masalah baru',k.baru,'dilaporkan periode ini','n','🆕',"v10AnSet('tab','masalah')")
      +v10Kpi('Masalah selesai',k.selesai,'diselesaikan periode ini','hi','🏁',"v10AnSet('tab','masalah')")
      +v10Kpi('Rata-rata penyelesaian',k.resAvg==null?'–':k.resAvg+'<small> hari</small>','median '+(k.resMed==null?'–':k.resMed+' hari'),k.resAvg==null?'n':k.resAvg<=3?'hi':k.resAvg<=7?'md':'lo','⌛')
      +v10Kpi('Open > 14 hari',k.old,'dari '+k.open+' masalah open',k.old?'lo':'hi','🧊',"v10AnSet('tab','masalah')")
      +'</div></div>';
    h+='<div class="v10-grid2"><div class="card"><h3>📈 Tren kepatuhan harian</h3>'+v10Line([{name:'Checklist',color:'#10b981',data:c.daily.map(function(o){return o.ck;})},{name:'DSO terkirim',color:'#06b6d4',data:c.daily.map(function(o){return o.dso;})},{name:'DSO tepat waktu',color:'#6366f1',data:c.daily.map(function(o){return o.otp;})},{name:'Lapor briefing',color:'#f59e0b',data:c.daily.map(function(o){return o.brp;})}],c.dates)+'</div>'
      +'<div class="card"><h3>🏆 Peringkat toko</h3>'+v10Rank(c.per.slice(0,5),'top')+'<div class="v10-sep">Perlu perhatian</div>'+v10Rank(c.per.slice(-3).reverse(),'low')+'</div></div>';
  }else if(a.tab==='toko'){
    h+='<div class="card"><h3>🏬 Scorecard & tren per toko <span class="mu">klik nama toko untuk fokus</span></h3><div class="tbl v10-tbl"><table><tr><th>#</th><th>Toko</th><th>Skor</th><th>Tren harian</th><th>Checklist</th><th>Briefing</th><th>DSO</th><th>Tepat</th><th>Approved</th><th>Visit</th><th>Masalah open / overdue</th></tr>'
      +c.per.map(function(p,i){var s=p.sc;return '<tr><td><span class="v10-medal m'+(i<3?i+1:0)+'">'+(i+1)+'</span></td><td class="clk" onclick="v10AnSet(\'toko\',\''+esc(p.toko)+'\')"><b>'+esc(p.toko)+'</b></td><td>'+scb(s.total)+'</td><td>'+v10Spark(p.series,'#7c3aed')+'</td><td>'+sc(s.ceklis)+'</td><td>'+sc(s.lapor)+'</td><td>'+sc(s.dso)+'</td><td>'+sc(s.dsoOnTime)+'</td><td>'+sc(s.dsoApproved)+'</td><td>'+(s.visit!=null?sc(s.visit):'<span class="mu">–</span>')+'</td><td class="clk" onclick="goWith(\'MASALAH\',{toko:\''+esc(p.toko)+'\',periode:\'semua\',khusus:\'open\'})">'+s.msOpen+' / <span class="'+(s.msOverdue?'late':'')+'">'+s.msOverdue+'</span></td></tr>';}).join('')+'</table></div></div>';
    h+='<div class="card"><h3>🗓 Peta kepatuhan harian (checklist + DSO + briefing)</h3><div class="v10-heat" style="--n:'+c.dates.length+'"><div class="hh"></div>'+c.dates.map(function(dt){return '<div class="hh">'+(+dt.slice(8))+'</div>';}).join('')
      +c.per.map(function(p){return '<div class="hl" title="'+esc(p.toko)+'">'+esc(p.toko.replace('TIGALAPANKAOS','TK'))+'</div>'+p.series.map(function(v,i){return '<div class="hc '+v10Tone(v)+'" title="'+esc(p.toko)+' · '+fmtTgl(c.dates[i])+': '+v10Pc(v)+'">'+(v==null?'':v)+'</div>';}).join('');}).join('')+'</div>'
      +'<div class="v10-legend"><span><i class="hi"></i>≥ 85%</span><span><i class="md"></i>70–84%</span><span><i class="lo"></i>< 70%</span></div></div>';
  }else if(a.tab==='masalah'){
    h+='<div class="v10-kpis">'+v10Kpi('Open',k.open,'semua periode','n','📂',"goWith('MASALAH',{periode:'semua',khusus:'open'})")+v10Kpi('Overdue',k.over,'lewat due date',k.over?'lo':'hi','⏰',"goWith('MASALAH',{periode:'semua',khusus:'terlambat'})")
      +v10Kpi('Kritis / Tinggi open',k.kritis,'prioritas tinggi',k.kritis?'md':'hi','🔥',"goWith('MASALAH',{periode:'semua',khusus:'kritis'})")+v10Kpi('Baru periode ini',k.baru,a.week?v10AnLbl(a):a.days+' hari terakhir','n','🆕')
      +v10Kpi('Selesai periode ini',k.selesai,'tgl selesai dalam periode','hi','🏁')+v10Kpi('Rata-rata penyelesaian',k.resAvg==null?'–':k.resAvg+' hari','median '+(k.resMed==null?'–':k.resMed+' hari'),'n','⌛')+'</div>';
    h+='<div class="v10-grid2"><div class="card"><h3>🧊 Umur masalah open</h3>'+v10Bars(c.buckets)+'</div><div class="card"><h3>📌 Status masalah periode ini</h3>'+v10Donut(c.status.map(function(s,i){return {label:s.label,value:s.value,color:{'Open':'#6366f1','On Progress':'#06b6d4','Pending':'#f59e0b','Selesai':'#22c55e','Dibatalkan':'#94a3b8'}[s.label]||['#a855f7','#ec4899','#14b8a6'][i%3]};}))+'</div></div>';
    h+='<div class="v10-grid3"><div class="card"><h3>🏷 Kategori '+(k.baru?'(baru periode ini)':'(open)')+'</h3>'+v10Bars(c.kat.slice(0,8).map(function(x){x.go="goWith('MASALAH',{periode:'semua',q:'"+esc(x.label).replace(/'/g,'')+"'})";return x;}))+'</div>'
      +'<div class="card"><h3>👤 PIC dengan overdue terbanyak</h3>'+v10Bars(c.picOver.map(function(x){x.color='linear-gradient(90deg,#f97316,#ef4444)';return x;}))+'</div>'
      +'<div class="card"><h3>🏬 Masalah open per toko</h3>'+v10Bars(c.tokoOpen.map(function(x){x.go="goWith('MASALAH',{toko:'"+esc(x.label)+"',periode:'semua',khusus:'open'})";x.color='linear-gradient(90deg,#0ea5e9,#6366f1)';return x;}))+'</div></div>';
  }else if(a.tab==='dso'){
    h+='<div class="card"><h3>⏱ Kinerja per form DSO ('+v10AnLbl(a)+')</h3><div class="v10-forms">'+c.formStat.map(function(s){var miss=Math.max(0,s.exp-s.sent);return '<div class="v10-form"><b>'+esc(s.f.nama)+'</b><span class="mu">batas '+s.f.batas+'</span>'
      +'<div class="v10-stack" title="tepat '+s.ot+' · terlambat '+(s.sent-s.ot)+' · belum '+miss+'"><i style="width:'+v10Pct(s.ot,s.exp)+'%;background:#22c55e"></i><i style="width:'+v10Pct(s.sent-s.ot,s.exp)+'%;background:#f59e0b"></i><i style="width:'+v10Pct(miss,s.exp)+'%;background:#e2e8f0"></i></div>'
      +'<div class="v10-legend"><span><i style="background:#22c55e"></i>Tepat '+s.ot+'</span><span><i style="background:#f59e0b"></i>Terlambat '+(s.sent-s.ot)+'</span><span><i style="background:#cbd5e1"></i>Belum '+miss+'</span><span>✔ Approved '+v10Pc(v10Pct(s.ap,s.sent))+'</span></div></div>';}).join('')+'</div></div>';
    h+='<div class="card"><h3>🏬 DSO per toko</h3><div class="tbl v10-tbl"><table><tr><th>Toko</th><th>Terkirim</th><th>Tepat waktu</th><th>Terlambat</th><th>Ditolak</th><th>Approved</th></tr>'+c.per.slice().sort(function(x,y){return (y.sc.dso||0)-(x.sc.dso||0);}).map(function(p){return '<tr class="clk" onclick="goWith(\'dso\',{toko:\''+esc(p.toko)+'\',riwayat:1})"><td><b>'+esc(p.toko)+'</b></td><td>'+scb(p.sc.dso)+'</td><td>'+sc(p.sc.dsoOnTime)+'</td><td>'+(p.late?'<span class="late">'+p.late+'</span>':'0')+'</td><td>'+p.rej+'</td><td>'+sc(p.sc.dsoApproved)+'</td></tr>';}).join('')+'</table></div></div>';
  }else if(a.tab==='kualitas'){h+=v10DqHtml();}
  el.innerHTML=h;}
function v10Rank(list,kind){return '<div class="v10-rank">'+list.map(function(p,i){var s=p.sc.total;return '<div class="v10-clk" onclick="v10AnSet(\'toko\',\''+esc(p.toko)+'\')"><span class="v10-medal m'+(kind==='top'&&i<3?i+1:0)+'">'+(kind==='top'?i+1:'!')+'</span><b>'+esc(p.toko)+'</b>'+v10Spark(p.series,kind==='top'?'#10b981':'#ef4444')+sc(s)+'</div>';}).join('')+'</div>';}
function v10AnExport(){var c=S.anCalc;if(!c)return toast('Data belum dimuat',true);downloadCsvV6(c.per.map(function(p,i){var s=p.sc;return {peringkat:i+1,toko:p.toko,skor:s.total,checklist:s.ceklis,briefing:s.lapor,dso:s.dso,dso_tepat:s.dsoOnTime,dso_approved:s.dsoApproved,visit:s.visit,masalah_open:s.msOpen,masalah_overdue:s.msOverdue};}),'ANALITIK_TOKO_'+S.anData.from+'_sd_'+S.anData.to);}

// ---------- KUALITAS DATA (laporan bertanggal salah) ----------
S.dqSel={};
function v10DqHtml(){var dq=S.anData.dq;if(!dq)return '<div class="card"><div class="skel"></div></div>';
  if(dq.err)return '<div class="card empty">Kualitas Data belum tersedia: jalankan SQL 008 di Supabase.<br><span class="mu">'+esc(dq.err)+'</span></div>';
  var warn=dq.filter(function(x){return x.level==='warn';}).length,h='<div class="card v10-dqinfo"><h3>🩺 Kualitas Data — 45 hari terakhir</h3><p>Daftar laporan yang <b>tanggal laporannya berbeda dengan tanggal input sebenarnya</b> (jam server WITA). Penyebab umum: aplikasi di HP toko dibiarkan terbuka sejak hari sebelumnya sehingga tanggal form masih kemarin. '
    +'Mulai versi ini tanggal form <b>berganti otomatis</b> tengah malam dan toko diminta konfirmasi bila mengisi untuk tanggal selain hari ini.</p>'
    +'<div class="v10-chips"><span class="c3">⚠️ '+warn+' perlu dicek</span><span class="c2">ℹ️ '+(dq.length-warn)+' wajar (mis. Closing dikirim lewat tengah malam / checklist dicentang esok hari)</span></div>'
    +(isMaster()&&dq.length?'<div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap"><button class="btn s" onclick="v10DqSelAll(\'warn\')">Pilih semua ⚠️</button><button class="btn s" onclick="S.dqSel={};v10RenderAnalitik()">Kosongkan</button><button class="btn s p" onclick="v10DqFix()">📅 Pindahkan terpilih ke tanggal input</button></div>':(dq.length?'<p class="mu">Perbaikan tanggal hanya dapat dilakukan akun Master.</p>':''))+'</div>';
  if(!dq.length)return h+'<div class="card empty">✅ Tidak ada laporan dengan tanggal bermasalah.</div>';
  h+='<div class="card tbl v10-tbl" style="padding:0"><table><tr>'+(isMaster()?'<th></th>':'')+'<th>Jenis</th><th>Toko</th><th>Tanggal laporan</th><th>Diinput</th><th>Keterangan</th><th></th></tr>'
    +dq.map(function(x,i){var key=x.type+'|'+x.id;return '<tr class="'+(x.level==='warn'?'':'v10-muted')+'">'+(isMaster()?'<td><input type="checkbox" '+(S.dqSel[key]?'checked':'')+' onchange="S.dqSel[\''+key+'\']=this.checked"></td>':'')
      +'<td>'+bdg(x.type==='DSO'?'DSO '+x.label:x.type==='MASALAH'?'Masalah':'Checklist')+'</td><td><b>'+esc(x.toko)+'</b></td><td>'+fmtTgl(x.tanggal)+'</td><td><b>'+fmtTgl(x.input)+'</b> '+esc(x.jam||'')+'</td><td class="clamp"><div>'+esc(x.type==='MASALAH'?x.label:x.info)+'</div></td><td>'+(x.level==='warn'?'<span class="late">⚠️ cek</span>':'<span class="mu">wajar</span>')+'</td></tr>';}).join('')+'</table></div>';
  return h;}
function v10DqSelAll(level){(S.anData.dq||[]).forEach(function(x){if(!level||x.level===level)S.dqSel[x.type+'|'+x.id]=true;});v10RenderAnalitik();}
function v10DqFix(){var by={};Object.keys(S.dqSel).forEach(function(k){if(!S.dqSel[k])return;var p=k.split('|');(by[p[0]]=by[p[0]]||[]).push(p[1]);});var types=Object.keys(by);
  if(!types.length)return toast('Pilih data terlebih dahulu',true);var n=types.reduce(function(s,t){return s+by[t].length;},0);
  if(!confirm('Pindahkan '+n+' laporan ke tanggal input sebenarnya?\nSLA kirim DSO akan dihitung ulang.'))return;
  var fixed=0,skip=[];types.reduce(function(p,t){return p.then(function(){return call('fixDates',{type:t,ids:by[t]}).then(function(r){fixed+=r.fixed;skip=skip.concat(r.skipped||[]);});});},Promise.resolve())
    .then(function(){S.dqSel={};toast('✔ '+fixed+' laporan dipindahkan'+(skip.length?' · '+skip.length+' dilewati (sudah ada laporan di tanggal tujuan)':''),'ok');S.anData=null;v10LoadAnalitik();});}

// ---------- GALERI BUKTI ----------
S.gal={days:7,toko:'SEMUA',modul:'Semua',limit:120};S.galRows=null;
function v10GalSet(k,v){S.gal[k]=v;if(k==='modul'){S.gal.limit=120;v10RenderGaleri();return;}v10LoadGaleri();}
function v10LoadGaleri(){var g=S.gal,rg=v10AnRange(g),to=rg.to,from=rg.from;$('pGaleri').innerHTML=v10GalHead(0)+'<div class="v10-gal">'+'<div class="skel" style="height:160px"></div>'.repeat(6)+'</div>';
  return call('photoList',{from:from,to:to,toko:g.toko},true).then(function(rows){S.galRows=rows||[];S.galRange=[from,to];v10RenderGaleri();},function(e){$('pGaleri').innerHTML=v10GalHead(0)+'<div class="card empty">Galeri belum tersedia: jalankan SQL 008 di Supabase.<br><span class="mu">'+esc(String(e))+'</span></div>';});}
function v10GalHead(n){var g=S.gal,mods=['Semua','Checklist','DSO','Masalah','Issue Visit','Visit'],cnt={};(S.galRows||[]).forEach(function(r){cnt[r.modul]=(cnt[r.modul]||0)+r.fotos.length;cnt.Semua=(cnt.Semua||0)+r.fotos.length;});
  return '<div class="card v10-toolbar"><div class="seg">'+[[1,'Hari ini'],[7,'7 hari'],[30,'30 hari']].map(function(d){return '<button class="'+(!g.week&&g.days===d[0]?'on':'')+'" onclick="v10GalSet(\'days\','+d[0]+')">'+d[1]+'</button>';}).join('')+'</div>'+v10WeekSel('',g.week,'v10GalSet(\'week\',this.value)','Week…')
    +'<select onchange="v10GalSet(\'toko\',this.value)"><option value="SEMUA">Semua toko</option>'+S.meta.toko.map(function(t){return '<option '+(g.toko===t?'selected':'')+' value="'+esc(t)+'">'+esc(t)+'</option>';}).join('')+'</select>'
    +'<span class="mu v10-range">'+(S.galRange?fmtTgl(S.galRange[0])+' – '+fmtTgl(S.galRange[1]):'')+'</span></div>'
    +'<div class="v10-tabs">'+mods.map(function(m){return '<button class="'+(g.modul===m?'on':'')+'" onclick="v10GalSet(\'modul\',\''+m+'\')">'+m+' <span class="n">'+(cnt[m]||0)+'</span></button>';}).join('')+'</div>';}
function v10GalItems(){var g=S.gal,defs={};(S.meta.formDef||[]).forEach(function(d){defs[d.id]=d.label;});(S.meta.visitDef||[]).forEach(function(d){defs[d.id]=d.label;});var out=[];
  (S.galRows||[]).filter(function(r){return g.modul==='Semua'||r.modul===g.modul;}).forEach(function(r){r.fotos.forEach(function(f){if(!validId(f.foto))return;
    out.push({id:f.foto,tanggal:r.tanggal,toko:r.toko,modul:r.modul,judul:(r.modul==='DSO'?formById(r.judul).nama+' · '+(defs[f.item]||f.item):r.modul==='Visit'?(defs[f.item]||f.item)+' · '+r.judul:r.judul),oleh:r.oleh,jam:r.jam||''});});});return out;}
function v10RenderGaleri(){var items=v10GalItems(),g=S.gal,h=v10GalHead(items.length);S.galList=items;
  if(!items.length){$('pGaleri').innerHTML=h+'<div class="card empty">📷 Belum ada foto bukti pada periode ini.</div>';return;}
  var byDate={},shown=items.slice(0,g.limit);shown.forEach(function(x,i){x._i=i;(byDate[x.tanggal]=byDate[x.tanggal]||[]).push(x);});
  Object.keys(byDate).sort().reverse().forEach(function(dt){h+='<div class="v10-galday"><h4>'+fmtTgl(dt)+' <span class="mu">'+byDate[dt].length+' foto</span></h4><div class="v10-gal">'+byDate[dt].map(function(x){
    return '<figure onclick="v10GalOpen('+x._i+')"><img loading="lazy" src="'+fotoUrl(x.id,400)+'" data-id="'+x.id+'" onerror="fotoFallback(this)"><span class="chip m-'+x.modul.replace(/\s/g,'')+'">'+esc(x.modul)+'</span><figcaption><b>'+esc(x.toko)+'</b><span>'+esc(x.judul||'')+'</span></figcaption></figure>';}).join('')+'</div></div>';});
  if(items.length>g.limit)h+='<div style="text-align:center;margin:14px"><button class="btn" onclick="S.gal.limit+=120;v10RenderGaleri()">Tampilkan lebih banyak ('+(items.length-g.limit)+' lagi)</button></div>';
  $('pGaleri').innerHTML=h;}
function v10GalOpen(i){var L=S.galList.slice(0,S.gal.limit);v10LbOpen(L.map(function(x){return x.id;}),i,L.map(function(x){return fmtTgl(x.tanggal)+' · '+x.toko+' · '+x.modul+' · '+(x.judul||'')+(x.oleh?' · '+x.oleh:'');}));}
function v10GalExport(){var L=S.galList||[];if(!L.length)return toast('Tidak ada foto',true);downloadCsvV6(L.map(function(x){return {tanggal:x.tanggal,toko:x.toko,modul:x.modul,keterangan:x.judul,oleh:x.oleh,url:fotoUrl(x.id,2000)};}),'GALERI_BUKTI_'+S.galRange[0]+'_sd_'+S.galRange[1]);}

// ---------- DASHBOARD: strip indikator "Hari ini" ----------
var v10RenderDashBase=renderDash;renderDash=function(ms,tr){var r=v10RenderDashBase.apply(this,arguments);try{v10DashPulse(ms,tr);}catch(e){}return r;};
function v10DashPulse(ms,tr){var el=$('pDash');if(!el||!tr||!tr.grid||S.tab!=='dash')return;var td=v10Today(),T=tr.toko,forms=(tr.forms||[]).map(function(f){return f.id;});
  if(!tr.dates||tr.dates.indexOf(td)<0)return;var sent=0,ot=0,pend=0,rej=0,ckD=0,ckT=0,br=0;
  T.forEach(function(t){var g=tr.grid[t]&&tr.grid[t][td];if(!g)return;ckD+=g.ckDone;ckT+=g.ckTot;if(g.msLapor)br++;forms.forEach(function(f){var v=g.dso[f];if(v){sent++;if(v.indexOf('!')<0)ot++;if(v[0]==='S')pend++;if(v[0]==='R')rej++;}});});
  var exp=forms.length*T.length,over=(ms||[]).filter(isLate).length,ck=v10Pct(ckD,ckT),otp=v10Pct(ot,sent);
  var h='<div class="v10-pulse"><div class="v10-pulse-h"><b>⚡ Pulse hari ini</b><span>'+fmtTgl(td)+' · '+T.length+' toko</span><button class="btn s" onclick="go(\'analitik\')">Analitik lengkap →</button></div><div class="v10-kpis six">'
    +v10Kpi('DSO terkirim',sent+'<small>/'+exp+'</small>',v10Pc(v10Pct(sent,exp))+' dari target',v10Tone(v10Pct(sent,exp)),'📨',"goWith('dso',{})")
    +v10Kpi('Tepat waktu',v10Pc(otp),ot+' tepat · '+(sent-ot)+' terlambat',v10Tone(otp),'⏱',"goWith('dso',{riwayat:1})")
    +v10Kpi('Menunggu validasi',pend,'DSO belum di-approve',pend?'md':'hi','🛡',"goWith('dso',{riwayat:1})")
    +v10Kpi('Checklist',v10Pc(ck),ckD+'/'+ckT+' item',v10Tone(ck),'✅',"goWith('ceklis',{})")
    +v10Kpi('Lapor briefing',br+'<small>/'+T.length+'</small>','toko sudah lapor',v10Tone(v10Pct(br,T.length)),'📣',"goWith('MASALAH',{periode:'hari'})")
    +v10Kpi('Masalah overdue',over,(rej?rej+' DSO ditolak · ':'')+'lewat due date',over?'lo':'hi','⏰',"goWith('MASALAH',{periode:'semua',khusus:'terlambat'})")+'</div></div>';
  var nav=el.querySelector('.exec-nav, .v6-dash-tabs');if(nav)nav.insertAdjacentHTML('beforebegin',h);else el.insertAdjacentHTML('afterbegin',h);}
