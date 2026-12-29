# v10.8: contoh visual laporan + menu tampil seketika (data lama dulu, data baru menyusul, isian tidak tertimpa)
# E2E_URL=http://localhost:PORT DB=namadb python3 tests/ui_v108_probe.py   (data contoh harus sudah terisi)
import asyncio, os, subprocess, sys, tempfile
from playwright.async_api import async_playwright
from PIL import Image
BASE = os.environ.get('E2E_URL', 'http://localhost:54321'); DB = os.environ.get('DB', 'dcotest'); n = [0, 0]
def sql(q): return subprocess.run(['psql', '-U', 'postgres', '-d', DB, '-Atc', q], capture_output=True, text=True, check=True).stdout.strip()
def cek(nama, ok, info=''): n[0] += bool(ok); n[1] += 1; print('  OK  ' if ok else '  FAIL', nama, '' if ok else info)
async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch(channel='chrome', args=['--no-sandbox']); err = []
        async def masuk(u, w=1366, h=900):
            p = await (await b.new_context(viewport={'width': w, 'height': h}, timezone_id='Asia/Makassar')).new_page(); p.on('pageerror', lambda e: err.append(str(e))); await p.route('**/fonts.g*/**', lambda r: r.abort())
            await p.goto(BASE); await p.fill('#lUser', u); await p.fill('#lPin', '1234'); await p.evaluate('()=>{login()}'); await p.wait_for_function('()=>window.S&&S.meta'); await p.wait_for_timeout(1200); return p
        async def go(p, t): await p.evaluate('t=>go(t)', t); await p.wait_for_timeout(900)
        M = await masuk('master'); T = await masuk('tk-btp', 390, 844)
        # ---- contoh visual
        for t, jml in [('WEEKLY_SALES', 1), ('MONTHLY_SALES', 1), ('MONTHLY_APAR', 6)]:
            await go(T, 'pr_' + t); cek('Tombol contoh ' + t, await T.locator('#pPeriod .ct-btn').count() == jml and await T.locator('#pPeriod .ct-all').count() == 1, await T.locator('#pPeriod .ct-btn').count())
        await go(T, 'dso'); baik = True
        for f in ['OPENING', 'DURING', 'CLOSING', 'LAMPU']:
            await T.evaluate("f=>{S.dsForm=f;renderDso()}", f); a = await T.evaluate("f=>[document.querySelectorAll('#dsBody .ct-btn svg,#dsBody .ct-btn img').length,S.meta.formDef.filter(d=>d.form===f&&d.aktif!=='N').length,ctDaftar(f).filter(x=>x.g==='umum').length]", f); baik = baik and a[0] == a[1] and a[2] == 0
        cek('Semua item DSO punya contoh sendiri', baik, a)
        await T.locator('#dsBody .ct-all').click(); await T.locator('.ct-grid button').nth(1).click(); cek('Buka contoh dari daftar', await T.locator('#ctMdl .ct-big svg').count() == 1)
        cek('Toko tidak bisa mengganti contoh', await T.locator('#ctMdl .ct-atur').count() == 0)
        r = await T.evaluate("()=>call('contohSave',{key:'DSO:FD-001',ket:'x'},true).then(()=>'lolos',e=>String(e))"); cek('Server menolak toko mengganti contoh', 'lolos' not in r, r)
        await T.keyboard.press('Escape'); cek('Escape menutup contoh', await T.locator('#ctMdl').count() == 0)
        cek('HP tidak melebar', await T.evaluate('()=>document.documentElement.scrollWidth<=390'))
        fp = os.path.join(tempfile.mkdtemp(), 'c.jpg'); Image.effect_noise((1600, 1000), 60).convert('RGB').save(fp)
        await go(M, 'pr_WEEKLY_GENSET'); await M.evaluate("()=>{S.pr.form.payload.has_genset='Ada Genset';prRenderForm();ctBuka('WEEKLY_GENSET',1)}"); await M.locator('.ct-atur summary').click(); await M.fill('#ctKet', 'Foto stik oli dari dekat')
        await M.locator('.ct-atur input[type=file]').last.set_input_files(fp); await M.wait_for_function("()=>document.querySelector('#ctMdl .ct-big img')", timeout=15000)
        v = sql("select value from dco.config where key='contoh'"); cek('Foto contoh Master tersimpan', 'WEEKLY_GENSET:oil' in v and 'stik oli' in v, v)
        cek('Foto contoh terdaftar (tidak ikut pembersihan)', sql("select count(*) from dco.photo_ref r where position(r.name in (select value from dco.config where key='contoh'))>0 and cnt>0") == '1')
        await M.evaluate("()=>ctSimpan({foto:''})"); await M.wait_for_timeout(700); v = sql("select value from dco.config where key='contoh'"); cek('Kembali ke ilustrasi, catatan tetap', '"foto"' not in v and 'stik oli' in v, v); await M.keyboard.press('Escape')
        # ---- tampil seketika
        P = await masuk('spv'); await go(P, 'rutin'); await go(P, 'jadwal'); await go(P, 'dash')
        lama = await P.evaluate("()=>S.rutin.length"); id_ = sql("select id from dco.rutin order by _seq limit 1"); asli = sql(f"select judul from dco.rutin where id='{id_}'")
        sql(f"update dco.rutin set judul='JUDUL BARU' where id='{id_}'")
        t = await P.evaluate("()=>new Promise(ok=>{const a=performance.now();go('rutin');const f=()=>document.querySelector('#rutinTbl tbody tr')?ok(performance.now()-a):requestAnimationFrame(f);f()})")
        await P.wait_for_timeout(1500); cek('Menu dibuka lagi langsung tampil', t < 400, t); cek('Data terbaru menyusul otomatis', 'JUDUL BARU' in await P.inner_text('#rutinTbl'), await P.inner_text('#rutinTbl'))
        await go(P, 'jadwal'); sql(f"update dco.rutin set judul='{asli}' where id='{id_}'")
        await P.route('**/rpc/dco_rows', lambda r: asyncio.ensure_future(tunda(r)))
        async def tunda(r): await asyncio.sleep(.8); await r.continue_()
        await P.evaluate("()=>go('rutin')"); await P.wait_for_timeout(200); await P.locator('#rutinTbl [data-rt]').first.click(); await P.wait_for_timeout(1500)
        cek('Pilihan pengguna tidak tertimpa data baru', await P.locator('#rutinTbl [data-rt]:checked').count() == 1 and await P.locator('#v8Baru').count() == 1)
        await P.unroute('**/rpc/dco_rows'); await P.locator('#v8Baru').click(); await P.wait_for_timeout(900); cek('Tombol muat menampilkan data baru', asli in await P.inner_text('#rutinTbl') and await P.locator('#v8Baru').count() == 0)
        await P.evaluate("id=>call('rutinAktif',{ids:[id],on:false},true)", id_); await go(P, 'dash'); await P.evaluate("()=>{S.rtSt='nonaktif';go('rutin')}"); await P.wait_for_timeout(500); cek('Setelah simpan tidak memakai data lama', id_ in await P.evaluate("()=>S.rutin.filter(r=>rtStatus(r)==='berakhir'||rtStatus(r)==='nonaktif').map(r=>r.id).join()"))
        await P.evaluate("id=>call('rutinAktif',{ids:[id],on:true},true)", id_)
        # dua pengguna: toko mencentang, SPV melihatnya
        await go(T, 'pr_WEEKLY_SALES'); await T.fill('[data-pr-field=reason]', 'Isian sedang diketik'); await T.wait_for_timeout(1200); cek('Isian laporan yang diketik tetap ada', await T.input_value('[data-pr-field=reason]') == 'Isian sedang diketik')
        await P.evaluate('()=>logout()'); await P.wait_for_timeout(300); await P.fill('#lUser', 'tk-btp'); await P.fill('#lPin', '1234'); await P.evaluate('()=>{login()}'); await P.wait_for_timeout(2000); cek('Ganti pengguna: hanya data toko sendiri', await P.evaluate("()=>S.me.toko===S.meta.toko[0]&&S.meta.toko.length===1&&S.tab==='ceklis'"))
        cek('Tidak ada error JavaScript', not err, err[:3]); await b.close()
    print(f'\n{n[0]}/{n[1]} lulus'); sys.exit(n[0] != n[1])
asyncio.run(main())
