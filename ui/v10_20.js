// =======================================================================
// v10.20: STEMPEL FOTO + PENGAMAN FOTO BARU. Foto dicap tanggal, jam (jam server, WITA), toko, alamat, dan koordinat.
//  Foto (Kamera maupun Galeri) harus baru diambil: umurnya dihitung dari catatan waktu kamera di dalam file (EXIF), batasnya cfg.fotoUmur.menit.
//  v10.21: batas bawaan 24 jam (cfg.fotoUmur). Foto tanpa catatan waktu (kiriman WhatsApp) memakai waktu tersimpan di HP ini atau tanggal di nama filenya,
//  mana yang lebih lama, dan dicap "Kiriman". Screenshot juga memakai waktu file dan diberi tanda Screenshot.
//  Digambar di kanvas yang memang sudah dipakai untuk mengecilkan foto: tanpa library, tanpa unggahan tambahan.
//  Alamat: Nominatim (OpenStreetMap), https://operations.osmfoundation.org/policies/nominatim/ : hanya saat orang mengunggah foto,
//  satu panggilan per tempat lalu disimpan di HP, jarak antar panggilan > 1 detik, hanya koordinat yang dikirim.
//  GPS / alamat yang gagal atau lambat tidak pernah menahan foto: stempel tetap keluar tanpa bagian itu.
// =======================================================================
var CAP_URL='https://nominatim.openstreetmap.org/reverse',CAP_GPS=6000,CAP_ALM=4000;
var capPos=null,capGps=null,capTolak=false,capJln=null,capTerakhir=0,capGagal=0,capIngat=false;
function capJam(){return window.__dcoJam?window.__dcoJam():Date.now();}
function capBatas(p,ms){return Promise.race([p,new Promise(function(ok){setTimeout(ok,ms,null);})]);}

// ---------- lokasi: diminta saat tombol Kamera ditekan supaya sudah siap ketika fotonya jadi ----------
function capLokasi(){if(capPos&&Date.now()-capPos.t<60000)return Promise.resolve(capPos);if(capGps)return capGps;if(!navigator.geolocation)return Promise.resolve(null);
  capGps=new Promise(function(ok){navigator.geolocation.getCurrentPosition(function(p){capTolak=false;capPos={lat:p.coords.latitude,lng:p.coords.longitude,akurat:Math.round(p.coords.accuracy||0),t:Date.now()};ok(capPos);},
    function(e){capTolak=!!e&&e.code===1;ok(null);},{enableHighAccuracy:true,timeout:15000,maximumAge:60000});}).then(function(p){capGps=null;if(p)capAlamat(p);return p;});return capGps;}
function capIzin(){try{return navigator.permissions.query({name:'geolocation'}).then(function(s){return s.state;},function(){return '';});}catch(e){return Promise.resolve('');}}

// ---------- alamat ----------
function capJarak(a,b){var r=Math.PI/180,x=(b.lng-a.lng)*r*Math.cos((a.lat+b.lat)/2*r),y=(b.lat-a.lat)*r;return Math.sqrt(x*x+y*y)*6371000;}
function capBuku(){try{var L=JSON.parse(localStorage.getItem('opr_alamat')||'[]');return Array.isArray(L)?L.filter(function(x){return x&&x.a&&Date.now()-x.t<90*86400000;}):[];}catch(e){return [];}}
function capRapi(d){var a=(d&&d.address)||{},o=[],jl=a.road||a.pedestrian||a.footway||a.path||'';
  [jl&&jl+(a.house_number?' No. '+a.house_number:''),a.neighbourhood||a.hamlet,a.village||a.suburb||a.quarter,a.city_district||a.district||a.subdistrict||a.municipality,a.city||a.town||a.county||a.regency,a.state,a.postcode]
    .forEach(function(x){x=String(x||'').trim();if(x&&o.indexOf(x)<0)o.push(x);});return o.join(', ');}
