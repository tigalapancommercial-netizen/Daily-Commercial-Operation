#!/usr/bin/env python3
"""E2E v10.11: import laporan kategori, peta brand + notifikasi, tambah toko & brand, akses toko, HP 390 px.
Pakai: E2E_URL=http://localhost:54321 python3 tests/e2e_import.py   (CONTOH=<xlsx asli> opsional)"""
import asyncio, os, io, zipfile, datetime
from playwright.async_api import async_playwright
URL = os.environ.get('E2E_URL', 'http://localhost:54321'); CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome'); OUT = os.environ.get('SHOT', '/tmp')
KINI = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=8))).date()
def xlsx(rows, extra=''):
    ss, body = [], ''
    for i, r in enumerate(rows, 1):
        body += f'<row r="{i}">'
        for j, v in enumerate(r):
            ref = f'{chr(65+j)}{i}'
            if isinstance(v, str) and v.startswith('='): body += f'<c r="{ref}"><f>{v[1:]}</f></c>'
            elif isinstance(v, str): ss.append(v.replace('&', '&amp;').replace('<', '&lt;')); body += f'<c r="{ref}" t="s"><v>{len(ss)-1}</v></c>'
            elif v is not None: body += f'<c r="{ref}"><v>{v}</v></c>'
        body += '</row>'
    ns = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"'; b = io.BytesIO()
    with zipfile.ZipFile(b, 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr('xl/worksheets/sheet1.xml', f'<worksheet {ns}><sheetData>{body}</sheetData></worksheet>'); z.writestr('xl/sharedStrings.xml', f'<sst {ns}>' + ''.join(f'<si><t>{s}</t></si>' for s in ss) + '</sst>')
    return b.getvalue()
K = ['Category Name', 'Item Sold', 'Item Refunded', 'Gross Sales', 'Discount', 'Refund', 'Net Sales', 'COGS']
def lap(rows): return xlsx([K] + [[n, j, r, 0, 0, 0, s, 0] for n, j, r, s in rows] + [['Total', '=SUM(B2:B9)', '=SUM(C2:C9)', None, None, None, '=SUM(G2:G9)'], [None] * 7])
def berkas(nm, data): return {'name': nm, 'mimeType': 'application/octet-stream', 'buffer': data}
async def main():
    errs = []; ok = lambda t: print('OK  ', t); tg = lambda d: d.strftime('%d-%m-%Y')
    async with async_playwright() as pw:
        br = await pw.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        async def buka(u, w=1366, h=900, pin='1234'):
            c = await br.new_context(viewport={'width': w, 'height': h}); p = await c.new_page(); p.on('pageerror', lambda e: errs.append(u + ': ' + str(e)))
            await p.goto(URL); await p.fill('#lUser', u); await p.fill('#lPin', pin); await p.click('#lgBtn')
            await p.wait_for_function('()=>window.S&&S.meta&&S.meta.toko&&!!skD()', timeout=20000); return p
        kosong = lambda p: p.wait_for_function("()=>!Object.keys(S.sk.q).length&&!S.sk.kirim", timeout=20000)
        m = await buka('master'); await m.evaluate("()=>skBuka('impor')")
        d0 = KINI; d1 = KINI - datetime.timedelta(1)
        await m.set_input_files('#skFile', [
            berkas(f'Report_Category_Sales_-_{tg(d0)}_-_MAMU_BTP.xlsx', lap([('HOODIE MAMU', 5, 2, 600000), ('hoodie  mamu', 1, 0, 100000.4), ('COMBED 24S', 4, 0, 200000), ('Kategori <b>Baru</b>', 2, 0, 90000)])),
            berkas(f'Report Category Sales - {tg(d1)} - MAMU MAKASSAR.csv', ('\ufeff' + ';'.join(K) + '\nWANGKI MYNO;3;5;0;0;0;-150.000;0\nTotal;3;5;0;0;0;-150.000;0\n').encode()),
            berkas(f'Report {tg(d1)} sampai {tg(d0)} MAMU BTP.xlsx', lap([('REJECT', 1, 0, 1)])), berkas('ngawur.xlsx', b'bukan excel'), berkas('foto.pdf', b'x')])
        await m.wait_for_function('()=>document.querySelectorAll(".sk-lap").length===5'); t = await m.inner_text('#skIsi')
        assert 'lebih dari satu tanggal' in t and 'Hanya file .xlsx atau .csv' in t and '3 file belum siap' in t and 'Rp 990.000' in t, t
        assert await m.evaluate("()=>S.sk.imp.f.slice(0,2).map(x=>x.toko).join()") == 'MAMU BTP,MAMU TAMALATE'; ok('file xlsx & csv terbaca, toko dan tanggal dari nama file, file salah ditolak dengan alasan')
        await m.locator('[data-trx]').first.fill('12'); await m.click('#skImpSimpan'); await kosong(m)
        await m.wait_for_function("()=>S.notif&&S.notif.items.some(i=>i.f&&i.f.skPeta)"); assert int(await m.inner_text('#nBadge')) >= 1
        r = await m.evaluate("(a)=>{S.sk.data={};return skAmbil(a[0].slice(0,7)).then(d=>{var x=d.s['MAMU BTP|'+a[0]];return [x.sales,x.qty,x.transaksi,x.b.MAMU,x.b.TIGALAPAN,x.b.LAIN]})}", [str(d0)])
        assert r == [990000.4, 10, 12, 700000.4, 200000, 90000], r; ok('sales = net sales, qty = terjual - refund, transaksi manual, kategori sama digabung')
        y = await m.evaluate("(g)=>skAmbil(g.slice(0,7)).then(d=>{var x=d.s['MAMU TAMALATE|'+g];return [x.sales,x.qty,x.b.MYNO]})", str(d1)); assert y == [-150000, -2, -150000], y; ok('hari minus (refund lebih besar) tersimpan')
        await m.evaluate("()=>notifGo(S.notif.items.findIndex(i=>i.f&&i.f.skPeta))"); await m.wait_for_selector('.sk-peta tr.baru'); assert await m.locator('.sk-peta b b').count() == 0
        await m.screenshot(path=OUT + '/sk_peta.png'); await m.select_option('.sk-peta tr.baru select', 'GRAFIKA'); await kosong(m)
        await m.wait_for_function("(g)=>skD()&&(skD().s['MAMU BTP|'+g]||{b:{}}).b.GRAFIKA===90000", arg=str(d0), timeout=15000)
        assert await m.evaluate("()=>skBaruN()===0&&!S.notif.items.some(i=>i.f&&i.f.skPeta)"); ok('kategori baru: notifikasi muncul, dipetakan Master, hari lama ikut berubah, notifikasi hilang')
        # isian manual sesudah import tidak merusak rincian; koreksi brand manual tetap bisa
        await m.evaluate("(g)=>{S.sk.toko='MAMU BTP';S.sk.tgl=g;S.sk.mode='form';skBuka('toko')}", str(d0)); await m.fill('[data-sk=tcs]', '33'); await m.keyboard.press('Enter'); await kosong(m)
        assert await m.evaluate("(g)=>{S.sk.data={};return skAmbil(g.slice(0,7)).then(d=>{var x=d.s['MAMU BTP|'+g];return x.imp&&x.tcs===33&&x.b.GRAFIKA===90000})}", str(d0)); ok('mengisi traffic setelah import tidak mengubah sales dan brand')
        # tambah toko + brand
        await m.evaluate("()=>skMuat(S.sk.bulan,1).then(()=>skBuka('atur'))"); await m.fill('#skTbNama', 'MAMU UJI'); await m.fill('#skTbSpv', 'budi'); await m.fill('#skTbPin', '9876'); await m.click('text=+ Tambah toko')
        await m.wait_for_selector('.v10-mdl-box'); assert 'mamu-uji' in await m.inner_text('.v10-mdl-box'); await m.click('text=Mengerti')
        await m.fill('#skBrNama', 'bajuta'); await m.click('text=+ Tambah brand'); await m.wait_for_function("()=>SK_B.indexOf('BAJUTA')>=0&&S.meta.toko.indexOf('MAMU UJI')>=0")
        await m.screenshot(path=OUT + '/sk_atur.png', full_page=True); ok('Master menambah toko (dengan login) dan brand dari aplikasi')
        await m.evaluate("()=>{S.sk.tgl=prToday();S.sk.mode='tabel';S.sk.toko='MAMU UJI';skBuka('toko')}"); assert await m.locator('#skBln thead th', has_text='BAJUTA').count() == 1
        s = await buka('mamu-uji', 390, 844, '9876'); assert await s.evaluate("()=>skD().toko.join()") == 'MAMU UJI'
        await s.evaluate("()=>go('skpi')"); await s.click('.sk-tabs >> text=Import'); await s.set_input_files('#skFile', [berkas(f'Report - {tg(d0)} - MAMU BTP.xlsx', lap([('REJECT', 1, 0, 1)])), berkas(f'Report - {tg(d0)} - MAMU UJI.xlsx', lap([('REJECT', 1, 0, 5000), ('KATEGORI TOKO', 1, 0, 7000)]))])
        await s.wait_for_function('()=>document.querySelectorAll(".sk-lap").length===2'); t = await s.inner_text('#skIsi'); assert 'File ini milik MAMU BTP' in t and 'Master akan menerima notifikasi' in t, t
        assert await s.evaluate('()=>document.documentElement.scrollWidth<=390'); await s.screenshot(path=OUT + '/sk_impor_hp.png', full_page=True)
        await s.context.set_offline(True); await s.click('#skImpSimpan'); await s.wait_for_timeout(1500); assert await s.evaluate("()=>Object.keys(S.sk.q).length===1"); await s.context.set_offline(False); await kosong(s)
        ok('toko: hanya file tokonya sendiri, muat di HP 390 px, import saat sinyal putus terkirim setelah tersambung')
        await m.evaluate("()=>skMuat(S.sk.bulan,1)"); assert await m.evaluate("()=>skD().s['MAMU UJI|'+prToday()].sales===12000&&skBaruN()===1")
        await m.evaluate("()=>skAturKirim({j:'toko_nama',nama:'MAMU UJI',baru:'MAMU UJI DUA'},'ok')"); await m.wait_for_function("()=>skD()&&skD().toko.indexOf('MAMU UJI DUA')>=0"); assert await m.evaluate("()=>skD().s['MAMU UJI DUA|'+prToday()].sales===12000&&skTokoNama('Report - 01-12-2026 - MAMU UJI.xlsx',skD().toko,skD().alias)==='MAMU UJI DUA'"); ok('ganti nama toko membawa datanya; nama file lama tetap dikenali')
        if os.environ.get('CONTOH'):
            await m.evaluate("()=>{S.sk.imp=null;skBuka('impor')}"); await m.set_input_files('#skFile', os.environ['CONTOH']); await m.wait_for_selector('.sk-lap .sk-lapf'); r = await m.evaluate("()=>{var x=S.sk.imp.f[0],o=skDariKat(skD(),x.kat);return [x.toko,x.tgl,o.sales,o.qty,o.b,x.selisih]}"); print('    contoh asli:', r); await m.wait_for_function("()=>!/Memuat/.test(document.querySelector('.sk-lap').innerText)"); await m.screenshot(path=OUT + '/sk_impor.png', full_page=True)
        assert not errs, errs; await br.close(); print('E2E import lulus')
if __name__ == '__main__': asyncio.run(main())
