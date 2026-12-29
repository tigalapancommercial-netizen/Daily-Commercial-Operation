"""Uji v10.16: akun toko hanya melihat tokonya (semua toko x HP/tablet/laptop x semua menu + panggilan API nakal), tanggal buka toko, impor tanpa menyimpan file, tabel brand.
Env: E2E_URL, DB, SHOT (opsional), BAGIAN (opsional: HP, tablet, laptop, atau lain = tanpa uji perangkat). DB baru dari setup_db, server mock berjalan."""
import json, os, subprocess, datetime, urllib.request
from playwright.sync_api import sync_playwright
from e2e_import import lap, berkas
U = os.environ['E2E_URL']; DB = os.environ['DB']; SHOT = os.environ.get('SHOT'); exe = '/opt/pw-browsers/chromium'; gagal = 0
def ok(c, m, x=''):
    global gagal; print(('OK   ' if c else 'FAIL ') + m + ('' if c else ' -> ' + str(x)[:500])); gagal += not c
def sql(q):
    r = subprocess.run(['su', 'postgres', '-c', 'psql -qtA -v ON_ERROR_STOP=1 -d %s' % DB], input=q, text=True, capture_output=True, cwd='/')
    if r.returncode: raise SystemExit(r.stderr)
    return r.stdout.strip()
def rpc(fn, **a):
    r = urllib.request.Request(U + '/rest/v1/rpc/' + fn, json.dumps(a).encode(), {'Content-Type': 'application/json', 'apikey': 'k'})
    try:
        t = urllib.request.urlopen(r).read().decode(); d = json.loads(t) if t else None
        return (400 if isinstance(d, dict) and d.get('ok') is False else 200), (json.dumps(d['data'], ensure_ascii=False) if isinstance(d, dict) and 'data' in d and 'ok' in d else t)
    except urllib.error.HTTPError as e: return e.code, e.read().decode()
