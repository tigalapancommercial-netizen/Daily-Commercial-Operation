// =======================================================================
// v10.16: TANGGAL BUKA TOKO (Sales Store > Pengaturan). Toko yang belum buka tidak ditagih di peringatan, lonceng, notifikasi HP, dan kepatuhan.
//  Tanggal disimpan di dco.toko.buka (migrasi 20261229_019) dan ikut terbaca bersama daftar toko (S.meta.buka). Kosong = sudah buka.
// =======================================================================
function tkTgl(t){return (S.meta&&S.meta.buka&&S.meta.buka[t])||'';}
function tkBuka(t,g){var b=tkTgl(t);return !b||b<=(g||prToday());}   // sudah buka pada tanggal g
function tkAda(){return !!(S.meta&&S.meta.buka);}
function tkSimpan(t,v){return prQuiet('tokoBuka',{toko:t,buka:v}).then(function(){if(S.meta.buka)S.meta.buka[t]=v;return v;});}
function tkUbah(el){var t=el.dataset.buka,v=el.value,lama=tkTgl(t);if(v===lama)return;if(el.validity&&el.validity.badInput)return;el.disabled=true;
  tkSimpan(t,v).then(function(){el.disabled=false;toast(!v?t+' dianggap sudah buka':v>prToday()?t+' mulai ditagih '+fmtTgl(v):t+' buka sejak '+fmtTgl(v),'ok');},function(e){el.disabled=false;el.value=lama;toast((e&&e.message)||String(e),true);});}
function tkKolom(t){return '<td><input type="date" data-buka="'+esc(t)+'" min="2020-01-01" max="2099-12-31" aria-label="Tanggal buka '+esc(t)+'" value="'+esc(tkTgl(t))+'" onchange="tkUbah(this)"></td>';}
// Ganti akun di perangkat yang sama: halaman dimuat ulang supaya tidak ada sisa tampilan atau data akun sebelumnya di memori.
var tkAkun='',tkBoot=boot;boot=function(){var u=S.me&&S.me.username;if(tkAkun&&u&&u!==tkAkun){location.reload();return;}tkAkun=u||tkAkun;return tkBoot.apply(this,arguments);};
