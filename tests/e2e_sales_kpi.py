#!/usr/bin/env python3
"""E2E v10.10 Sales Store dengan jaringan lambat buatan (tiap panggilan server +800 ms) dan sinyal putus.
Pakai: E2E_URL=http://localhost:54321 python3 tests/e2e_sales_kpi.py"""
import asyncio, json, os, sys
from playwright.async_api import async_playwright
URL = os.environ.get('E2E_URL', 'http://localhost:54321'); CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome'); OUT = os.environ.get('SHOT', '/tmp')
LAMBAT = 0.8
async def main():
    errs, n = [], [0]
    def ok(t): n[0] += 1; print('OK  ', t)
    async with async_playwright() as pw:
        br = await pw.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        async def buka(u, w, h):
            c = await br.new_context(viewport={'width': w, 'height': h}, accept_downloads=True); p = await c.new_page(); p.rpc = []
            p.on('pageerror', lambda e: errs.append(u + ': ' + str(e)))
            async def lama(r):
                p.rpc.append(r.request.url.split('/')[-1]); await asyncio.sleep(LAMBAT)
                try: await r.continue_()
                except Exception: pass
            await c.route('**/rest/v1/rpc/*', lama)
            await p.goto(URL); await p.fill('#lUser', u); await p.fill('#lPin', '1234'); await p.click('#lgBtn')
            await p.wait_for_function('()=>window.S&&S.meta&&S.meta.toko', timeout=20000); return c, p
        kosong = lambda p: p.wait_for_function("()=>!Object.keys(S.sk.q).length&&!S.sk.kirim", timeout=20000)

        # ---- Master: target (ketik + tempel Excel) dan bobot KPI
        c, m = await buka('master', 1366, 900)
        await m.wait_for_function('()=>!!skD()', timeout=15000)
        t = await m.evaluate("()=>{var a=performance.now();go('skpi');return [performance.now()-a,!!document.querySelector('#skIsi table')]}")
        assert t[1] and t[0] < 150, t; ok('menu terbuka tanpa menunggu server (%.0f ms, server +800 ms)' % t[0])
        await m.click("text=🏁 Target"); assert await m.locator('#skIsi [data-sk=target]').count() == 144
        bl = await m.evaluate('()=>+prToday().slice(5,7)')
        await m.evaluate("""(b)=>{var x=document.querySelector('#skIsi [data-sk=target][data-r="0"][data-c="'+b+'"]');x.focus();var d=new DataTransfer();d.setData('text','Rp 310.000.000\\n155,000,000\\n');x.dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true}));}""", bl)
        await kosong(m); assert await m.evaluate("()=>[skD().t['TIGALAPANKAOS BTP|'+S.sk.bulan],skD().t['MAMU BTP|'+S.sk.bulan]].join()") == '310000000,155000000'; ok('tempel target dari Excel (dua format angka)')
        await m.evaluate("()=>{S.sk.tg='B:MAMU';skGambar()}")
        await m.evaluate("()=>{var x=document.querySelector('#skIsi [data-sk=target][data-toko=\"MAMU GOWA\"][data-c=\"'+(+prToday().slice(5,7))+'\"]');x.value='62.000.000';skOlah(x);S.sk.tg='B:MYNO';skGambar();x=document.querySelector('#skIsi [data-sk=target][data-toko=\"MAMU GOWA\"][data-c=\"'+(+prToday().slice(5,7))+'\"]');x.value='31.000.000';skOlah(x);S.sk.tg='BOBOT';skGambar();x=document.querySelector('[data-sk=bobot][data-toko=\"MAMU GOWA\"][data-hari=\"7\"]');x.value='0,5';skOlah(x)}"); await kosong(m)
        r = await m.evaluate("()=>{S.sk.data={};return skAmbil(prToday().slice(0,7)).then(d=>{var b=d.bulan,n=0,mi=0,bi=0;for(var i=1;i<=skHr(b);i++){var g=skTglKe(b,i),t=skTHari(d,'MAMU GOWA',g);n+=t;if(skUD(g)===0)mi=t;if(skUD(g)===1)bi=t;}return [d.t['MAMU GOWA|'+b],Math.round(n),+(mi/bi).toFixed(3)]})}")
        assert r == [93000000, 93000000, 0.5], r; ok('target brand dijumlah jadi total; target harian mengikuti pola hari dan jumlahnya tepat sama dengan target sebulan')
        await m.evaluate("()=>{S.sk.tg='SALES';skBuka('target')}"); assert await m.evaluate("()=>document.querySelector('#skIsi [data-sk=target][data-toko=\"MAMU GOWA\"][data-c=\"'+(+prToday().slice(5,7))+'\"]').disabled")
        await m.screenshot(path=OUT + '/sk_target.png')
        await m.click("text=⚙️ Pengaturan")
        for kid, b, tg in [('CSL', '40', '4,7'), ('OPEX', '60', '0,55')]:
            r = m.locator(f'[data-def={kid}]'); await r.locator('[data-f=bobot]').fill(b); await r.locator('[data-f=target_umum]').fill(tg); await r.locator('button').click()
            await m.wait_for_function(f"()=>skD()&&skD().def.some(f=>f.id==='{kid}'&&+f.bobot==={b})", timeout=15000); await m.wait_for_selector(f'[data-def={kid}] button:not(:disabled)')
        
        for t, v in [('TIGALAPANKAOS BTP', 'spv satu'), ('MAMU GOWA', 'spv dua')]: await m.fill(f'[data-sk=spv][data-toko="{t}"]', v); await m.press(f'[data-sk=spv][data-toko="{t}"]', 'Enter')
        await kosong(m); ok('bobot KPI dan SPV tiap toko tersimpan'); await m.screenshot(path=OUT + '/sk_atur.png', full_page=True)

        # ---- Store di HP
        cs, s = await buka('tk-btp', 390, 844); await s.wait_for_function('()=>!!skD()', timeout=15000)
        await s.click('#bnav [data-t=skpi]'); await s.wait_for_selector('#skIsi [data-sk="b:TIGALAPAN"]')
        assert await s.evaluate('()=>skD().toko.join()') == 'TIGALAPANKAOS BTP' and await s.locator('text=🏁 Target').count() == 0; ok('store: hanya tokonya, tanpa menu target')
        await s.evaluate("()=>{window.__l=[];new PerformanceObserver(l=>l.getEntries().forEach(e=>__l.push(e.duration))).observe({type:'event',durationThreshold:16,buffered:false})}")
        await s.click('#skIsi [data-sk="b:TIGALAPAN"]'); await s.keyboard.type('12500000', delay=40)
        assert await s.input_value('#skIsi [data-sk="b:TIGALAPAN"]') == '12.500.000'
        for k, v in [('b:MAMU', '1000000'), ('traffic', '150'), ('tcs', '50'), ('transaksi', '50')]: await s.click(f'#skIsi [data-sk="{k}"]'); await s.keyboard.type(v, delay=40)
        await s.keyboard.press('Enter')
        teks = await s.inner_text('#skHasil'); assert 'Rp 13.500.000' in teks and 'Rp 270.000' in teks and 'SCR 25%' in teks, teks
        st = await s.inner_text('#skSt'); ok('hasil hitungan tampil sebelum server menjawab (status: %s)' % st)
        mx = await s.evaluate('()=>Math.max(0,...__l)'); assert mx < 200, mx; ok('respons ketikan terlama %.0f ms' % mx)
        await kosong(s); assert 'Semua tersimpan' in await s.inner_text('#skSt')
        k = s.rpc.count('dco_skpi_save'); assert k <= 6, k; ok('5 isian dikirim bergabung dalam %d panggilan' % k)
        await s.wait_for_timeout(2900); await s.screenshot(path=OUT + '/sk_store.png', full_page=True)

        # sinyal putus, tutup aplikasi, buka lagi
        await cs.set_offline(True); await s.fill('#skIsi [data-sk=qty]', '77'); await s.press('#skIsi [data-sk=qty]', 'Tab')
        await s.wait_for_function("()=>/terkirim saat ada sinyal/.test(document.querySelector('#skSt').textContent)", timeout=15000); ok('sinyal putus: isian ditahan di HP dan statusnya terlihat')
        await cs.set_offline(False); await s.reload(); await s.wait_for_function('()=>window.S&&S.meta&&S.meta.toko', timeout=20000); await s.wait_for_timeout(1000); await kosong(s)
        await s.evaluate("()=>{S.sk.data={};return skAmbil(prToday().slice(0,7))}")
        assert await s.evaluate("()=>{var r=skD().s['TIGALAPANKAOS BTP|'+prToday()];return r.qty+'|'+r.sales}") == '77|13500000'; ok('dibuka lagi: isian tertinggal terkirim ke database, isian lain utuh')

        await s.click('#bnav [data-t=skpi]'); await s.click('text=🎯 KPI Toko'); await s.fill('[data-kpi=CSL]', '4,7'); await s.press('[data-kpi=CSL]', 'Tab'); await s.fill('[data-kpi=OPEX]', '1,1'); await s.press('[data-kpi=OPEX]', 'Tab')
        assert '70%' in await s.inner_text('#skSkor'), await s.inner_text('#skSkor'); assert await s.locator('[data-kpi=EMP]').count() == 0; ok('skor KPI berbobot benar (CSL 100% x40 + biaya 50% x60 = 70%), KPI pusat tidak bisa diisi store')
        await kosong(s); await s.wait_for_timeout(300); await s.screenshot(path=OUT + '/sk_kpi.png', full_page=True)
        await s.click('text=📊 Dashboard'); await s.wait_for_timeout(200); await s.screenshot(path=OUT + '/sk_ringkas_store.png', full_page=True)
        lebar = await s.evaluate('()=>document.documentElement.scrollWidth'); assert lebar <= 390, lebar; ok('HP: tidak ada geser samping')
        # memakai fungsi database langsung dengan nama toko lain
        r = await s.evaluate("()=>window.__dcoApi('skpiSave',{ops:[{j:'sales',toko:'MAMU GOWA',tanggal:prAdd(prToday(),0),b:{TIGALAPAN:'12500000',MAMU:'1000000'},sales:'99',transaksi:'50',traffic:'200',qty:'77'}]},S.me.token).then(()=>window.__dcoApi('skpiLoad',{},S.me.token))"); x = json.loads(r) if isinstance(r, str) else r; x = x.get('data', x); x.pop('nama'); assert 'MAMU GOWA' not in json.dumps(x); ok('permintaan memakai nama toko lain tetap masuk ke toko sendiri')
        # Weekly Sales terisi otomatis
        await s.evaluate("()=>go('pr_WEEKLY_SALES')"); await s.wait_for_function("()=>{var e=document.querySelector('#prContent [data-pr-field=actual]');return e&&e.value==='13.500.000'}", timeout=15000); ok('Weekly Sales terisi otomatis dari sales harian')
        for t in ['ceklis', 'dso', 'MASALAH', 'period', 'skpi', 'ceklis']: await s.evaluate("(t)=>go(t)", t); assert await s.locator('main>section:not(.hid)').count() == 1, t
        ok('pindah menu: hanya satu halaman tampil')

        # ---- Master melihat isian toko, lalu toko lain
        await m.evaluate("()=>refresh(true)"); await m.click('text=📊 Dashboard'); await m.wait_for_function("()=>/13\\.500\\.000/.test(document.querySelector('#skIsi').textContent)", timeout=15000)
        assert await m.locator('#skTToko tbody tr').count() == 12 and await m.locator('#skTSpv [data-spv]').count() == 3; await m.wait_for_timeout(2900); await m.screenshot(path=OUT + '/sk_master.png'); ok('dashboard: 12 toko, dipecah per SPV')
        await m.select_option('[data-fl=spv]', 'SPV SATU'); assert await m.locator('#skTToko tbody tr').count() == 1
        await m.select_option('[data-fl=brand]', 'MAMU'); assert '1.000.000' in await m.inner_text('#skTToko') and '13.500.000' not in await m.inner_text('#skTToko')
        await m.select_option('[data-fl=per]', 'tahun'); assert '1.000.000' in await m.inner_text('#skTToko'); await m.click('text=Hapus filter'); await m.select_option('[data-fl=kon]', 'capai'); await m.click('text=Hapus filter'); ok('filter SPV, brand, periode, dan kondisi')
        # submenu toko + tempel satu bulan dari template
        await m.click('#skSub button[data-toko="MAMU BTP"]'); await m.wait_for_selector('#skBln'); assert await m.locator('#skBln tbody tr').count() == await m.evaluate('()=>skHr(S.sk.bulan)')
        dt = await m.evaluate("""()=>{var x=document.querySelector('#skBln [data-r="0"][data-c="5"]'),d=new DataTransfer(),k=['1.000.000','2.000.000','','','','3.000.000','10','20','6','12','99','1%','99','99','1%','99','1%','9','1%','9','9','9','1%','50.000','0','1','hujan','follow up'].join('\\t');d.setData('text',k+'\\n'+k);var a=performance.now();x.focus();x.dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true}));return performance.now()-a}""")
        await kosong(m); r = await m.evaluate("()=>{S.sk.data={};return skAmbil(prToday().slice(0,7)).then(d=>{var r=d.s['MAMU BTP|'+d.bulan+'-02'];return [r.sales,r.b.MAMU,r.traffic,r.tcs,r.transaksi,r.qty,r.loss,r.kl,r.kp,r.catatan,r.fokus].join('|')})}")
        assert r == '3000000|2000000|10|20|6|12|50000|0|1|hujan|follow up', r; ok('submenu toko; tempel baris TEMPLATE HARIAN TOKO masuk ke kolom yang tepat (%.0f ms)' % dt); await m.screenshot(path=OUT + '/sk_tabel.png')
        await m.click('text=✍️ Isi Semua Toko'); isi0 = int((await m.inner_text('#skJml')).split(' dari ')[0].split()[-1])   # di awal bulan, baris yang ditempel di atas bisa jatuh pada hari ini
        await m.fill('[data-sk="b:MAMU"][data-toko="MAMU GOWA"]', '9000000'); await m.press('[data-sk="b:MAMU"][data-toko="MAMU GOWA"]', 'Enter'); assert '%d dari 12' % (isi0 + 1) in await m.inner_text('#skJml'), (isi0, await m.inner_text('#skJml')); await kosong(m)
        await m.evaluate('()=>exportActive()'); await m.wait_for_selector('.v10-mdl:has-text("Export / Salin")')
        async with m.expect_download(timeout=8000) as d: await m.click('.v10-mdl button:has-text("Excel")')
        await m.evaluate("()=>document.querySelectorAll('.v10-mdl').forEach(x=>x.remove())")
        ok('master: isi semua toko satu layar, unduh ' + (await d.value).suggested_filename); await m.screenshot(path=OUT + '/sk_harian_master.png')
        c2, g = await buka('mamu-gowa', 390, 844); await g.wait_for_function('()=>!!skD()', timeout=15000)
        assert await g.evaluate("()=>JSON.stringify(Object.assign({},skD(),{nama:0,alias:0})).indexOf('BTP')<0&&skD().s['MAMU GOWA|'+prToday()].sales===9000000"); ok('toko lain tidak menerima data TIGALAPANKAOS BTP sama sekali')
        await g.evaluate('()=>logout()'); assert await g.evaluate('()=>!Object.keys(S.sk.data).length'); ok('keluar: data dibersihkan dari layar')
        await br.close()
    assert not errs, errs
    print('Sales Store: %d pemeriksaan lulus, tanpa error JavaScript' % n[0])
asyncio.run(main())
