#!/usr/bin/env python3
"""Uji UI Pengaturan > Backup & Hapus lewat klik nyata (modal v10.1, unduhan, daftar backup).
Butuh server mock berjalan (lihat tests/run_e2e.sh). Keluar dengan kode 1 bila ada yang gagal."""
import asyncio, os, subprocess
from playwright.async_api import async_playwright
BASE = os.environ.get('E2E_URL', 'http://localhost:54321')
DB = os.environ.get('DB', 'dcotest')
SHOTS = os.environ.get('E2E_SHOTS', 'tests/screenshots')
os.makedirs(SHOTS, exist_ok=True)
res = []
def check(name, cond, info=''):
    res.append(bool(cond)); print(('  PASS ' if cond else '  FAIL ') + name + ('' if cond else '  -> ' + str(info)[:300]))
def sql(q):
    return subprocess.run(['su', 'postgres', '-c', 'psql -d %s -Atc "%s"' % (DB, q)], capture_output=True, text=True).stdout.strip()


async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch(channel='chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 1366, 'height': 860}, accept_downloads=True)
        pg = await ctx.new_page()
        errors, dialogs, downloads = [], [], []
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.on('dialog', lambda d: (dialogs.append(d.type + ': ' + d.message), asyncio.ensure_future(d.dismiss())))
        pg.on('download', lambda d: downloads.append(d.suggested_filename))

        await pg.goto(BASE + '/')
        await pg.fill('#lUser', 'master'); await pg.fill('#lPin', '1234'); await pg.click('#lgBtn')
        await pg.wait_for_function('() => window.S && S.me && S.meta', timeout=15000)
        await pg.evaluate("() => go('set')"); await pg.wait_for_timeout(600)
        await pg.click('#setTabs button:has-text("Backup")'); await pg.wait_for_timeout(1200)

        async def idle():
            await pg.wait_for_function("() => !document.body.classList.contains('v10-busy')", timeout=20000)
            await pg.wait_for_timeout(300)
        async def toast():
            return await pg.evaluate("() => { var t=document.getElementById('toast'); return t ? t.textContent : ''; }")
        modal = '.v10-mdl'
        ok_btn = '.v10-mdl [data-x="1"]'

        lbl = await pg.evaluate("() => $('wConfirm').parentNode.querySelector('label').textContent")
        check('label konfirmasi hapus = "Ketik HAPUS PERMANEN"', lbl == 'Ketik HAPUS PERMANEN', lbl)
        await pg.wait_for_selector('#v10BkList', timeout=5000)

        # 1. Backup salin SEMUA
        await pg.select_option('#bkScope', 'SEMUA'); await pg.fill('#bkFrom', ''); await pg.fill('#bkTo', ''); await pg.select_option('#bkHapus', '')
        await pg.click('button:has-text("Backup sekarang")')
        await pg.wait_for_selector(modal, timeout=8000)
        body = await pg.inner_text(modal)
        check('modal backup salin tampil (total 34 baris)', 'Total: 34 baris' in body and 'tidak berubah' in body, body)
        await pg.click(ok_btn); await idle()
        await pg.wait_for_selector(modal + ':has-text("Backup berhasil")', timeout=15000)
        await pg.wait_for_timeout(500)
        check('backup salin: file .xlsx otomatis terunduh', any(d.startswith('BACKUP_SEMUA_AWAL_sd_AKHIR_') and d.endswith('.xlsx') for d in downloads), downloads)
        await pg.screenshot(path=SHOTS + '/v101_backup_hasil.png')
        await pg.click('.v10-mdl [data-x="0"]')
        check('data aktif tidak berubah setelah salin', sql('select count(*) from dco.masalah') == '33')

        # 2. Arsip SEMUA semua waktu: yang open tetap aktif, butuh ketik ARSIP (huruf kecil pun boleh)
        await pg.select_option('#bkHapus', '1')
        await pg.click('button:has-text("Backup sekarang")')
        await pg.wait_for_selector(modal, timeout=8000)
        body = await pg.inner_text(modal)
        check('modal arsip menyebut data open tetap aktif', '21 masalah/issue masih open' in body, body)
        check('tombol arsip terkunci sebelum ketik ARSIP', await pg.is_disabled(ok_btn))
        await pg.wait_for_timeout(350); await pg.screenshot(path=SHOTS + '/v101_arsip_konfirmasi.png')
        await pg.fill('.v10-mdl-in', 'arsip')
        check('ketik "arsip" (huruf kecil) membuka tombol', not await pg.is_disabled(ok_btn))
        await pg.click(ok_btn); await idle()
        await pg.wait_for_selector(modal + ':has-text("Backup berhasil")', timeout=15000)
        body = await pg.inner_text(modal)
        check('hasil arsip: 13 baris diarsipkan, 21 open tetap aktif', '13 baris diarsipkan' in body and '21 data masih open tetap aktif' in body, body)
        await pg.click('.v10-mdl [data-x="0"]')
        st = sql("select string_agg(status||'='||n, ',' order by status) from (select status, count(*) n from dco.masalah group by 1) x")
        check('DB: hanya masalah selesai yang terarsip', st == 'On Progress=14,Open=5,Pending=2', st)
        check('DB: checklist terarsip', sql('select count(*) from dco.ceklis') == '0')

        # 3. Hapus permanen: kata konfirmasi huruf kecil diterima, centang wajib
        await pg.select_option('#wScope', 'MASALAH'); await pg.fill('#wFrom', '2026-11-10'); await pg.fill('#wTo', '2026-11-10')
        await pg.fill('#wConfirm', 'hapus')
        await pg.click('.card button.btn.r:has-text("Hapus")')
        await pg.wait_for_timeout(600)
        check('ketik "hapus" saja ditolak dengan pesan jelas', 'HAPUS PERMANEN' in await toast() and not await pg.query_selector(modal), await toast())
        await pg.fill('#wConfirm', '  hapus   permanen ')
        await pg.click('.card button.btn.r:has-text("Hapus")')
        await pg.wait_for_selector(modal, timeout=8000)
        n_before = int(sql("select count(*) from dco.masalah where tanggal='2026-11-10'"))
        body = await pg.inner_text(modal)
        check('modal hapus menampilkan jumlah baris', ('Total: %d baris' % n_before) in body, body)
        check('tombol hapus terkunci sebelum dicentang', await pg.is_disabled(ok_btn))
        await pg.wait_for_timeout(350); await pg.screenshot(path=SHOTS + '/v101_hapus_konfirmasi.png')
        await pg.check('.v10-mdl-ck input'); await pg.click(ok_btn); await idle()
        await pg.wait_for_timeout(400)
        t = await toast()
        check('hapus permanen berhasil (toast jumlah baris)', ('%d baris dihapus' % n_before) in t, t)
        check('DB: data rentang itu terhapus', sql("select count(*) from dco.masalah where tanggal='2026-11-10'") == '0')

        # 4. Daftar backup: unduh & hapus file
        await pg.wait_for_function("() => document.querySelectorAll('#v10BkList tr').length >= 3", timeout=8000)
        rows = await pg.evaluate("() => document.querySelectorAll('#v10BkList tr').length - 1")
        check('daftar backup berisi 2 file', rows == 2, rows)
        n_dl = len(downloads)
        await pg.click('#v10BkList button:has-text("Unduh")'); await pg.wait_for_timeout(1500)
        check('unduh dari daftar backup', len(downloads) == n_dl + 1, downloads)
        await pg.click('#v10BkList button.r'); await pg.wait_for_selector(modal)
        await pg.click(ok_btn); await idle()
        await pg.wait_for_function("() => document.querySelectorAll('#v10BkList tr').length === 2", timeout=8000)
        check('hapus file backup dari daftar', sql('select count(*) from dco.backups') == '1')

        # 5. Tampilan HP
        m = await b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
        mp = await m.new_page(); mp.on('pageerror', lambda e: errors.append(str(e)))
        await mp.goto(BASE + '/'); await mp.fill('#lUser', 'master'); await mp.fill('#lPin', '1234'); await mp.click('#lgBtn')
        await mp.wait_for_function('() => window.S && S.me && S.meta', timeout=15000)
        await mp.evaluate("() => { go('set'); S.setTab='backup'; renderSet(); }"); await mp.wait_for_timeout(1000)
        await mp.fill('#wConfirm', 'HAPUS PERMANEN'); await mp.evaluate("() => wipe()")
        await mp.wait_for_selector(modal, timeout=8000); await mp.wait_for_timeout(300)
        await mp.screenshot(path=SHOTS + '/v101_hapus_hp.png')
        box = await mp.evaluate("() => { var r=document.querySelector('.v10-mdl-box').getBoundingClientRect(); return [r.left, r.right, r.bottom, innerWidth, innerHeight]; }")
        check('modal HP pas di layar (bottom sheet)', box[0] >= 0 and box[1] <= box[3] + 0.5 and box[2] <= box[4] + 0.5, box)

        check('tanpa dialog bawaan browser (confirm/prompt/alert)', not dialogs, dialogs)
        check('tanpa error JavaScript', not errors, errors)
        await b.close()
    print('\n%d/%d lulus' % (sum(res), len(res)))
    raise SystemExit(0 if all(res) else 1)

asyncio.run(main())
