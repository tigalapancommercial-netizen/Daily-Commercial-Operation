#!/usr/bin/env python3
"""E2E v10.5 Laporan Periodik: build asli + PostgreSQL lokal (tests/mock_supabase.mjs). Tanpa data produksi.
Pakai: E2E_URL=http://localhost:54321 python3 tests/e2e_periodik.py"""
import asyncio, io, json, os
from foto_uji import foto
from playwright.async_api import async_playwright
from PIL import Image
URL = os.environ.get('E2E_URL', 'http://localhost:54321')
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
b = io.BytesIO(); Image.new('RGB', (900, 600), (30, 120, 200)).save(b, 'JPEG'); JPG = b.getvalue()
async def login(p, u):
    await p.goto(URL); await p.evaluate('()=>{try{localStorage.clear()}catch(e){}}'); await p.goto(URL)
    await p.fill('#lUser', u); await p.fill('#lPin', '1234'); await p.click('#lgBtn')
    await p.wait_for_function('()=>window.S&&S.meta&&S.meta.toko&&S.meta.toko.length')
async def main():
    errs = []; ok = []
    async with async_playwright() as pw:
        br = await pw.chromium.launch(executable_path=CHROME, headless=True, args=['--no-sandbox'])
        # 1. Store mengisi Weekly Sales + Reason + foto, lalu Weekly Genset (Tidak ada) dan Monthly APAR
        c = await br.new_context(viewport={'width': 390, 'height': 860}); p = await c.new_page()
        p.on('pageerror', lambda e: errs.append(str(e))); p.on('dialog', lambda d: asyncio.ensure_future(d.dismiss()))
        await login(p, 'tk-btp')
        await p.click('#v6MnB'); await p.click('#v6Sheet [data-t="pr_WEEKLY_SALES"]')
        await p.wait_for_selector('#prContent .pr-form-head')
        await p.fill('#prContent [data-pr-field=target]', '100000000'); await p.fill('#prContent [data-pr-field=actual]', '104500000')
        assert await p.input_value('#prContent [data-pr-field=achievement]') == '104.5'
        await p.fill('#prContent [data-pr-field=reason]', 'Promo payday + bundling kaos meningkatkan konversi')
        await p.fill('#prContent [data-pr-field=issues]', 'NIHIL'); await p.fill('#prContent [data-pr-field=followup]', 'NIHIL')
        await p.locator('#prContent [data-ev=sales_report] input[accept="image/*"][multiple]').set_input_files(files=[{'name': 'x.jpg', 'mimeType': 'image/jpeg', 'buffer': JPG}])
        await p.wait_for_function('()=>v10Ids(S.pr.form.evidence.sales_report).length===1', timeout=20000)
        await p.evaluate('()=>submitPeriodReport()')
        await p.wait_for_function('()=>S.pr.row&&S.pr.row.validation_status==="Pending"', timeout=15000)
        ok.append('store: Weekly Sales + Reason + foto tersimpan di database')
        await p.click('#v6MnB'); await p.click('#v6Sheet [data-t="pr_WEEKLY_GENSET"]'); await p.wait_for_selector('#prContent select[data-pr-field=has_genset]')
        await p.select_option('#prContent select[data-pr-field=has_genset]', 'Tidak ada Genset')
        await p.evaluate('()=>submitPeriodReport()'); await p.wait_for_function('()=>S.pr.row&&S.pr.row.report_type==="WEEKLY_GENSET"', timeout=15000)
        ok.append('store: Weekly Genset (tanpa genset) tersimpan')
        await p.click('#v6MnB'); await p.click('#v6Sheet [data-t="pr_MONTHLY_APAR"]'); await p.wait_for_selector('#prContent select[data-pr-field=pressure]')
        for k in ['pressure', 'seal', 'pin', 'rust', 'placement', 'access']: await p.select_option(f'#prContent select[data-pr-field={k}]', '1')
        await p.fill('#prContent [data-pr-field=expired_date]', '2027-06-30'); await p.dispatch_event('#prContent [data-pr-field=expired_date]', 'change')
        await p.locator('#prContent [data-ev=attachment] input[accept="image/*"][multiple]').set_input_files(files=[{'name': 'y.jpg', 'mimeType': 'image/jpeg', 'buffer': foto(JPG)}])
        await p.wait_for_function('()=>v10Ids(S.pr.form.evidence.attachment).length===1', timeout=20000)
        await p.evaluate('()=>submitPeriodReport()'); await p.wait_for_function('()=>S.pr.row&&S.pr.row.report_type==="MONTHLY_APAR"', timeout=15000)
        ok.append('store: Monthly APAR + foto tersimpan')
        await p.evaluate("()=>prTab('status')"); await p.wait_for_selector('#prStBody table.pr-st')
        assert await p.locator('#prStBody tbody tr').count() == 1 and 'Menunggu Validasi' in await p.inner_text('#prStBody')
        ok.append('store: Status Toko per laporan hanya tokonya')
        await p.click('#bnav button[data-t="period"]'); await p.wait_for_selector('#prSumBody table.pr-mtx')
        assert await p.locator('#prSumBody table.pr-mtx tbody tr').count() == 1
        ok.append('store: matriks kepatuhan hanya tokonya')
        await p.screenshot(path='/tmp/pr_store_kepatuhan.png', full_page=True)
        await c.close()
        # 2. Master: dashboard, reason pencapaian, approve
        c = await br.new_context(viewport={'width': 1366, 'height': 900}); p = await c.new_page()
        p.on('pageerror', lambda e: errs.append(str(e))); p.on('dialog', lambda d: asyncio.ensure_future(d.dismiss()))
        await login(p, 'master')
        await p.wait_for_selector('#prDash .pr-dash-i', timeout=15000)
        ok.append('master: kartu Laporan Periodik di dashboard')
        await p.click('#sideNav button[data-t="period"]'); await p.wait_for_selector('#prSumBody table.pr-mtx')
        assert await p.locator('#prSumBody tbody tr').count() == 12
        for k in ['WEEKLY_SALES', 'MONTHLY_SALES', 'WEEKLY_GENSET', 'MONTHLY_APAR']:
            await p.click(f'#sideNav button[data-t="pr_{k}"]'); await p.wait_for_selector('#prContent .pr-form-head')
            assert await p.evaluate('()=>S.pr.type') == k and await p.locator('#sideNav button.on').count() == 1
            await p.evaluate("()=>prTab('status')"); await p.wait_for_selector('#prStBody table.pr-st'); assert await p.locator('#prStBody tbody tr').count() == 12
        ok.append('master: 4 menu laporan, masing-masing dengan Isi dan Status Toko')
        await p.click('#sideNav button[data-t="period"]')
        await p.evaluate("()=>prTab('reason')"); await p.wait_for_selector('#prRsBody table.pr-rs')
        assert 'Promo payday' in await p.inner_text('#prRsBody')
        await p.screenshot(path='/tmp/pr_master_reason.png', full_page=True)
        ok.append('master: rekap Reason Pencapaian 12 toko')
        await p.evaluate("()=>prTab('riwayat')"); await p.wait_for_selector('#prHsBody table')
        assert await p.locator('#prHsBody tbody tr').count() == 3
        await p.evaluate('()=>prDetail(S.pr.hist.rows.findIndex(r=>r.report_type==="WEEKLY_SALES"))')
        await p.wait_for_selector('#prDetMdl img.thumb')
        await p.screenshot(path='/tmp/pr_master_detail.png')
        await p.click('#prDetMdl button:has-text("Approve")'); await p.click('#prValGo')
        await p.wait_for_function('()=>S.pr.hist.rows.some(r=>r.report_type==="WEEKLY_SALES"&&r.validation_status==="Approved")', timeout=15000)
        ok.append('master: approve tersimpan')
        await c.close()
        # 3. Store tidak bisa mengubah laporan yang sudah approve
        c = await br.new_context(viewport={'width': 390, 'height': 860}); p = await c.new_page()
        p.on('pageerror', lambda e: errs.append(str(e)))
        await login(p, 'tk-btp'); await p.evaluate("()=>go('pr_WEEKLY_SALES')"); await p.wait_for_selector('#prContent .pr-form-head')
        assert await p.locator('#prSubmit').count() == 0 and await p.locator('#prContent [data-pr-field=reason]').is_disabled()
        await p.screenshot(path='/tmp/pr_store_locked.png', full_page=True)
        ok.append('store: laporan approve terkunci')
        await c.close(); await br.close()
    print(json.dumps({'ok': ok, 'errors': errs}, ensure_ascii=False, indent=1))
    if errs: raise SystemExit(1)
asyncio.run(main())
