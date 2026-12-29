"""Uji isi formulir lewat layar: setiap kolom diganti, disimpan dengan tombolnya, dibuka lagi, lalu dibandingkan.
Pakai: E2E_URL=http://localhost:54321 DB=nama_db python3 tests/ui_forms_probe.py"""
import asyncio, json, os, subprocess
from playwright.async_api import async_playwright
BASE = os.environ.get('E2E_URL', 'http://localhost:54321'); DB = os.environ.get('DB', 'dcotest'); n = [0, 0]
def sql(q): return subprocess.run(['psql', '-U', 'postgres', '-d', DB, '-Atqc', q], capture_output=True, text=True, check=True).stdout.strip()
def cek(nama, ok, info=''):
    n[0 if ok else 1] += 1; print('  OK  ' if ok else '  FAIL', nama, '' if ok else info, flush=True)
LIB = """()=>{window.__vis=(e)=>e.offsetParent!==null&&!e.disabled&&!e.readOnly;
 window.__baca=(sel)=>{const o={};document.querySelectorAll(sel+' input,'+sel+' select,'+sel+' textarea').forEach(e=>{if(!e.id||!__vis(e)||['file','checkbox','radio','password'].includes(e.type))return;o[e.id]=e.value;});return o;};
 window.__isi=(sel,kecuali,v)=>{const ids=Object.keys(__baca(sel)).filter(i=>!kecuali.includes(i));ids.forEach((id,k)=>{const e=document.getElementById(id);if(!e)return;let x;
   if(id in v)x=v[id];else if(e.tagName==='SELECT'){const o=[...e.options].map(z=>z.value).filter(z=>z&&z!==e.value);if(!o.length)return;x=o[o.length-1];}
   else if(e.type==='number')x=String((+e.value||0)+1);else if(e.type==='date')x=addDays(S.meta.today,2);else if(e.type==='time')x=e.value.slice(0,2)+':17';else if(e.type==='email')x='uji@contoh.id';else x='Uji '+id+' "a" & <b> \\'x\\'';
   e.value=x;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));});return __baca(sel);};}"""