function capAlamat(p){var ada=capBuku().map(function(x){return {x:x,j:capJarak(p,x)};}).filter(function(x){return x.j<=50;}).sort(function(a,b){return a.j-b.j;})[0];
  if(ada)return Promise.resolve(ada.x.a);if(capJln)return capJln;if(!navigator.onLine||Date.now()<capGagal)return Promise.resolve('');
  var ac=new AbortController(),tm=setTimeout(function(){ac.abort();},10000);
  capJln=new Promise(function(ok){setTimeout(ok,Math.max(0,capTerakhir+1200-Date.now()));}).then(function(){capTerakhir=Date.now();
      return fetch(CAP_URL+'?format=jsonv2&zoom=18&addressdetails=1&accept-language=id&lat='+p.lat.toFixed(5)+'&lon='+p.lng.toFixed(5),{signal:ac.signal,credentials:'omit'});})
    .then(function(r){if(!r.ok)throw new Error(r.status);return r.json();}).then(function(d){var a=capRapi(d);
      if(a)try{localStorage.setItem('opr_alamat',JSON.stringify([{lat:p.lat,lng:p.lng,a:a,t:Date.now()}].concat(capBuku()).slice(0,30)));}catch(e){}return a;})
    .catch(function(){capGagal=Date.now()+60000;return '';}).then(function(a){clearTimeout(tm);capJln=null;return a;});return capJln;}

// ---------- waktu pengambilan foto: DateTimeOriginal di EXIF (JPEG, HEIC, WebP, PNG) ----------
function capExif(u){var n=u.length,p=-1,i;for(i=0;i<n-20;i++)if((u[i]===69&&u[i+1]===120&&u[i+2]===105&&u[i+3]===102&&!u[i+4]&&!u[i+5]&&(p=i+6))||(u[i]===101&&u[i+1]===88&&u[i+2]===73&&u[i+3]===102&&(p=i+4))){
    var le=u[p]===73&&u[p+1]===73;if(le||(u[p]===77&&u[p+1]===77))break;p=-1;}
  if(p<0)return null;var v=new DataView(u.buffer,u.byteOffset+p,n-p),tg={},baca=function(o){var j,k=v.getUint16(o,le);for(j=0;j<k;j++){var e=o+2+j*12,t=v.getUint16(e,le),c=v.getUint32(e+4,le);
      if(t===0x8769)tg.sub=v.getUint32(e+8,le);else if(t===0x9003||t===0x9004||t===0x9011||t===0x9012){var q=c>4?v.getUint32(e+8,le):e+8,x='';for(var z=0;z<c-1;z++)x+=String.fromCharCode(v.getUint8(q+z));tg[t]=x;}}};
  try{baca(v.getUint32(4,le));if(tg.sub)baca(tg.sub);}catch(e){}
  var asli=tg[0x9003]?0:1,m=/^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)/.exec(tg[0x9003+asli]||''),z=/^([+-])(\d\d):(\d\d)/.exec(tg[0x9011+asli]||'');if(!m||m[1]<'2000')return null;
  return z?Date.UTC(m[1],m[2]-1,m[3],m[4],m[5],m[6])-(z[1]==='-'?-1:1)*(z[2]*60+ +z[3])*60000:new Date(+m[1],m[2]-1,+m[3],+m[4],+m[5],+m[6]).getTime();}

// ---------- pengaman: foto harus baru ----------
var capLonggar=false;
function capMenit(){var c=S.meta&&cfg().fotoUmur;return c&&c.menit!=null?+c.menit:1440;}
function capLama(m){return m<60?m+' menit':m%1440?m/60+' jam':m/1440*24+' jam';}
function capSs(f){return f.__capSs||/png/i.test(f.type||'')||/screen.?shot|tangkapan/i.test(f.name||'');}
// Tanggal di nama file: IMG-20261230-WA0012.jpg (hari saja: dihitung sampai akhir hari itu), IMG_20261230_093011.jpg, WhatsApp Image 2026-12-30 at 09.30.11.jpeg
function capNama(n){var m=/(?:^|\D)(20\d\d)[-_.]?([01]\d)[-_.]?([0-3]\d)(?:(?:[-_ ]| at )([0-2]\d)[-_.:]?([0-5]\d)[-_.:]?([0-5]\d))?(?!\d)/.exec(n||'');if(!m||+m[2]<1||m[2]>12||+m[3]<1||m[3]>31)return null;
  return Date.UTC(m[1],m[2]-1,m[3],m[4]||23,m[5]||59,m[6]||59)-8*3600000;}
