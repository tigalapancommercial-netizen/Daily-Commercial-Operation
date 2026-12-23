"""Uji v10.6: validasi DSO banyak/beruntun, tabel bertahap, arsip, backup Drive, foto pindah ke Drive, menu laporan, pindah menu cepat.
Pakai: E2E_URL=http://localhost:54321 DB=nama_db python3 tests/ui_v106_probe.py (database berisi data > 60 hari)"""
import asyncio, os, subprocess
from playwright.async_api import async_playwright
BASE = os.environ.get('E2E_URL', 'http://localhost:54321'); DB = os.environ.get('DB', 'dcotest'); n = [0, 0]
def sql(q): return subprocess.run(['psql', '-U', 'postgres', '-d', DB, '-Atc', q], capture_output=True, text=True, check=True).stdout.strip()
def cek(nama, ok, info=''):
    n[0 if ok else 1] += 1; print('  OK  ' if ok else '  FAIL', nama, '' if ok else info)
async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch(channel='chrome', args=['--no-sandbox']); errs = []
        async def masuk(u, w=1366, h=860):
            c = await b.new_context(viewport={'width': w, 'height': h}, accept_downloads=True); p = await c.new_page(); p.on('pageerror', lambda e: errs.append(str(e)[:200]))
            await p.route('**/fonts.g*/**', lambda r: r.abort()); await p.goto(BASE); await p.fill('#lUser', u); await p.fill('#lPin', '1234'); await p.evaluate('()=>{login()}')
            await p.wait_for_function('()=>window.S&&S.meta'); await p.wait_for_timeout(700); return p
        P = await masuk('spv')
        await P.evaluate("()=>goWith('dso',{riwayat:1,st:'menunggu',toko:'SEMUA'})"); await P.wait_for_selector('#v6Ds tbody tr'); await P.wait_for_timeout(300)
        t = await P.evaluate('()=>S.rows.length'); db = int(sql("select count(*) from dco.dso where validasi is null or validasi=''"))
        cek('Menunggu validasi memuat semua tanggal', t == db and await P.evaluate("()=>S.rows.every(r=>!r.validasi)"), (t, db))
        cek('tabel panjang tampil bertahap', await P.evaluate("()=>document.querySelectorAll('#v6Ds tbody tr').length") <= max(60, min(t, 180)))
        await P.click('text=Periksa & validasi satu per satu'); await P.wait_for_selector('#mDetail.on'); a = await P.evaluate('()=>S.v6Ds')
        await P.evaluate("(i)=>dsoVal(i,'Approved')", a); await P.wait_for_function('(i)=>S.v6Ds!==i', arg=a)
        cek('Approve lalu lanjut ke laporan berikutnya', await P.evaluate("()=>$('mDetail').classList.contains('on')") and sql(f"select validasi from dco.dso where id='{a}'") == 'Approved')
        await P.evaluate("()=>closeM('mDetail')"); await P.wait_for_timeout(900)
        await P.evaluate("()=>[...document.querySelectorAll('[data-ds]')].slice(0,7).forEach(x=>x.click())"); await P.click('#v6DsBulk'); await P.click('.v10-mdl button:has-text("Approve")'); await P.wait_for_timeout(2500)
        sisa = int(sql("select count(*) from dco.dso where validasi is null or validasi=''")); cek('Approve terpilih (7 laporan)', sisa == db - 8, (sisa, db))
        M = await masuk('master')
        await M.evaluate("()=>{S.setTab='backup';go('set')}"); await M.wait_for_selector('#v6AutoB .v6-tiles')
        await M.evaluate("()=>v6RunNow()"); await M.wait_for_timeout(9000); ar = int(sql("select coalesce(sum(n),0) from dco.arsip")); cek('Jalankan sekarang: data lama masuk arsip', ar > 0, ar)
        await M.evaluate("()=>v6AutoLoad()"); await M.wait_for_selector('.v6-ab table', state='attached'); aid = await M.evaluate('()=>S.v6S.arsip[0].id'); jml = await M.evaluate('()=>S.v6S.arsip[0].n')
        async with M.expect_download(timeout=20000) as d: await M.evaluate('()=>v6Excel(S.v6S.arsip[0].bulan)')
        cek('Unduh arsip Excel', (await d.value).suggested_filename.endswith('.xlsx'))
        await M.evaluate('(i)=>v6Back(i)', aid); await M.click('.v10-mdl button:has-text("Kembalikan")'); await M.wait_for_timeout(2000)
        cek('Kembalikan arsip ke data aktif', int(sql("select coalesce(sum(n),0) from dco.arsip")) == ar - jml)
        await M.fill('#v6H', '30'); await M.fill('#v6M', '500'); await M.evaluate('()=>v6CfgSave()'); await M.wait_for_timeout(900); cek('Simpan pengaturan otomatis', '"fotoMB": 500' in sql("select dco.cfg_otomatis()"))
        await M.fill('#v6L', 'https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOpQrStUvWxYz012345'); await M.evaluate('()=>v6Drive(true)'); await M.wait_for_selector('#v6K'); await M.wait_for_function("()=>$('v6K').value.length>1000")
        k = await M.input_value('#v6K'); cek('Kode Apps Script siap tempel', 'function setup' in k and '__KUNCI__' not in k and '__SUPABASE' not in k); await M.click('.v10-mdl button:has-text("Selesai")')
        # riwayat bulan arsip: terbaca, bertanda, tidak bisa diubah
        bl = sql("select min(bulan) from dco.arsip where jenis='MASALAH'"); await M.evaluate("(m)=>{go('MASALAH');$('fPeriode').value='custom';$('fFrom').value=m+'-01';$('fTo').value=m+'-28';refresh()}", bl); await M.wait_for_timeout(1200)
        st = await M.evaluate("()=>({n:S.rows.filter(r=>r.arsip).length,b:document.querySelectorAll('#tblWrap tr.v6-ar .btn.r').length,p:document.querySelectorAll('#tblWrap tr.v6-ar').length})"); cek('Data arsip terbaca di Rekap Masalah dan terkunci', st['n'] > 0 and st['p'] > 0 and st['b'] == 0, st)
        # foto yang sudah pindah ke Drive
        f = '2026-10/' + 'a' * 32 + '_abcd1234.webp'; sql(f"insert into dco.foto_drive(path,file_id,bytes,at,dilepas_at) values ('{f}','DRIVEFILE1234567',1000,now(),now())")
        g = [];
        async def drv(r): g.append(r.request.url); await r.fulfill(status=200, content_type='image/png', body=bytes.fromhex('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360606060000000050001a5f645400000000049454e44ae426082'))
        await M.route('**/drive.google.com/thumbnail**', drv); await M.evaluate("(f)=>{const d=document.createElement('div');d.id='uji';d.innerHTML=thumbs([f],40);document.body.appendChild(d);d.scrollIntoView()}", f); await M.wait_for_timeout(1800)
        cek('Foto lama otomatis dibuka dari Drive', any('DRIVEFILE1234567' in u for u in g), g)
        S = await masuk('tk-btp', 390, 844); await S.click('#v6MnB'); m = await S.evaluate("()=>[...document.querySelectorAll('#v6Sheet [data-t]')].map(x=>x.dataset.t)")
        cek('HP toko: semua menu + 4 laporan di lembar Menu', all('pr_' + x in m for x in ['WEEKLY_SALES', 'MONTHLY_SALES', 'WEEKLY_GENSET', 'MONTHLY_APAR']) and 'ceklis' in m, m)
        await S.click('#v6Sheet [data-t=pr_MONTHLY_APAR]'); await S.wait_for_selector('#prContent [data-pr-field=pressure]'); cek('Menu Monthly APAR langsung ke formulirnya', await S.inner_text('#pageTitle') == 'Monthly APAR')
        # jawaban lambat tidak menimpa layar berikutnya
        await M.evaluate("()=>{const o=window.__dcoApi,d=[900,600,300];window.__dcoApi=function(){const a=arguments,t=this;return new Promise(r=>setTimeout(r,d.shift()||0)).then(()=>o.apply(t,a))};go('ceklis');ckMode('riwayat');go('MASALAH')}"); await M.wait_for_timeout(2500)
        cek('Pindah menu cepat tidak menumpuk isi layar', await M.evaluate("()=>S.tab==='MASALAH'&&S.rows.every(r=>'masalah' in r)&&$('listTitle').textContent.indexOf('Masalah')>=0"))
        cek('Tidak ada error JavaScript', not errs, errs); await b.close()
    print(f'\n{n[0]}/{sum(n)} lulus'); raise SystemExit(1 if n[1] else 0)
asyncio.run(main())