KINI = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=8))).date(); H = lambda n: str(KINI - datetime.timedelta(n))
# tiap toko diberi tanda rahasia sendiri di setiap jenis data
sql("""update dco.toko set _created = now() - interval '60 days'; update dco.users set pin_hash = (select pin_hash from dco.users where username = 'master');
insert into dco.masalah(id,tanggal,toko,masalah,pic,status,dibuat_oleh) select 'MSX'||_seq,'%(h)s',nama,'RHS['||nama||']','x','Open','x' from dco.toko;
insert into dco.ceklis(id,tanggal,toko,rutin_id,judul,status,catatan) select 'CKX'||_seq,'%(h)s',nama,'RT-0001','x','Selesai','RHS['||nama||']' from dco.toko;
insert into dco.dso(id,tanggal,toko,form,oleh,keterangan) select 'DSX'||_seq,'%(h)s',nama,(select id from dco.form_def limit 1),'x','RHS['||nama||']' from dco.toko;
insert into dco.tugas(id,tanggal,toko,judul,status) select 'TGX'||_seq,'%(h)s',nama,'RHS['||nama||']','Open' from dco.toko;
insert into dco.visit(id,tanggal,toko,catatan) select 'VSX'||_seq,'%(h)s',nama,'RHS['||nama||']' from dco.toko;
insert into dco.period_reports(report_type,toko,period_key,period_start,period_end,report_date,submitted_by,payload) select 'WEEKLY_SALES',nama,'x'||_seq,'%(h)s'::date,'%(h)s'::date,'%(h)s'::date,'x',jsonb_build_object('notes','RHS['||nama||']') from dco.toko;
insert into dco.sales_harian(toko,tanggal,sales,catatan,brand) select t.nama,g::date,3250000,'RHS['||t.nama||']','{"TIGALAPAN":3000000,"MAMU":250000}' from dco.toko t, generate_series('%(a)s'::date,'%(b)s'::date,interval '1 day') g;
insert into dco.sales_target(toko,bulan,target) select nama,'%(m)s',90000000 from dco.toko on conflict do nothing;""" % {'h': H(0), 'a': H(8), 'b': H(1), 'm': H(1)[:7]})
AKUN = [r.split('|') for r in sql("select username,toko from dco.users where role='STORE' order by username").split('\n')]; TOKO = [t for _, t in AKUN]
ALAT = {'HP': (390, 844), 'tablet': (820, 1180), 'laptop': (1366, 850)}
def masuk(g, u): g.fill('#lUser', u); g.fill('#lPin', '1234'); g.click('#lgBtn'); g.wait_for_function('!!(S.me&&S.meta&&S.isi.d)', timeout=20000); g.wait_for_timeout(500)
def bocor(s, t): return [x for x in TOKO if x != t and 'RHS[' + x + ']' in s]
with sync_playwright() as p:
    b = p.chromium.launch(**({'executable_path': exe} if os.path.exists(exe) else {})); err = []
    def hal(w, h, **k):
        c = b.new_context(viewport={'width': w, 'height': h}, **k); g = c.new_page(); g.on('pageerror', lambda e: err.append(str(e))); g.goto(U); g.wait_for_function('!!window.__dcoCekVersi'); return c, g
    MENU = None
    BAG = os.environ.get('BAGIAN', '')
    for nm, (w, h) in ALAT.items():
        if BAG and BAG != nm: continue
        c, g = hal(w, h); buruk = []; J = []; lihat = 0
        g.on('response', lambda r: J.append(r) if '/rest/v1/rpc/' in r.url else None)
        for u, t in AKUN:   # akun berganti-ganti di perangkat yang sama
            del J[:]; masuk(g, u); isi = ''
            MENU = g.evaluate('NAV.map(n=>n[0])'); BOLEH = g.evaluate('STORE_TABS.slice()')
            for m in MENU:
                g.evaluate('m=>go(m)', m); g.wait_for_timeout(120)
                try: g.wait_for_load_state('networkidle', timeout=4000)
                except Exception: pass
                if m not in BOLEH and g.evaluate('S.tab') in (m,): buruk.append((u, 'menu terlarang terbuka', m))
                if m == 'skpi':
                    for s in ('dash', 'area', 'toko', 'harian', 'target', 'bobot', 'atur', 'impor', 'kpi'):
                        g.evaluate("s=>{try{skBuka(s)}catch(e){}}", s); g.wait_for_timeout(60); isi += g.inner_text('body')
                isi += g.content()
            lihat += ('RHS[' + t + ']') in isi
            net = ''
            for r in J:
                try: net += r.text()
                except Exception: pass
            for x in bocor(isi, t): buruk.append((u, 'layar', x))
            for x in bocor(net, t): buruk.append((u, 'jaringan', x))
            pil = g.evaluate("[...document.querySelectorAll('select option')].map(o=>o.value)")
            if [x for x in pil if x in TOKO and x != t]: buruk.append((u, 'pilihan toko', pil))
            if g.evaluate('S.meta.toko.join()') != t: buruk.append((u, 'daftar toko', ''))
            g.evaluate('logout()'); g.wait_for_selector('#lUser', state='visible')
        ok(not buruk, '%s: 12 akun toko, semua menu, hanya data toko sendiri' % nm, buruk); ok(lihat == 12, nm + ': data toko sendiri memang tampil', lihat); c.close()
    if BAG in ALAT: ok(not err, 'tanpa error JavaScript', err); b.close(); print('Akses toko %s %s' % (BAG, 'GAGAL' if gagal else 'lulus')); raise SystemExit(bool(gagal))
    # API nakal: token toko memanggil langsung tanpa aplikasi
    s, r = rpc('dco_login', p_username=AKUN[0][0], p_pin='1234'); tk = json.loads(r)['token']; sendiri, lain = AKUN[0][1], AKUN[1][1]; bur = []
    for jenis in ('CEKLIS', 'DSO', 'MASALAH', 'TUGAS', 'VISIT', 'ISSUE', 'RUTIN', 'TOKO', 'USERS', 'JADWAL', 'CONFIG', 'VISIT_ISSUE', 'BACKUPS'):
        for f in ({}, {'toko': lain}, {'toko': 'SEMUA'}, {'toko': ''}):
            s, r = rpc('dco_rows', p_token=tk, p_type=jenis, p_filter=f); s2, r2 = rpc('dco_rows_batch', p_token=tk, p_reqs=[{'type': jenis, 'filter': f}])
            if bocor(r + r2, sendiri) or (jenis in ('TOKO', 'USERS') and lain in r + r2): bur.append((jenis, f))
    for fn, a in (('dco_isian', {}), ('dco_skpi_load', {'p_bulan': H(1)[:7]}), ('dco_period_list', {'p_store': lain}), ('dco_period_list', {}), ('dco_period_summary', {}), ('dco_photo_list', {'p_from': '2020-01-01', 'p_to': '2099-01-01', 'p_toko': lain}), ('dco_photo_list', {'p_from': '2020-01-01', 'p_to': '2099-01-01', 'p_toko': 'SEMUA'}), ('dco_archive_rows', {'p_types': ['MASALAH'], 'p_from': '2020-01-01', 'p_to': '2099-01-01'}), ('dco_backup_list', {})):
        s, r = rpc(fn, p_token=tk, **a)
        if bocor(r, sendiri): bur.append((fn, a))
    ok('RHS[' + sendiri in rpc('dco_rows', p_token=tk, p_type='MASALAH', p_filter={})[1] and bocor(rpc('dco_rows', p_token=json.loads(rpc('dco_login', p_username='master', p_pin='1234')[1])['token'], p_type='MASALAH', p_filter={})[1], sendiri), 'API: pembanding, token toko membaca tokonya dan Master membaca semua')
    ok(not bur, 'API: token toko tidak bisa membaca toko lain', bur); awal = sql("select sales from dco.sales_harian where toko='%s' and tanggal='%s'" % (lain, H(1)))
    rpc('dco_skpi_save', p_token=tk, p_ops=[{'j': 'sales', 'toko': lain, 'tanggal': H(1), 'sales': '1', 'b': {}}]); rpc('dco_save', p_token=tk, p_type='MASALAH', p_rows=[{'id': sql("select id from dco.masalah where masalah='RHS[%s]'" % lain), 'toko': lain, 'masalah': 'DIUBAH'}]); rpc('dco_delete', p_token=tk, p_type='MASALAH', p_ids=[sql("select id from dco.masalah where masalah='RHS[%s]'" % lain)])
    ok(sql("select sales from dco.sales_harian where toko='%s' and tanggal='%s'" % (lain, H(1))) == awal and sql("select count(*) from dco.masalah where masalah='RHS[%s]'" % lain) == '1', 'API: token toko tidak bisa mengubah atau menghapus data toko lain')
    s, r = rpc('dco_toko_buka', p_token=tk, p_toko=sendiri, p_buka='2099-01-01'); ok(s != 200 and sql("select max(buka) from dco.toko") == '', 'API: toko tidak bisa mengatur tanggal buka', r)
    s, r = rpc('dco_login', p_username='master', p_pin='1234'); mk = json.loads(r)['token']; s, r = rpc('dco_user_save', p_token=mk, p={'username': 'uji-x', 'nama': 'x', 'role': 'STORE', 'toko': '', 'pin': '1234', 'aktif': 'Y'}); ok(s != 200 and 'Pilih toko' in r, 'akun toko wajib punya toko', r)
    sql("update dco.users set toko='SEMUA' where username='%s'" % AKUN[2][0]); s, r = rpc('dco_login', p_username=AKUN[2][0], p_pin='1234'); t3 = json.loads(r)['token']; r = ''.join(rpc('dco_rows', p_token=t3, p_type=j)[1] for j in ('MASALAH', 'DSO', 'CEKLIS', 'TUGAS')) + rpc('dco_isian', p_token=t3)[1] + rpc('dco_skpi_load', p_token=t3, p_bulan=H(1)[:7])[1] + rpc('dco_photo_list', p_token=t3, p_from='2020-01-01', p_to='2099-01-01', p_toko='SEMUA')[1]
    ok('RHS[' not in r, 'akun toko lama tanpa toko tidak melihat apa pun', r); sql("update dco.users set toko='%s' where username='%s'" % (AKUN[2][1], AKUN[2][0]))
    # tanggal buka
    X = 'MAMU GOWA'; ux = dict((t, u) for u, t in AKUN)[X]; sql("delete from dco.sales_harian where toko='%s'" % X); nanti = str(KINI + datetime.timedelta(10))
    c, g = hal(1366, 900, device_scale_factor=2); masuk(g, 'master'); g.wait_for_selector('#isPan .is-br'); ok('11 / 12' in g.inner_text('#isPan'), 'sebelum: toko tanpa sales ditagih', g.inner_text('#isPan')[:200])
    g.evaluate("()=>skBuka('atur')"); g.wait_for_selector('[data-buka="%s"]' % X); g.fill('[data-buka="%s"]' % X, nanti); g.dispatch_event('[data-buka="%s"]' % X, 'change'); g.wait_for_timeout(1200); ok(sql("select buka from dco.toko where nama='%s'" % X) == nanti, 'Master mengisi tanggal buka di tabel toko'); ok(g.evaluate("(()=>{var e=document.querySelector('[data-buka]').closest('table').parentElement;return e.scrollWidth-e.clientWidth})()") <= 2, 'laptop: tabel toko muat tanpa digeser', g.evaluate("(()=>{var e=document.querySelector('[data-buka]').closest('table').parentElement;return [e.scrollWidth,e.clientWidth,e.className]})()"))
    if SHOT: g.locator('[data-buka="%s"]' % X).scroll_into_view_if_needed(); g.screenshot(path=SHOT + '/tanggal_buka_laptop.png')
    g.evaluate("()=>go('dash')"); g.wait_for_function("!!document.querySelector('#isPan .is-bk')", timeout=15000); t = g.inner_text('#isPan'); ok('11 / 11' in t and 'Belum buka' in t and X in t, 'panel: toko belum buka tidak ditagih', t[:300])
    if SHOT: g.screenshot(path=SHOT + '/panel_laptop.png')
    g.click('#btnNotif'); g.wait_for_timeout(700); ok(X not in g.inner_text('#nList'), 'lonceng: toko belum buka tidak disebut', g.inner_text('#nList'))
    P = subprocess.run(['node', '--input-type=module', '-e', "import{pesan,butir}from'./src/isian.js';const d=JSON.parse(process.argv[1]);const t=d.toko.find(x=>x.toko==='%s');console.log(JSON.stringify([butir(t,d).length,pesan(d,'MASTER')]))" % X, rpc('dco_isian', p_token=mk)[1]], capture_output=True, text=True, cwd=os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')); ok(P.returncode == 0 and P.stdout.startswith('[0,') and X not in P.stdout, 'notifikasi HP: toko belum buka tidak dikirimi', P.stdout + P.stderr)
    # tabel brand
    g.keyboard.press('Escape'); g.evaluate("document.querySelector('#notifBox').classList.remove('on')"); g.evaluate("m=>{skBuka('dash');return skMuat(m,1)}", H(1)[:7]); g.wait_for_timeout(1200); g.evaluate("()=>skGambar()"); g.wait_for_selector('.sk-brand'); t = g.inner_text('.sk-brand'); BR = sql("select nama from dco.brand where aktif='Y'").split('\n')
    ok(all(x in t for x in BR) and 'GRAFIKA' in t and 'TOTAL' in t and 'belum dirinci per brand' in t, 'tabel brand: semua brand, baris total, dan keterangan target', t)
    if SHOT: g.locator('.sk-brand').screenshot(path=SHOT + '/tabel_brand.png')
    # tambah toko dengan tanggal buka + impor
    simpan = []; g.on('request', lambda r: simpan.append((r.method, r.url, r.post_data or '')))
    g.evaluate("()=>skBuka('impor')"); g.set_input_files('#skFile', [berkas('Report_Category_Sales_-_%s_-_MAMU_BTP.xlsx' % (KINI - datetime.timedelta(1)).strftime('%d-%m-%Y'), lap([('HOODIE MAMU', 5, 2, 600000), ('SUBLIM', 1, 0, 70000)]))]); g.wait_for_function('()=>document.querySelectorAll(".sk-lap").length===1'); g.click('#skIsi button[onclick="skImpSimpan()"]'); g.wait_for_function("()=>!Object.keys(S.sk.q).length&&!S.sk.kirim", timeout=20000); g.wait_for_timeout(600)
    ok(not [x for x in simpan if '/storage/' in x[1] or 'dco_upload_ticket' in x[1]] and max(len(x[2]) for x in simpan) < 4000, 'impor: file tidak diunggah, hanya angka yang dikirim', [(x[0], x[1], len(x[2])) for x in simpan]); ok(sql("select brand->>'GRAFIKA' from dco.sales_harian where toko='MAMU BTP' and tanggal='%s'" % H(1)) not in ('', '0'), 'impor: sales GRAFIKA masuk dari kategori', sql("select brand from dco.sales_harian where toko='MAMU BTP' and tanggal='%s'" % H(1)))
    c.close(); c, g = hal(390, 844, device_scale_factor=2); masuk(g, ux); g.wait_for_timeout(800); ok(not g.query_selector('#isBan .is-chip'), 'akun toko yang belum buka: tidak ada peringatan', g.inner_text('#isBan') if g.query_selector('#isBan') else ''); ok(g.evaluate('document.documentElement.scrollWidth<=innerWidth+1'), 'HP: tidak melebar'); c.close()
    c, g = hal(390, 844, device_scale_factor=2); masuk(g, 'master'); g.evaluate("()=>skBuka('atur')"); g.wait_for_selector('[data-buka]'); ok(g.evaluate('document.documentElement.scrollWidth<=innerWidth+1'), 'HP: tabel toko tidak melebar'); g.locator('[data-buka]').first.scroll_into_view_if_needed()
    if SHOT: g.screenshot(path=SHOT + '/tanggal_buka_HP.png')
    g.fill('[data-buka="%s"]' % X, ''); g.dispatch_event('[data-buka="%s"]' % X, 'change'); g.wait_for_timeout(1000); ok(sql("select buka from dco.toko where nama='%s'" % X) == '', 'tanggal buka bisa dikosongkan lagi'); c.close()
    ok(not err, 'tanpa error JavaScript', err); b.close()
print('UI v10.16 ' + ('GAGAL' if gagal else 'lulus')); raise SystemExit(bool(gagal))
