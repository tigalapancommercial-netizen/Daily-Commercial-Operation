#!/usr/bin/env python3
"""Uji v10.2: (A) sidebar tidak tertutup, (B) hapus di aplikasi = file foto ikut terhapus di Storage + pembersih storage,
(C) filter Week di semua halaman. Butuh server mock + database baru (lihat tests/run_e2e.sh)."""
import asyncio, os, subprocess, datetime
from playwright.async_api import async_playwright
BASE = os.environ.get('E2E_URL', 'http://localhost:54321')
DB = os.environ.get('DB', 'dcotest')
SHOTS = os.environ.get('E2E_SHOTS', 'tests/screenshots')
os.makedirs(SHOTS, exist_ok=True)
res = []
def check(name, cond, info=''):
    res.append(bool(cond)); print(('  PASS ' if cond else '  FAIL ') + name + ('' if cond else '  -> ' + str(info)[:300]))
def sql(q):
    return subprocess.run(['su', 'postgres', '-c', 'psql -d %s -Atc "%s"' % (DB, q.replace('"', '\\"'))], capture_output=True, text=True).stdout.strip()
def obj(name): return sql("select count(*) from storage.objects where name='%s'" % name)
def msid(txt): return sql("select id from dco.masalah where masalah='%s' order by _seq desc limit 1" % txt)

API = """async ([a,p]) => JSON.parse(await window.__dcoApi(a, p, (window.S && S.me) ? S.me.token : ''))"""
MKIMG = """async (txt) => { const c=document.createElement('canvas'); c.width=320; c.height=240; const g=c.getContext('2d');
  g.fillStyle='#4f46e5'; g.fillRect(0,0,320,240); g.fillStyle='#fff'; g.font='bold 30px sans-serif'; g.fillText(txt,20,130); return c.toDataURL('image/jpeg',0.6); }"""


