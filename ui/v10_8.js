// =======================================================================
// v10.8: contoh visual di tiap laporan yang diminta dari toko (Sales, Genset, APAR, dan semua form Daily Store Operation).
//  • Bawaan: ilustrasi SVG ringan + daftar apa yang harus terlihat di foto. Tidak memakai penyimpanan.
//  • Master bisa mengganti ilustrasi dengan foto asli toko + catatan. Disimpan di pengaturan 'contoh' (tanpa SQL baru).
// =======================================================================
function ctR(x,y,w,h,f,r,s){return '<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+f+'"'+(r?' rx="'+r+'"':'')+(s?' stroke="'+s+'" stroke-width="2"':'')+'/>';}
function ctC(x,y,r,f,s,w){return '<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+f+'"'+(s?' stroke="'+s+'" stroke-width="'+(w||2)+'"':'')+'/>';}
function ctL(d,s,w,f){return '<path d="'+d+'" stroke="'+(s||'none')+'" stroke-width="'+(w||2)+'" fill="'+(f||'none')+'" stroke-linecap="round" stroke-linejoin="round"/>';}
function ctT(x,y,t,z,f,a){return '<text x="'+x+'" y="'+y+'" font-size="'+(z||10)+'" fill="'+(f||'#334155')+'" text-anchor="'+(a||'middle')+'" font-weight="700" font-family="inherit">'+t+'</text>';}
function ctRoom(w,f){return ctR(0,0,240,150,w||'#e8eef6')+ctR(0,118,240,32,f||'#cbd5e1');}
function ctOrang(x,y,c){return ctC(x,y,8,'#e8b48c')+ctL('M'+(x-8)+' '+(y-1)+'a8 8 0 0116 0z','#1e293b',1,'#1e293b')+ctR(x-10,y+9,20,27,c||'#4f46e5',5)+ctR(x-8,y+36,7,24,'#1e293b',2)+ctR(x+1,y+36,7,24,'#1e293b',2)+ctR(x-9,y+59,9,4,'#fff',2,'')+ctR(x+1,y+59,9,4,'#fff',2)+ctR(x+2,y+15,6,4,'#fff',1);}
function ctOk(x,y,r){r=r||11;return ctC(x,y,r,'#16a34a')+ctL('M'+(x-r*.45)+' '+y+'l'+r*.35+' '+r*.35+' '+r*.6+' -'+r*.7,'#fff',r*.25);}
function ctHp(isi){return ctR(0,0,240,150,'#e2e8f0')+ctR(66,6,108,138,'#0f172a',12)+ctR(71,14,98,122,'#fff',5)+isi;}
function ctBaju(x,y){var c=['#ef4444','#f59e0b','#2563eb','#16a34a','#7c3aed','#0891b2'],h=ctL('M'+x+' '+y+'h68','#475569',3);c.forEach(function(k,i){var a=x+4+i*11;h+=ctL('M'+(a+4)+' '+y+'v4','#475569',1)+ctR(a,y+4,9,26,k,2);});return h;}
function ctGenset(x,y){return ctR(x,y,130,62,'#f59e0b',5,'#b45309')+ctR(x+8,y+9,34,26,'#1e293b',3)+ctC(x+17,y+18,5,'#e2e8f0')+ctC(x+31,y+18,5,'#e2e8f0')+ctR(x+13,y+27,24,4,'#22c55e',1)+[0,1,2,3,4].map(function(i){return ctR(x+54,y+12+i*9,64,4,'#b45309',1);}).join('')+ctR(x+4,y+62,16,7,'#334155')+ctR(x+110,y+62,16,7,'#334155');}
function ctApar(x,y){return ctR(x,y,30,64,'#dc2626',8)+ctR(x+9,y-9,12,10,'#334155',2)+ctL('M'+(x+6)+' '+(y-12)+'h22','#334155',4)+ctL('M'+(x+9)+' '+(y-6)+'c-18 4-16 22-12 38','#334155',3)+ctR(x+5,y+20,20,24,'#fff',2)+ctT(x+15,y+35,'APAR',7,'#dc2626');}
function ctToko(buka,lampu){return ctR(0,0,240,150,lampu?'#172554':'#dbeafe')+ctR(0,126,240,24,lampu?'#334155':'#94a3b8')+ctR(30,30,180,98,lampu?'#475569':'#f8fafc',3,'#64748b')+ctR(44,36,152,20,lampu==='neon'?'#fde047':'#4f46e5',4)+ctT(120,50,'NAMA TOKO',11,lampu==='neon'?'#7c2d12':'#fff')+(buka==='tutup'?ctR(44,62,152,64,'#94a3b8',2)+[0,1,2,3,4,5].map(function(i){return ctL('M44 '+(71+i*9)+'h152','#64748b',1.5);}).join(''):ctR(44,62,46,64,lampu?'#fef3c7':'#bae6fd',2)+ctR(150,62,46,64,lampu?'#fef3c7':'#bae6fd',2)+ctR(94,62,52,64,buka?'#fef9c3':'#7dd3fc',1)+(buka?ctL('M94 62l-14 8v52l14 4zM146 62l14 8v52l-14 4z','#0369a1',2,'#e0f2fe'):ctL('M120 62v64','#0369a1',2)+ctC(115,96,2.5,'#0369a1')+ctC(125,96,2.5,'#0369a1')));}
function ctGembok(x,y){return ctL('M'+(x-7)+' '+y+'v-8a7 7 0 0114 0v8','#475569',4)+ctR(x-12,y,24,19,'#f59e0b',3,'#b45309')+ctC(x,y+9,3,'#7c2d12');}
function ctLayar(x,y,w,h,isi){return ctR(x,y,w,h,'#0f172a',5)+ctR(x+4,y+4,w-8,h-8,'#1e3a8a',2)+(isi||'')+ctR(x+w/2-4,y+h,8,8,'#475569')+ctR(x+w/2-18,y+h+7,36,4,'#475569',2);}
function ctToilet(){return ctRoom('#ecfeff','#bae6fd')+[1,2,3,4,5].map(function(i){return ctL('M'+i*40+' 0v118','#cffafe',2);}).join('')+ctR(98,34,44,34,'#fff',5,'#94a3b8')+ctL('M92 72h56c0 22-10 32-18 34v14h-20v-14c-8-2-18-12-18-34z','#94a3b8',2,'#fff')+ctR(168,56,20,16,'#fff',3,'#94a3b8')+ctR(171,70,14,12,'#fff',1,'#cbd5e1')+ctT(178,96,'tisu',9)+ctR(46,84,14,24,'#22d3ee',3)+ctR(50,77,6,8,'#0891b2',1)+ctT(53,130,'sabun',9)+ctR(200,92,20,26,'#64748b',3)+ctOk(218,18);}
function ctKolase(a){var n=a.length,k=n>4?3:2,w=240/k,b=150/Math.ceil(n/k),h=ctR(0,0,240,150,'#fff');a.forEach(function(t,i){var x=i%k*w,y=Math.floor(i/k)*b;h+=ctR(x+2,y+2,w-4,b-4,['#dbeafe','#dcfce7','#fef3c7','#fae8ff','#cffafe','#ffe4e6'][i%6],5)+ctOk(x+w/2,y+b/2-7,9)+ctT(x+w/2,y+b/2+18,t,n>4?9:11);});return h;}
var CT_ART={
  fisik:function(){return ctRoom()+ctGenset(55,48)+ctOk(210,24);},
  oli:function(){return ctR(0,0,240,150,'#f1f5f9')+ctL('M50 22l122 92','#94a3b8',9)+ctL('M136 87l36 27','#92400e',9)+ctC(43,17,12,'none','#f59e0b',6)+ctL('M125 93l12-16M157 117l12-16','#0f172a',3)+ctT(116,108,'MAX',11)+ctT(182,98,'MIN',11)+ctT(72,136,'oli di antara MIN dan MAX',10,'#15803d')+ctOk(212,22);},
  solar:function(){return ctR(0,0,240,150,'#f1f5f9')+ctC(120,84,54,'#fff','#334155',5)+ctL('M80 92a42 42 0 0112-36','#dc2626',7)+ctL('M102 47a42 42 0 0158 45','#16a34a',7)+ctT(88,112,'E',14,'#dc2626')+ctT(153,112,'F',14,'#15803d')+ctL('M120 86l27-22','#0f172a',4)+ctC(120,86,6,'#0f172a')+ctT(120,122,'SOLAR',10);},
  radiator:function(){return ctRoom()+ctR(50,40,100,72,'#94a3b8',4,'#475569')+[0,1,2,3,4,5,6].map(function(i){return ctL('M'+(60+i*13)+' 48v56','#475569',2);}).join('')+ctR(88,30,24,11,'#1e293b',3)+ctR(168,50,34,60,'#f8fafc',5,'#475569')+ctR(170,74,30,34,'#22d3ee',3)+ctL('M168 66h12M168 92h12','#dc2626',2)+ctT(216,69,'MAX',9)+ctT(215,95,'MIN',9)+ctT(185,130,'air cukup',10,'#15803d');},
  aki:function(){return ctRoom()+ctR(60,52,120,62,'#1e293b',5)+ctR(66,72,108,26,'#fff',2)+ctT(120,90,'AKI 12V',13)+ctR(76,42,16,11,'#dc2626',2)+ctR(148,42,16,11,'#2563eb',2)+ctL('M84 42c0-26-30-20-52-22','#dc2626',5)+ctL('M156 42c0-26 30-20 52-22','#0f172a',5)+ctT(84,66,'+',14,'#fff')+ctT(156,66,'−',14,'#fff')+ctT(120,136,'terminal bersih dan kencang',10,'#15803d');},
  panel:function(){return ctRoom()+ctR(62,14,116,104,'#e2e8f0',4,'#64748b')+ctT(120,30,'PANEL / ATS',10)+ctC(84,44,6,'#ef4444')+ctC(108,44,6,'#facc15')+ctC(132,44,6,'#3b82f6')+ctC(156,44,6,'#22c55e')+[0,1,2,3,4].map(function(i){return ctR(76+i*18,60,14,24,'#1e293b',2)+ctR(80+i*18,63,6,9,'#fff',1);}).join('')+ctL('M80 86v16h80v-16','#2563eb',3)+ctOk(210,24);},
  area:function(){return ctRoom()+ctL('M20 126h150v16h-150z','#facc15',3)+ctGenset(30,54)+ctApar(192,56)+ctR(40,14,54,20,'#fff',2,'#94a3b8')+ctL('M44 20h46M44 27h46','#94a3b8',2)+ctT(134,28,'ventilasi terbuka',9)+ctT(120,139,'area bebas barang',9,'#92400e');},
  jalan:function(){return ctR(0,0,240,150,'#1e293b')+ctR(24,16,192,84,'#0f172a',6,'#475569')+ctR(38,28,78,42,'#dcfce7',4)+ctT(77,48,'220 V',17,'#15803d')+ctT(77,63,'50 Hz',11,'#15803d')+ctC(150,48,17,'#fff','#94a3b8',3)+ctL('M150 48l9-9','#dc2626',3)+ctC(192,40,8,'#22c55e')+ctT(192,62,'RUN',10,'#fff')+ctT(120,90,'HOUR METER 01250',11,'#fff')+ctT(120,126,'foto panel saat mesin menyala',11,'#fde68a');},
  tekanan:function(){return ctR(0,0,240,150,'#f1f5f9')+ctC(120,78,60,'#fff','#334155',6)+ctL('M79 98a46 46 0 013-46','#dc2626',10)+ctL('M88 45a46 46 0 0164 0','#16a34a',10)+ctL('M158 52a46 46 0 013 46','#f59e0b',10)+ctL('M120 80l3-36','#0f172a',5)+ctC(120,80,7,'#0f172a')+ctT(120,112,'jarum di HIJAU',11,'#15803d');},
  segel:function(){return ctR(0,0,240,150,'#f1f5f9')+ctL('M46 44h80','#334155',12)+ctL('M46 66h70','#334155',12)+ctR(74,38,18,34,'#facc15',3,'#a16207')+ctT(83,92,'segel utuh',11,'#15803d')+ctR(142,30,78,92,'#fff',4,'#64748b')+ctR(142,30,78,18,'#dc2626',3)+ctT(181,43,'LABEL',10,'#fff')+ctT(181,64,'Isi ulang',9)+ctT(181,77,'12/06/2026',10)+ctT(181,95,'Kedaluwarsa',9)+ctT(181,108,'12/06/2027',10);},
  pin:function(){return ctR(0,0,240,150,'#f1f5f9')+ctL('M40 50h112','#334155',14)+ctL('M40 84h100','#334155',14)+ctR(84,40,26,58,'#475569',3)+ctL('M97 66h54','#94a3b8',5)+ctC(168,66,17,'none','#eab308',6)+ctT(168,104,'pin terpasang',11,'#15803d')+ctOk(212,22);},
  tabung:function(){return ctRoom()+ctApar(105,42)+ctL('M144 52l22-14M144 78h26M96 84l-24 6','#64748b',1.5)+ctT(192,38,'tidak karat',10)+ctT(200,82,'tidak penyok',10)+ctT(40,94,'tidak bocor',10);},
  posisi:function(){return ctRoom()+ctR(97,14,46,22,'#dc2626',3)+ctT(120,29,'APAR ▼',10,'#fff')+ctR(100,48,40,6,'#64748b')+ctApar(105,52)+ctL('M170 112v-52M165 65l5-6 5 6M165 107l5 6 5-6','#0f172a',2)+ctT(176,136,'menggantung di dinding',10,'#15803d');},
  akses:function(){return ctRoom()+ctR(34,16,46,20,'#dc2626',3)+ctT(57,30,'APAR ▼',9,'#fff')+ctApar(42,54)+ctL('M88 128h124M202 120l10 8-10 8','#16a34a',4)+ctOrang(158,44,'#0891b2')+ctT(146,24,'jalan ke APAR kosong',10,'#15803d');},
  sales:function(){return ctHp(ctR(71,14,98,18,'#4f46e5',4)+ctT(120,26,'Laporan Penjualan',9,'#fff')+ctT(120,42,'Periode + nama toko',8,'#64748b')+ctT(120,60,'Rp 138.000.000',12)+ctT(120,72,'Total penjualan',7,'#64748b')+[22,30,18,34,26,38,30].map(function(h,i){return ctR(81+i*11,122-h,8,h,'#60a5fa',1);}).join('')+ctL('M78 123h84','#94a3b8',1))+ctOk(206,24);},
  buka:function(){return ctToko('')+ctOrang(107,68,'#4f46e5')+ctL('M116 86l6 8','#e8b48c',4)+ctOk(224,16,10);},
  siap:function(){return ctToko('buka')+ctR(98,66,44,14,'#16a34a',2)+ctT(120,76,'BUKA',10,'#fff')+ctOk(224,16,10);},
  tutup:function(){return ctToko('tutup')+ctGembok(120,106)+ctOk(224,16,10);},
  bersih:function(){return ctKolase(['Pintu kaca','Display','Rak','Fitting room','Kasir','Gudang']);},
  fasilitas:function(){return ctKolase(['Musik','Lampu','CCTV','Internet','Printer','Komputer']);},
  grooming:function(){return ctRoom()+[36,78,120,162,204].map(function(x){return ctOrang(x,54,'#4f46e5');}).join('')+ctT(120,24,'satu tim, kepala sampai sepatu terlihat',10,'#15803d');},
  briefing:function(){return ctRoom()+ctR(16,20,54,38,'#fff',3,'#94a3b8')+ctL('M24 48l12-10 10 6 14-16','#2563eb',3)+ctOrang(92,50,'#dc2626')+[142,174,206].map(function(x){return ctOrang(x,56);}).join('')+ctT(170,28,'leader dan tim terlihat',10,'#15803d');},
  greeting:function(){return ctRoom('#fef9c3')+ctR(86,22,68,96,'#bae6fd',2,'#0369a1')+ctL('M120 22v96','#0369a1',2)+ctOrang(52,54)+ctOrang(188,54)+ctL('M60 72l-8 8M180 72l8 8','#e8b48c',5)+ctR(36,8,66,18,'#fff',8,'#4f46e5')+ctT(69,20,'Selamat pagi',9);},
  setor:function(){return ctR(0,0,240,150,'#e2e8f0')+ctR(50,10,140,130,'#fff',4,'#94a3b8')+ctR(50,10,140,22,'#1d4ed8',3)+ctT(120,25,'BUKTI SETORAN BANK',10,'#fff')+ctT(62,50,'Tanggal',10,'#64748b','start')+ctT(178,50,'28/12/2026',10,'','end')+ctT(62,70,'Toko',10,'#64748b','start')+ctT(178,70,'NAMA TOKO',10,'','end')+ctT(62,90,'Jumlah',10,'#64748b','start')+ctT(178,90,'Rp 4.850.000',11,'','end')+ctR(104,102,72,26,'none',3,'#16a34a')+ctT(140,119,'BERHASIL',11,'#16a34a');},
  suhu:function(){return ctR(0,0,240,150,'#e0f2fe')+ctR(60,28,120,86,'#fff',12,'#64748b')+ctR(72,42,96,44,'#d9f99d',5)+ctT(120,74,'23.4°C',26,'#1e293b')+ctT(120,104,'Thermometer',10,'#64748b')+ctT(120,136,'angka terbaca, 22 sampai 24°C',11,'#15803d');},
  toilet:ctToilet,
  display:function(){return ctRoom()+ctBaju(16,28)+ctBaju(16,72)+ctBaju(156,28)+ctBaju(156,72)+ctR(98,84,44,34,'#a16207',2)+[0,1,2].map(function(i){return ctR(102,64+i*7,36,6,['#fca5a5','#93c5fd','#86efac'][i],1);}).join('')+ctT(120,28,'rapi',11,'#15803d')+ctT(120,42,'dan penuh',11,'#15803d');},
  loker:function(){return ctRoom()+[0,1,2,3].map(function(i){var x=30+i*46;return ctR(x,20,40,96,'#94a3b8',2,'#475569')+ctR(x+4,25,32,40,'#f8fafc')+ctR(x+4,70,32,40,'#f8fafc')+ctL('M'+(x+4)+' 25l-9 5v34l9 1zM'+(x+4)+' 70l-9 5v34l9 1z','#475569',1.5,'#cbd5e1');}).join('')+ctT(120,137,'semua pintu terbuka dan kosong',10,'#15803d');},
  sampah:function(){return ctRoom()+ctL('M86 46h68l-8 72h-52z','#475569',2,'#64748b')+ctL('M86 46a34 9 0 0168 0a34 9 0 01-68 0z','#475569',2,'#1e293b')+ctT(120,90,'KOSONG',12,'#fff')+ctOk(204,28);},
  cancel:function(){return ctHp(ctR(71,14,98,18,'#dc2626',4)+ctT(120,26,'Transaksi Cancel',9,'#fff')+[['No. struk','1024'],['Jam','14:20'],['Nominal','150.000'],['Alasan','salah size'],['Kasir','nama']].map(function(a,i){return ctT(77,48+i*17,a[0],8,'#64748b','start')+ctT(163,48+i*17,a[1],9,'','end');}).join(''));},
  inbound:function(){return ctRoom()+ctL('M40 124h160v20h-160z','#facc15',3)+ctT(120,137,'AREA RECEIVING KOSONG',9,'#92400e')+ctR(16,26,60,78,'#cbd5e1',2,'#64748b')+ctL('M16 52h60M16 78h60','#64748b',2)+[0,1,2].map(function(i){return ctR(24,34+i*26,20,17,'#d6a36a',1)+ctR(48,34+i*26,20,17,'#d6a36a',1);}).join('')+ctOk(150,66,18);},
  uang:function(){return ctRoom()+ctR(18,64,96,40,'#475569',4)+ctR(24,82,84,34,'#e2e8f0',3,'#64748b')+ctL('M45 84v30M66 84v30M87 84v30','#94a3b8',2)+ctT(66,54,'laci kosong',10,'#15803d')+ctR(140,34,80,82,'#334155',5)+ctR(147,41,66,68,'#64748b',3)+ctC(180,75,14,'#cbd5e1','#1e293b',3)+ctL('M180 64v22M169 75h22','#1e293b',2)+ctT(180,25,'brankas terkunci',10,'#15803d');},
  ac:function(){return ctRoom()+ctR(40,30,160,46,'#fff',8,'#94a3b8')+ctL('M54 65h132','#94a3b8',3)+ctC(184,46,4,'#94a3b8')+ctR(142,40,32,13,'#1e293b',2)+ctT(158,50,'OFF',9,'#94a3b8')+ctT(120,102,'lampu indikator dan layar AC mati',10,'#15803d');},
  neonOff:function(){return ctToko('tutup','mati')+ctOk(224,16,10)+ctT(120,142,'neon box tidak menyala',10,'#fff');},
  neonOn:function(){return ctToko('buka','neon')+ctR(38,30,164,32,'none',8,'#fef08a');},
  so:function(){return ctHp(ctR(71,14,98,18,'#0f766e',4)+ctT(120,26,'Stock Opname',9,'#fff')+[['Sistem','240'],['Fisik','240'],['Selisih','0']].map(function(a,i){return ctT(77,50+i*18,a[0],9,'#64748b','start')+ctT(163,50+i*18,a[1],11,'','end');}).join('')+ctR(82,104,76,20,'#16a34a',5)+ctT(120,118,'SELESAI',10,'#fff'));},
  gudang:function(){return ctRoom()+ctR(78,14,84,104,'#a16207',2,'#713f12')+ctR(90,24,60,16,'#fff',2)+ctT(120,36,'GUDANG',10)+ctR(138,66,24,6,'#475569')+ctGembok(150,80)+ctOk(208,26);},
  cctv:function(){var k=function(x,y){return ctR(x,y,64,34,'#334155',1)+ctL('M'+(x+6)+' '+(y+28)+'l16-12 14 8 20-14','#94a3b8',2)+ctC(x+57,y+7,3,'#22c55e');};return ctR(0,0,240,150,'#e2e8f0')+ctLayar(46,14,148,96,k(54,24)+k(122,24)+k(54,64)+k(122,64))+ctT(120,140,'semua kamera tampil',11,'#15803d');},
  listrik:function(){return ctRoom()+ctR(56,18,128,94,'#f8fafc',5,'#64748b')+[0,1,2,3,4,5].map(function(i){return ctR(66+i*18,42,14,40,'#1e293b',2)+ctR(69+i*18,62,8,14,'#fff',1);}).join('')+ctT(120,102,'posisi OFF',11,'#15803d')+ctT(120,34,'MCB',10);},
  teras:function(){return ctToko('buka','teras')+[50,95,145,190].map(function(x){return ctL('M'+(x-5)+' 14h10l12 18h-34z','none',0,'#fef08a')+ctC(x,13,6,'#fde047');}).join('');},
  pole:function(){return ctR(0,0,240,150,'#172554')+ctR(0,128,240,22,'#334155')+ctR(114,64,12,66,'#94a3b8')+ctR(68,10,104,60,'none',10,'#fef08a')+ctR(74,16,92,48,'#fde047',6)+ctT(120,38,'NAMA',13,'#7c2d12')+ctT(120,55,'TOKO',13,'#7c2d12');},
  umum:function(){return ctR(0,0,240,150,'#eef2ff')+ctR(66,46,108,70,'#4f46e5',10)+ctR(98,34,44,16,'#4f46e5',4)+ctC(120,80,24,'#fff')+ctC(120,80,16,'#1e1b4b')+ctC(114,74,5,'#a5b4fc')+ctT(120,138,'jelas, terang, tidak buram',11,'#15803d');}
};
// kunci: [gambar, [harus terlihat], [jangan]]
var CT_PR={
  WEEKLY_GENSET:{
    physical:['fisik',['Seluruh badan genset dari depan','Bodi bersih, tidak berdebu tebal','Lantai kering, tidak ada tetesan'],['Foto hanya sebagian kecil genset']],
    oil:['oli',['Stik oli dan batas oli terlihat dari dekat','Oli berada di antara MIN dan MAX'],['Foto buram atau batas oli tidak terbaca','Mengecek oli saat mesin menyala']],
    fuel:['solar',['Jarum atau garis level solar terbaca','Solar cukup, tidak di area merah'],['Foto tangki tanpa penunjuk level']],
    cooling:['radiator',['Level air radiator atau tabung cadangan','Tidak ada kebocoran di sekitar radiator'],['Membuka tutup radiator saat mesin panas']],
    starter:['aki',['Kedua terminal aki, plus dan minus','Terminal bersih dan kabel kencang'],['Terminal tertutup kerak putih tanpa catatan']],
    cables:['panel',['Panel atau ATS dan lampu indikatornya','Kabel rapi, tidak terkelupas'],['Menyentuh kabel yang terbuka']],
    safety:['area',['Area sekeliling genset kosong','Ventilasi terbuka dan APAR ada di dekatnya'],['Ada kardus atau barang mudah terbakar di sekitar genset']],
    running:['jalan',['Panel saat mesin menyala','Angka volt dan hour meter terbaca'],['Foto panel saat mesin mati']]},
  MONTHLY_APAR:{
    pressure:['tekanan',['Jarum tekanan difoto dari dekat','Jarum berada di area hijau'],['Jarum di area merah tetapi dipilih Sesuai']],
    seal:['segel',['Segel masih utuh','Tanggal isi ulang dan kedaluwarsa terbaca'],['Label terpotong atau silau']],
    pin:['pin',['Pin pengaman masih terpasang di tuas'],['Mencabut pin untuk difoto']],
    rust:['tabung',['Seluruh tabung dari atas sampai bawah','Tidak karat, penyok, atau bocor'],['Bagian yang rusak tidak ikut difoto']],
    placement:['posisi',['APAR tergantung di dinding atau di dudukannya','Tanda APAR ada di atasnya'],['APAR diletakkan langsung di lantai']],
    access:['akses',['Jalan menuju APAR kosong','Tanda APAR terlihat dari jauh'],['APAR tertutup barang atau manekin']]},
  WEEKLY_SALES:{sales_report:['sales',['Nama toko dan periode minggu ini','Total penjualan terbaca, sama dengan isian Aktual'],['Screenshot terpotong atau periode berbeda']]},
  MONTHLY_SALES:{sales_report:['sales',['Nama toko dan periode bulan ini','Total penjualan terbaca, sama dengan isian Aktual'],['Screenshot terpotong atau periode berbeda']]}};
var CT_DSO=[
  [/grooming/,'grooming',['Seluruh tim yang bertugas','Badan penuh dari kepala sampai sepatu'],['Hanya wajah atau setengah badan']],
  [/briefing/,'briefing',['Leader dan seluruh tim saat briefing'],['Foto setelah briefing selesai']],
  [/greeting/,'greeting',['Karyawan menyambut di area pintu masuk'],['Foto karyawan tanpa area pintu']],
  [/setor|omzet/,'setor',['Tanggal, jumlah, dan tanda berhasil terbaca','Jumlah sama dengan omzet yang disetor'],['Slip terlipat, silau, atau terpotong']],
  [/neon/,function(s){return /mati/.test(s)?'neonOff':'neonOn';},function(s){return [/mati/.test(s)?'Neon box dalam keadaan mati':'Neon box menyala penuh dan terbaca'];},['Foto terlalu dekat sampai papan nama tidak terlihat']],
  [/pole ?sign/,'pole',['Pole sign menyala penuh dan terbaca'],['Foto saat hari masih terang']],
  [/teras/,'teras',['Semua lampu teras menyala'],['Hanya satu lampu yang difoto']],
  [/kebersihan/,'bersih',['Semua area yang diminta, dari jarak yang cukup jauh','Lantai, kaca, dan rak bersih'],['Beberapa foto dari area yang sama']],
  [/fasilitas/,'fasilitas',['Tiap alat dalam keadaan menyala','Lampu indikator atau layar terlihat'],['Alat difoto tanpa terlihat menyala atau mati']],
  [/suhu|therm/,'suhu',['Angka suhu terbaca jelas','Suhu 22 sampai 24°C'],['Angka silau atau buram']],
  [/toilet/,'toilet',['Kloset, lantai, dan perlengkapan terlihat','Tisu dan sabun tersedia'],['Hanya memfoto pintu toilet']],
  [/loker/,'loker',['Seluruh loker dengan pintu terbuka','Isi loker kosong'],['Pintu loker masih tertutup']],
  [/sampah/,'sampah',['Tempat sampah kosong','Area sekitarnya bersih'],['Sampah dipindah ke samping tempat sampah']],
  [/cancel/,'cancel',['Nomor struk, nominal, dan alasan cancel terbaca'],['Screenshot terpotong']],
  [/inbound|receiving/,'inbound',['Area receiving kosong','Barang sudah masuk rak'],['Masih ada kardus yang belum diproses']],
  [/uang|kasir|brangkas|brankas/,'uang',['Laci kasir terbuka dan kosong','Brankas tertutup dan terkunci'],['Kode brankas atau jumlah uang ikut terlihat']],
  [/\bac\b/,'ac',['Semua AC dalam keadaan mati'],['Hanya satu AC yang difoto']],
  [/stock opname|\bso\b/,'so',['Hasil SO: jumlah sistem, fisik, dan selisih','Tanggal hari ini'],['Screenshot SO hari sebelumnya']],
  [/gudang/,'gudang',['Pintu gudang tertutup dan gembok terkunci'],['Gembok tidak terlihat']],
  [/cctv/,'cctv',['Layar monitor dengan semua kamera tampil','Jam di layar sesuai'],['Hanya memfoto kameranya']],
  [/listrik/,'listrik',['Saklar atau MCB yang tidak dipakai di posisi OFF'],['Mematikan listrik CCTV atau alat yang harus tetap menyala']],
  [/membuka|buka kunci/,'buka',['Leader di depan pintu toko saat membuka kunci','Papan nama toko terlihat'],['Foto dari dalam toko']],
  [/menutup|mengunci/,'tutup',['Pintu toko tertutup dan gembok terkunci','Papan nama toko terlihat'],['Pintu masih terbuka']],
  [/siap operasional/,'siap',['Tampak depan toko dengan pintu terbuka','Papan nama toko terlihat'],['Pintu toko masih tertutup']],
  [/penjualan|display/,'display',['Area penjualan dari jarak yang cukup jauh','Display rapi dan penuh'],['Ada gantungan kosong atau baju berantakan']]];
function ctSaya(k){var c=S.meta&&cfg().contoh,x=c&&c[k];return x&&typeof x==='object'?x:{};}
function ctDso(d){var s=String(d.label||'').toLowerCase(),t=s+' '+String(d.deskripsi||'').toLowerCase(),cari=function(x){return CT_DSO.filter(function(r){return r[0].test(x);})[0];},r=cari(s)||cari(t),f=function(v){return typeof v==='function'?v(s):v;};
  return {k:'DSO:'+d.id,l:d.label,d:d.deskripsi,g:r?f(r[1]):'umum',b:r?f(r[2]):[d.deskripsi||'Objek yang diminta terlihat utuh','Foto terang dan tidak buram'],j:r?r[3]:['Foto buram, gelap, atau terpotong']};}
function ctDaftar(T){if(CT_PR[T]){var nm={};PR_GENSET.concat(PR_APAR,[['sales_report','Screenshot / foto laporan sales']]).forEach(function(x){nm[x[0]]=x[1];});return Object.keys(CT_PR[T]).map(function(k){var x=CT_PR[T][k];return {k:T+':'+k,l:nm[k],d:'',g:x[0],b:x[1],j:x[2]};});}
  return S.meta.formDef.filter(function(d){return d.form===T&&d.aktif!=='N';}).map(ctDso);}
function ctGambar(x,w){var m=ctSaya(x.k);return validId(m.foto)?'<img loading="lazy" alt="Contoh foto: '+esc(x.l)+'" src="'+fotoUrl(m.foto,w||400)+'" data-id="'+esc(m.foto)+'" onerror="fotoFallback(this)">':'<svg viewBox="0 0 240 150" role="img" aria-label="Contoh foto: '+esc(x.l)+'">'+CT_ART[x.g]()+'</svg>';}
function ctNama(T){return PR_TYPES[T]?PR_TYPES[T].label:formById(T).nama;}
function ctIsian(T){var a;if(!PR_TYPES[T])return '';if(PR_TYPES[T].sales){var w=PR_TYPES[T].freq==='W',m=w?1:4;a=[['Target sales','Rp '+prFmtNum(150000000*m)],['Aktual sales','Rp '+prFmtNum(138000000*m)],['Achievement','92% (terisi otomatis)'],['Faktor utama','Traffic / pengunjung'],['Reason pencapaian','Traffic turun 15% karena hujan hampir setiap hari. Konversi tetap baik dari promo bundling kaos dan celana. Size L habis sejak Rabu.'],['Issue operasional','AC area kasir kurang dingin sejak Kamis, sudah lapor teknisi.'],['Follow-up issue sebelumnya','Lampu fitting room sudah diganti.'],['Action plan','Minta kiriman size L paling lambat Selasa (PIC: leader toko).']];}
  else if(T==='WEEKLY_GENSET')a=[['Apakah toko memiliki genset?','Ada Genset'],['Hour meter','1250 jam'],['Tiap poin','Pilih status, lalu unggah foto seperti contoh'],['Catatan bila perlu perbaikan','Aki lemah, mesin susah menyala. Penggantian aki dijadwalkan Jumat.']];
  else a=[['Jumlah unit APAR','2'],['Lokasi','Dekat kasir dan gudang'],['Kedaluwarsa','12 Jun 2027'],['Isi ulang terakhir','12 Jun 2026'],['Catatan bila tidak sesuai','APAR gudang tertutup kardus, sudah dipindahkan hari ini.']];
  return '<div class="ct-isi"><b>Contoh isian</b><span class="mu"> angka dan teks hanya contoh</span><dl>'+a.map(function(x){return '<div><dt>'+esc(x[0])+'</dt><dd>'+esc(x[1])+'</dd></div>';}).join('')+'</dl></div>';}
function ctTutup(){var m=$('ctMdl');if(m)m.remove();var f=S.ct&&S.ct.f;if(f&&f.isConnected)f.focus({preventScroll:true});S.ct=null;}
function ctBuka(T,i){if(!S.ct)S.ct={f:document.activeElement};S.ct.T=T;S.ct.L=ctDaftar(T);S.ct.i=i==null?-1:i;var m=$('ctMdl');if(!m){m=document.createElement('div');m.id='ctMdl';m.className='v10-mdl';m.onclick=function(e){if(e.target===m)ctTutup();};document.body.appendChild(m);}ctRender();}
function ctKe(i){S.ct.i=i;ctRender();}
function ctRender(){var C=S.ct,x=C.L[C.i],n=C.L.length,h='<div class="v10-mdl-box ct-box" role="dialog" aria-modal="true" aria-label="Contoh laporan" tabindex="-1"><div class="ct-h"><h3>'+esc(x?x.l:'Contoh '+ctNama(C.T))+'</h3><button type="button" class="btn s" onclick="ctTutup()" aria-label="Tutup">✕</button></div>';
  if(!x)h+=ctIsian(C.T)+'<b>Contoh foto yang diminta</b><div class="ct-grid">'+C.L.map(function(y,i){return '<button type="button" onclick="ctKe('+i+')"><span class="ct-g">'+ctGambar(y)+'</span><span>'+esc(y.l)+'</span></button>';}).join('')+'</div>'+(n?'':'<p class="mu">Form ini belum punya item foto.</p>');
  else{var m=ctSaya(x.k),ada=validId(m.foto);
    h+='<div class="ct-g ct-big'+(ada?' foto':'')+'">'+ctGambar(x,1200)+'<span class="ct-tag">'+(ada?'Contoh foto toko':'Ilustrasi')+'</span></div>'+(x.d?'<p class="mu">'+esc(x.d)+'</p>':'')
      +(m.ket?'<p class="ct-ket"><b>Catatan:</b> '+esc(m.ket)+'</p>':'')+'<div class="ct-tips"><div class="b"><b>Harus terlihat</b><ul>'+x.b.map(function(t){return '<li>'+esc(t)+'</li>';}).join('')+'</ul></div><div class="j"><b>Hindari</b><ul>'+x.j.map(function(t){return '<li>'+esc(t)+'</li>';}).join('')+'</ul></div></div>';
    if(isMaster())h+='<details class="ct-atur"><summary>Ganti dengan foto toko (Master)</summary><label class="v10-mdl-lb" for="ctKet">Catatan untuk toko (opsional)</label><input id="ctKet" maxlength="200" value="'+esc(m.ket||'')+'"><div class="ct-act">'+v10PhotoBtns('ctFoto(this)')+'<button type="button" class="btn s" onclick="ctSimpan({ket:$(\'ctKet\').value.trim()})">Simpan catatan</button>'+(ada?'<button type="button" class="btn s r" onclick="ctSimpan({foto:\'\'})">Kembali ke ilustrasi</button>':'')+'</div></details>';
    h+='<div class="ct-nav"><button type="button" class="btn s" onclick="ctKe('+(C.i-1)+')"'+(C.i?'':' disabled')+'>‹ Sebelumnya</button><button type="button" class="btn s" onclick="ctKe(-1)">Semua contoh</button><button type="button" class="btn s" onclick="ctKe('+(C.i+1)+')"'+(C.i<n-1?'':' disabled')+'>Berikutnya ›</button></div>';}
  var M=$('ctMdl');M.innerHTML=h+'</div>';M.firstChild.focus({preventScroll:true});var g=M.querySelector('.ct-big img');if(g)g.onclick=function(){lightbox(g);};}
function ctSimpan(p){var C=S.ct;if(!C)return;p.key=C.L[C.i].k;return call('contohSave',p).then(function(c){S.meta.cfg.contoh=c;toast('Contoh tersimpan','ok');if(S.ct===C)ctRender();if(S.tab==='period'&&S.pr.tab==='isi'&&S.pr.form)prRenderForm();else if(S.tab==='dso'&&S.dsMode==='isi')renderDso();});}
function ctFoto(inp){var f=v10Files(inp).slice(0,1),C=S.ct,ket=$('ctKet').value.trim();if(!f.length)return;v10UploadMany(f,'contoh').then(function(ids){if(ids.length&&S.ct===C)ctSimpan({foto:ids[0],ket:ket});});}
document.addEventListener('keydown',function(e){if(!S.ct||!$('ctMdl')||document.querySelector('.v10-lb.on'))return;if(e.key==='Escape')return ctTutup();if(/INPUT|TEXTAREA/.test(e.target.tagName))return;if(e.key==='ArrowRight'&&S.ct.i<S.ct.L.length-1)ctKe(S.ct.i+1);if(e.key==='ArrowLeft'&&S.ct.i>0)ctKe(S.ct.i-1);});

// ---------- tombol di formulir ----------
function ctBtn(T,i,x){return '<button type="button" class="ct-btn" onclick="ctBuka(\''+T+'\','+i+')" aria-label="Lihat contoh: '+esc(x.l)+'"><span class="ct-g">'+ctGambar(x,200)+'</span><span>Lihat contoh</span></button>';}
function ctSemua(T){return '<button type="button" class="btn s o ct-all" onclick="ctBuka(\''+T+'\')">🖼 Lihat contoh laporan</button>';}
var ctPrForm=prRenderForm;prRenderForm=function(){ctPrForm.apply(this,arguments);var c=$('prContent'),T=S.pr.type,hd=c&&c.querySelector('.pr-form-head');if(!hd||!S.pr.form)return;hd.insertAdjacentHTML('beforeend',ctSemua(T));
  ctDaftar(T).forEach(function(x,i){var k=x.k.split(':')[1],el;if(T==='MONTHLY_APAR'){el=c.querySelector('[data-pr-field="'+k+'"]');el=el&&el.closest('.pr-check');}else el=c.querySelector('.pr-ev[data-ev="'+k+'"]');if(el)el.insertAdjacentHTML('beforeend',ctBtn(T,i,x));});};
var ctDsForm=renderDso;renderDso=function(){ctDsForm.apply(this,arguments);var b=$('dsBody'),it=b?b.querySelectorAll('.dsoit'):[],T=S.dsForm;if(!it.length)return;var L=ctDaftar(T);if(L.length!==it.length)return;
  it[0].insertAdjacentHTML('beforebegin','<div class="ct-bar">'+ctSemua(T)+'</div>');L.forEach(function(x,i){var m=it[i].querySelector('.t');if(m)m.parentNode.insertAdjacentHTML('beforeend',ctBtn(T,i,x));});};

// ---------- Menu tampil seketika: data terakhir dulu, lalu data terbaru ----------
// src/main.js menyimpan hasil baca terakhir. Di sini ditentukan kapan boleh dipakai (pindah menu / tab / filter, bukan tombol muat ulang)
// dan kapan layar digambar ulang: hanya bila datanya berubah dan pengguna belum mulai mengisi apa pun.
S.v8={no:0,kotor:0,n:0,ubah:0};
function v8Nav(){window.__dcoNav=Date.now()+500;window.__dcoPakai=0;S.v8.no++;S.v8.kotor=0;S.v8.n=0;S.v8.ubah=0;var b=$('v8Baru');if(b)b.remove();}
function v8Muat(){var b=$('v8Baru');if(b)b.remove();v8Nav();window.__dcoPakai=1;refresh();}
window.__dcoTunggu=function(p){var V=S.v8,no=V.no;V.n++;p.then(function(ganti){if(no!==V.no)return;if(ganti)V.ubah=1;if(--V.n||!V.ubah||!S.me)return;V.ubah=0;
  var a=document.activeElement,sibuk=V.kotor||document.querySelector('.modal.on,.v10-mdl,.v10-lb.on')||(a&&/INPUT|TEXTAREA|SELECT/.test(a.tagName)&&a.closest('main'));
  if(!sibuk)return v8Muat();if(!$('v8Baru'))document.body.insertAdjacentHTML('beforeend','<button type="button" id="v8Baru" class="btn p" onclick="v8Muat()">'+(S.tab==='period'&&S.pr.tab==='isi'?'Laporan ini baru diubah. Muat ulang (isian yang belum dikirim hilang)':'Ada data baru, muat')+'</button>');});};
['input','change','click'].forEach(function(t){document.addEventListener(t,function(e){var x=e.target;if(!x||!x.closest||x.id==='v8Baru')return;
  var isi=x.closest('main'),saring=t==='change'?isi&&/SELECT|INPUT/.test(x.tagName)&&x.closest('.pr-bar,.v10-toolbar,#filterCard,.row')&&!x.closest('.pr-form,.dsoit,[data-ck]'):t==='click'&&x.closest('.tabs button,.v10-tabs button,.seg button');
  if(saring&&isi)return v8Nav();if(isi)S.v8.kotor=1;},true);});
var v8Go=go;go=function(){v8Nav();return v8Go.apply(this,arguments);};
var v8Segar=refresh;refresh=function(manual){if(manual)window.__dcoNav=0;return v8Segar.apply(this,arguments);};
// Setelah masuk, saat HP sedang tidak sibuk: ambil lebih dulu data kecil untuk menu yang paling sering dibuka
function v8Siap(){if(!S.me||!S.meta||document.hidden||(navigator.connection&&navigator.connection.saveData))return;var td=S.meta.today,w=weekStart(S.jdStart||td),tk=isMgr()?S.pr.toko||(S.meta.toko||[])[0]:S.me.toko,L=[['dsoHari',{tanggal:$('dsTgl').value,toko:$('dsToko').value}]],pr=S.tab==='period'?null:['periodSummary',{date:td}];
  if(!isMgr())L.push(['list',{type:'MASALAH',filter:filter()}]);if(pr)L.push(pr);
  if(isMgr())L.push(['list',{type:'VISIT',filter:filter()}],['list',{type:'JADWAL',filter:{from:w,to:addDays(w,6),pic:$('jdPic').value==='SAYA'?S.me.nama:'SEMUA',toko:$('jdStore')?$('jdStore').value:'SEMUA'}}],['issueList',{filter:issueFilter()}],['isuList',{filter:v10IsuFilter()}],['list',{type:'RUTIN'}]);
  PR_ORDER.forEach(function(k){var st=prPeriod(prFreq(k),td).start;L.push(['periodList',{type:k,toko:tk,from:st,to:st,limit:5}]);});
  L.reduce(function(p,x){return p.then(function(){return S.me?prQuiet(x[0],x[1]):0;}).catch(function(){});},Promise.resolve());}
var v8Boot=boot;boot=function(){var r=v8Boot.apply(this,arguments);clearTimeout(S.v8T);S.v8T=setTimeout(v8Siap,3000);return r;};
