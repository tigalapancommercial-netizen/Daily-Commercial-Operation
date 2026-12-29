"""Uji v10.15: panel status pengisian, peringatan toko, lonceng, notifikasi HP. Env: E2E_URL, DB, SHOT (opsional). DB baru dari setup_db, server mock berjalan."""
import json, os, subprocess
from playwright.sync_api import sync_playwright
U = os.environ['E2E_URL']; DB = os.environ['DB']; SHOT = os.environ.get('SHOT'); exe = '/opt/pw-browsers/chromium'; gagal = 0
def ok(c, m, x=''):
    global gagal; print(('OK   ' if c else 'FAIL ') + m + ('' if c else ' -> ' + str(x))); gagal += not c
def sql(q): return subprocess.run(['su', 'postgres', '-c', 'psql -qtA -v ON_ERROR_STOP=1 -d %s' % DB], input=q, text=True, capture_output=True, check=True, cwd='/').stdout.strip()
K = 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U'
sql("update dco.toko set _created = now() - interval '60 days'; insert into dco.push_kunci(id, publik, rahasia) values (1, '%s', 'x') on conflict do nothing; update dco.users set pin_hash = (select pin_hash from dco.users where username = 'master') where toko = 'MAMU BTP';" % K)
sql("insert into dco.sales_harian(toko, tanggal, sales) select t.nama, g::date, 3250000 from dco.toko t, generate_series((now() at time zone 'Asia/Makassar')::date - 45, (now() at time zone 'Asia/Makassar')::date - 1, interval '1 day') g where t.nama not in ('MAMU BTP', 'MAMU GOWA') or g::date < (now() at time zone 'Asia/Makassar')::date - 2 on conflict do nothing; insert into dco.sales_target(toko, bulan, target) select nama, to_char(now() at time zone 'Asia/Makassar', 'YYYY-MM'), 100000000 from dco.toko on conflict do nothing;")
TK = sql("select username from dco.users where role = 'STORE' and toko = 'MAMU BTP' limit 1")
PUSH = """(()=>{let s=null;const mk=()=>({endpoint:'https://fcm.googleapis.com/fcm/send/uji:'+(window.__no||1),options:{},toJSON(){return{endpoint:this.endpoint,keys:{p256dh:'%s',auth:'AAAAAAAAAAAAAAAAAAAAAA'}}},unsubscribe(){s=null;localStorage.removeItem('uji_s');return Promise.resolve(true)}});
PushManager.prototype.getSubscription=function(){if(!s&&localStorage.getItem('uji_s'))s=mk();return Promise.resolve(s)};PushManager.prototype.subscribe=function(){s=mk();localStorage.setItem('uji_s','1');return Promise.resolve(s)}})()""" % K
def masuk(g, u):
    g.fill('#lUser', u); g.fill('#lPin', '1234'); g.click('#lgBtn'); g.wait_for_function('!!(S.me&&S.meta&&S.isi.d)', timeout=20000); g.wait_for_timeout(900)