function capCek(f,s){return f.slice(0,262144).arrayBuffer().then(function(b){return capExif(new Uint8Array(b));},function(){return null;}).then(function(x){
    var kini=capJam(),geser=kini-Date.now(),bts=capMenit(),umur;s.jenis=s.kam?'kamera':capSs(f)?'ss':'galeri';
    // Kamera: dibanding jam HP itu sendiri. Galeri: dibanding jam server, supaya memundurkan jam HP tidak meloloskan foto lama
    if(x!=null)umur=(s.kam?Date.now():kini)-x;else{umur=Date.now()-(f.lastModified||Date.now());if(s.jenis==='galeri'){s.jenis='kiriman';var nm=capNama(f.name);if(nm)umur=Math.max(umur,kini-nm);}}
    s.t=kini-Math.max(0,umur);if(!bts)return;
    if(umur>bts*60000)s.tolakFoto=[(s.jenis==='kiriman'||s.jenis==='ss'?'File foto tertanggal ':'Foto diambil ')+capWaktu(s.t),'Batasnya '+capLama(bts)+'.'];
    else if(umur<-7200000&&!s.kam)s.tolakFoto=['Jam foto lebih maju dari jam sebenarnya','Jam foto: '+capWaktu(s.t)+'.'];
    if(s.tolakFoto&&Math.abs(geser)>300000)s.tolakFoto[1]+=' Jam HP ini berbeda '+Math.round(Math.abs(geser)/60000)+' menit dari jam sebenarnya. Nyalakan tanggal dan waktu otomatis di pengaturan HP, lalu foto ulang.';});}
function capPesan(f,s){var ada=$('capTolak'),li='<li><b>'+esc(s.tolakFoto[0])+'</b><br><span class="mu">'+esc(s.tolakFoto[1])+'</span></li>';if(ada){ada.insertAdjacentHTML('beforeend',li);return;}
  v10Modal({title:'🚫 Foto ditolak, harus foto baru',okText:'Mengerti',noCancel:true,html:'<ul id="capTolak" class="v6-ol">'+li+'</ul><p>Ambil foto baru dengan tombol <b>Kamera</b>, atau pilih foto lain yang umurnya masih dalam batas. Foto dari HP lain juga boleh.</p>'});}

// ---------- tandai foto yang dipilih ----------
var capFilesBase=v10Files;v10Files=function(inp){var kam=!!inp&&inp.hasAttribute&&inp.hasAttribute('capture'),L=capFilesBase.apply(this,arguments);L.forEach(function(f){if(v10IsImgFile(f))capTandai(f,kam);});return L;};
function capTandai(f,kam){var s={kam:kam,t:capJam(),up:capJam(),toko:(S.me&&(S.me.toko||S.me.nama))||''};f.__cap=s;if(capLonggar)f.__capSs=1;
  s.siap=Promise.resolve().then(function(){if(f.__cap===s)return capCek(f,s);}).then(function(){if(f.__cap!==s)return;if(s.tolakFoto)return capPesan(f,s);if(s.jenis==='ss')return;
    return capIzin().then(function(z){return capBatas(capLokasi(),z==='prompt'?20000:CAP_GPS);}).then(function(p){if(!p&&capPos&&Date.now()-capPos.t<300000)p=capPos;s.pos=p;s.tolak=!p&&capTolak;
      if(s.tolak&&!capIngat){capIngat=true;setTimeout(function(){toast('Izin lokasi dimatikan, jadi alamat tidak tercetak di foto. Nyalakan izin Lokasi untuk aplikasi ini di pengaturan HP / browser.',true);},3500);}
      return p?capBatas(capAlamat(p),CAP_ALM):'';}).then(function(a){s.alamat=a||'';});}).catch(function(e){console.warn('stempel foto',e);});}
