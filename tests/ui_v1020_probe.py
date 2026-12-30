"""Uji v10.20: stempel foto dan pengaman foto baru. Env: E2E_URL, DB, SHOT (opsional). DB baru dari setup_db, server mock berjalan, tests/fixtures ada."""
import os, re, json, shutil, subprocess, datetime, tempfile
from playwright.sync_api import sync_playwright
from foto_uji import foto, berkas
U = os.environ['E2E_URL']; DB = os.environ['DB']; SHOT = os.environ.get('SHOT'); exe = '/opt/pw-browsers/chromium'; gagal = 0
def ok(c, m, x=''):
    global gagal; print(('OK   ' if c else 'FAIL ') + m + ('' if c else ' -> ' + str(x)[:500])); gagal += not c
def sql(q):
    r = subprocess.run(['su', 'postgres', '-c', 'psql -qtA -v ON_ERROR_STOP=1 -d %s' % DB], input=q, text=True, capture_output=True, cwd='/')
    if r.returncode: raise SystemExit(r.stderr)
    return r.stdout.strip()
D = os.path.dirname(os.path.abspath(__file__)); T = tempfile.mkdtemp(); BARU = T + '/baru.jpg'; LAMA = T + '/lama.jpg'
shutil.copyfile(D + '/fixtures/foto_besar.jpg', LAMA); os.utime(LAMA, (1700000000, 1700000000))
def baru(): shutil.copyfile(D + '/fixtures/foto_besar.jpg', BARU); return BARU
sql("update dco.users set pin_hash=(select pin_hash from dco.users where username='master')")
toko = 'MAMU BTP'; utoko = sql("select username from dco.users where role='STORE' and toko='%s'" % toko)
JAWAB = {'address': {'road': 'Jalan Tamalanrea Raya', 'house_number': '12', 'suburb': 'Tamalanrea', 'city_district': 'Tamalanrea', 'city': 'Makassar', 'state': 'Sulawesi Selatan', 'postcode': '90245', 'country': 'Indonesia'}, 'display_name': 'Toko Lain, Jalan X'}
ALAMAT = 'Jalan Tamalanrea Raya No. 12, Tamalanrea, Makassar, Sulawesi Selatan, 90245'
with sync_playwright() as p:
    b = p.chromium.launch(**({'executable_path': exe} if os.path.exists(exe) else {})); err = []
    def buka(u, w, h, izin=True, sentuh=True, geo='ok', ingat=True):
        c = b.new_context(viewport={'width': w, 'height': h}, has_touch=sentuh, device_scale_factor=2, geolocation={'latitude': -5.13312, 'longitude': 119.50341, 'accuracy': 12}, permissions=['geolocation'] if izin else [])
        g = c.new_page(); g.minta = []; g.on('pageerror', lambda e: err.append(str(e)))
        def alm(r):
            g.minta.append((r.request.url, r.request.headers, r.request.post_data))
            if geo == 'putus': return r.abort()
            if geo == 'gantung': return
            r.fulfill(status=200, headers={'access-control-allow-origin': '*'}, content_type='application/json', body=json.dumps(JAWAB))
        g.route('**/uji.jpg', lambda r: r.fulfill(path=D + '/fixtures/foto_besar.jpg', content_type='image/jpeg')); g.route('**/nominatim.openstreetmap.org/**', alm); g.goto(U)
        if ingat: g.evaluate("()=>localStorage.setItem('opr_lokasi','1')")
        g.fill('#lUser', u); g.fill('#lPin', '1234'); g.click('#lgBtn'); g.wait_for_function('()=>!!(window.S&&S.me&&S.meta)', timeout=20000)
        g.evaluate("()=>{window.CAP=[];var a=capGambar;capGambar=function(x,s,X,Y,W,H){a.apply(this,arguments);CAP.push({b:capBaris(s).map(z=>z[0]),t:s.t,W:W});};window.UP=[];var c0=call;call=function(a,p){if(a==='uploadFoto')UP.push(p.dataUrl);return c0.apply(this,arguments);}}")
        return c, g
    def ambil(g, sel, f, ke=1):   # tekan tombol sungguhan supaya lokasi diminta lewat jalur aslinya
        n = g.evaluate('()=>UP.length')
        with g.expect_file_chooser() as fc: g.locator(sel).first.click()
        t = datetime.datetime.now(); fc.value.set_files(f); g.wait_for_function('n=>UP.length>n', arg=n, timeout=40000); return (datetime.datetime.now() - t).total_seconds()
    KB = "()=>Math.round((UP[UP.length-1].length-UP[UP.length-1].indexOf(','))*0.75/1024)"
    def simpan(g, nm):
        if SHOT:
            import base64
            d = g.evaluate('()=>UP[UP.length-1]'); open(SHOT + '/' + nm + '.' + d[11:d.index(';')], 'wb').write(base64.b64decode(d.split(',')[1]))
    def tolak(g, sel, f, shot=None, naik=0):
        n = g.evaluate('()=>UP.length')
        with g.expect_file_chooser() as fc: g.locator(sel).first.click()
        fc.value.set_files(f); g.wait_for_selector('#capTolak', timeout=15000)
        if naik: g.wait_for_function('n=>UP.length>=n', arg=n + naik, timeout=30000)
        g.wait_for_timeout(600 if shot else 300); x = g.inner_text('.v10-mdl')
        if shot: g.screenshot(path=shot)
        g.click('.v10-mdl [data-x="1"]'); g.wait_for_selector('.v10-mdl', state='detached'); return x, g.evaluate('()=>UP.length') - n
    FB = D + '/fixtures/foto_besar.jpg'
    def ceklis(g): g.evaluate("()=>go('ceklis')"); g.wait_for_selector('.v10-ckrow label.cam', timeout=15000); g.wait_for_timeout(400)
    KAM, GAL = '.v10-ckrow label.cam', '.v10-ckrow label.gal'
    sql("insert into dco.rutin(id,toko,judul,frekuensi,aktif) select 'RT-UJI','%s','Cek kebersihan','Harian','Y' where not exists(select 1 from dco.rutin where toko='%s')" % (toko, toko))
    for nm, (w, h, st) in {'HP': (390, 844, True), 'tablet': (820, 1180, True), 'laptop': (1366, 850, False)}.items():
        c, g = buka(utoko, w, h, sentuh=st); ceklis(g)
        polos = g.evaluate("async()=>{var d=await capKompresBase(await (await fetch('/uji.jpg')).blob());return Math.round((d.length-d.indexOf(','))*0.75/1024)}")
        det = ambil(g, KAM, baru()); s = g.evaluate('()=>CAP[0]'); kini = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=8)))
        ok(s and re.match(r'^(Senin|Selasa|Rabu|Kamis|Jumat|Sabtu|Minggu), %d \w+ %d  \d\d:\d\d:\d\d WITA$' % (kini.day, kini.year), s['b'][0]) and abs(s['t'] / 1000 - kini.timestamp()) < 60, nm + ': tanggal, jam, detik WITA', s)
        ok(s['b'][1] == toko and s['b'][2] == ALAMAT and s['b'][3].startswith('-5.133120, 119.503410 (±12 m)') and 'OpenStreetMap' in s['b'][3], nm + ': toko, alamat, koordinat, sumber', s)
        kb = g.evaluate(KB); ok(kb <= 215 and kb <= polos * 1.25 + 10, nm + ': ukuran foto tetap ringan (%d KB tanpa stempel, %d KB dengan stempel)' % (polos, kb)); ok(det < 6, nm + ': selesai %.1f detik' % det); simpan(g, nm)
        ok(len(g.minta) == 1 and 'lat=-5.13312' in g.minta[0][0] and utoko not in g.minta[0][0] and 'BTP' not in g.minta[0][0] and 'cookie' not in g.minta[0][1], nm + ': hanya koordinat yang dikirim', g.minta)
        ambil(g, KAM, baru()); ok(len(g.minta) == 1 and g.evaluate('()=>CAP[1].b[2]') == ALAMAT, nm + ': foto kedua di tempat sama memakai alamat tersimpan', len(g.minta))
        c.set_geolocation({'latitude': -5.1500, 'longitude': 119.4300, 'accuracy': 900}); g.evaluate('()=>{capPos=null;var o=navigator.geolocation.getCurrentPosition.bind(navigator.geolocation);navigator.geolocation.getCurrentPosition=(a,b,c)=>o(a,b,{...c,maximumAge:0})}'); ambil(g, KAM, baru()); ok(len(g.minta) == 2 and g.evaluate('()=>CAP[2].b[2]').startswith('Sekitar '), nm + ': pindah tempat dicari lagi, akurasi rendah ditulis Sekitar')
        # Galeri: baru diterima dan dicap memakai jam pengambilan, lama / tanpa catatan ditolak
        g.evaluate("()=>{CAP.length=0}"); ambil(g, GAL, berkas(FB, 12)); s = g.evaluate('()=>CAP[0]'); ok(abs(kini.timestamp() - 720 - s['t'] / 1000) < 90 and 'Galeri, diunggah' in s['b'][1] and s['b'][2].startswith('Lokasi unggah: '), nm + ': foto Galeri 12 menit lalu diterima, dicap jam pengambilannya', s); simpan(g, 'galeri_' + nm)
        ambil(g, GAL, berkas(FB, 5, zona=False)); ok(True, nm + ': foto Galeri tanpa zona waktu di EXIF diterima')
        ambil(g, GAL, berkas(FB, 60 * 23)); s = g.evaluate('()=>CAP[CAP.length-1].b'); lain = (kini - datetime.timedelta(hours=23)).date() != kini.date(); ok('Galeri, diunggah' in s[1] and bool(re.search(r'20\d\d', s[1])) == lain, nm + ': foto 23 jam lalu diterima, tanggal unggah tertulis', s)
        ambil(g, GAL, berkas(FB, exif=False, nama='IMG-%s-WA0012.jpg' % kini.strftime('%Y%m%d'))); s = g.evaluate('()=>CAP[CAP.length-1].b'); ok('Kiriman, jam di atas = jam file, diunggah' in s[1], nm + ': kiriman WhatsApp hari ini diterima, bertanda Kiriman', s); simpan(g, 'kiriman_' + nm)
        for sel, f, isi, ket in ((GAL, berkas(FB, 60 * 25), 'Foto diambil', 'Galeri 25 jam lalu'), (GAL, berkas(FB, 1440 * 3), 'Foto diambil', 'Galeri 3 hari lalu'), (GAL, berkas(FB, exif=False, nama='IMG-%s-WA0012.jpg' % (kini - datetime.timedelta(3)).strftime('%Y%m%d')), 'File foto tertanggal', 'kiriman WhatsApp 3 hari lalu'), (KAM, LAMA, 'Foto diambil', 'Kamera: file lama yang dipilih di laptop'), (KAM, berkas(FB, 1800), 'Foto diambil', 'Kamera: foto 30 jam lalu')):
            x, n = tolak(g, sel, f); ok(isi in x and n == 0, nm + ': ditolak, ' + ket, (x, n))
        if SHOT: tolak(g, GAL, berkas(FB, 1440 * 3), SHOT + '/ditolak_%s.png' % nm)
        n = g.evaluate('()=>UP.length'); x, _ = tolak(g, GAL, [berkas(FB, 1), berkas(FB, 1500), berkas(FB, 2)], naik=2); ok(x.count('Foto diambil') == 1 and g.evaluate('()=>UP.length') == n + 2, nm + ': pilihan campuran, hanya yang lama ditolak', x); g.wait_for_timeout(500); c.close()
    # DSO: kolase, tiap foto punya stempel sendiri
    c, g = buka(utoko, 390, 844); g.evaluate("()=>go('dso')"); g.wait_for_selector('.v10-dsobtn label.cam, .dsoit label', timeout=15000); g.wait_for_timeout(600)
    DS = '.v10-dsobtn label.cam'; ambil(g, DS, baru()); g.wait_for_timeout(800); ok(g.evaluate('()=>CAP.length') == 1, 'DSO: satu foto dicap', g.evaluate('()=>CAP')); simpan(g, 'dso1')
    ambil(g, DS, baru()); q = g.evaluate('()=>CAP'); g.wait_for_timeout(500); simpan(g, 'dso2'); ok(len(q) in (2, 3) and all(ALAMAT in z['b'] for z in q), 'DSO: foto berikutnya / kolase dicap', q)
    r = g.evaluate("async()=>{var n=CAP.length,b=await (await fetch(UP[0])).blob(),L=[1,2,3].map(i=>new File([b],i+'.jpg',{type:b.type})),i=document.createElement('input');i.setAttribute('capture','');Object.defineProperty(i,'files',{value:L});L=v10Files(i);delete L[1].__cap;UP.push(await v10CollageP(L));return CAP.slice(n).map(x=>x.W)}"); ok(r == [636, 636], 'kolase: hanya foto kamera yang dicap, di kotaknya sendiri', r); simpan(g, 'kolase'); c.close()
    # DSO: foto lama tidak ikut tertahan di kolase, screenshot laporan cancel, jam HP dimundurkan
    c, g = buka(utoko, 390, 844); g.evaluate("()=>go('dso')"); g.wait_for_selector(DS, timeout=15000); g.wait_for_timeout(600); DG = '.v10-dsobtn label.gal'
    x, n = tolak(g, DG, berkas(FB, 3000)); ok('Foto diambil' in x and n == 0 and g.evaluate("()=>Object.values(S.v10Src).every(a=>!a.length)"), 'DSO: foto lama ditolak dan tidak tersimpan', (x, n)); ambil(g, DG, berkas(FB, 3)); ok(True, 'DSO: sesudah ditolak, foto baru tetap bisa dikirim')
    r = g.evaluate("""async()=>{var o=[],b=await (await fetch('/uji.jpg')).blob(),uji=async(id,nama,tipe,umur)=>{var f=new File([b],nama,{type:tipe,lastModified:Date.now()-umur*60000}),i=document.createElement('input');Object.defineProperty(i,'files',{value:[f]});capLonggar=id==='c';var L=v10Files(i);capLonggar=false;await L[0].__cap.siap;var s=L[0].__cap;document.querySelectorAll('.v10-mdl [data-x="1"]').forEach(e=>e.click());o.push(s.tolakFoto?'tolak':s.jenis)};
      await uji('','Screenshot_1.jpg','image/jpeg',2);await uji('','1000.png','image/png',2);await uji('','1000.png','image/png',1500);await uji('c','77.jpg','image/jpeg',2);await uji('c','77.jpg','image/jpeg',1500);await uji('','77.jpg','image/jpeg',2);await uji('','77.jpg','image/jpeg',1430);await uji('','77.jpg','image/jpeg',1450);await uji('','IMG_20200101_080000.jpg','image/jpeg',2);await uji('','WhatsApp Image 2020-01-01 at 08.00.00.jpeg','image/jpeg',2);await uji('','1735512345678.jpg','image/jpeg',2);return o}"""); ok(r == ['ss', 'ss', 'tolak', 'ss', 'tolak', 'kiriman', 'kiriman', 'tolak', 'tolak', 'tolak', 'kiriman'], 'screenshot dan kiriman: sampai 24 jam diterima, lewat 24 jam atau nama bertanggal lama ditolak', r)
    g.evaluate("()=>{CAP.length=0;UP.length=0}"); ambil(g, DG, {'name': 'Screenshot_2.png', 'mimeType': 'image/png', 'buffer': foto(D + '/fixtures/foto_besar.jpg', fmt='PNG', exif=False)}); s = g.evaluate('()=>CAP[0].b'); ok(len(s) == 1 and s[0].startswith('Screenshot '), 'screenshot: diberi tanda di bawah gambar', s); simpan(g, 'screenshot')
    g.evaluate("()=>{var d=Date.now;window.__dcoJam=()=>d()+3*86400000}"); x, n = tolak(g, DG, berkas(FB, 1)); ok('Jam HP ini berbeda 4320 menit' in x and n == 0, 'jam HP dimundurkan 3 hari: foto lama tetap ditolak', x); c.close()
    # Master mengubah batas
    c, g = buka('master', 1366, 850, sentuh=False); g.evaluate("()=>{S.setTab='umum';go('set')}"); g.wait_for_selector('#capMnt'); ok(g.input_value('#capMnt') == '1440', 'pengaturan: bawaan 24 jam')
    if SHOT: g.screenshot(path=SHOT + '/atur.png')
    g.select_option('#capMnt', '120'); g.wait_for_function('()=>capMenit()===120'); c.close(); c, g = buka(utoko, 390, 844); ok(g.evaluate('()=>capMenit()') == 120, 'pengaturan: berlaku di akun toko'); ceklis(g); ambil(g, GAL, berkas(FB, 100)); ok(True, 'batas 2 jam: foto 100 menit diterima'); sql("delete from dco.config where key='fotoUmur'"); c.close()
    # tanpa izin, alamat putus, alamat menggantung, GPS menggantung
    c, g = buka(utoko, 390, 844, izin=False); ceklis(g); g.evaluate("()=>{navigator.geolocation.getCurrentPosition=(a,b)=>b({code:1})}"); ambil(g, KAM, baru()); s = g.evaluate('()=>CAP[0].b'); ok(s[2] == 'Lokasi tidak diizinkan di HP ini' and not g.minta and 'WITA' in s[0], 'izin ditolak: foto tetap terkirim dengan tanggal dan jam', s); simpan(g, 'tolak'); c.close()
    c, g = buka(utoko, 390, 844, geo='putus'); ceklis(g); d = ambil(g, KAM, baru()); s = g.evaluate('()=>CAP[0].b'); ok('alamat belum terbaca' in s[2] and d < 7, 'alamat gagal: koordinat tetap tercetak (%.1f dtk)' % d, s); ambil(g, KAM, baru()); ok(len(g.minta) == 1, 'alamat gagal: tidak dicoba terus-menerus'); c.close()
    c, g = buka(utoko, 390, 844, geo='gantung'); ceklis(g); d = ambil(g, KAM, baru()); ok('alamat belum terbaca' in g.evaluate('()=>CAP[0].b[2]') and d < 9, 'alamat menggantung: foto tidak tertahan (%.1f dtk)' % d); c.close()
    c, g = buka(utoko, 390, 844); ceklis(g); g.evaluate("()=>{navigator.geolocation.getCurrentPosition=()=>{}}"); d = ambil(g, KAM, baru()); ok(g.evaluate('()=>CAP[0].b[2]') == 'Lokasi tidak terbaca' and d < 11, 'GPS menggantung: foto tidak tertahan (%.1f dtk)' % d); c.close()
    # izin pertama kali
    c, g = buka(utoko, 390, 844, izin=False, ingat=False); ceklis(g); g.evaluate("()=>{navigator.permissions.query=()=>Promise.resolve({state:'prompt'})}"); g.locator(KAM).first.click(); g.wait_for_selector('.v10-mdl'); x = g.inner_text('.v10-mdl'); ok('OpenStreetMap' in x and 'alamat' in x, 'pertama kali: penjelasan izin lokasi', x)
    if SHOT: g.screenshot(path=SHOT + '/izin.png')
    c.grant_permissions(['geolocation'])
    with g.expect_file_chooser() as fc: g.click('.v10-mdl [data-x="1"]')
    fc.value.set_files(baru()); g.wait_for_function('()=>UP.length>0', timeout=30000); ok(ALAMAT in g.evaluate('()=>CAP[0].b'), 'pertama kali: kamera langsung terbuka setelah izin'); ambil(g, KAM, baru()); ok(g.locator('.v10-mdl').count() == 0, 'penjelasan hanya sekali'); c.close()
    # Master: contoh foto tidak dicap
    c, g = buka('master', 1366, 850, sentuh=True); r = g.evaluate("async()=>{var f=new File([await (await fetch(document.createElement('canvas').toDataURL())).blob()],'a.png',{type:'image/png'}),i=document.createElement('input');i.setAttribute('capture','');Object.defineProperty(i,'files',{value:[f]});var L=v10Files(i),ada=!!L[0].__cap;await v10UploadMany(L,'contoh');return [ada,CAP.length]}"); ok(r == [True, 0], 'contoh foto Master tidak dicap', r); c.close()
    ok(not err, 'tidak ada error halaman', err); b.close()
shutil.rmtree(T); print('GAGAL %d' % gagal if gagal else 'SEMUA LULUS'); raise SystemExit(bool(gagal))