def lebar(g): return g.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
with sync_playwright() as p:
    b = p.chromium.launch(**({'executable_path': exe} if os.path.exists(exe) else {})); err = []
    for hp in (False, True):
        n = 'HP' if hp else 'laptop'; c = b.new_context(viewport={'width': 390 if hp else 1280, 'height': 844}, device_scale_factor=2); c.grant_permissions(['notifications'], origin=U); g = c.new_page(); g.add_init_script(PUSH); g.on('pageerror', lambda e: err.append(str(e)))
        g.goto(U); g.wait_for_function('!!window.__dcoCekVersi'); masuk(g, 'master'); g.wait_for_selector('#isPan .is-br')
        ok(g.evaluate("document.querySelector('#pDash').firstElementChild.id") == 'isPan', n + ': panel paling atas di dashboard'); t = g.inner_text('#isPan'); ok('10 / 12 toko' in t.replace('\n', ' ') or '10 / 12' in t, n + ': 10 dari 12 toko sudah isi sales kemarin', t[:300])
        ok('MAMU BTP' in g.inner_text('#isPan .is-br >> nth=0') + g.inner_text('#isPan .is-br >> nth=1'), n + ': toko yang belum mengisi paling atas'); ok(g.locator('#isPan .is-br').count() == 5, n + ': 5 toko dulu'); ok(lebar(g), n + ': tidak melebar')
        if SHOT: g.screenshot(path=SHOT + '/dash_%s.png' % n)
        g.click('#isPan .is-all'); ok(g.locator('#isPan .is-br').count() == 12, n + ': semua toko'); g.click('#btnNotif'); g.wait_for_timeout(700); ok('Sales belum diisi: MAMU BTP, MAMU GOWA' in g.inner_text('#nList'), n + ': lonceng menyebut toko', g.inner_text('#nList')[:300]); ok(g.evaluate("(()=>{var r=document.querySelector('#isLo').getBoundingClientRect();return r.bottom<=innerHeight})()") and 'Notifikasi HP' in g.inner_text('#isLo'), n + ': pengaturan notifikasi di lonceng')
        if SHOT: g.screenshot(path=SHOT + '/lonceng_%s.png' % n)
        g.keyboard.press('Escape'); g.evaluate("document.querySelector('#notifBox').classList.remove('on')"); g.locator('#isPan .is-br', has_text='MAMU BTP').locator('.is-chip.r', has_text='Sales').click(); g.wait_for_timeout(900); ok(g.evaluate("S.tab+S.sk.tab+S.sk.toko") == 'skpitokoMAMU BTP', n + ': tekan Sales membuka lembar toko itu', g.evaluate("S.tab+S.sk.tab+S.sk.toko")); ok(not g.query_selector('#isBan .is-ban'), n + ': Master tanpa bar peringatan toko')
        c.close()
    # toko
    c = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2); c.grant_permissions(['notifications'], origin=U); g = c.new_page(); g.add_init_script(PUSH); g.on('pageerror', lambda e: err.append(str(e))); g.goto(U); g.wait_for_function('!!window.__dcoCekVersi'); masuk(g, TK)
    ok('Sales ' + g.evaluate("__dcoIsian.rentang(S.isi.d.toko[0].sales.kosong)") in g.inner_text('#isBan .is-ban') and g.locator('#isBan .is-chip').count() >= 1, 'toko: peringatan tampil di halaman pertama', g.inner_text('#isBan')); ok(lebar(g), 'toko: tidak melebar')
    if SHOT: g.screenshot(path=SHOT + '/toko_HP.png')
    g.click('#isBan .is-chip'); g.wait_for_timeout(1000); ok(g.evaluate("S.tab+S.sk.tab+S.sk.toko") == 'skpiharianMAMU BTP' and g.evaluate('S.sk.tgl') == g.evaluate('S.isi.d.toko[0].sales.kosong[0]'), 'toko: tekan peringatan membuka tanggal yang kosong', g.evaluate("[S.tab,S.sk.tab,S.sk.tgl]"))
    if SHOT: g.screenshot(path=SHOT + '/toko_sales_HP.png')
    for x in g.evaluate('S.isi.d.toko[0].sales.kosong'): g.evaluate("t=>skAntre({j:'sales',toko:'MAMU BTP',tanggal:t,sales:'2500000',b:{TIGALAPAN:'2500000'},transaksi:'5',traffic:'',qty:'',tcs:'',loss:'',kl:'',kp:'',catatan:'',fokus:''})", x)
    g.wait_for_function("S.isi.d.toko[0].sales.kosong.length===0", timeout=15000); ok(not g.evaluate("isiSemua().some(b=>b.k==='sales')") and g.locator('#isBan .is-chip').count() == g.evaluate('isiSemua().length'), 'toko: peringatan sales hilang sendiri setelah tersimpan', g.inner_text('#isBan'))
    g.click('#isBan [data-notif]'); g.wait_for_function("__dcoNotif.status()==='aktif'&&!__dcoNotif.sibuk()", timeout=20000); ok(sql("select count(*) from dco.push_langganan where username = '%s'" % TK) == '1', 'notifikasi: HP terdaftar'); g.wait_for_timeout(300); ok(not g.query_selector('#isBan [data-notif]'), 'notifikasi: ajakan hilang setelah menyala')
    g.reload(); g.wait_for_function('!!(S.me&&S.meta&&S.isi.d)'); g.wait_for_timeout(4500); ok(g.evaluate("navigator.serviceWorker.getRegistrations().then(r=>r.length)") == 1 and g.evaluate("__dcoNotif.status()") == 'aktif', 'notifikasi: tetap menyala setelah aplikasi dimuat ulang'); ok(g.evaluate("caches.keys().then(k=>k.length)") == 0, 'tidak ada cache halaman')
    # push masuk ke service worker, lalu ditekan
    m = c.new_cdp_session(g); R = []; m.on('ServiceWorker.workerRegistrationUpdated', lambda e: R.extend(e['registrations'])); m.send('ServiceWorker.enable'); g.wait_for_timeout(500); m.send('ServiceWorker.deliverPushMessage', {'origin': U, 'registrationId': R[-1]['registrationId'], 'data': json.dumps({'judul': '2 isian belum lengkap', 'isi': 'MAMU BTP: Sales 28 Des', 'tab': 'skpi'})}); g.wait_for_timeout(1000)
    N = g.evaluate("navigator.serviceWorker.getRegistrations().then(r=>r[0].getNotifications()).then(a=>a.map(x=>[x.title,x.body,x.data.tab]))"); ok(['2 isian belum lengkap', 'MAMU BTP: Sales 28 Des', 'skpi'] in N, 'notifikasi: pesan tampil di HP', N)
    g.goto(U + '/?buka=skpi'); g.wait_for_function("S.tab==='skpi'", timeout=15000); ok('buka' not in g.url, 'notifikasi ditekan: menu Sales Store terbuka')
    g.evaluate('logout()'); g.wait_for_timeout(1500); ok(sql("select count(*) from dco.push_langganan where username = '%s'" % TK) == '0' and sql("select count(*) from dco.sessions where username = '%s' and expires_at > now()" % TK) == '0', 'keluar akun: HP berhenti menerima dan sesi dicabut')
    masuk(g, 'master'); g.wait_for_timeout(4500); ok(sql("select username from dco.push_langganan") == 'master', 'akun lain masuk di HP yang sama: notifikasi ikut akun itu')
    g.click('#btnNotif'); g.wait_for_timeout(500); g.click('#isLo [data-notif=mati]'); g.wait_for_function("__dcoNotif.status()==='mati'"); g.wait_for_timeout(500); ok(sql('select count(*) from dco.push_langganan') == '0', 'notifikasi bisa dimatikan'); c.close()
    # iPhone di Safari (belum dipasang) dan izin diblokir
    d = dict(p.devices['iPhone 13']); d.pop('default_browser_type', None); c = b.new_context(**d); g = c.new_page(); g.add_init_script('delete window.PushManager'); g.on('pageerror', lambda e: err.append(str(e))); g.goto(U); g.wait_for_function('!!window.__dcoCekVersi'); masuk(g, TK); ok('layar utama iPhone' in g.inner_text('#isBan .is-aj') and g.locator('#isBan [data-pasang]').is_visible(), 'iPhone: diarahkan memasang aplikasi dulu'); g.click('#isBan .is-aj .btn:has-text("Nanti")'); ok(not g.query_selector('#isBan .is-aj'), 'ajakan bisa ditunda'); c.close()
    # database belum dimigrasi
    c = b.new_context(viewport={'width': 1280, 'height': 800}); g = c.new_page(); g.on('pageerror', lambda e: err.append(str(e))); g.route('**/rpc/dco_isian', lambda r: r.fulfill(status=404, json={'code': 'PGRST202', 'message': 'Could not find the function public.dco_isian'})); g.goto(U); g.wait_for_function('!!window.__dcoCekVersi'); g.fill('#lUser', 'master'); g.fill('#lPin', '1234'); g.click('#lgBtn'); g.wait_for_selector('#isPan', timeout=20000); g.wait_for_timeout(1000); ok('Belum aktif' in g.inner_text('#isPan') and g.locator('.v10-pulse').count() == 1, 'database lama: dashboard tetap jalan', g.inner_text('#isPan')); c.close()
    ok(not err, 'tanpa error JavaScript', err); b.close()
print('UI v10.15 ' + ('GAGAL' if gagal else 'lulus')); raise SystemExit(bool(gagal))
