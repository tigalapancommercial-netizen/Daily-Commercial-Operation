"""Uji v10.24: salin pemberitahuan toko yang belum lapor ke WhatsApp. Env: E2E_URL, DB, SHOT (opsional)."""
import os, subprocess, datetime, urllib.parse
from playwright.sync_api import sync_playwright
U = os.environ['E2E_URL']; DB = os.environ['DB']; SHOT = os.environ.get('SHOT'); exe = '/opt/pw-browsers/chromium'; gagal = 0
def ok(c, m, x=''):
    global gagal; print(('OK   ' if c else 'FAIL ') + m + ('' if c else ' -> ' + str(x)[:600])); gagal += not c
def sql(q):
    r = subprocess.run(['su', 'postgres', '-c', 'psql -qtA -v ON_ERROR_STOP=1 -d %s' % DB], input=q, text=True, capture_output=True, cwd='/')
    if r.returncode: raise SystemExit(r.stderr)
    return r.stdout.strip()
KINI = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=8))).date(); H = lambda n: str(KINI - datetime.timedelta(n)); BL = 'Jan Feb Mar Apr Mei Jun Jul Agu Sep Okt Nov Des'.split()
T = sql("select nama from dco.toko where aktif<>'N' order by _seq").split('\n'); K = KINI - datetime.timedelta(1); KM = '%d %s' % (K.day, BL[K.month - 1])
# semua toko sudah isi sales kecuali toko pertama (kemarin) dan kedua; satu toko belum buka; toko ketiga punya masalah lewat due date
sql("""update dco.users set pin_hash=(select pin_hash from dco.users where username='master'); update dco.toko set _created=now()-interval '70 days'; delete from dco.masalah; delete from dco.ceklis; delete from dco.rutin;
insert into dco.rutin(id,judul,frekuensi,toko,aktif) values('RT-X','Cek','Harian','SEMUA','Y');
insert into dco.sales_harian(toko,tanggal,sales) select nama,g::date,7654321 from dco.toko, generate_series('%s'::date,'%s'::date,interval '1 day') g on conflict do nothing;
delete from dco.sales_harian where toko='%s' and tanggal='%s'; delete from dco.sales_harian where toko='%s' and tanggal>='%s';
update dco.toko set buka='%s' where nama='%s'; insert into dco.masalah(id,tanggal,toko,masalah,status,due_date) values('MSW','%s','%s','Lampu','Open','%s');""" % (H(65), H(1), T[0], H(1), T[1], H(1), KINI + datetime.timedelta(9), T[11], H(3), T[2], H(1)))
STORE = sql("select username from dco.users where role='STORE' and toko='%s' limit 1" % T[0])
with sync_playwright() as p:
    b = p.chromium.launch(**({'executable_path': exe} if os.path.exists(exe) else {})); err = []
    def masuk(u, **k):
        c = b.new_context(permissions=['clipboard-read', 'clipboard-write'], **k); g = c.new_page(); g.on('pageerror', lambda e: err.append(str(e))); g.goto(U); g.wait_for_function('()=>!!window.__dcoIsian')
        g.fill('#lUser', u); g.fill('#lPin', '1234'); g.click('#lgBtn'); g.wait_for_function('()=>!!(window.S&&S.me&&S.meta&&S.isi.d)', timeout=20000); g.wait_for_timeout(1500); return g
    for nama, k in (('laptop', dict(viewport={'width': 1366, 'height': 850})), ('HP', dict(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True))):
        g = masuk('master', **k); g.wait_for_selector('#isPan .is-wa'); nil = lambda: g.input_value('#waT'); cek = lambda v, on: g.set_checked('.wa-j input[value=%s]' % v, on)
        g.click('#isPan .is-wa'); g.wait_for_selector('#waT'); g.wait_for_timeout(700); t = nil()
        ok(t.startswith('*PENGINGAT LAPORAN TOKO*\n') and '*1. %s*\n- Sales %s' % (T[0], KM) in t and 'Terima kasih' in t, nama + ': teks per toko dengan tanggal sales', t)
        ok('7654321' not in t and '7.654' not in t and 'Rp' not in t and T[11] not in t and 'undefined' not in t, nama + ': tanpa angka sales dan tanpa toko yang belum buka', t)
        ok('%s*\n' % T[2] in t and '1 masalah lewat due date' in t, nama + ': masalah lewat due date ikut', t)
        if SHOT: os.makedirs(SHOT, exist_ok=True); g.screenshot(path='%s/wa_%s.png' % (SHOT, nama))
        for j in ('dso', 'periodik', 'kpi', 'ceklis', 'briefing', 'masalah'): cek(j, False)
        t = nil(); ok('2 dari 11 toko' in t and T[2] not in t, nama + ': hanya sales', t)
        g.select_option('#waS select', 'jenis'); t = nil(); ok('*Sales* (2 toko)\n- %s: %s\n- %s: %s' % (T[0], KM, T[1], KM) in t, nama + ': susun per jenis', t)
        cek('ceklis', True); cek('briefing', True); t = nil(); ok('*Checklist* (11 toko)\n- %s: 0/1' % T[0] in t and '*Briefing* (11 toko)\n- %s: belum lapor hari ini' % T[0] in t, nama + ': checklist dan briefing bisa disertakan', t)
        g.select_option('#waK', T[2]); cek('ceklis', False); cek('briefing', False); ok('*%s* sudah lengkap' % T[2] in nil() and not g.is_visible('#waS'), nama + ': satu toko yang sudah lengkap', nil())
        g.select_option('#waK', ''); g.fill('#waT', nil() + '\nCatatan & saya'); g.evaluate('isiAmbil(1)'); g.wait_for_timeout(900); ok(nil().endswith('Catatan & saya'), nama + ': ubahan sendiri tidak tertimpa')
        g.click('text=📋 Salin teks'); g.wait_for_timeout(300); ok(g.evaluate('navigator.clipboard.readText()').replace('\r', '') == nil(), nama + ': tersalin persis'); u = g.get_attribute('#waB', 'href')
        ok(u.startswith('https://wa.me/?text=') and urllib.parse.unquote(u.split('text=')[1]) == nil(), nama + ': tautan WhatsApp berisi teks yang sama')
        g.evaluate("navigator.clipboard.writeText=()=>Promise.reject(1);window._c='';document.addEventListener('copy',()=>{window._c=String(document.activeElement.value)})"); g.click('text=📋 Salin teks'); g.wait_for_timeout(300); ok(g.evaluate('_c') == nil(), nama + ': cara cadangan saat clipboard ditolak')
        ok(g.evaluate('document.documentElement.scrollWidth<=innerWidth'), nama + ': tidak melebar'); g.click('.v10-mdl-act .btn'); ok(g.locator('#waT').count() == 0, nama + ': tertutup')
        g.locator('#isPan .is-br', has_text=T[0]).locator('.is-chip.wa').click(); g.wait_for_timeout(300); ok('*%s*, yang belum lengkap:\n- Sales %s' % (T[0], KM) in nil() and T[1] not in nil(), nama + ': salin satu toko', nil()); g.keyboard.press('Escape')
        g.click('#btnNotif'); g.wait_for_timeout(500); g.click('#isLo >> text=Salin ke WA'); ok(g.locator('#waT').count() == 1 and not g.is_visible('#notifBox'), nama + ': bisa dibuka dari lonceng'); g.close()
    g = masuk(STORE, viewport={'width': 390, 'height': 844}); g.click('#btnNotif'); g.wait_for_timeout(500); ok(g.locator('text=Salin ke WA').count() == 0 and g.evaluate("waBuka(),!document.getElementById('waT')"), 'akun toko: tombol tidak ada'); ok(not err, 'tanpa error halaman', err); b.close()
print('gagal', gagal); raise SystemExit(1 if gagal else 0)
