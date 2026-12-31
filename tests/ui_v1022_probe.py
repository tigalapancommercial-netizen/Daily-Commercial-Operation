"""Uji v10.22: buka lebih ringan, permintaan baca diulang saat sinyal putus, penyimpanan tidak diulang. Env: E2E_URL, DB."""
import os, json, time
from playwright.sync_api import sync_playwright
U = os.environ['E2E_URL']; exe = '/opt/pw-browsers/chromium'; gagal = 0
def ok(c, m, x=''):
    global gagal; print(('OK   ' if c else 'FAIL ') + m + ('' if c else ' -> ' + str(x)[:400])); gagal += not c
with sync_playwright() as p:
    b = p.chromium.launch(**({'executable_path': exe} if os.path.exists(exe) else {})); err = []
    c = b.new_context(viewport={'width': 390, 'height': 844}, has_touch=True); g = c.new_page(); g.on('pageerror', lambda e: err.append(str(e)))
    g.route('**/fonts.googleapis.com/**', lambda r: None)   # server huruf menggantung
    t = time.time(); g.goto(U, wait_until='commit'); g.wait_for_selector('#lUser', state='visible', timeout=8000); g.wait_for_function('()=>!!window.__dcoApi', timeout=8000)
    fcp = g.evaluate("()=>(performance.getEntriesByName('first-contentful-paint')[0]||{}).startTime||0") or g.evaluate("()=>new Promise(k=>setTimeout(()=>k((performance.getEntriesByName('first-contentful-paint')[0]||{}).startTime||0),800))")
    ok(0 < fcp < 6000, 'halaman login tampil walau server huruf tidak menjawab', fcp)
    putus = {}; hitung = {}; kepala = []
    def rpc(r):
        fn = r.request.url.split('/')[-1].split('?')[0]
        if fn == 'dco_rows' and '"MASALAH"' not in (r.request.post_data or ''): return r.continue_()   # pembacaan latar menu lain tidak dihitung
        hitung[fn] = hitung.get(fn, 0) + 1; kepala.append(r.request.headers)
        if putus.get(fn, 0) > 0:
            putus[fn] -= 1; j = putus.get('jenis', 'abort'); return r.abort() if j == 'abort' else r.fulfill(status=503, body='{"message":"sibuk"}', content_type='application/json', headers={'access-control-allow-origin': '*'})
        r.continue_()
    g.route('**/rest/v1/rpc/**', rpc)
    def panggil(a, d): return g.evaluate("([a,d])=>window.__dcoApi(a,d,S.me&&S.me.token).then(JSON.parse)", [a, d])
    g.fill('#lUser', 'master'); g.fill('#lPin', '1234'); g.click('#lgBtn'); g.wait_for_function('()=>!!(window.S&&S.me&&S.meta)', timeout=20000); g.wait_for_timeout(2500)
    ok(all(h.get('apikey') and h.get('authorization', '').startswith('Bearer ') for h in kepala) and kepala, 'kunci publik ikut di setiap permintaan')
    for jenis in ('abort', '503'):
        putus.update(jenis=jenis, dco_rows=2); hitung.clear(); r = panggil('list', {'type': 'MASALAH', 'filter': {'q': jenis}})
        ok(r['ok'] and hitung.get('dco_rows') == 3, 'baca data diulang sendiri sampai berhasil (%s)' % jenis, (r, hitung))
    putus.update(jenis='abort', dco_rows=9); hitung.clear(); r = panggil('list', {'type': 'MASALAH', 'filter': {'q': 'x'}}); putus['dco_rows'] = 0
    ok(not r['ok'] and 'tidak terhubung' in r['error'] and hitung.get('dco_rows') == 3, 'putus terus: berhenti setelah 3 kali dengan pesan jelas', (r, hitung))
    putus.update(jenis='abort', dco_save=1); hitung.clear(); r = panggil('add', {'type': 'MASALAH', 'data': {'masalah': 'uji putus'}, 'tokoList': [g.evaluate('()=>S.meta.toko[0]')]})
    ok(not r['ok'] and hitung.get('dco_save') == 1, 'penyimpanan tidak pernah diulang otomatis', (r, hitung))
    r = panggil('add', {'type': 'MASALAH', 'data': {'masalah': 'uji lagi'}, 'tokoList': [g.evaluate('()=>S.meta.toko[0]')]}); ok(r['ok'], 'simpan lagi berhasil', r)
    hitung.clear(); r = panggil('list', {'type': 'NGAWUR', 'filter': {}}); ok(not r['ok'] and hitung.get('dco_rows', 0) == 0, 'kesalahan isi tidak diulang', r)
    # jawaban tidak kunjung datang: dibatalkan setelah 45 detik lalu dicoba lagi (waktu dipercepat)
    g.evaluate("()=>{window.__st=setTimeout;window.setTimeout=(f,m,...a)=>__st(f,m===45000?400:m,...a);}"); g.unroute('**/rest/v1/rpc/**'); n = {'n': 0}
    def gantung(r):
        n['n'] += 1
        if n['n'] > 1: r.continue_()
    g.route('**/rest/v1/rpc/dco_rows', gantung); r = panggil('list', {'type': 'MASALAH', 'filter': {'q': 'uji lagi'}})
    ok(r['ok'] and len(r['data']) == 1 and n['n'] == 2, 'jawaban yang menggantung dibatalkan lalu berhasil', (n, r)); g.unroute('**/rest/v1/rpc/dco_rows')
    g.evaluate("()=>go('MASALAH')"); g.wait_for_selector('#tblWrap .v6-t tbody tr'); g.wait_for_timeout(400)
    ok(g.evaluate("()=>getComputedStyle(document.querySelector('#tblWrap .v6-t tbody tr')).contentVisibility") == 'auto', 'daftar di HP digambar seperlunya')
    ok('uji lagi' in g.inner_text('#tblWrap'), 'isi daftar tetap lengkap')
    ok(not err, 'tidak ada eror JavaScript', err); b.close()
print('GAGAL %d' % gagal if gagal else 'SEMUA LULUS'); raise SystemExit(bool(gagal))