async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch(channel='chrome', args=['--no-sandbox'])
        errors = []
        async def page(user, vw=1366, vh=860):
            ctx = await b.new_context(viewport={'width': vw, 'height': vh}, accept_downloads=True)
            pg = await ctx.new_page(); pg.on('pageerror', lambda e: errors.append(str(e)))
            pg.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
            await pg.goto(BASE + '/'); await pg.evaluate("()=>{try{localStorage.clear()}catch(e){}}"); await pg.goto(BASE + '/')
            await pg.fill('#lUser', user); await pg.fill('#lPin', '1234'); await pg.click('#lgBtn')
            await pg.wait_for_function('() => window.S && S.me && S.meta', timeout=15000); await pg.wait_for_timeout(700)
            return pg
        async def api(pg, a, p=None): return await pg.evaluate(API, [a, p or {}])
        async def up(pg, txt): return (await api(pg, 'uploadFoto', {'dataUrl': await pg.evaluate(MKIMG, txt), 'nama': txt}))['data']['id']
        async def idle(pg):
            await pg.wait_for_function("() => !document.body.classList.contains('v10-busy')", timeout=30000); await pg.wait_for_timeout(300)
        async def gc_wait(pg, name, gone=True, ms=9000):
            for _ in range(ms // 500):
                if (obj(name) == '0') == gone: return True
                await pg.wait_for_timeout(500)
            return False

        # ---------------- A. Sidebar ----------------
        print('A. Sidebar')
        M = await page('master', 1366, 620)
        geo = await M.evaluate("""() => { const a=document.querySelector('aside'); const nv=document.getElementById('sideNav'); nv.scrollTop=nv.scrollHeight; const bs=[...a.querySelectorAll('button[data-t]')], last=bs[bs.length-1].getBoundingClientRect(), me=a.querySelector('.me').getBoundingClientRect();
          return {last:[last.top,last.bottom,last.height], me:[me.top,me.bottom,me.height], vh:innerHeight, scroll:nv.scrollHeight>nv.clientHeight, lbl:bs[bs.length-1].textContent.trim()}; }""")
        await M.screenshot(path=SHOTS + '/v102_sidebar_pendek.png')
        check('menu terakhir (' + geo['lbl'] + ') tidak tertutup kartu pengguna', geo['last'][1] <= geo['me'][0] + 0.5 and geo['last'][2] >= 28, geo)
        check('kartu pengguna utuh & terlihat (tinggi > 50px, di dalam layar)', geo['me'][2] > 50 and geo['me'][1] <= geo['vh'] + 0.5, geo)
        await M.close()

        # ---------------- B. Storage ----------------
        print('B. Hapus = file foto ikut terhapus')
        M = await page('master'); T = await page('mamu-gowa')
        td = await M.evaluate('() => S.meta.today')
        # 1. hapus masalah berfoto
        f1 = await up(T, 'MS1')
        r = await api(T, 'add', {'type': 'MASALAH', 'data': {'kategori': 'Operasional', 'masalah': 'Uji hapus foto', 'prioritas': 'Sedang', 'fotoId': f1}, 'tokoList': []})
        mid = msid('Uji hapus foto')
        check('foto tersimpan di storage', obj(f1) == '1', r)
        r = await api(M, 'bulk', {'type': 'MASALAH', 'ids': [mid], 'op': 'hapus'})
        check('hapus masalah -> file foto terhapus', r['ok'] and await gc_wait(M, f1), (r, obj(f1)))
        # 2. foto di-✕ dari masalah (update tanpa foto) -> file lama terhapus otomatis (trigger + GC)
        f2 = await up(T, 'MS2')
        r = await api(T, 'add', {'type': 'MASALAH', 'data': {'kategori': 'Operasional', 'masalah': 'Uji ganti foto', 'prioritas': 'Sedang', 'fotoId': f2}, 'tokoList': []})
        mid2 = msid('Uji ganti foto')
        f3 = await up(T, 'MS3')
        r = await api(T, 'update', {'type': 'MASALAH', 'id': mid2, 'data': {'fotoId': f3}})
        check('ganti foto -> foto lama terhapus, foto baru tetap', r['ok'] and await gc_wait(T, f2) and obj(f3) == '1', (r, obj(f2), obj(f3)))
        # 3. checklist foto dihapus
        ck = await api(T, 'ceklisHari', {'tanggal': td, 'toko': ''})
        rows = ck['data'] if isinstance(ck['data'], list) else ck['data'].get('rows', [])
        if rows:
            c0 = rows[0]; f4 = await up(T, 'CK')
            await api(T, 'ceklisSet', {'id': c0.get('id', ''), 'rutinId': c0.get('rutinId', ''), 'tanggal': td, 'fotoId': f4, 'catatan': 'x'})
            ck = await api(T, 'ceklisHari', {'tanggal': td, 'toko': ''}); rows = ck['data'] if isinstance(ck['data'], list) else ck['data'].get('rows', [])
            c1 = [x for x in rows if x.get('fotoId') == f4]
            r = await api(T, 'ceklisSet', {'id': c1[0]['id'], 'rutinId': c1[0].get('rutinId', ''), 'tanggal': td, 'fotoId': '', 'catatan': 'x'}) if c1 else {'ok': False}
            check('foto checklist di-✕ -> file terhapus', r['ok'] and await gc_wait(T, f4), (r, obj(f4)))
        # 4. upload batal (foto yatim) -> panel storage -> Bersihkan
        f5 = await up(T, 'YATIM')
        sql("update storage.objects set created_at = now() - interval '2 hour' where name='%s'" % f5)
        await M.evaluate("() => { go('set'); }"); await M.wait_for_timeout(500)
        await M.click('#setTabs button:has-text("Backup")'); await M.wait_for_selector('#v10StorBody table', timeout=10000)
        txt = await M.inner_text('#v10Stor')
        check('panel storage tampil (bar storage & database, foto yatim terhitung)', 'File storage' in txt and 'Database' in txt and 'Foto yatim' in txt, txt[:300])
        await M.screenshot(path=SHOTS + '/v102_storage_panel.png', full_page=False)
        await M.click('#v10StorBtn'); await M.wait_for_selector('.v10-mdl'); await M.click('.v10-mdl [data-x="1"]'); await idle(M)
        await M.wait_for_selector('.v10-mdl:has-text("Storage dibersihkan")', timeout=20000)
        body = await M.inner_text('.v10-mdl')
        check('Bersihkan storage menghapus foto yatim', obj(f5) == '0' and 'file foto dihapus' in body, (obj(f5), body))
        await M.click('.v10-mdl [data-x="1"]')
        # 5. arsip: foto disimpan untuk backup, lalu ikut terhapus saat file backup dihapus
        f6 = await up(T, 'ARSIP')
        r = await api(T, 'add', {'type': 'MASALAH', 'data': {'kategori': 'Operasional', 'masalah': 'Uji arsip foto', 'prioritas': 'Sedang', 'fotoId': f6, 'status': 'Selesai'}, 'tokoList': []})
        aid = msid('Uji arsip foto')
        sql("update dco.masalah set status='Selesai', tanggal='2026-01-05' where id='%s'" % aid)
        r = await api(M, 'backup', {'scope': 'MASALAH', 'from': '2026-01-05', 'to': '2026-01-05', 'hapus': True, 'skipOpen': True})
        await M.wait_for_timeout(4000)
        check('arsip (foto disimpan): baris hilang, foto tetap untuk file backup', r['ok'] and sql("select count(*) from dco.masalah where id='%s'" % aid) == '0' and obj(f6) == '1' and r['data'].get('fotoDisimpan') == 1, (r, obj(f6)))
        r2 = await api(M, 'backupDelete', {'id': r['data']['id']})
        check('hapus file backup -> foto arsipnya ikut terhapus', r2['ok'] and await gc_wait(M, f6), (r2, obj(f6)))
        # 6. arsip + centang "hapus juga foto"
        f7 = await up(T, 'ARSIP2')
        r = await api(T, 'add', {'type': 'MASALAH', 'data': {'kategori': 'Operasional', 'masalah': 'Uji arsip hapus foto', 'prioritas': 'Sedang', 'fotoId': f7}, 'tokoList': []})
        aid = msid('Uji arsip hapus foto')
        sql("update dco.masalah set status='Selesai', tanggal='2026-01-06' where id='%s'" % aid)
        r = await api(M, 'backup', {'scope': 'MASALAH', 'from': '2026-01-06', 'to': '2026-01-06', 'hapus': True, 'skipOpen': True, 'hapusFoto': True})
        check('arsip + hapus foto: file foto langsung terhapus', r['ok'] and obj(f7) == '0' and r['data'].get('fotoDihapus') == 1, (r, obj(f7)))
        # 7. hapus permanen (wipe) selalu menghapus foto; pilihan "Hapus foto" tidak ditampilkan
        f8 = await up(T, 'WIPE')
        r = await api(T, 'add', {'type': 'MASALAH', 'data': {'kategori': 'Operasional', 'masalah': 'Uji wipe foto', 'prioritas': 'Sedang', 'fotoId': f8}, 'tokoList': []})
        wid = msid('Uji wipe foto')
        sql("update dco.masalah set tanggal='2026-01-07' where id='%s'" % wid)
        vis = await M.evaluate("() => { const w=document.getElementById('wFoto'); return w ? getComputedStyle(w.parentNode).display : 'none'; }")
        await M.fill('#wFrom', '2026-01-07'); await M.fill('#wTo', '2026-01-07'); await M.select_option('#wScope', 'MASALAH'); await M.fill('#wConfirm', 'hapus permanen')
        await M.click('.card button.btn.r:has-text("Hapus")'); await M.wait_for_selector('.v10-mdl'); await M.check('.v10-mdl-ck input'); await M.click('.v10-mdl [data-x="1"]'); await idle(M)
        check('hapus permanen: data & foto terhapus, pilihan "Hapus foto" disembunyikan', vis == 'none' and obj(f8) == '0' and sql("select count(*) from dco.masalah where id='%s'" % wid) == '0', (vis, obj(f8)))
        # 8. bucket lama store-evidence
        sql("insert into storage.buckets(id,name,public) values ('store-evidence','store-evidence',false) on conflict do nothing")
        sql("insert into storage.objects(bucket_id,name,metadata) values ('store-evidence','toko/a.jpg',jsonb_build_object('size',2048)),('store-evidence','toko/b.jpg',jsonb_build_object('size',4096)) on conflict do nothing")
        await M.click('button:has-text("Hitung ulang")'); await M.wait_for_selector('button:has-text("Kosongkan")', timeout=10000)
        await M.click('button:has-text("Kosongkan")'); await M.wait_for_selector('.v10-mdl')
        locked = await M.is_disabled('.v10-mdl [data-x="1"]')
        await M.fill('.v10-mdl-in', 'hapus bucket lama'); await M.click('.v10-mdl [data-x="1"]'); await idle(M); await M.wait_for_timeout(800)
        check('kosongkan bucket lama (butuh ketik HAPUS BUCKET LAMA)', locked and sql("select count(*) from storage.objects where bucket_id='store-evidence'") == '0')
        # 9. hapus DSO berfoto
        f9 = await up(T, 'DSO')
        fds = sql("select string_agg(id, ',') from dco.form_def where form='LAMPU' and aktif='Y'").split(',')
        r = await api(T, 'dsoSubmit', {'form': 'LAMPU', 'tanggal': td, 'jawaban': {x: f9 for x in fds}})
        if r['ok']:
            r2 = await api(T, 'dsoHapus', {'id': r['data']['id']})
            check('hapus laporan DSO -> file foto terhapus', r2['ok'] and await gc_wait(T, f9), (r2, obj(f9)))
        else:
            check('kirim DSO untuk uji hapus', False, r)

        # ---------------- C. Week ----------------
        print('C. Filter Week')
        def iso(d): y, w, _ = d.isocalendar(); return '%d-W%02d' % (y, w)
        tdd = datetime.date.fromisoformat(td); mon = tdd - datetime.timedelta(days=tdd.weekday())
        last = mon - datetime.timedelta(days=7)
        await M.evaluate("() => go('MASALAH')"); await M.wait_for_timeout(800)
        opts = await M.evaluate("() => [...document.querySelectorAll('#fWeek option')].slice(1,3).map(o=>[o.value,o.textContent])")
        check('filter utama punya pilihan Week (W-nomor + tanggal)', opts and opts[0][0] == iso(tdd) and opts[0][1].startswith('W%d · ' % tdd.isocalendar()[1]), opts)
        await M.select_option('#fWeek', iso(last)); await idle(M); await M.wait_for_timeout(500)
        st = await M.evaluate("() => [$('fFrom').value,$('fTo').value,$('fPeriode').value, S.rows.map(r=>r.tanggal)]")
        check('pilih week lalu: Dari/Sampai = Senin–Minggu, periode "Minggu lalu"', st[0] == last.isoformat() and st[1] == (last + datetime.timedelta(days=6)).isoformat() and st[2] == 'w1', st[:3])
        check('daftar Rekap Masalah hanya minggu itu', all(st[0] <= t <= st[1] for t in st[3]), st[3][:5])
        await M.select_option('#fPeriode', 'w0'); await M.evaluate("() => { setPeriode('w0'); refresh(); }"); await idle(M)
        st = await M.evaluate("() => [$('fFrom').value,$('fTo').value,$('fWeek').value]")
        check('periode "Minggu ini" = week berjalan', st == [mon.isoformat(), (mon + datetime.timedelta(days=6)).isoformat(), iso(tdd)], st)
        # Dashboard scorecard ikut week
        await M.evaluate("() => go('dash')"); await idle(M); await M.wait_for_timeout(800)
        await M.select_option('#fWeek', iso(last)); await idle(M); await M.wait_for_timeout(800)
        wl = 'W%d' % last.isocalendar()[1]
        trk = await M.evaluate("() => [S.lastTrk&&S.lastTrk.from, S.lastTrk&&S.lastTrk.to]")
        check('dashboard: data tracking/scorecard diambil untuk week terpilih', trk == [last.isoformat(), (last + datetime.timedelta(days=6)).isoformat()], trk)
        found = []
        for tab in ['kepatuhan', 'score']:
            await M.evaluate("(t) => switchDashTab(t)", tab); await M.wait_for_timeout(500)
            d = await M.evaluate("() => ({txt:document.getElementById('pDash').textContent, sel:(document.querySelector('#pDash .v10-wksel')||{}).value||null})")
            if d['sel'] is not None: found.append((tab, d['sel'] == iso(last) and wl in d['txt']))
        check('dashboard tab Kepatuhan/Scorecard: pilihan Week di samping 7/14/30 hr + label W', found and all(x[1] for x in found), found)
        await M.evaluate("() => switchDashTab('ringkasan')")
        await M.screenshot(path=SHOTS + '/v102_dash_week.png')
        await M.evaluate("() => { setPeriode('bulan'); refresh(); }"); await idle(M)
        # Analitik
        await M.evaluate("() => go('analitik')"); await idle(M); await M.wait_for_timeout(600)
        await M.select_option('#pAnalitik .v10-wksel', iso(last)); await idle(M); await M.wait_for_timeout(800)
        an = await M.evaluate("() => ({rg:[S.anData.from,S.anData.to], t:document.getElementById('pAnalitik').textContent})")
        check('Analitik per week', an['rg'] == [last.isoformat(), (last + datetime.timedelta(days=6)).isoformat()] and ('Periode ' + wl) in an['t'], an['rg'])
        await M.screenshot(path=SHOTS + '/v102_analitik_week.png')
        # Galeri
        await M.evaluate("() => go('galeri')"); await idle(M); await M.wait_for_timeout(600)
        await M.select_option('#pGaleri .v10-wksel', iso(tdd)); await idle(M); await M.wait_for_timeout(600)
        g = await M.evaluate("() => S.galRange")
        check('Galeri per week', g == [mon.isoformat(), td], g)
        # Checklist riwayat per week
        await M.evaluate("() => go('ceklis')"); await idle(M); await M.wait_for_timeout(600)
        chip = await M.evaluate("() => { const c=document.querySelector('#ckTgl + .v10-wkchip'); return c ? c.textContent : ''; }")
        check('chip W di samping tanggal Checklist', chip == 'W%d' % tdd.isocalendar()[1], chip)
        await M.select_option('#ckWeekSel', iso(tdd)); await idle(M); await M.wait_for_timeout(600)
        ck = await M.evaluate("() => [S.ckMode, (S.rows||[]).map(r=>r.tanggal)]")
        check('Checklist riwayat per week', ck[0] == 'riwayat' and all(mon.isoformat() <= t <= td for t in ck[1]), ck)
        # DSO riwayat per week
        await M.evaluate("() => go('dso')"); await idle(M); await M.wait_for_timeout(600)
        await M.select_option('#dsWeekSel', iso(tdd)); await idle(M); await M.wait_for_timeout(600)
        ds = await M.evaluate("() => [S.dsMode, (S.rows||[]).map(r=>r.tanggal)]")
        check('DSO riwayat per week', ds[0] == 'riwayat' and all(mon.isoformat() <= t <= (mon + datetime.timedelta(days=6)).isoformat() for t in ds[1]), ds)
        # Jadwal
        await M.evaluate("() => go('jadwal')"); await idle(M); await M.wait_for_timeout(600)
        jr = await M.inner_text('#jdRange')
        check('Jadwal menampilkan nomor week', jr.startswith('W%d · ' % tdd.isocalendar()[1]), jr)
        await M.select_option('#jdWeekSel', iso(last)); await idle(M); await M.wait_for_timeout(400)
        check('Jadwal lompat ke week', await M.evaluate("() => S.jdStart") == last.isoformat())
        # Pending Matter
        await M.evaluate("() => go('issues')"); await idle(M); await M.wait_for_timeout(600)
        check('Pending Matter punya filter Week', await M.query_selector('#isWeekSel') is not None)
        await M.select_option('#isWeekSel', iso(tdd)); await idle(M); await M.wait_for_timeout(600)
        iss = await M.evaluate("() => (S.issues||[]).map(x=>String(x.tanggal).slice(0,10))")
        check('Pending Matter tersaring per week', all(mon.isoformat() <= t <= (mon + datetime.timedelta(days=6)).isoformat() for t in iss), iss[:5])
        # Backup & Hapus
        await M.evaluate("() => { go('set'); S.setTab='backup'; renderSet(); }"); await M.wait_for_timeout(800)
        await M.select_option('#bkWeekSel', iso(last))
        bk = await M.evaluate("() => [$('bkFrom').value,$('bkTo').value]")
        check('Backup: pilih week mengisi Dari/Sampai', bk == [last.isoformat(), (last + datetime.timedelta(days=6)).isoformat()], bk)
        check('Hapus: ada pilihan week', await M.query_selector('#wWeekSel') is not None)
        await M.screenshot(path=SHOTS + '/v102_backup_week.png', full_page=True)
        # Mobile filter
        Mm = await page('master', 390, 844)
        await Mm.evaluate("() => go('MASALAH')"); await Mm.wait_for_timeout(800)
        ov = await Mm.evaluate("() => document.documentElement.scrollWidth <= innerWidth + 1")
        await Mm.screenshot(path=SHOTS + '/v102_mobile_filter.png')
        check('HP: filter week tidak membuat halaman melebar', ov)

        check('tanpa error JavaScript', not errors, errors[:5])
        await b.close()
    print('\n%d/%d lulus' % (sum(res), len(res)))
    raise SystemExit(0 if all(res) else 1)

asyncio.run(main())
