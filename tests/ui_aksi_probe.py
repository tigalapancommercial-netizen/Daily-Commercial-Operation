"""Uji tombol yang mengubah data (validasi, tolak, hapus, batal, filter, export) dengan klik sungguhan, hasilnya dicek di database.
Pakai: E2E_URL=http://localhost:54321 DB=nama_db python3 tests/ui_aksi_probe.py"""
import asyncio, os, subprocess
from playwright.async_api import async_playwright
BASE = os.environ.get('E2E_URL', 'http://localhost:54321'); DB = os.environ.get('DB', 'dcotest'); n = [0, 0]
def sql(q): return subprocess.run(['psql', '-U', 'postgres', '-d', DB, '-Atqc', q], capture_output=True, text=True, check=True).stdout.strip()
def cek(nama, ok, info=''):
    n[0 if ok else 1] += 1; print('  OK  ' if ok else '  FAIL', nama, '' if ok else info, flush=True)
async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch(channel='chrome', args=['--no-sandbox']); errs = []
        async def masuk(u, w=1366, h=900):
            c = await b.new_context(timezone_id='Asia/Makassar', locale='id-ID', viewport={'width': w, 'height': h}, accept_downloads=True); p = await c.new_page(); p.on('pageerror', lambda e: errs.append(f'{u}: {str(e)[:200]}')); p.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
            await p.route('**/fonts.g*/**', lambda r: r.abort()); await p.goto(BASE); await p.fill('#lUser', u); await p.fill('#lPin', '1234'); await p.evaluate('()=>{login()}'); await p.wait_for_function('()=>window.S&&S.meta'); await p.wait_for_timeout(500)
            await p.evaluate("()=>{window.__t=[];const o=toast;toast=function(m,e){if(e===true)__t.push(m);return o.apply(this,arguments)}}"); return p
        async def go(p, t, js=''): await p.evaluate(f"async()=>{{document.querySelectorAll('.modal.on').forEach(m=>m.classList.remove('on'));go('{t}');await new Promise(r=>setTimeout(r,900));{js}}}"); await p.wait_for_timeout(900)
        async def ya(p):   # dialog konfirmasi milik aplikasi, bila ada
            await p.wait_for_timeout(250); k = await p.query_selector('.v10-mdl .v10-mdl-act button:last-child')
            if k: await k.click()
            await p.wait_for_timeout(1300)
        async def langkah(nama, f):
            try: ok, info = await f()
            except Exception as e: ok, info = False, str(e)[:350]
            cek(nama, ok, info)
        M = await masuk('master'); P = await masuk('spv'); td = await M.evaluate('()=>S.meta.today')
        semua = "setPeriode('semua');$('fToko').value='SEMUA';await refresh()"
        # ---- Rekap Masalah ----
        async def valid():
            await go(P, 'MASALAH', semua); i = await P.evaluate("()=>S.rows.find(r=>r.validasi!=='Y'&&!r.arsip).id"); await P.click(f"#tblWrap button[onclick=\"quick('{i}','validasi')\"]"); await P.wait_for_timeout(1200); a = sql(f"select validasi from dco.masalah where id='{i}'")
            await P.evaluate(f"()=>{{S.sel={{}};S.sel['{i}']=1;updBulk()}}"); await P.click('#bulk button[onclick*=batalValidasi]'); await ya(P); c = sql(f"select validasi from dco.masalah where id='{i}'"); return a == 'Y' and c == '', (i, a, c)
        await langkah('Masalah: validasi lalu batal validasi', valid)
        async def hapus():
            i = await P.evaluate("()=>S.rows.find(r=>r.validasi!=='Y'&&!r.arsip).id"); await P.click(f"#tblWrap button[onclick=\"quick('{i}','hapus')\"]"); await ya(P); return sql(f"select count(*) from dco.masalah where id='{i}'") == '0', i
        await langkah('Masalah: hapus', hapus)
        for k, q in [('terlambat', f"due_date<>'' and due_date<'{td}' and status not in ('Selesai','Dibatalkan')"), ('hariIni', f"due_date='{td}' and status not in ('Selesai','Dibatalkan')"), ('open', "status not in ('Selesai','Dibatalkan')"), ('belumValid', "status='Selesai' and validasi<>'Y'"), ('kritis', "prioritas in ('Kritis','Tinggi') and status not in ('Selesai','Dibatalkan')")]:
            async def filt(k=k, q=q):
                await P.evaluate(f"async()=>{{$('fKhusus').value='{k}';await refresh()}}"); await P.wait_for_timeout(900); a = await P.evaluate("()=>S.rows.filter(r=>!r.arsip).length"); d = int(sql('select count(*) from dco.masalah where ' + q)); return a == d, (a, d)
            await langkah(f'Masalah: filter {k} sesuai database', filt)
        async def bocor():
            v = int(sql('select count(*) from dco.visit')); await P.evaluate("()=>{$('fStatus').value='Open';$('fVal').value='Y';$('fKhusus').value='terlambat';$('fQ').value=''}"); await go(P, 'visit', "setPeriode('semua');await refresh()"); a = await P.evaluate('()=>S.visits.length'); await P.evaluate("()=>resetFilter()"); return a == v, (a, v)
        await langkah('Filter Rekap Masalah tidak ikut menyaring Visiting', bocor)
        # ---- DSO ----
        async def dso():
            sql("update dco.dso set validasi='' where id in (select id from dco.dso order by tanggal desc limit 3)"); i = sql("select id from dco.dso order by tanggal desc limit 1")
            await P.evaluate("()=>goWith('dso',{riwayat:1,st:'menunggu',toko:'SEMUA'})"); await P.wait_for_timeout(1300); r = []
            for v, h in [('Rejected', 'Rejected'), ('Approved', 'Approved'), ('', '')]:
                await P.evaluate("(i)=>openDso?openDso(S.rows.findIndex(r=>r.id===i)):0", i) if await P.evaluate("()=>typeof openDso==='function'") else None
                await P.evaluate("([i,v])=>{let k=$('dsKetSpv');if(!k){k=document.createElement('input');k.id='dsKetSpv';document.body.appendChild(k)}k.value='alasan';dsoVal(i,v)}", [i, v]); await P.wait_for_timeout(1300); r.append(sql(f"select validasi from dco.dso where id='{i}'") == h)
            return all(r), (i, r)
        await langkah('DSO: tolak, approve, batalkan validasi', dso)
        # ---- Checklist SPV ----
        async def ck():
            t = sql(f"select toko||'|'||id from dco.ceklis where tanggal='{td}' and status='Selesai' limit 1")
            if not t: sql(f"insert into dco.ceklis(id,tanggal,toko,rutin_id,judul,status) values ('CK-900001','{td}','MAMU GOWA','RT-0001','x','Selesai')"); t = 'MAMU GOWA|CK-900001'
            tk, i = t.split('|'); sql(f"update dco.ceklis set validasi='' where id='{i}'"); await go(P, 'ceklis', f"$('ckToko').value='{tk}';await loadCeklis()"); x = await P.evaluate("(i)=>S.ckRows.findIndex(r=>r.id===i)", i)
            await P.click(f"button[onclick=\"ckValid({x},'validasi')\"]"); await P.wait_for_timeout(900); a = sql(f"select validasi from dco.ceklis where id='{i}'"); await P.click(f"button[onclick=\"ckValid({x},'batalValidasi')\"]"); await P.wait_for_timeout(900); return a == 'Y' and sql(f"select validasi from dco.ceklis where id='{i}'") == '', (t, x, a)
        await langkah('Checklist: validasi lalu batal', ck)
        # ---- Visiting, Issue Visit ----
        async def visit():
            i = sql("select id from dco.visit order by _seq desc limit 1"); sql(f"update dco.visit set validasi='' where id='{i}'"); await go(M, 'visit', semua); await M.wait_for_timeout(600); k = await M.evaluate("(i)=>S.visits.findIndex(v=>v.id===i)", i)
            await M.evaluate(f"()=>openVisit({k},true)"); await M.wait_for_timeout(900); await M.evaluate("()=>visitVal(true)"); await M.wait_for_timeout(1300); a = sql(f"select validasi from dco.visit where id='{i}'"); await go(M, 'visit', semua); await M.evaluate(f"()=>openVisit({k},true)"); await M.evaluate("()=>visitVal(false)"); await M.wait_for_timeout(1300)
            c = sql(f"select validasi from dco.visit where id='{i}'"); await go(M, 'visit', semua); await M.evaluate("(i)=>hapusVisit(i)", i); await ya(M); d = sql(f"select count(*) from dco.visit where id='{i}'"); return (a, c, d) == ('Approved', '', '0'), (i, a, c, d)
        await langkah('Visiting: approve, batalkan, hapus', visit)
        async def isv():
            i = sql("select id from dco.visit_issue where validasi='' order by _seq desc limit 1"); sql(f"update dco.visit_issue set status='Selesai',action='a',pic='p',due_date='{td}' where id='{i}'"); await go(P, 'issues'); await P.evaluate("async()=>{['iPeriode','issPeriode'].forEach(x=>{if($(x))$(x).value='semua'});await loadIssues()}")
            k = await P.evaluate("(i)=>S.issues.findIndex(v=>v.id===i)", i)
            if k < 0: return False, ('issue tidak tampil', i, await P.evaluate('()=>JSON.stringify(issueFilter())'))
            await P.evaluate(f"()=>issueValidate({k})"); await ya(P); return sql(f"select validasi from dco.visit_issue where id='{i}'") == 'Y', i
        await langkah('Issue Visit: validasi', isv)
        # ---- Jadwal, Issue SPV ----
        async def jd():
            await go(P, 'jadwal'); await P.evaluate("()=>{openJadwal(null,S.meta.today);$('g_toko').value=S.meta.toko[3];$('g_agenda').value='hapus saya';$('gSave').click()}"); await P.wait_for_timeout(1300); i = sql("select id from dco.jadwal where agenda='hapus saya'")
            await P.evaluate("(i)=>openJadwal(S.jadwal.findIndex(j=>j.id===i))", i); await P.click('#gExtra button.g'); await P.wait_for_timeout(1300); a = sql(f"select status from dco.jadwal where id='{i}'"); await P.evaluate("(i)=>openJadwal(S.jadwal.findIndex(j=>j.id===i))", i); await P.click('#gExtra button.r'); await ya(P); return a == 'Selesai' and sql(f"select count(*) from dco.jadwal where id='{i}'") == '0', (i, a)
        await langkah('Jadwal: buat, tandai selesai, hapus', jd)
        async def isu():
            await go(P, 'isu'); await P.evaluate("()=>{v10IsuForm();$('iToko').value='SEMUA';$('iIssue').value='hapus isu';v10IsuSave()}"); await P.wait_for_timeout(1300); i = sql("select id from dco.issue where issue='hapus isu'"); await P.evaluate("(i)=>v10IsuDel(S.isu.rows.findIndex(r=>r.id===i))", i); await ya(P); return bool(i) and sql(f"select count(*) from dco.issue where id='{i}'") == '0', i
        await langkah('Issue SPV: buat lalu hapus', isu)
        async def rt():
            await go(P, 'rutin'); await P.evaluate("()=>{openRutin();$('r_judul').value='hapus rutin';saveRutin()}"); await P.wait_for_timeout(1300); i = sql("select id from dco.rutin where judul='hapus rutin'"); await P.click(f"#rutinTbl button[onclick=\"rtAktif(['{i}'],false)\"]"); await ya(P); a = sql(f"select aktif from dco.rutin where id='{i}'")
            await P.evaluate("()=>{S.rtSt='nonaktif';renderRutin()}"); await P.click(f"#rutinTbl button[onclick=\"hapusRutin('{i}')\"]"); await ya(P); return a == 'N' and sql(f"select count(*) from dco.rutin where id='{i}'") == '0', (i, a)
        await langkah('Daily Routine: buat, nonaktifkan, hapus (SPV)', rt)
        # ---- Export tiap menu ----
        for t in ['MASALAH', 'ceklis', 'dso', 'visit', 'issues', 'jadwal', 'rutin', 'isu', 'galeri', 'analitik', 'dash', 'set', 'pr_WEEKLY_SALES']:
            async def ex(t=t):
                await go(M, t, semua if t in ('MASALAH', 'visit') else ''); await M.evaluate('()=>{__t=[];document.querySelectorAll(".v10-mdl").forEach(x=>x.remove())}'); await M.click('#topExport'); await M.wait_for_timeout(2200); g = await M.evaluate('()=>__t'); k = await M.query_selector('.v10-mdl [data-k=xlsx]')
                if not k: return bool(g) and 'Tidak ada' in g[0], g or 'jendela export tidak muncul'
                async with M.expect_download(timeout=15000) as d: await k.click()
                return (await d.value).suggested_filename.endswith('.xlsx') and not await M.evaluate('()=>__t'), await M.evaluate('()=>__t')
            await langkah(f'Export menu {t}', ex)
        cek('Tidak ada error JavaScript', not errs, errs); await b.close()
    print(f'\n{n[0]}/{sum(n)} lulus'); raise SystemExit(1 if n[1] else 0)
asyncio.run(main())