async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch(channel='chrome', args=['--no-sandbox']); errs = []
        async def masuk(u, w=1366, h=900):
            c = await b.new_context(timezone_id='Asia/Makassar', locale='id-ID', viewport={'width': w, 'height': h}, accept_downloads=True); p = await c.new_page(); p.on('pageerror', lambda e: errs.append(f'{u}: {str(e)[:200]}')); p.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
            await p.route('**/fonts.g*/**', lambda r: r.abort()); await p.goto(BASE); await p.fill('#lUser', u); await p.fill('#lPin', '1234'); await p.evaluate('()=>{login()}')
            await p.wait_for_function('()=>window.S&&S.meta'); await p.evaluate(LIB); await p.wait_for_timeout(500)
            await p.evaluate("()=>{window.__t=[];const o=toast;toast=function(m,e){__t.push([m,e]);return o.apply(this,arguments)}}"); return p
        async def putar(p, nama, buka, sel, simpan, lagi=None, kecuali=(), v=None, abaikan=()):
            """isi -> simpan -> buka lagi -> bandingkan"""
            try:
                await p.evaluate(buka); await p.wait_for_timeout(500); await p.evaluate('()=>{__t=[]}'); a = await p.evaluate('([s,k,v])=>__isi(s,k,v)', [sel, list(kecuali), v or {}])
                await p.evaluate(simpan); await p.wait_for_timeout(1300); t = await p.evaluate('()=>__t'); galat = [x[0] for x in t if x[1] is True]
                await p.evaluate(lagi or buka); await p.wait_for_timeout(700); c = await p.evaluate('(s)=>__baca(s)', sel)
                beda = {k: (a[k], c.get(k)) for k in a if k not in abaikan and a[k] != c.get(k)}; cek(f'{nama} ({len(a)} kolom)', len(a) > 0 and not beda and not galat, json.dumps({'beda': beda, 'galat': galat}, ensure_ascii=False)[:600])
            except Exception as e: cek(nama, False, str(e)[:300])
        M = await masuk('master'); td = await M.evaluate('()=>S.meta.today')
        go = lambda t: f"async()=>{{document.querySelectorAll('.modal.on').forEach(m=>m.classList.remove('on'));go('{t}');await new Promise(r=>setTimeout(r,900))}}"
        # ---- Daily Routine ----
        await M.evaluate(go('rutin')); idx = "S.rutin.findIndex(r=>r.id==='RT-0001')"
        for f in ['Harian', 'Mingguan', 'Periodik', 'Bulanan', 'Tahunan']:
            pilih = {'Mingguan': "document.querySelectorAll('#r_hari label')[2].click()", 'Bulanan': "document.querySelectorAll('#r_hari label')[14].click()", 'Tahunan': "document.querySelector('#r_thn input').value='17'"}.get(f, '')
            await M.evaluate(f"()=>{{openRutin({idx});$('r_judul').value='Judul diketik';S.rt.frekuensi='{f}';rtSync();renderRutinForm();{pilih}}}")
            cek(f'Routine {f}: judul tidak hilang saat frekuensi diganti', await M.input_value('#r_judul') == 'Judul diketik')
            await putar(M, f'Routine {f}', '()=>1', '#mRutin', '()=>saveRutin()', f"async()=>{{await new Promise(r=>setTimeout(r,500));openRutin({idx})}}", v={'r_aktif': 'Y', 'r_mulai': td}); await M.evaluate("()=>closeM('mRutin')")
        await putar(M, 'Routine Nonaktif lewat form', f'()=>openRutin({idx})', '#mRutin', '()=>saveRutin()', f"async()=>{{await new Promise(r=>setTimeout(r,500));openRutin({idx})}}", v={'r_aktif': 'N', 'r_mulai': td, 'r_akhir': ''}, abaikan=['r_akhir'])
        cek('Routine tersimpan Nonaktif di database', sql("select aktif from dco.rutin where id='RT-0001'") == 'N'); await M.evaluate("()=>closeM('mRutin')")
        # periode selesai: berhenti sendiri tanpa disentuh, hari sebelumnya tetap ada
        kemarin = await M.evaluate("()=>addDays(S.meta.today,-1)"); sql(f"update dco.rutin set aktif='Y',frekuensi='Harian',hari='',mulai='',toko='SEMUA',akhir='{kemarin}' where id='RT-0002'"); await M.evaluate(go('rutin'))
        cek('Lewat tanggal berakhir: masuk tab Periode selesai', await M.evaluate("()=>rtStatus(S.rutin.find(r=>r.id==='RT-0002'))==='berakhir'&&!document.querySelector('#rutinTbl [data-rt=\"RT-0002\"]')"))
        ada = "async(t)=>JSON.parse(await __dcoApi('ceklisHari',{tanggal:t,toko:S.meta.toko[0]},S.me.token)).data.some(r=>r.rutinId==='RT-0002')"
        cek('Tidak muncul di checklist hari ini, tetap ada di hari terakhirnya', not await M.evaluate(ada, td) and await M.evaluate(ada, kemarin))
        await M.evaluate("()=>rtAktif(['RT-0003','RT-0004'],false)"); await M.click('.v10-mdl button:has-text("Nonaktifkan")'); await M.wait_for_timeout(1300); cek('Nonaktifkan beberapa sekaligus', sql(f"select count(*) from dco.rutin where id in ('RT-0003','RT-0004') and aktif='N' and akhir='{kemarin}'") == '2')
        await M.evaluate("()=>rtAktif(['RT-0003'],true)"); await M.click('.v10-mdl button:has-text("Aktifkan")'); await M.wait_for_timeout(1300); cek('Aktifkan lagi', sql("select aktif||akhir from dco.rutin where id='RT-0003'") == 'Y')
        tr = await M.evaluate("async()=>{const t=JSON.parse(await __dcoApi('tracking',{from:addDays(S.meta.today,-6),to:S.meta.today,toko:'SEMUA'},S.me.token)).data;return Object.values(t.grid).every(g=>Object.values(g).every(d=>d.ckDone<=d.ckTot))}"); cek('Skor checklist tidak lebih dari 100% setelah routine dimatikan', tr)
        await M.evaluate("()=>{S.rtSt='berakhir';renderRutin();openRutin(S.rutin.findIndex(r=>r.id==='RT-0002'));$('r_akhir').value='';S.rt.aktif='Y';saveRutin()}"); await M.wait_for_timeout(1200); cek('Diperpanjang lewat Edit', sql("select aktif||akhir from dco.rutin where id='RT-0002'") == 'Y')
        # ---- Rekap Masalah ----
        await M.evaluate(go('MASALAH')); await M.evaluate("()=>{setPeriode('semua');refresh()}"); await M.wait_for_timeout(900); i = await M.evaluate("()=>S.rows.filter(r=>r.validasi!=='Y'&&!r.arsip)[0].id")
        await putar(M, 'Rekap Masalah ubah', f"()=>openForm('{i}')", '#mForm', '()=>saveForm()', v={'f_status': 'On Progress', 'f_progress': '55', 'f_tglSelesai': ''}); await M.evaluate("()=>closeM('mForm')")
        await M.evaluate(f"()=>{{S.sel={{}};bulk('status',['{i}'],'Selesai')}}"); await M.wait_for_timeout(1200); await M.evaluate(f"()=>bulk('status',['{i}'],'Open')"); await M.wait_for_timeout(1200)
        cek('Ubah status massal Selesai lalu Open: tanggal selesai & progress ikut kembali', sql(f"select status||'|'||tgl_selesai||'|'||(progress::text='100') from dco.masalah where id='{i}'") == 'Open||false', sql(f"select status,tgl_selesai,progress from dco.masalah where id='{i}'"))
        sql(f"update dco.masalah set kategori='Kategori Lama', status='Status Lama' where id='{i}'"); await M.evaluate('()=>refresh()'); await M.wait_for_timeout(900); await M.evaluate(f"()=>{{openForm('{i}');saveForm()}}"); await M.wait_for_timeout(1200)
        cek('Kategori yang sudah dihapus dari daftar tidak hilang saat data diedit', sql(f"select kategori from dco.masalah where id='{i}'") == 'Kategori Lama', sql(f"select kategori,status from dco.masalah where id='{i}'")); sql(f"update dco.masalah set status='Open' where id='{i}'")
        # ---- Jadwal ----
        await M.evaluate(go('jadwal')); await M.evaluate("()=>{openJadwal(null,S.meta.today);$('g_toko').value=S.meta.toko[1];$('g_agenda').value='uji jadwal';$('gSave').click()}"); await M.wait_for_timeout(1300)
        j = "()=>openJadwal(S.jadwal.findIndex(x=>/uji jadwal|Uji g_agenda/.test(x.agenda)))"
        await putar(M, 'Jadwal visit ubah', j, '#mGen', "()=>$('gSave').click()", v={'g_tanggal': td, 'g_jamMulai': '08:15', 'g_jamSelesai': '10:45'}); await M.evaluate("()=>closeM('mGen')")
        # ---- Issue SPV ----
        await M.evaluate(go('isu')); await M.evaluate("()=>{v10IsuForm();$('iToko').value=S.meta.toko[0];$('iIssue').value='isu uji';v10IsuSave()}"); await M.wait_for_timeout(1200)
        isu = "()=>{if($('v10IsuMdl'))$('v10IsuMdl').remove();v10IsuForm(0)}"
        await putar(M, 'Issue SPV ubah', isu, '#v10IsuMdl', '()=>v10IsuSave()', v={'iTgl': td, 'iStatus': 'On Progress'}); await M.evaluate("()=>$('v10IsuMdl').remove()")
        # ---- Visiting & Issue Visit ----
        await M.evaluate(go('visit')); await M.evaluate("""()=>{openVisit();const v=S.vis;v.toko=S.meta.toko[2];v.leader='Leader uji';S.meta.visitDef.filter(d=>d.aktif!=='N').forEach((d,i)=>{v.jawaban[d.id]=i?'Sesuai':'Tidak Sesuai'});
          ensureVisitIssueRows(v);Object.assign(v.issuesList[0],{action:'aksi',pic:'Ari',dueDate:addDays(S.meta.today,3)});v.catatan={A:'catatan A'};saveVisit()}"""); await M.wait_for_timeout(1800)
        vid = sql("select id from dco.visit where leader='Leader uji' order by _seq desc limit 1"); cek('Visiting baru tersimpan beserta issue', vid and sql(f"select count(*) from dco.visit_issue where visit_id='{vid}'") == '1', vid)
        await M.evaluate(go('issues')); await M.wait_for_timeout(500)
        await putar(M, 'Issue Visit tindak lanjut', f"()=>{{const i=S.issues.findIndex(x=>x.visitId==='{vid}');editVisitIssue(i)}}", '#mGen', "()=>$('gSave').click()", v={'g_status': 'On Progress'}); await M.evaluate("()=>closeM('mGen')")
        sql(f"update dco.visit_issue set status='Selesai', validasi='Y' where visit_id='{vid}'")
        P = await masuk('spv'); await P.evaluate(go('visit')); await P.evaluate(f"()=>openVisit(S.visits.findIndex(x=>x.id==='{vid}'))"); await P.wait_for_timeout(1200); await P.evaluate("()=>{S.vis.keterangan='diubah SPV';__t=[];saveVisit()}"); await P.wait_for_timeout(1500)
        cek('SPV tetap bisa ubah visit yang salah satu issue-nya sudah divalidasi', sql(f"select keterangan from dco.visit where id='{vid}'") == 'diubah SPV' and not [x for x in await P.evaluate('()=>__t') if x[1] is True], await P.evaluate('()=>__t'))
        cek('Issue yang sudah divalidasi tidak berubah', sql(f"select validasi||status from dco.visit_issue where visit_id='{vid}'") == 'YSelesai')
        # ---- Pengaturan ----
        async def tab(t): await M.evaluate(f"async()=>{{document.querySelectorAll('.modal.on').forEach(m=>m.classList.remove('on'));S.setTab='{t}';go('set');await refresh();await new Promise(r=>setTimeout(r,700))}}")
        await tab('umum'); lagi = "async()=>{await refresh();S.setTab='umum';renderSet();await new Promise(r=>setTimeout(r,300))}"
        kartu = await M.evaluate("()=>[...document.querySelectorAll('#setBody .card')].filter(c=>c.querySelector('button.p')&&c.querySelector('input,textarea,select')).map((c,i)=>{c.id=c.id||'kartu'+i;return c.id+'|'+c.querySelector('h3').textContent})")
        for k in kartu:
            kid, judul = k.split('|', 1); tag = "()=>{[...document.querySelectorAll('#setBody .card')].filter(c=>c.querySelector('button.p')&&c.querySelector('input,textarea,select')).forEach((c,i)=>{c.id=c.id||'kartu'+i})}"
            await M.evaluate(tag); ada = await M.evaluate(f"()=>Object.keys(__baca('#{kid}')).length")
            if not ada: continue
            v = {'c_kat': 'Operasional, Uji baru', 'c_pri': 'Rendah, Sedang, Tinggi, Kritis', 'c_sts': 'Open, On Progress, Pending, Selesai, Dibatalkan'}
            await putar(M, 'Pengaturan ' + judul.strip(), tag, '#' + kid, f"()=>document.querySelector('#{kid} button.p').click()", f"async()=>{{await ({lagi})();({tag})()}}", v=v)
            await M.evaluate(f"()=>new Promise(r=>{{location.hash='';r()}})")
        for t, tipe, daftar in [('dso', 'FORM_DEF', 'formDef'), ('visit', 'VISIT_DEF', 'visitDef')]:
            await tab(t); i = await M.evaluate(f"()=>S.meta.{daftar}[0].id"); await putar(M, 'Item ' + t, f"()=>editDef('{tipe}','{i}')", '#mGen', "()=>$('gSave').click()", kecuali=['g_kode']); await M.evaluate("()=>closeM('mGen')")
            cek(f'Item {t} bisa dinonaktifkan', sql(f"select aktif from dco.{tipe.lower()} where id='{i}'") == 'N'); await M.evaluate(f"()=>{{editDef('{tipe}');$('g_label').value='Item uji';$('gSave').click()}}"); await M.wait_for_timeout(1200)
            cek(f'Item {t} baru tersimpan', sql(f"select count(*) from dco.{tipe.lower()} where label='Item uji'") == '1'); baru = sql(f"select id from dco.{tipe.lower()} where label='Item uji'"); await M.evaluate(f"()=>hapusDef('{tipe}','{baru}')"); await M.wait_for_timeout(900)
            if await M.query_selector('.v10-mdl button.r, .v10-mdl button.p'): await M.evaluate("()=>document.querySelector('.v10-mdl .v10-mdl-act button:last-child').click()"); await M.wait_for_timeout(900)
            cek(f'Item {t} bisa dihapus', sql(f"select count(*) from dco.{tipe.lower()} where id='{baru}'") == '0')
        await tab('user'); u = "()=>editUser(S.meta.users.findIndex(x=>x.username==='tk-gowa'||x.toko==='MAMU GOWA'))"; await putar(M, 'User ubah', u, '#mGen', "()=>$('gSave').click()", kecuali=['g_username', 'g_pin', 'g_role', 'g_toko']); await M.evaluate("()=>closeM('mGen')")
        await M.evaluate("()=>{editUser();$('g_username').value='uji.spv';$('g_nama').value='SPV Uji';$('g_pin').value='4321';$('g_role').value='SPV';$('gSave').click()}"); await M.wait_for_timeout(1300); cek('User SPV baru', sql("select role||'|'||toko from dco.users where username='uji.spv'") in ('SPV|SEMUA', 'SPV|'), sql("select role||'|'||toko from dco.users where username='uji.spv'"))
        cek('User baru bisa login', '"ok": true' in sql("select public.dco_login('uji.spv','4321')")); await M.evaluate("()=>hapusUser('uji.spv')"); await M.wait_for_timeout(1000); cek('User bisa dihapus', sql("select count(*) from dco.users where username='uji.spv'") == '0')
        await tab('toko'); k = await M.evaluate("()=>S.meta.tokoAll.length-1"); nm = await M.evaluate(f"()=>S.meta.tokoAll[{k}].nama"); await M.evaluate(f"()=>{{$('ta{k}').value='Area Uji';$('tk{k}').value='N';$('tk{k}').closest('tr').querySelector('button').click()}}"); await M.wait_for_timeout(1300)
        cek('Toko bisa dinonaktifkan & area tersimpan', sql(f"select aktif||area from dco.toko where nama='{nm}'") == 'NArea Uji'); cek('Toko nonaktif hilang dari pilihan', await M.evaluate("(n)=>!S.meta.toko.includes(n)", nm)); sql(f"update dco.toko set aktif='Y' where nama='{nm}'")
        # ---- STORE ----
        T = await masuk('tk-btp', 390, 844); await T.evaluate(go('MASALAH')); await T.evaluate("()=>{openForm();$('f_masalah').value='Lapor dari HP';const k=$('f_kategori');k.value=k.options[1].value;saveForm()}"); await T.wait_for_timeout(1300)
        ms = sql("select id from dco.masalah where masalah='Lapor dari HP'"); cek('Store: lapor masalah', bool(ms), await T.evaluate('()=>__t'))
        if ms: await T.evaluate("()=>{setPeriode('semua');refresh()}"); await T.wait_for_timeout(900); await putar(T, 'Store: ubah masalah', f"()=>openForm('{ms}')", '#mForm', '()=>saveForm()', v={'f_status': 'On Progress', 'f_progress': '30', 'f_tglSelesai': '', 'f_tanggal': td})
        await T.evaluate(go('ceklis')); ck = await T.evaluate("()=>S.ckRows.length&&Math.max(0,S.ckRows.findIndex(r=>r.status!=='Selesai'&&r.validasi!=='Y'))"); await T.evaluate("(i)=>{if(S.ckRows[i].status==='Selesai')ckToggle(i)}", ck); await T.wait_for_timeout(700); await T.evaluate(f"()=>ckToggle({ck})"); await T.wait_for_timeout(700); await T.evaluate(f"()=>ckNote({ck},'catatan uji')"); await T.wait_for_timeout(700); await T.evaluate('()=>loadCeklis()'); await T.wait_for_timeout(700)
        cek('Store: centang & catatan checklist', await T.evaluate("()=>S.ckRows.some(r=>r.status==='Selesai'&&r.catatan==='catatan uji')"))
        await T.evaluate("()=>{openPin();$('pOld').value='1234';$('pNew').value='7788';gantiPin()}"); await T.wait_for_timeout(1200); await T.evaluate(go('ceklis')); cek('Ganti PIN lalu tetap bisa bekerja', await T.evaluate("()=>S.ckRows.length>0") and '"ok": true' in sql("select public.dco_login('tk-btp','7788')"), await T.evaluate('()=>__t'))
        cek('Tidak ada error JavaScript', not errs, errs); await b.close()
    print(f'\n{n[0]}/{sum(n)} lulus'); raise SystemExit(1 if n[1] else 0)
asyncio.run(main())
