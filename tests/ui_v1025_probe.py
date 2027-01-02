"""Uji v10.25: tidak ada animasi yang terus berjalan, tanpa efek kabur di HP, permintaan baca yang sama tidak dobel, dan data sesudah simpan selalu baru. Env: E2E_URL, DB, SHOT (opsional)."""
import os, json, collections
from playwright.sync_api import sync_playwright
U = os.environ['E2E_URL']; SHOT = os.environ.get('SHOT'); exe = '/opt/pw-browsers/chromium'; gagal = 0
def ok(c, m, x=''):
    global gagal; print(('OK   ' if c else 'FAIL ') + m + ('' if c else ' -> ' + str(x)[:400])); gagal += not c
JALAN = "()=>document.getAnimations().filter(a=>a.playState==='running'&&a.effect.getComputedTiming().iterations===Infinity).map(a=>(a.animationName||'')+'@'+(a.effect.target&&(a.effect.target.id||a.effect.target.className)))"
with sync_playwright() as p:
    b = p.chromium.launch(**({'executable_path': exe} if os.path.exists(exe) else {})); err = []
    for nama, k in (('HP', dict(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True, device_scale_factor=2)), ('laptop', dict(viewport={'width': 1366, 'height': 850}))):
        g = b.new_context(**k).new_page(); g.on('pageerror', lambda e: err.append(str(e))); minta = collections.Counter(); hidup = collections.Counter(); dobel = []
        def mulai(r):
            if r.method == 'POST' and '/rpc/dco_' in r.url:
                i = r.url + (r.post_data or ''); hidup[i] += 1
                if hidup[i] > 1 and any(x in r.url for x in ('dco_rows', 'dco_isian', 'dco_period_summary')): dobel.append(i[-200:])
        def selesai(r): hidup[r.url + (r.post_data or '')] -= 1
        g.on('request', mulai); g.on('requestfinished', selesai); g.on('requestfailed', selesai)
        g.goto(U); g.wait_for_function('()=>!!window.__dcoApi'); g.wait_for_timeout(1200)
        if nama == 'HP': ok(not g.evaluate(JALAN), 'HP: halaman login diam', g.evaluate(JALAN))
        g.fill('#lUser', 'master'); g.fill('#lPin', '1234'); g.click('#lgBtn'); g.wait_for_selector('#isPan .is-br'); g.wait_for_timeout(6000)
        ok(not dobel, nama + ': tidak ada permintaan kembar saat masuk', dobel); M = g.evaluate('()=>NAV.map(n=>n[0])'); terus = {}; kabur = {}
        for m in M:
            g.evaluate('m=>go(m)', m); g.wait_for_timeout(1000); a = g.evaluate(JALAN)
            if a: terus[m] = a
            x = g.evaluate("()=>[...document.querySelectorAll('body *')].filter(e=>e.offsetParent!==null||getComputedStyle(e).position==='fixed').filter(e=>getComputedStyle(e).backdropFilter!=='none'&&getComputedStyle(e).display!=='none').map(e=>e.className).slice(0,5)")
            if x: kabur[m] = x
        ok(not terus, nama + ': tidak ada animasi terus-menerus di %d menu' % len(M), terus)
        if nama == 'HP': ok(not kabur, 'HP: tanpa efek kabur', kabur)
        # data sesudah simpan dibaca baru walau pembacaan yang sama sedang berjalan
        r = g.evaluate("""async()=>{const t=S.me.token,f={type:'JADWAL',filter:{from:S.meta.today,to:S.meta.today,pic:'SEMUA',toko:'SEMUA'}},api=(a,d)=>__dcoApi(a,d,t).then(JSON.parse);
          const a=api('list',f),b=api('list',f),s=api('jadwalSave',{data:{tanggal:S.meta.today,toko:S.meta.toko[0],pic:S.me.nama,jamMulai:'09:00',jamSelesai:'10:00',agenda:'uji v1025',status:'Rencana'}});
          const [x,y,z]=await Promise.all([a,b,s]);const c=await api('list',f);return {z,sama:JSON.stringify(x)===JSON.stringify(y),n:x.data.length,c:c.data.length,ada:c.data.some(q=>q.agenda==='uji v1025')}}""")
        ok(r['z']['ok'] and r['ada'], nama + ': jadwal baru langsung terbaca', r)
        if SHOT: os.makedirs(SHOT, exist_ok=True); g.evaluate("go('dash')"); g.wait_for_timeout(1200); g.screenshot(path='%s/v1025_%s.png' % (SHOT, nama))
    ok(not err, 'tanpa error halaman', err); b.close()
print('gagal', gagal); raise SystemExit(1 if gagal else 0)
