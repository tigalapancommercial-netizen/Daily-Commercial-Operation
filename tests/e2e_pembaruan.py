"""Uji muat ulang otomatis. Env: E2E_URL, DIST (folder yang disajikan), DIST2 (build kedua, isi berbeda)."""
import os, shutil, time
from playwright.sync_api import sync_playwright
U = os.environ['E2E_URL']; D, D2 = os.environ['DIST'], os.environ['DIST2']; exe = '/opt/pw-browsers/chromium'; gagal = 0
def ok(c, m, x=''):
    global gagal; print(('OK   ' if c else 'FAIL ') + m + ('' if c else ' -> ' + str(x))); gagal += not c
def salin(a, b):
    for r, _, fs in os.walk(a):
        for f in fs:
            t = os.path.join(b, os.path.relpath(os.path.join(r, f), a)); os.makedirs(os.path.dirname(t), exist_ok=True); shutil.copyfile(os.path.join(r, f), t)
with sync_playwright() as p:
    b = p.chromium.launch(**({'executable_path': exe} if os.path.exists(exe) else {})); err = []
    def buka(user='master', hp=False):
        c = b.new_context(viewport={'width': 390 if hp else 1280, 'height': 800}); g = c.new_page(); g.on('pageerror', lambda e: err.append(str(e)))
        g.goto(U); g.wait_for_function('!!window.__dcoCekVersi'); g.fill('#lUser', user); g.fill('#lPin', '1234'); g.click('#lgBtn'); g.wait_for_function('!!(S.me&&S.meta)'); g.wait_for_timeout(1500)
        g.evaluate("window.__lama=1"); return g
    diam, form, antre, tekan, usang = buka(), buka(hp=True), buka(), buka(hp=True), buka()
    diam.evaluate("skBuka('kpi','MAMU PALOPO')"); diam.wait_for_timeout(1500)
    form.evaluate("$('mPin').classList.add('on')"); form.fill('#pOld', '12')
    antre.evaluate("S.sk.q={uji:{j:'uji',t:Date.now()+9e9}}")
    tekan.evaluate("$('mPin').classList.add('on')"); tekan.fill('#pOld', '12')
    # versi.json baru tetapi halaman lama masih tersaji (cache): tidak boleh berulang terus
    n = []; usang.on('load', lambda: n.append(1)); usang.route('**/versi.json*', lambda r: r.fulfill(json={'v': 'hantu', 'versi': '9'}))
    for g in (diam, form, antre, tekan): g.evaluate('__dcoCekVersi()')
    diam.wait_for_timeout(1500); ok(not diam.query_selector('#dcoBaru'), 'versi sama: tidak ada pemberitahuan')
    salin(D2, D); t0 = time.time()
    for g in (diam, form, antre, tekan, usang): g.evaluate('__dcoCekVersi()')
    form.wait_for_selector('#dcoBaru'); ok(True, 'form terbuka: muncul pemberitahuan versi baru')
    k = form.evaluate("(()=>{var r=$('dcoBaru').getBoundingClientRect();return [r.left,r.right,innerWidth]})()"); ok(k[0] >= 0 and k[1] <= k[2], 'pemberitahuan muat di layar HP', k)
    if os.environ.get('SHOT'): form.evaluate("$('mPin').classList.remove('on')"); form.screenshot(path=os.environ['SHOT'] + '/pembaruan.png'); form.evaluate("$('mPin').classList.add('on')")
    tekan.click('#dcoBaru button >> nth=0'); tekan.wait_for_function('!window.__lama', timeout=8000); ok(True, 'tombol Muat ulang bekerja')
    ok(diam.evaluate('window.__lama') == 1, 'baru disentuh: belum dimuat ulang'); diam.wait_for_function('!window.__lama', timeout=40000); ok(True, 'layar diam: dimuat ulang sendiri dalam %d detik' % (time.time() - t0))
    diam.wait_for_function("window.S&&S.tab==='skpi'&&S.sk.tab==='kpi'", timeout=8000); ok(diam.evaluate("S.sk.toko") == 'MAMU PALOPO', 'kembali ke menu dan toko semula, tetap masuk'); ok('diperbarui' in diam.inner_text('#toast'), 'pesan aplikasi diperbarui')
    form.wait_for_timeout(8000); ok(form.evaluate('window.__lama') == 1 and form.input_value('#pOld') == '12', 'form berisi: tidak dimuat ulang, isian utuh'); ok(antre.evaluate('window.__lama') == 1, 'sales belum terkirim: tidak dimuat ulang')
    form.fill('#pOld', ''); form.evaluate("closeM('mPin')"); form.wait_for_function('!window.__lama', timeout=40000); ok(True, 'form ditutup: dimuat ulang sendiri')
    usang.wait_for_timeout(30000); ok(len(n) <= 1, 'server masih memberi halaman lama: tidak berulang', len(n))
    ok(not err, 'tanpa error JavaScript', err); b.close()
print('E2E pembaruan ' + ('GAGAL' if gagal else 'lulus')); raise SystemExit(bool(gagal))
