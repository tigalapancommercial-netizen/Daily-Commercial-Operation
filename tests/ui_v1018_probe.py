"""Uji v10.18: filter Hari ini, angka penuh, isian data toko di menu Import. Env: E2E_URL, DB, SHOT (opsional). DB baru dari setup_db, server mock berjalan."""
import os, re, subprocess, datetime
from playwright.sync_api import sync_playwright
import io, zipfile
from e2e_import import lap, berkas, xlsx, K as KOL
U = os.environ['E2E_URL']; DB = os.environ['DB']; SHOT = os.environ.get('SHOT'); exe = '/opt/pw-browsers/chromium'; gagal = 0
def ok(c, m, x=''):
    global gagal; print(('OK   ' if c else 'FAIL ') + m + ('' if c else ' -> ' + str(x)[:500])); gagal += not c
def sql(q):
    r = subprocess.run(['su', 'postgres', '-c', 'psql -qtA -v ON_ERROR_STOP=1 -d %s' % DB], input=q, text=True, capture_output=True, cwd='/')
    if r.returncode: raise SystemExit(r.stderr)
    return r.stdout.strip()
K = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=8))).date(); B = str(K)[:7]; Y = K - datetime.timedelta(1)
sql("""update dco.users set pin_hash=(select pin_hash from dco.users where username='master');
insert into dco.sales_harian(toko,tanggal,sales,transaksi,traffic,qty,brand) select nama,g::date,123456789,40,90,70,'{"MAMU":123456789}' from dco.toko, generate_series('%(b)s-01'::date-5,'%(k)s'::date-1,interval '1 day') g;
insert into dco.sales_target(toko,bulan,target) select nama,left((date '%(b)s-01' + make_interval(months=>m))::text,7),6200000000 from dco.toko, generate_series(-1,0) m;""" % {'b': B, 'k': K})
def lembar(isi):   # satu lembar per tanggal, urutan file dibalik dari urutan tab supaya nama lembar harus dibaca lewat relasinya
    n = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"'; o = io.BytesIO()
    sel = lambda v: f'<c t="inlineStr"><is><t>{v}</t></is></c>' if isinstance(v, str) else f'<c><v>{v}</v></c>'; m = len(isi)
    with zipfile.ZipFile(o, 'w') as z:
        z.writestr('xl/workbook.xml', f'<workbook {n}><sheets>' + ''.join(f'<sheet name="{a}" sheetId="{i}" r:id="rId{i}"/>' for i, (a, _) in enumerate(isi, 1)) + '</sheets></workbook>')
        z.writestr('xl/_rels/workbook.xml.rels', '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + ''.join(f'<Relationship Id="rId{i}" Target="worksheets/sheet{m + 1 - i}.xml"/>' for i in range(1, m + 1)) + '</Relationships>')
        for i, (_, s) in enumerate(isi, 1): z.writestr(f'xl/worksheets/sheet{m + 1 - i}.xml', f'<worksheet {n}><sheetData>' + ''.join('<row>' + ''.join(map(sel, r)) + '</row>' for r in [KOL, ['HOODIE MAMU', 2, 0, 0, 0, 0, s, 0]]) + '</sheetData></worksheet>')
    return o.getvalue()
SINGKAT = re.compile(r'\d\s?(jt|M|rb|juta|miliar)\b')
with sync_playwright() as p:
    b = p.chromium.launch(**({'executable_path': exe} if os.path.exists(exe) else {})); err = []
    kosong = lambda g: g.wait_for_function('()=>!Object.keys(S.sk.q).length&&!S.sk.kirim', timeout=20000)
    toko = 'MAMU BTP'; utoko = sql("select username from dco.users where role='STORE' and toko='%s'" % toko)
    for nm, (w, h) in {'HP': (390, 844), 'tablet': (820, 1180), 'laptop': (1366, 850)}.items():
        for u in ('master', utoko):
            sql("delete from dco.sales_kategori where tanggal='%(k)s'; delete from dco.sales_harian where tanggal='%(k)s'; update dco.sales_harian set traffic_cs=null,loss_sales=null,catatan='' where toko='MAMU BTP'" % {'k': K})
            T = nm + ' ' + ('Master' if u == 'master' else 'toko'); c = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2); g = c.new_page(); g.on('pageerror', lambda e: err.append(T + str(e))); g.goto(U)
            g.fill('#lUser', u); g.fill('#lPin', '1234'); g.click('#lgBtn'); g.wait_for_function('()=>!!(window.S&&S.me&&S.meta&&skD())', timeout=20000); g.evaluate("()=>skBuka('ringkas')"); g.wait_for_selector('#skTKpi')
            muat = lambda: g.evaluate("()=>document.documentElement.scrollWidth<=innerWidth+1&&[...document.querySelectorAll('#pSkpi .v6-tile b,#pSkpi .sk-maju b')].every(e=>e.scrollWidth<=e.clientWidth+1||getComputedStyle(e).display==='inline')&&[...document.querySelectorAll('.sk-plot .gr span')].every(e=>e.scrollWidth<=e.clientWidth+1)")
            x = ''
            for t in ['ringkas', 'harian', 'impor', 'kpi'] + (['toko', 'target', 'peta', 'atur'] if u == 'master' else []):
                g.evaluate('t=>skBuka(t)', t); g.wait_for_timeout(120); x += g.inner_text('#pSkpi') + '\n'
                if not muat(): ok(False, T + ': tab ' + t + ' melebar')
            ok(not SINGKAT.search(x), T + ': tidak ada angka disingkat di semua tab', SINGKAT.findall(x))
            g.evaluate("()=>skBuka('ringkas')"); g.select_option('[data-fl=per]', 'tahun'); g.wait_for_timeout(120); ok(muat() and not SINGKAT.search(g.inner_text('#pSkpi')), T + ': tahun berjalan, angka penuh muat')
            if SHOT: g.screenshot(path=SHOT + '/tahun_%s.png' % T.replace(' ', '_'))
            # hari ini, belum ada isian
            g.select_option('[data-fl=per]', 'hari'); g.wait_for_timeout(120); y = g.inner_text('.sk-ub'); ok('Sales hari ini' in y and 'mengisi' in y + ' mengisi' and 'Rp 0' not in y.split('Pencapaian')[0], T + ': Hari ini kosong diberi tahu belum diisi', y); ok(g.locator('.sk-fil input[type=date]').count() == 0, T + ': Hari ini tanpa kotak tanggal')
            # import dengan semua isian
            g.evaluate("()=>skBuka('impor')"); g.wait_for_selector('#skImpForm'); g.set_input_files('#skFile', [berkas('Report - %s - %s.xlsx' % (K.strftime('%d-%m-%Y'), toko), lap([('HOODIE MAMU', 5, 2, 8712345)]))]); g.wait_for_selector('.sk-lapx')
            for k, v in {'traffic': '1500', 'tcs': '20', 'loss': '250000', 'kl': '1', 'kp': '2', 'catatan': 'hujan "deras" <b>', 'fokus': 'follow up'}.items(): g.fill('[data-lain][data-k=%s]' % k, v)
            g.fill('[data-trx]', '45'); ok(g.input_value('[data-k=loss]') == '250.000' and g.locator('#skImpForm').count() == 0, T + ': kotak isian tampil di file import'); g.evaluate('()=>skGambar()'); ok(g.input_value('[data-k=catatan]') == 'hujan "deras" <b>', T + ': isian bertahan saat layar digambar ulang')
            if SHOT: g.screenshot(path=SHOT + '/impor_%s.png' % T.replace(' ', '_'), full_page=True)
            g.click('#skImpSimpan'); kosong(g); q = "select sales,transaksi,traffic,traffic_cs,qty,loss_sales,komplain_layanan,komplain_produk,catatan,fokus,(select count(*) from dco.sales_kategori k where k.toko=h.toko and k.tanggal=h.tanggal) from dco.sales_harian h where toko='%s' and tanggal='%s'" % (toko, K)
            r = sql(q); ok(re.sub(r'\.0+\b', '', r) == '8712345|45|1500|20|3|250000|1|2|hujan "deras" <b>|follow up|1', T + ': semua isian tersimpan bersama file', r)
            # sesudah import: kartu data toko, otomatis tersimpan, rincian import tetap
            ok(g.input_value('#skImpForm [data-sk=traffic]') == '1.500', T + ': kartu data toko memuat toko dan tanggal yang baru diimpor'); g.fill('#skImpForm [data-sk=traffic]', '1600'); g.keyboard.press('Tab'); kosong(g); r = sql(q); ok('|1600|' in r and r.endswith('|1'), T + ': koreksi di menu Import langsung tersimpan', r)
            # impor ulang tanpa isian tidak menghapus isian lama
            g.set_input_files('#skFile', [berkas('Report - %s - %s.xlsx' % (K.strftime('%d-%m-%Y'), toko), lap([('HOODIE MAMU', 6, 2, 9000000)]))]); g.wait_for_selector('.sk-lapx'); g.click('#skImpSimpan'); kosong(g); r = sql(q); ok(r.startswith('9000000') and '|1600|20|4|' in r and 'follow up' in r, T + ': impor ulang mempertahankan isian lama', r)
            # beberapa tanggal sekaligus: tiga file, lalu satu file berkolom Tanggal, lalu satu file dengan satu lembar per tanggal
            H = [K - datetime.timedelta(i) for i in (3, 2, 1)]; dm = lambda x: x.strftime('%d-%m-%Y'); hsl = lambda: sql("select sales::bigint,transaksi,traffic,traffic_cs,loss_sales::int,catatan from dco.sales_harian where toko='%s' and tanggal between '%s' and '%s' order by tanggal" % (toko, H[0], H[2])).split('\n')
            g.set_input_files('#skFile', [berkas('Report - %s - %s.xlsx' % (dm(x), toko), lap([('HOODIE MAMU', 2, 0, 1000000 * (i + 1))])) for i, x in reversed(list(enumerate(H)))]); g.wait_for_function("()=>document.querySelectorAll('.sk-lipat').length===3&&!/Memuat/.test(document.querySelector('#skIsi').innerText)")
            y = g.inner_text('#skImpTbl'); ok(re.search('3 laporan akan mengganti', y) and '6.000.000' in y and g.locator('.sk-lipat[open]').count() == 0 and g.evaluate("()=>S.sk.imp.f.map(x=>x.tgl).join()") == ','.join(map(str, H)) and muat(), T + ': 3 tanggal dalam satu tabel, urut tanggal, penggantian diberi tahu', y)
            g.evaluate("()=>{var t=document.querySelector('#skImpTbl [data-tr=\"0\"][data-tc=\"0\"]'),d=new DataTransfer();d.setData('text','101\\t11\\t21\\t\\t\\t\\tsatu\\n102\\t12\\t22\\t1.500.000\\n103\\t13\\t23');t.dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true}))}")
            if SHOT: g.screenshot(path=SHOT + '/banyak_%s.png' % T.replace(' ', '_'), full_page=True)
            g.click('#skImpSimpan'); kosong(g); ok(hsl() == ['1000000|21|101|11||satu', '2000000|22|102|12|1500000|', '3000000|23|103|13||'], T + ': 3 tanggal dan isian tempel masuk ke hari yang benar', hsl())
            seri = lambda x: (x - datetime.date(1899, 12, 30)).days
            kol = [['Tanggal'] + KOL] + [[c] + ['HOODIE MAMU', 2, 0, 0, 0, 0, v, 0] for c, v in ((seri(H[0]), 110), (H[1].strftime('%d/%m/%Y'), 220), (None, 5), ('%d %s %d' % (H[2].day, ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agt', 'Sep', 'Okt', 'Nov', 'Des'][H[2].month - 1], H[2].year), 330))] + [['Total', None, 8, 0, 0, 0, 0, 665, 0]]
            for nmf, isi, hrp in (('kolom Tanggal', xlsx(kol), [110, 225, 330]), ('lembar per tanggal', lembar([(dm(x), 1000 + i) for i, x in enumerate(H)]), [1000, 1001, 1002])):
                g.set_input_files('#skFile', [berkas('Report - %s sampai %s - %s.xlsx' % (dm(H[0]), dm(H[2]), toko), isi)]); g.wait_for_function("()=>document.querySelectorAll('.sk-lap').length&&!/Memuat/.test(document.querySelector('#skIsi').innerText)"); ada = g.locator('.sk-lipat').count(); y = g.inner_text('#skIsi'); ok(ada == 3 and 'berbeda' not in y, T + ': ' + nmf + ' terbaca 3 hari', y[:900])
                if ada != 3: g.evaluate("()=>{S.sk.imp=null;skGambar()}"); continue
                g.click('#skImpSimpan'); kosong(g); r = hsl(); ok([int(v.split('|')[0]) for v in r] == hrp and '|101|' in r[0], T + ': ' + nmf + ', sales per hari benar dan isian lama tetap', r)
            g.set_input_files('#skFile', [berkas('Report - %s sampai %s - %s.xlsx' % (dm(H[0]), dm(H[2]), toko), lap([('HOODIE MAMU', 2, 0, 9)]))]); g.wait_for_selector('.sk-lap'); ok('gabungan beberapa hari' in g.inner_text('.sk-lap') and g.is_disabled('#skImpSimpan'), T + ': gabungan tanpa tanggal ditolak dengan petunjuk'); g.click('.sk-lap >> text=Hapus')
            # tanpa file, tanggal bulan lalu
            lalu = K.replace(day=1) - datetime.timedelta(5); kunci = u != 'master' and K.day > 7
            g.fill('#skImpForm input[type=date]', str(lalu)); g.wait_for_function("b=>S.sk.bulan===b&&!!skD()", arg=str(lalu)[:7]); g.wait_for_selector('#skImpForm')
            if kunci: ok(g.locator('#skImpForm [data-sk]:disabled').count() == 9, T + ': bulan terkunci tidak bisa diisi')
            else: g.fill('#skImpForm [data-sk=tcs]', '77'); g.keyboard.press('Tab'); kosong(g); ok(sql("select traffic_cs,sales::int from dco.sales_harian where toko='%s' and tanggal='%s'" % (toko, lalu)) == '77|123456789', T + ': isi tanpa file, tanggal lain')
            # hari ini terisi; angka = sales hari itu saja
            g.evaluate("()=>skBuka('ringkas')"); g.wait_for_selector('.sk-fil'); g.select_option('[data-fl=per]', 'hari'); g.wait_for_function("b=>S.sk.bulan===b&&!!skD()&&!!document.querySelector('.sk-ub')", arg=B); y = g.inner_text('#pSkpi'); u0 = g.inner_text('.sk-ub')
            ok('Rp 9.000.000' in u0 and '123.456.789' not in u0 and 'target Rp' in u0 and muat(), T + ': Hari ini menampilkan sales dan target hari ini', u0); ok(g.locator('#skPlot .k').count() >= 28, T + ': grafik tetap sebulan')
            if u == 'master': ok(g.locator('#skTToko tbody tr').count() == 12 and '11 toko' in u0, T + ': semua toko tampil, 11 belum isi', u0)
            if SHOT: g.screenshot(path=SHOT + '/hari_%s.png' % T.replace(' ', '_'), full_page=True)
            g.click('[aria-label=Sebelumnya]'); g.wait_for_timeout(600); ok(g.input_value('[data-fl=per]') == 'bulan', T + ': pindah bulan kembali ke Sebulan')
            g.select_option('[data-fl=per]', 'rentang'); g.wait_for_timeout(100); ok(g.locator('.sk-fil input[type=date]').count() == 2 and g.locator('.sk-fil input[type=date]').first.input_value().endswith('-01'), T + ': Rentang tanggal tetap berfungsi'); c.close()
    ok(not err, 'tanpa error JavaScript', err); b.close()
print('UI v10.18 ' + ('GAGAL' if gagal else 'lulus')); raise SystemExit(bool(gagal))
