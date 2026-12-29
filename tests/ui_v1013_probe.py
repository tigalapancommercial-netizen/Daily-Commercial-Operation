"""Uji v10.13: nomor versi, riwayat, cek pembaruan. Env: E2E_URL (build sudah disajikan mock_supabase.mjs), SHOT (opsional)."""
import json, os, re
from playwright.sync_api import sync_playwright
U = os.environ['E2E_URL']; SHOT = os.environ.get('SHOT'); exe = '/opt/pw-browsers/chromium'; gagal = 0
V = 'Versi ' + re.sub(r'\.0$', '', json.load(open('package.json'))['version'])
def ok(c, m, x=''):
    global gagal; print(('OK   ' if c else 'FAIL ') + m + ('' if c else ' -> ' + str(x))); gagal += not c
with sync_playwright() as p:
    b = p.chromium.launch(**({'executable_path': exe} if os.path.exists(exe) else {})); err = []
    for hp in (False, True):
        n = 'HP' if hp else 'laptop'
        c = b.new_context(viewport={'width': 390 if hp else 1280, 'height': 800}, device_scale_factor=2); g = c.new_page(); g.on('pageerror', lambda e: err.append(str(e)))
        g.goto(U); g.wait_for_function('!!window.__dcoCekVersi')
        t = g.locator('#vLogin [data-versi]'); t.scroll_into_view_if_needed(); ok(V in t.inner_text(), n + ': versi di halaman login', t.inner_text())
        if SHOT: g.screenshot(path=SHOT + '/login_%s.png' % n)
        ok(g.locator('#vLogin [data-pasang]').is_visible(), n + ': tombol Pasang aplikasi di login')
        if not hp:
            m = g.context.new_cdp_session(g); a = m.send('Page.getAppManifest'); ok(a.get('data') and not a.get('errors'), 'manifest terbaca browser', a.get('errors')); e = m.send('Page.getInstallabilityErrors')['installabilityErrors']; ok(not [x for x in e if x['errorId'] != 'in-incognito'], 'memenuhi syarat instal Chrome', e)
            g.evaluate("window.__dcoPasang={prompt:()=>{window.__tawar=1;return Promise.resolve()}}"); g.click('#vLogin [data-pasang]'); ok(g.evaluate('window.__tawar') == 1 and not g.query_selector('#mPasang'), 'tombol memakai tawaran instal browser')
        g.evaluate('window.__dcoPasang=null'); g.click('#vLogin [data-pasang]'); ok(g.locator('#mPasang li').count() >= 3, n + ': petunjuk pasang tampil'); g.click('#mPasang .btn.p'); ok(not g.query_selector('#mPasang'), n + ': petunjuk ditutup')
        t.click(); g.wait_for_selector('#mVersi .vs-st.ok'); ok('terbaru' in g.inner_text('#mVersi .vs-st'), n + ': status versi terbaru')
        ok('WITA' in g.inner_text('#mVersi p.mu'), n + ': waktu terbit tampil', g.inner_text('#mVersi p.mu')); ok(g.locator('#mVersi .vs-pakai').count() == 1, n + ': versi yang dipakai ditandai')
        k = g.evaluate("(()=>{var r=document.querySelector('#mVersi .box').getBoundingClientRect();return [r.left,r.right,innerWidth,r.top,r.bottom,innerHeight]})()"); ok(k[0] >= 0 and k[1] <= k[2] and k[3] >= 0 and k[4] <= k[5], n + ': jendela muat di layar', k)
        if SHOT: g.screenshot(path=SHOT + '/versi_%s.png' % n)
        g.keyboard.press('Escape'); ok(not g.query_selector('#mVersi'), n + ': Escape menutup')
        g.fill('#lUser', 'master'); g.fill('#lPin', '1234'); g.click('#lgBtn'); g.wait_for_function('!!(S.me&&S.meta)'); g.wait_for_timeout(1200)
        if hp: g.click('#v6MnB')
        ok(g.evaluate("(()=>{var a=[...document.querySelectorAll('.lg-brand img,aside .logo img')];return a.length===4&&a.every(i=>i.complete&&i.naturalWidth>0)})()"), n + ': logo termuat')
        t = g.locator('.v6-sheet [data-versi]' if hp else 'aside [data-versi]'); t.scroll_into_view_if_needed(); ok(V in t.inner_text() and t.is_visible(), n + ': versi di menu')
        g.wait_for_timeout(400)
        if SHOT: g.screenshot(path=SHOT + '/menu_%s.png' % n)
        g.route('**/versi.json*', lambda r: r.fulfill(json={'v': 'lain', 'versi': '99.1.0'})); t.click(); g.wait_for_selector('#mVersi .vs-st.baru')
        ok('v99.1' in g.inner_text('#mVersi .vs-st') and g.locator('#mVersi .btn.p').is_visible(), n + ': versi baru diberitahukan dengan tombol Muat ulang'); ok(not g.query_selector('#v6Sheet'), n + ': menu HP tertutup')
        g.unroute('**/versi.json*'); g.route('**/versi.json*', lambda r: r.abort()); g.click('#mVersi .btn >> nth=0'); g.wait_for_function("/koneksi/.test(document.querySelector('#mVersi .vs-st').textContent)"); ok(True, n + ': offline diberi tahu')
        g.click('#mVersi .btn:has-text("Tutup")'); ok(not g.query_selector('#mVersi'), n + ': tombol Tutup'); c.close()
    g = b.new_page(); g.add_init_script("var m=window.matchMedia;window.matchMedia=function(q){return /standalone/.test(q)?{matches:true,addEventListener:function(){}}:m.call(window,q)}"); g.goto(U); g.wait_for_function('!!window.__dcoCekVersi'); ok(not g.locator('#vLogin [data-pasang]').is_visible(), 'dibuka sebagai aplikasi: tombol pasang hilang')
    ok(not err, 'tanpa error JavaScript', err); b.close()
print('UI v10.13 ' + ('GAGAL' if gagal else 'lulus')); raise SystemExit(bool(gagal))
