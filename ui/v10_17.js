// =======================================================================
// v10.17: DASHBOARD SALES UNTUK AKUN TOKO (Sales Store > Dashboard). Isinya sama dengan dashboard pusat, tetapi hanya toko sendiri.
//  Server (dco_skpi_load) memang hanya mengirim data toko pemilik akun, jadi tidak ada data toko lain di perangkat ini.
// =======================================================================
function skKosong(d,tk){var n=0,i,g,r;for(i=1;i<=skHr(d.bulan);i++){g=skTglKe(d.bulan,i);r=d.s[tk+'|'+g];if(g<skHari()&&tkBuka(tk,g)&&!(r&&r.sales!=null))n++;}return n;}
function skFilterToko(d){var F=S.sk.f,b=d.bulan,mx=skTglKe(b,skHr(b)),sel=function(k,l,o){return '<label>'+l+' <select data-fl="'+k+'" onchange="skF(\''+k+'\',this.value)">'+v10Opt(o,F[k])+'</select></label>';};
  return '<div class="card sk-fil">'+sel('per','Periode',SK_PER)+(F.per==='rentang'?'<label>Dari <input type="date" min="'+b+'-01" max="'+mx+'" value="'+F.dari+'" onchange="skF(\'dari\',this.value)"></label><label>Sampai <input type="date" min="'+b+'-01" max="'+mx+'" value="'+F.ke+'" onchange="skF(\'ke\',this.value)"></label>':'')
   +sel('brand','Brand',[['','Semua brand']].concat(SK_B.map(function(q){return [q,q];})))+(F.per!=='bulan'||F.brand?'<button class="btn s" onclick="skFReset()">Hapus filter</button>':'')+'</div>';}
var skHariToko=skRingkasToko;   // kemajuan target, proyeksi, dan daftar harian yang sudah ada
skRingkasToko=function(d,tk){var F=S.sk.f;F.spv=F.toko=F.kon='';
  var L=skSaring(d).filter(function(x){return x.t===tk;});if(!L.length)return '<div class="card empty">Toko ini belum aktif di Sales Store. Hubungi Master.</div>';
  var G=skGab(d,L),k=L[0].k,br=!!F.brand,td=skHari(),jalan=d.bulan===td.slice(0,7),tahun=F.per==='tahun',hr=F.per==='hari',rt=F.per==='rentang'||hr,kos=skKosong(d,tk);
  var h='<div class="card sk-nmt"><b>'+esc(tk)+'</b><span class="mu">Hanya toko ini yang tampil di akun Anda</span></div>'+skFilterToko(d);
  h+='<div class="v6-tiles sk-ub">'+skUbin('Sales '+esc(skPer(d)),hr&&!G.hari?'—':skJt(G.sales),hr&&!G.hari?'belum diisi':br?esc(F.brand):!tahun&&!rt&&k.tumbuh!=null?(k.tumbuh>=0?'naik ':'turun ')+skPct(Math.abs(k.tumbuh))+' dari bulan lalu':'')
    +skUbin('Pencapaian '+(hr?'hari ini':jalan||tahun?'s.d. hari ini':''),skPct(G.achM),G.tMtd?'target '+skJt(G.tMtd):'target belum diisi')+(hr?'':skUbin(tahun?'Dari target setahun':rt?'Dari target rentang':'Dari target sebulan',skPct(G.ach),G.target?'target '+skJt(G.target):''))
    +(br?'':(tahun||rt?'':skUbin('Proyeksi akhir bulan',skJt(k.proy),k.proyAch!=null?skPct(k.proyAch)+' dari target':k.proy==null?'muncul setelah 5 hari terisi':''))
      +skUbin('Transaksi',G.trx.toLocaleString('id-ID'),G.tTcM?skPct(G.achTc)+' dari target '+skAngka(G.tTcM):'')+skUbin('AoV',G.aov==null?'—':skRp(G.aov),G.upt?'UPT '+G.upt.toLocaleString('id-ID',{maximumFractionDigits:1})+' pcs':'')
      +skUbin('SCR (konversi)',G.konversi==null?'—':skPct(G.konversi/100),(G.traffic+G.tcs).toLocaleString('id-ID')+' traffic')+skUbin('Loss sales',G.loss?skJt(G.loss):'—',(G.kl+G.kp)+' komplain')
      +skUbin('Skor KPI',skPct(k.skor),esc(skNmBln(d.bulan)))+skUbin('Belum diisi',kos+' hari',esc(skNmBln(d.bulan))))+'</div>';
  if(!tahun&&!rt&&!br&&k.perlu!=null)h+='<div class="card sk-perlu">'+(k.perlu>0?'Perlu rata-rata <b>'+skRp(k.perlu)+'</b> per hari untuk '+k.sisa+' hari tersisa.':'Target bulan ini sudah tercapai.')+'</div>';
  h+='<div class="sk-dua">'+skGrafik(d,L)+skBrandT(d,L,G)+'</div>';
  if(!br)h+='<h3 class="sk-h">KPI toko · '+esc(skNmBln(d.bulan))+'</h3><div class="card tbl sk-riw" id="skTKpi"><table><thead><tr><th>KPI</th><th>Bobot</th><th>Target</th><th>Realisasi</th><th>Pencapaian</th></tr></thead><tbody>'
    +k.kpi.map(function(q){return '<tr class="clk" onclick="skTab(\'kpi\')"><td><b>'+esc(q.f.nama)+'</b></td><td>'+(q.b?q.b.toLocaleString('id-ID')+'%':'—')+'</td><td>'+skTampil(q.tg==null?null:q.f.satuan==='angka'?Math.ceil(q.tg):q.tg,q.f.satuan)+'</td><td>'+skTampil(q.v,q.f.satuan)+'</td><td>'+skPill(q.a)+'</td></tr>';}).join('')
    +'<tr class="jml"><td>SKOR</td><td></td><td></td><td></td><td>'+skPill(k.skor)+'</td></tr></tbody></table></div>';
  var H=skHariToko(d,tk);return h+'<h3 class="sk-h">Sales harian · '+esc(skNmBln(d.bulan))+'</h3>'+H.slice(H.indexOf('<div class="card tbl sk-riw"'));};
