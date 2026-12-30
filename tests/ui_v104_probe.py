#!/usr/bin/env python3
"""Uji v10.4: menu Issue SPV, lampiran PDF/Excel/Word/CSV (dikompres), Export/Salin di semua menu, kompres ulang foto lama.
Butuh server mock + database baru (lihat tests/run_e2e.sh) dan tests/fixtures (python3 tests/make_fixtures.py)."""
import asyncio, os, subprocess, zipfile, io, json
from playwright.async_api import async_playwright
from foto_uji import berkas
BASE = os.environ.get('E2E_URL', 'http://localhost:54321')
DB = os.environ.get('DB', 'dcotest')
SHOTS = os.environ.get('E2E_SHOTS', 'tests/screenshots'); os.makedirs(SHOTS, exist_ok=True)
FX = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fixtures')
STORE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '.storage', 'dco-foto')
res = []
def check(name, cond, info=''):
    res.append(bool(cond)); print(('  PASS ' if cond else '  FAIL ') + name + ('' if cond else '  -> ' + str(info)[:400]))
def sql(q):
    return subprocess.run(['su', 'postgres', '-c', 'psql -d %s -Atc "%s"' % (DB, q.replace('"', '\\"'))], capture_output=True, text=True).stdout.strip()
def osize(name): v = sql("select coalesce((metadata->>'size')::int,0) from storage.objects where name='%s'" % name); return int(v or 0)
def fx(n): return os.path.join(FX, n)
API = """async ([a,p]) => JSON.parse(await window.__dcoApi(a, p, (window.S && S.me) ? S.me.token : ''))"""


