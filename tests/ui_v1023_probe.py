"""Uji v10.23: routine yang periodenya selesai tidak lagi terhitung di checklist, dashboard, tracking, dan status pengisian. Env: E2E_URL, DB, SHOT (opsional)."""
import os, json, subprocess, datetime
from playwright.sync_api import sync_playwright
U = os.environ['E2E_URL']; DB = os.environ['DB']; SHOT = os.environ.get('SHOT'); exe = '/opt/pw-browsers/chromium'; gagal = 0
def ok(c, m, x=''):
    global gagal; print(('OK   ' if c else 'FAIL ') + m + ('' if c else ' -> ' + str(x)[:400])); gagal += not c
def sql(q):
    r = subprocess.run(['su', 'postgres', '-c', 'psql -qtA -v ON_ERROR_STOP=1 -d %s' % DB], input=q, text=True, capture_output=True, cwd='/')
    if r.returncode: raise SystemExit(r.stderr)
    return r.stdout.strip()
KINI = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=8))).date(); H = lambda n: str(KINI - datetime.timedelta(n))
T = sql("select nama from dco.toko where aktif<>'N' order by _seq limit 4").split('\n')
sql("""delete from dco.ceklis; delete from dco.rutin;
insert into dco.rutin(id,judul,frekuensi,toko,aktif,mulai,akhir) values
 ('RT-A','Selesai kemarin 1','Harian','%(p)s','Y','%(m)s','%(k)s'), ('RT-B','Selesai kemarin 2','Harian','%(p)s|%(q)s','Y','%(m)s','%(k)s'),
 ('RT-C','Selesai kemarin 3','Harian','%(q)s','Y','%(m)s','%(k)s'), ('RT-D','Masih berlaku','Harian','%(r)s','Y','%(m)s','%(h)s'), ('RT-E','Masih berlaku 2','Harian','%(r)s','Y','','');
insert into dco.ceklis(id,tanggal,toko,rutin_id,judul,status,validasi) values
 ('C1','%(h)s','%(p)s','RT-A','x','Selesai','Y'), ('C2','%(h)s','%(p)s','RT-B','x','Selesai','Y'),
 ('C3','%(h)s','%(q)s','RT-B','x','Selesai','Y'), ('C4','%(h)s','%(q)s','RT-C','x','Belum','Y'),
 ('C5','%(h)s','%(r)s','RT-D','x','Selesai','Y'), ('C6','%(h)s','%(s)s','RT-HAPUS','x','Selesai','Y'),
 ('C7','%(k)s','%(p)s','RT-A','x','Selesai','Y'), ('C8','%(k)s','%(p)s','RT-B','x','Belum','');""" % {'p': T[0], 'q': T[1], 'r': T[2], 's': T[3], 'h': H(0), 'k': H(1), 'm': H(9)})
with sync_playwright() as p:
    b = p.chromium.launch(**({'executable_path': exe} if os.path.exists(exe) else {})); err = []
    g = b.new_page(viewport={'width': 1400, 'height': 900}); g.on('pageerror', lambda e: err.append(str(e)))
    g.goto(U); g.wait_for_function('()=>!!window.__dcoApi')
    g.fill('#lUser', 'master'); g.fill('#lPin', '1234'); g.click('#lgBtn'); g.wait_for_function('()=>!!(window.S&&S.me&&S.meta)', timeout=20000); g.wait_for_timeout(1500)
    def api(a, d):
        r = g.evaluate("([a,d])=>window.__dcoApi(a,d,S.me.token).then(JSON.parse)", [a, d]); assert r['ok'], r; return r['data']
    def ring(tgl): return {r['toko']: (r['checklist']['total'], r['checklist']['done'], r['checklist']['valid']) for r in api('storeSummary', {'tanggal': tgl})}
    s = ring(H(0)); ok([s[t] for t in T] == [(0, 0, 0), (0, 0, 0), (2, 1, 1), (0, 0, 0)], 'hari ini: hanya routine yang masih berlaku', [s[t] for t in T])
    s = ring(H(1)); ok(s[T[0]] == (2, 1, 1), 'hari di dalam periode tetap terhitung', s[T[0]])
    d = api('tracking', {'from': H(1), 'to': H(0), 'toko': 'SEMUA'}); c = lambda t, h: (d['grid'][t][H(h)]['ckTot'], d['grid'][t][H(h)]['ckDone'])
    ok([c(T[0], 0), c(T[0], 1), c(T[1], 0), c(T[2], 0)] == [(0, 0), (2, 1), (0, 0), (2, 1)] and d['score'][T[0]]['ceklis'] == 50, 'tracking dan skor sama', (d['grid'][T[0]], d['score'][T[0]]))
    n = {x['toko']: x['ceklis'] for x in json.loads(sql('select dco.isian()'))['toko']}
    ok([(n[t]['total'], n[t]['isi']) for t in T] == [(0, 0), (0, 0), (2, 1), (0, 0)], 'status pengisian sama', [n[t] for t in T])
    ok(all(len(api('ceklisHari', {'tanggal': H(0), 'toko': t})) == ring(H(0))[t][0] for t in T), 'jumlah di daftar sama dengan layar Detail')
    g.evaluate("go('ceklis')"); g.wait_for_timeout(1500); g.evaluate("$('ckToko').value='SEMUA';loadCeklis()"); g.wait_for_timeout(1500)
    br = {r[0]: r for r in g.evaluate("[...document.querySelectorAll('#ckIsi tbody tr')].map(r=>[...r.cells].map(c=>c.innerText.trim()))")}
    ok(br and br[T[0]][1:4] == ['0', '0', '0'] and 'Tidak terjadwal' in br[T[0]][4] and br[T[2]][1:4] == ['2', '1', '1'], 'tabel Assignment Checklist', br and (br.get(T[0]), br.get(T[2])))
    if SHOT: os.makedirs(SHOT, exist_ok=True); g.screenshot(path=SHOT + '/v1023.png')
    ok(sql('select count(*) from dco.ceklis') == '8', 'data centang tidak dihapus'); ok(not err, 'tanpa error halaman', err); b.close()
print('gagal', gagal); raise SystemExit(1 if gagal else 0)