function capSiap(fs){return Promise.all(fs.map(function(f){return f&&f.__cap?f.__cap.siap:null;})).then(function(){fs.forEach(function(f){if(f&&f.__cap&&f.__cap.tolakFoto)throw new Error('Foto ditolak: '+f.__cap.tolakFoto[0]);});});}
// Screenshot laporan (sales, cancel transaksi, setoran, stock opname) boleh tanpa catatan kamera, asal filenya baru
var capDsoBase=dsoFoto;dsoFoto=function(id){var d=((S.meta&&S.meta.formDef)||[]).filter(function(x){return x.id===id;})[0]||{};capLonggar=/screen|struk|setor|cancel|stock opname/i.test(d.label+' '+d.deskripsi);try{return capDsoBase.apply(this,arguments);}finally{capLonggar=false;}};
var capKolaseBase=v10CollageP;v10CollageP=function(){return capKolaseBase.apply(this,arguments).catch(function(e){Object.keys(S.v10Src).forEach(function(k){S.v10Src[k]=S.v10Src[k].filter(function(f){return !(f.__cap&&f.__cap.tolakFoto);});});throw e;});};

// ---------- gambar stempel di kotak (x,y,w,h) ----------
function capWaktu(t){var d=new Date(t+8*3600000),z=function(n){return ('0'+n).slice(-2);};
  return ['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'][d.getUTCDay()]+', '+d.getUTCDate()+' '+['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'][d.getUTCMonth()]+' '+d.getUTCFullYear()+'  '+z(d.getUTCHours())+':'+z(d.getUTCMinutes())+':'+z(d.getUTCSeconds())+' WITA';}
function capHari(t){return Math.floor((t+8*3600000)/86400000);}
function capBaris(s){var p=s.pos,k=s.jenis==='kiriman',g=k||s.jenis==='galeri';if(s.jenis==='ss')return [['Screenshot  '+capWaktu(s.t)+(s.toko?'  '+s.toko:''),0]];
  var o=[[capWaktu(s.t),1]];if(s.toko||g)o.push([s.toko+(g?'  ('+(k?'Kiriman, jam di atas = jam file':'Galeri')+', diunggah '+(capHari(s.up)===capHari(s.t)?capWaktu(s.up).slice(-13):capWaktu(s.up))+')':''),1]);
  if(s.alamat)o.push([(g?'Lokasi unggah: ':'')+(p.akurat>300?'Sekitar ':'')+s.alamat,0]);
  if(p)o.push([p.lat.toFixed(6)+', '+p.lng.toFixed(6)+(p.akurat?' (±'+p.akurat+' m)':'')+(s.alamat?'  © OpenStreetMap':'  alamat belum terbaca'),0]);
  else o.push([s.tolak?'Lokasi tidak diizinkan di HP ini':'Lokasi tidak terbaca',0]);return o;}
function capGambar(x,s,X,Y,W,H){var u=Math.max(13,Math.round(Math.min(W,H)*0.024)),pad=Math.round(u*0.7),tg=Math.round(u*1.32),L=[],f=function(b){return (b?'700 ':'500 ')+u+'px system-ui,-apple-system,Roboto,"Segoe UI",Arial,sans-serif';};
  x.save();x.textBaseline='middle';
  capBaris(s).forEach(function(b){x.font=f(b[1]);var br='';String(b[0]).split(' ').forEach(function(k){var c=br?br+' '+k:k;if(br&&x.measureText(c).width>W-2*pad){L.push([br,b[1]]);br=k;}else br=c;});L.push([br,b[1]]);});
  var t=L.length*tg+pad*1.2,y0=Y+H-t;x.beginPath();x.rect(X,Y,W,H);x.clip();x.fillStyle='rgba(8,15,30,.62)';x.fillRect(X,y0,W,t);x.fillStyle='#fff';
  L.forEach(function(b,i){x.font=f(b[1]);x.fillText(b[0],X+pad,y0+pad*0.6+tg*(i+0.5),W-2*pad);});x.restore();}