async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch(channel='chrome', args=['--no-sandbox'])
        errors = []
        async def page(user, vw=1366, vh=900):
            ctx = await b.new_context(viewport={'width': vw, 'height': vh}, accept_downloads=True, permissions=['clipboard-read', 'clipboard-write'])
            pg = await ctx.new_page(); pg.on('pageerror', lambda e: errors.append(str(e)))
            pg.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
            await pg.goto(BASE + '/'); await pg.fill('#lUser', user); await pg.fill('#lPin', '1234'); await pg.click('#lgBtn')
            await pg.wait_for_function('() => window.S && S.me && S.meta', timeout=15000); await pg.wait_for_timeout(800)
            return pg
        async def api(pg, a, p=None): return await pg.evaluate(API, [a, p or {}])
        async def idle(pg, ms=30000):
            await pg.wait_for_function("() => !document.body.classList.contains('v10-busy')", timeout=ms); await pg.wait_for_timeout(300)
        async def toast(pg): return await pg.evaluate("() => (document.getElementById('toast')||{}).textContent || ''")
        async def wait_ids(pg, sel, n, ms=60000):
            await pg.wait_for_function("([s,n]) => document.querySelectorAll(s).length >= n", arg=[sel, n], timeout=ms)

        # ---------------- A. Akses menu ----------------
        print('A. Menu Issue SPV')
        T = await page('mamu-gowa')
        check('toko tidak melihat menu Issue SPV', not await T.query_selector('[data-t="isu"]'))
        r = await api(T, 'isuList', {})
        check('toko ditolak server (isuList)', not r['ok'], r)
        S = await page('spv')
        check('SPV melihat menu Issue SPV', await S.query_selector('[data-t="isu"]') is not None)
        await S.click('[data-t="isu"]'); await idle(S)
        check('halaman Issue SPV terbuka', await S.is_visible('#pIsu') and 'Tambah Issue' in await S.inner_text('#pIsu'))

        # ---------------- B. Tambah issue + lampiran ----------------
        print('B. Tambah issue dengan foto + PDF (dikompres)')
        await S.click('#v10IsuAdd'); await S.wait_for_selector('#v10IsuMdl')
        await S.select_option('#iToko', 'MAMU GOWA'); await S.fill('#iIssue', 'AC area kasir mati'); await S.fill('#iDetail', 'Sejak pagi, pelanggan mengeluh panas')
        await S.select_option('#iPrio', 'Tinggi'); await S.fill('#iPic', 'GA'); await S.fill('#iDue', await S.evaluate('() => S.meta.today'))
        att = S.locator('#v10IsuMdl .v10-isu-grid .full').nth(3)
        await att.locator('label.gal input').set_input_files(berkas(fx('foto_besar.jpg')))
        await wait_ids(S, '#iFoto .v10-th', 1)
        await att.locator('label.file input').set_input_files(fx('scan_besar.pdf'))
        await wait_ids(S, '#iFoto .v10-th', 2, 90000)
        chips = await S.inner_text('#iFoto')
        check('form: foto tampil sebagai gambar, PDF sebagai tombol 📕 PDF', 'PDF' in chips and await S.query_selector('#iFoto img.thumb') is not None, chips)
        await S.screenshot(path=SHOTS + '/v104_issue_form.png')
        await S.click('#iSave'); await S.wait_for_selector('#v10IsuMdl', state='detached', timeout=15000); await idle(S)
        row = json.loads(sql("select row_to_json(i) from dco.issue i order by _seq desc limit 1") or '{}')
        fids = row.get('foto_id', '').split(',')
        pdf = [x for x in fids if x.endswith('.pdf')]; img = [x for x in fids if x.endswith(('.webp', '.jpg'))]
        check('issue tersimpan (IS-xxxxx, dibuat oleh SPV)', row.get('id', '').startswith('IS-') and row.get('dibuat_oleh') and row.get('status') == 'Open', row)
        check('foto dikompres ≤ 220 KB (asli 2,1 MB)', img and 0 < osize(img[0]) <= 220 * 1024, (img, img and osize(img[0])))
        psz = osize(pdf[0]) if pdf else 0
        check('PDF dikompres jadi lebih kecil (asli %d KB → %d KB)' % (os.path.getsize(fx('scan_besar.pdf')) // 1024, psz // 1024), pdf and 0 < psz < os.path.getsize(fx('scan_besar.pdf')) * 0.8, (pdf, psz))
        if pdf:
            data = open(os.path.join(STORE, pdf[0]), 'rb').read()
            check('PDF hasil kompres valid & jumlah halaman tetap 4', data.startswith(b'%PDF') and data.count(b'/Type /Page ') == 4 and data.rstrip().endswith(b'%%EOF'), data[:20])
        await S.screenshot(path=SHOTS + '/v104_issue_list.png')
        lst = await S.inner_text('#pIsu')
        check('daftar menampilkan issue + tombol PDF', 'AC area kasir mati' in lst and 'PDF' in lst, lst[:300])

        # ---------------- C. Ubah: selesai + bukti CSV -> Excel ----------------
        print('C. Ubah issue: Selesai + bukti CSV (jadi Excel)')
        await S.click('#pIsu button:has-text("Edit")'); await S.wait_for_selector('#v10IsuMdl')
        await S.select_option('#iStatus', 'Selesai'); await S.fill('#iTl', 'Teknisi AC sudah datang, freon diisi ulang')
        att2 = S.locator('#v10IsuMdl .v10-isu-grid .full').nth(4)
        await att2.locator('label.file input').set_input_files(fx('data_stok.csv'))
        await wait_ids(S, '#iBukti .v10-th', 1, 60000)
        await S.click('#iSave'); await S.wait_for_selector('#v10IsuMdl', state='detached', timeout=15000); await idle(S)
        row = json.loads(sql("select row_to_json(i) from dco.issue i where id='%s'" % row['id']) or '{}')
        bk = row.get('bukti_selesai', '')
        check('status Selesai + tanggal selesai otomatis', row.get('status') == 'Selesai' and row.get('tgl_selesai'), row)
        check('CSV disimpan sebagai Excel .xlsx yang valid', bk.endswith('.xlsx') and zipfile.is_zipfile(os.path.join(STORE, bk)), bk)
        if bk.endswith('.xlsx'):
            import openpyxl
            wb = openpyxl.load_workbook(os.path.join(STORE, bk)); ws = wb.active
            check('isi Excel = isi CSV (3001 baris, tanda kutip benar)', ws.max_row == 3001 and ws.cell(1, 2).value == 'Nama' and ws.cell(2, 2).value == 'Kaos "Polos" 1', (ws.max_row, ws.cell(2, 2).value))

        # ---------------- D. Export / Salin ----------------
        print('D. Export Excel / CSV / Salin')
        await S.evaluate("() => { S.isu.f.status='SEMUA'; v10IsuLoad(); }"); await idle(S); await S.wait_for_timeout(400)
        await S.click('#pIsu button:has-text("Export")'); await S.wait_for_selector('.v10-mdl:has-text("Export / Salin")')
        await S.screenshot(path=SHOTS + '/v104_export_modal.png')
        async with S.expect_download() as dl:
            await S.click('.v10-mdl [data-k="xlsx"]')
        d = await dl.value; p = '/tmp/v104_export.xlsx'; await d.save_as(p)
        import openpyxl
        ws = openpyxl.load_workbook(p).active
        hdr = [c.value for c in ws[1]]
        check('Excel ter-unduh dengan kolom berlabel', d.suggested_filename.endswith('.xlsx') and 'ID' in hdr and 'Issue' in hdr and 'Lampiran' in hdr, (d.suggested_filename, hdr))
        lamp = ws.cell(2, hdr.index('Lampiran') + 1).value or ''
        check('kolom lampiran berisi link yang bisa dibuka', '/storage/v1/object/public/dco-foto/' in lamp, lamp)
        await S.click('#pIsu button:has-text("Export")'); await S.wait_for_selector('.v10-mdl [data-k="copy"]'); await S.click('.v10-mdl [data-k="copy"]'); await S.wait_for_timeout(500)
        clip = await S.evaluate("() => navigator.clipboard.readText()")
        check('Salin tabel: tab-separated dengan header', clip.split('\n')[0].startswith('ID\tTanggal') and len(clip.split('\n')) >= 2, clip[:120])
        # semua menu
        M = await page('master')
        tabs = ['dash', 'analitik', 'ceklis', 'dso', 'MASALAH', 'issues', 'isu', 'galeri', 'visit', 'jadwal', 'rutin', 'set']
        ok = []
        for t in tabs:
            await M.evaluate("(t) => go(t)", t); await idle(M); await M.wait_for_timeout(700)
            await M.click('#topExport'); await M.wait_for_timeout(900); await idle(M)
            has = await M.query_selector('.v10-mdl [data-k="xlsx"]') is not None
            tt = await toast(M)
            ok.append((t, has or 'Tidak ada' in tt))
            if has: await M.click('.v10-mdl [data-k="x"]')
        check('tombol ⬇ Export berfungsi di semua menu (%d menu)' % len(tabs), all(x[1] for x in ok), ok)
        check('label tombol atas "⬇ Export"', (await M.inner_text('#topExport')).strip() == '⬇ Export')

        # ---------------- E. Lampiran di menu lain ----------------
        print('E. Lampiran di Rekap Masalah & Checklist')
        await T.evaluate("() => go('MASALAH')"); await idle(T); await T.evaluate("() => openForm()"); await T.wait_for_timeout(500)
        fin = T.locator('#fotoPrev').locator('xpath=..').locator('label.v10-pbtn.file input').first
        check('form Rekap Masalah punya tombol 📎 File', await fin.count() > 0)
        await fin.set_input_files(fx('berita_acara.docx'))
        await wait_ids(T, '#fotoPrev .v10-th', 1, 60000)
        await T.fill('#f_masalah', 'Uji lampiran Word'); await T.evaluate("() => { const k=$('f_kategori'); if(k) k.selectedIndex=1; const p=$('f_prioritas'); if(p) p.selectedIndex=1; }")
        await T.evaluate("() => saveForm()"); await idle(T); await T.wait_for_timeout(800)
        mf = sql("select foto_id from dco.masalah where masalah='Uji lampiran Word' order by _seq desc limit 1")
        check('Word (.docx) tersimpan & dikompres (asli %d KB → %d KB)' % (os.path.getsize(fx('berita_acara.docx')) // 1024, osize(mf) // 1024 if mf else 0),
              mf.endswith('.docx') and 0 < osize(mf) < os.path.getsize(fx('berita_acara.docx')) * 0.9 and zipfile.is_zipfile(os.path.join(STORE, mf)), mf)
        if mf.endswith('.docx'):
            from docx import Document
            dd = Document(os.path.join(STORE, mf))
            check('Word hasil kompres tetap bisa dibuka (teks & gambar ada)', 'Berita Acara' in dd.paragraphs[0].text and len(dd.inline_shapes) == 1)
        await T.evaluate("() => go('ceklis')"); await idle(T); await T.wait_for_timeout(800)
        cki = T.locator('#pCeklis label.v10-pbtn.file input').first
        if await cki.count():
            await cki.set_input_files(fx('surat_kecil.pdf')); await T.wait_for_timeout(3500); await idle(T)
            check('Checklist: bukti PDF tampil sebagai tombol 📕 PDF', await T.query_selector('#pCeklis .v10-proof a.v10-file') is not None)
        else:
            check('Checklist punya tombol 📎 File', False)
        await T.evaluate("() => go('ceklis')")
        bad = T.locator('#pCeklis label.v10-pbtn.file input').first
        await bad.set_input_files(fx('virus.exe')); await T.wait_for_timeout(1500)
        check('file tidak didukung (.exe) ditolak dengan pesan', 'tidak didukung' in await toast(T), await toast(T))

        # ---------------- F. Galeri ----------------
        await M.evaluate("() => go('galeri')"); await idle(M); await M.wait_for_timeout(800)
        await M.evaluate("() => v10GalSet('days', 30)"); await idle(M); await M.wait_for_timeout(800)
        check('Galeri: lampiran PDF tampil sebagai kartu file', await M.query_selector('#pGaleri .v10-galfile') is not None)
        await M.screenshot(path=SHOTS + '/v104_galeri.png')

        # ---------------- G. Kompres ulang foto lama ----------------
        print('G. Kompres ulang foto lama')
        big = await M.evaluate("""async () => { const r = await fetch('/'); return null; }""")
        raw = await M.evaluate("""async () => { const c=document.createElement('canvas'); c.width=1280; c.height=960; const g=c.getContext('2d');
            const d=g.createImageData(1280,960); for(let i=0;i<d.data.length;i+=4){const v=(i/4)%1280; d.data[i]=v%255; d.data[i+1]=(Math.random()*255)|0; d.data[i+2]=(i/5120)%255; d.data[i+3]=255;}
            g.putImageData(d,0,0); return c.toDataURL('image/jpeg',0.97); }""")
        up = await api(T, 'uploadFoto', {'dataUrl': raw})
        old = up['data']['id']; before = osize(old)
        mid = sql("select id from dco.masalah where masalah='Uji lampiran Word' order by _seq desc limit 1")
        sql("update dco.masalah set foto_id = foto_id || ',' || '%s' where id='%s'" % (old, mid))
        await M.evaluate("() => { go('set'); S.setTab='backup'; renderSet(); }"); await M.wait_for_selector('#v10RcBox button', timeout=15000)
        await M.click('#v10RcBox button:has-text("Mulai kompres")')
        await M.wait_for_function("() => S.v10Rc && !S.v10Rc.run", timeout=90000)
        nf = sql("select foto_id from dco.masalah where id='%s'" % mid)
        newp = [x for x in nf.split(',') if x.endswith(('.webp', '.jpg')) and x != old]
        check('foto lama besar (%d KB) diganti versi kecil (%d KB) di data' % (before // 1024, osize(newp[0]) // 1024 if newp else 0),
              old not in nf and newp and 0 < osize(newp[0]) < before * 0.6, (nf, before))
        await M.wait_for_timeout(500)
        check('file foto lama dihapus dari storage', osize(old) == 0 and not os.path.exists(os.path.join(STORE, old)))
        check('lampiran Word ikut tetap utuh setelah kompres ulang', mf in nf, nf)
        await M.screenshot(path=SHOTS + '/v104_kompres_ulang.png')

        # ---------------- H. Hapus issue -> lampiran ikut terhapus ----------------
        print('H. Hapus issue')
        files = [x for x in (row.get('foto_id', '') + ',' + row.get('bukti_selesai', '')).split(',') if x]
        await S.evaluate("() => go('isu')"); await idle(S); await S.wait_for_timeout(500)
        await S.click('#pIsu button[title="Hapus"]'); await S.wait_for_selector('.v10-mdl'); await S.click('.v10-mdl [data-x="1"]'); await idle(S)
        for _ in range(16):
            if all(osize(f) == 0 for f in files): break
            await S.wait_for_timeout(500)
        check('hapus issue: data & %d lampiran terhapus dari storage' % len(files), sql("select count(*) from dco.issue where id='%s'" % row['id']) == '0' and all(osize(f) == 0 for f in files), [(f, osize(f)) for f in files])
        # Backup scope
        await M.evaluate("() => { go('set'); S.setTab='backup'; renderSet(); }"); await M.wait_for_timeout(800)
        check('Backup & Hapus punya pilihan "Issue SPV"', await M.evaluate("() => [...$('bkScope').options].some(o=>o.value==='ISSUE') && [...$('wScope').options].some(o=>o.value==='ISSUE')"))
        rb = await api(M, 'backup', {'scope': 'SEMUA', 'hapus': False})
        check('Backup "Semuanya" ikut menyertakan Issue SPV', rb['ok'] and 'ISSUE' in rb['data']['counts'], rb)
        # HP
        H = await page('spv', 390, 844)
        await H.click('[data-t="isu"]') if await H.is_visible('[data-t="isu"]') else await H.evaluate("() => go('isu')")
        await idle(H); await H.click('#v10IsuAdd'); await H.wait_for_selector('#v10IsuMdl'); await H.wait_for_timeout(300)
        wide = await H.evaluate("() => { const b=document.querySelector('#v10IsuMdl .v10-mdl-box').getBoundingClientRect(); return b.right <= innerWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1; }")
        await H.screenshot(path=SHOTS + '/v104_issue_form_hp.png')
        check('HP: form Issue pas di layar', wide)

        check('tanpa error JavaScript', not errors, errors[:5])
        await b.close()
    print('\n%d/%d lulus' % (sum(res), len(res)))
    raise SystemExit(0 if all(res) else 1)

asyncio.run(main())
