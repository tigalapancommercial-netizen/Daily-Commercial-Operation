"""Uji v10.17: dashboard sales akun toko. Env: E2E_URL, DB, SHOT (opsional). DB baru dari setup_db, server mock berjalan."""
import os, subprocess, datetime
from playwright.sync_api import sync_playwright
U = os.environ['E2E_URL']; DB = os.environ['DB']; SHOT = os.environ.get('SHOT'); exe = '/opt/pw-browsers/chromium'; gagal = 0
def ok(c, m, x=''):
    global gagal; print(('OK   ' if c else 'FAIL ') + m + ('' if c else ' -> ' + str(x)[:500])); gagal += not c
def sql(q):
    r = subprocess.run(['su', 'postgres', '-c', 'psql -qtA -v ON_ERROR_STOP=1 -d %s' % DB], input=q, text=True, capture_output=True, cwd='/')
    if r.returncode: raise SystemExit(r.stderr)
    return r.stdout.strip()
K = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=8))).date(); B = str(K)[:7]
if K.day < 4: K = K.replace(day=1) - datetime.timedelta(1); B = str(K)[:7]   # awal bulan: pakai bulan lalu
# tiap toko punya angka sendiri: toko ke-n = n juta + n rupiah per hari, sehingga angka toko lain mudah dikenali
sql("""update dco.users set pin_hash=(select pin_hash from dco.users where username='master');
insert into dco.sales_harian(toko,tanggal,sales,transaksi,traffic,qty,brand) select t.nama,g::date,t.n*1000000+t.n,13,40,20,jsonb_build_object('TIGALAPAN',t.n*900000,'MAMU',t.n*100000+t.n) from (select nama,row_number() over(order by nama) n from dco.toko) t, generate_series('%(b)s-01'::date,'%(k)s'::date-1,interval '1 day') g;
insert into dco.sales_target(toko,bulan,target) select nama,'%(b)s',(50+row_number() over(order by nama))*1000000 from dco.toko;""" % {'b': B, 'k': K})
AKUN = [r.split('|') for r in sql("select u.username,u.toko,t.n from dco.users u join (select nama,row_number() over(order by nama) n from dco.toko) t on t.nama=u.toko where role='STORE' order by 3").split('\n')]
def rib(n): return f'{n:,}'.replace(',', '.')
with sync_playwright() as p:
    b = p.chromium.launch(**({'executable_path': exe} if os.path.exists(exe) else {})); err = []
    for nm, (w, h) in {'HP': (390, 844), 'tablet': (820, 1180), 'laptop': (1366, 850)}.items():
        buruk = []; c = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2); g = c.new_page(); g.on('pageerror', lambda e: err.append(str(e))); g.goto(U); net = []
        g.on('response', lambda r: net.append(r) if 'dco_skpi_load' in r.url else None)
        for u, t, n in AKUN:
            n = int(n); del net[:]; g.wait_for_selector('#lUser', state='visible'); g.fill('#lUser', u); g.fill('#lPin', '1234'); g.click('#lgBtn'); g.wait_for_function('t=>!!(S.me&&S.meta&&S.meta.toko.join()===t)', arg=t, timeout=20000); g.evaluate("()=>go('skpi')")
            if B != str(datetime.date.today())[:7]: g.evaluate('b=>skBulan(b)', B)
            g.wait_for_function('()=>!!skD()'); g.click('text=📊 Dashboard'); g.wait_for_selector('#skTKpi'); x = g.inner_text('#pSkpi'); lain = [q for _, q, _ in AKUN if q != t]
            if t not in x or rib(n * 1000001) not in x: buruk.append((u, 'data sendiri tidak tampil', x[:200]))
            if [q for q in lain if q in x]: buruk.append((u, 'nama toko lain', [q for q in lain if q in x]))
            if [m for m in range(1, 13) if m != n and rib(m * 1000001) in x]: buruk.append((u, 'angka toko lain', ''))
            for r in net:
                d = r.json(); d = d.get('data', d)
                if {s[0] for k in ('sales', 'target', 'tahun', 'kpi', 'info') for s in d[k]} | set(d['toko']) | set(d['lalu']) != {t}: buruk.append((u, 'jaringan', ''))
            if not net: buruk.append((u, 'tidak ada panggilan data', ''))
            if g.locator('[data-fl=toko],[data-fl=spv],#skTToko,#skTSpv').count(): buruk.append((u, 'pilihan toko/SPV', ''))
            if not g.evaluate('document.documentElement.scrollWidth<=innerWidth+1'): buruk.append((u, 'melebar', ''))
            if n == 2:
                if SHOT: g.screenshot(path=SHOT + '/dash_toko_%s.png' % nm, full_page=nm == 'HP'); ok(g.evaluate("[...document.querySelectorAll('#skIsi .card')].every(e=>e.getBoundingClientRect().right<=innerWidth)"), nm + ': semua kartu muat di layar')
                ok(g.locator('#skPlot .k').count() >= 28 and 'TOTAL' in g.inner_text('.sk-brand') and 'SKOR' in g.inner_text('#skTKpi'), nm + ': grafik, tabel brand, dan KPI tampil')
                g.select_option('[data-fl=per]', 'rentang'); g.wait_for_timeout(150); g.select_option('[data-fl=brand]', 'MAMU'); g.wait_for_timeout(150); ok('MAMU' in g.inner_text('.sk-ub') and not g.query_selector('#skTKpi'), nm + ': filter periode dan brand'); g.select_option('[data-fl=brand]', ''); g.select_option('[data-fl=per]', 'tahun'); g.wait_for_timeout(150); ok('setahun' in g.inner_text('.sk-ub').lower(), nm + ': tahun berjalan'); g.click('text=Hapus filter')
                g.evaluate("()=>{S.sk.f.toko='" + lain[0] + "';S.sk.toko='" + lain[0] + "';skGambar()}"); y = g.inner_text('#pSkpi'); ok(lain[0] not in y and t in y, nm + ': memaksa toko lain dari browser tetap menampilkan toko sendiri', y[:200])
            g.evaluate('logout()')
        ok(not buruk, nm + ': 12 akun toko, dashboard hanya berisi toko sendiri', buruk); c.close()
    c = b.new_context(viewport={'width': 1366, 'height': 850}); g = c.new_page(); g.on('pageerror', lambda e: err.append(str(e))); g.goto(U); g.fill('#lUser', 'master'); g.fill('#lPin', '1234'); g.click('#lgBtn'); g.wait_for_function('!!(S.me&&S.meta)'); g.evaluate("()=>skBuka('ringkas')"); g.wait_for_selector('#skTToko'); ok(g.locator('#skTToko tbody tr').count() == 12, 'Master: dashboard semua toko tidak berubah'); c.close()
    ok(not err, 'tanpa error JavaScript', err); b.close()
print('UI v10.17 ' + ('GAGAL' if gagal else 'lulus')); raise SystemExit(bool(gagal))