var capKompresBase=v10CompressP;v10CompressP=function(f){if(!f||!f.__cap)return capKompresBase.apply(this,arguments);
  return Promise.all([v10LoadImgP(f),capSiap([f])]).then(function(r){var c=v10Canvas(r[0],V10_MAX),s=f.__cap,k;if(!s)return v10Encode(c);
    if(s.jenis==='ss'){k=c;c=document.createElement('canvas');c.width=k.width;c.height=k.height+Math.round(Math.max(13,Math.min(k.width,k.height)*0.024)*4);var x=c.getContext('2d');x.fillStyle='#0f172a';x.fillRect(0,0,c.width,c.height);x.drawImage(k,0,0);}
    capGambar(c.getContext('2d'),s,0,0,c.width,c.height);return v10Encode(c);});};
// Contoh foto (Master) bukan bukti kerja: tidak dicap
var capUpBase=v10UploadMany;v10UploadMany=function(files,prefix){if(prefix==='contoh')files.forEach(function(f){delete f.__cap;});if(prefix==='periodik_sales_report')files.forEach(function(f){f.__capSs=1;});return capUpBase.apply(this,arguments);};

// ---------- tombol Kamera / Galeri: minta izin lokasi dulu (sekali per HP), lalu lokasi diambil selagi memotret ----------
function capTanya(){try{return +(localStorage.getItem('opr_lokasi')||0);}catch(e){return 1;}}
document.addEventListener('click',function(e){var l=e.target.closest&&e.target.closest('label'),i=l&&l.querySelector('input[type=file][capture],input[type=file][accept^="image"]');if(!i||e.target===i||!navigator.geolocation)return;
  if(capTanya()||!window.isSecureContext){capLokasi();return;}
  e.preventDefault();e.stopPropagation();
  var tandai=function(){try{localStorage.setItem('opr_lokasi',Date.now());}catch(x){}},buka=function(){if(navigator.userActivation&&!navigator.userActivation.isActive||!document.contains(i))toast('Tekan tombol fotonya sekali lagi','ok');else i.click();};
  capIzin().then(function(z){if(z==='granted'||z==='denied'){tandai();capLokasi();return buka();}
    return v10Modal({title:'📍 Nyalakan lokasi untuk stempel foto',okText:'Izinkan lokasi',cancelText:'Tanpa lokasi',html:'<p>Foto akan dicap <b>tanggal, jam, toko, dan alamat</b>. Setelah ini HP menanyakan izin lokasi, pilih <b>Izinkan</b>.</p><p class="mu">Lokasi hanya dibaca saat Anda mengunggah foto. Koordinatnya dikirim ke OpenStreetMap untuk dicari alamatnya, tanpa nama atau data lain.</p>'}).then(function(ok){tandai();if(!ok)return buka();return capBatas(capLokasi(),20000).then(buka);});});},true);

// ---------- Pengaturan (Master): batas umur foto ----------
var capSetBase=renderSet;renderSet=function(){var r=capSetBase.apply(this,arguments);if(S.setTab!=='umum'||!isMaster()||$('capSet'))return r;var m=capMenit();
  $('setBody').insertAdjacentHTML('afterbegin','<div class="card" id="capSet"><h3>📸 Foto harus baru</h3><div class="row"><div style="flex:0 1 260px"><label for="capMnt">Umur foto paling lama</label><select id="capMnt" onchange="capSimpan(this)">'
    +[[15,'15 menit'],[30,'30 menit'],[60,'1 jam'],[120,'2 jam'],[1440,'24 jam'],[0,'Tidak dibatasi']].map(function(x){return '<option value="'+x[0]+'"'+(x[0]===m?' selected':'')+'>'+x[1]+'</option>';}).join('')
    +'</select></div></div><p class="mu">Berlaku untuk Kamera dan Galeri di semua menu. Foto dari HP lain dan kiriman WhatsApp diterima selama masih dalam batas. WhatsApp menghapus jam pengambilan, jadi untuk foto kiriman yang dihitung adalah jam file diterima, dan stempelnya bertanda Kiriman.</p></div>');return r;};
function capSimpan(el){call('cfgSave',{key:'fotoUmur',value:{menit:+el.value}}).then(function(c){S.meta.cfg.fotoUmur=c.fotoUmur;toast('Batas umur foto tersimpan','ok');}).catch(function(){el.value=capMenit();});}
