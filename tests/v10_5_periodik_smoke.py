#!/usr/bin/env python3
"""v10.5 Laporan Periodik — uji browser dengan API tiruan (tanpa Supabase produksi).
Memeriksa: menu tampil untuk Store/SPV/Master, 4 form (Weekly Sales, Monthly Sales, Weekly Genset, Monthly APAR),
Reason Pencapaian wajib, achievement otomatis, unggah foto, kirim, tab Kepatuhan / Reason / Riwayat, detail, validasi,
kartu dashboard, dan tidak ada error JavaScript. Jalankan: python3 tests/v10_5_periodik_smoke.py"""
import asyncio, importlib.util, json, os
from pathlib import Path
from playwright.async_api import async_playwright
ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('v10', ROOT / 'tests' / 'v10_ui_smoke.py'); old = importlib.util.module_from_spec(spec); spec.loader.exec_module(old)
FAKE = old.FAKE
CHROME = os.environ.get('CHROME', '/usr/bin/chromium')
import io
from PIL import Image
_b = io.BytesIO(); Image.new('RGB', (40, 30), (200, 60, 60)).save(_b, 'PNG'); PNG = _b.getvalue()

PERIOD_MOCK = r'''(role)=>{
  const STORE='TIGALAPANKAOS BTP';
  S.me={role,username:role.toLowerCase(),nama:'Test '+role,token:'mock',toko:role==='STORE'?STORE:'SEMUA'};
  window.__pr={rows:[],writes:[],validations:[]};
  const base=__dcoApi;
  const wk=(s)=>{const d=new Date(s+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));return d.toISOString().slice(0,10);};
  window.__dcoApi=async(a,x,t)=>{
    const ok=(data)=>JSON.stringify({ok:true,data});
    if(a==='periodList'){let r=__pr.rows.filter(z=>(!x.type||x.type==='SEMUA'||z.report_type===x.type)&&(!x.toko||x.toko==='SEMUA'||z.toko===x.toko)
        &&(!x.from||z.period_start>=x.from)&&(!x.to||z.period_start<=x.to)&&(!x.status||z.validation_status===x.status));
      if(role==='STORE')r=r.filter(z=>z.toko===STORE);return ok({rows:r,total:r.length,hasMore:false});}
    if(a==='periodSubmit'){__pr.writes.push(JSON.parse(JSON.stringify(x)));
      const start=x.type.startsWith('WEEKLY')?wk(x.date):x.date.slice(0,8)+'01';
      const toko=role==='STORE'?STORE:x.toko;
      let r=__pr.rows.find(z=>z.report_type===x.type&&z.toko===toko&&z.period_start===start);
      if(!r){r={id:'00000000-0000-0000-0000-00000000000'+__pr.rows.length,report_type:x.type,toko,period_start:start,period_end:x.date,period_key:start,report_date:x.date};__pr.rows.push(r);}
      Object.assign(r,{payload:x.payload,evidence:x.evidence,validation_status:'Pending',validation_note:'',validated_by:'',submitted_by:S.me.username,submitted_at:'2026-11-12T03:00:00Z'});
      return ok(r);}
    if(a==='periodValidate'){__pr.validations.push(x);const r=__pr.rows.find(z=>z.id===x.id);if(r){r.validation_status=x.action;r.validation_note=x.note;r.validated_by=S.me.username;}return ok(r);}
    if(a==='periodSummary'){const stores=role==='STORE'?[STORE]:S.meta.toko;const items=[];
      stores.forEach(tk=>['WEEKLY_SALES','WEEKLY_GENSET','MONTHLY_SALES','MONTHLY_APAR'].forEach(ty=>{const td=S.meta.today,start=ty.startsWith('WEEKLY')?wk(td):td.slice(0,8)+'01';
        const r=__pr.rows.find(z=>z.report_type===ty&&z.toko===tk&&z.period_start===start);
        items.push({toko:tk,type:ty,periodKey:start,periodStart:start,periodEnd:start,status:r?(r.validation_status==='Approved'?'Selesai':r.validation_status==='Rejected'?'Perlu Revisi':'Menunggu Validasi'):'Belum Submit',id:r&&r.id,achievement:r&&r.payload&&r.payload.achievement});}));
      return ok({items});}
    return base(a,x,t);
  };
  boot();
}'''

async def run():
    errors = []; checks = []
    async with async_playwright() as pw:
        b = await pw.chromium.launch(executable_path=CHROME, headless=True, args=['--no-sandbox'])
        for role, width in [('STORE', 390), ('SPV', 1280), ('MASTER', 1280)]:
            c = await b.new_context(viewport={'width': width, 'height': 900})
            p = await c.new_page(); p.on('pageerror', lambda e: errors.append(role + ': ' + str(e)))
            p.on('dialog', lambda d: asyncio.ensure_future(d.dismiss()))
            await p.add_init_script(FAKE)
            await p.route('**/*', lambda r: r.fulfill(status=200, content_type='application/javascript', body='') if r.request.url.endswith('/src/main.js') else r.continue_())
            await p.set_content((ROOT / 'index.html').read_text(encoding='utf-8'), wait_until='domcontentloaded')
            await p.evaluate(FAKE)
            await p.evaluate(PERIOD_MOCK, role)
            await p.wait_for_function('()=>S.meta&&S.meta.toko&&S.meta.toko.length>0')
            nav = '#bnav' if width < 900 else '#sideNav'
            assert await p.locator(nav + ' button[data-t="period"]').count() == 1, role + ' menu Laporan Periodik tidak ada'
            await p.locator(nav + ' button[data-t="period"]').click()
            await p.wait_for_function('()=>document.querySelector("#prContent .pr-form-head")!==null')
            assert await p.evaluate("()=>!$('pPeriod').classList.contains('hid')&&$('pDash').classList.contains('hid')")
            checks.append(role + ':menu')

            # 4 jenis laporan
            for kind in ['WEEKLY_SALES', 'MONTHLY_SALES', 'WEEKLY_GENSET', 'MONTHLY_APAR']:
                await p.locator('#prType').select_option(kind)
                await p.wait_for_function('(k)=>S.pr.type===k&&document.querySelector("#prContent .pr-form-head")', arg=kind)
            checks.append(role + ':4_form')

            # Genset: 8 poin saat "Ada Genset", 0 saat "Tidak ada Genset"
            await p.locator('#prType').select_option('WEEKLY_GENSET')
            await p.wait_for_function('()=>document.querySelector("#prContent [data-pr-field=has_genset]")')
            await p.locator('#prContent select[data-pr-field=has_genset]').select_option('Ada Genset')
            assert await p.locator('#prContent .pr-check').count() == 8
            # submit tanpa foto harus ditolak di aplikasi
            await p.locator('#prContent select[data-pr-field=physical_status]').select_option('OK')
            await p.evaluate('()=>submitPeriodReport()')
            assert await p.evaluate('()=>__pr.writes.length') == 0
            await p.locator('#prContent select[data-pr-field=has_genset]').select_option('Tidak ada Genset')
            assert await p.locator('#prContent .pr-check').count() == 0
            await p.evaluate('()=>submitPeriodReport()')
            await p.wait_for_function('()=>__pr.writes.length===1')
            w = await p.evaluate('()=>__pr.writes[0]')
            assert w['payload']['has_genset'] == 'Tidak ada Genset' and 'physical_status' not in w['payload'], w
            checks.append(role + ':genset')

            # Weekly Sales: Reason wajib, achievement otomatis
            await p.locator('#prType').select_option('WEEKLY_SALES')
            await p.wait_for_function('()=>document.querySelector("#prContent [data-pr-field=target]")')
            await p.locator('#prContent [data-pr-field=target]').fill('150000000')
            await p.locator('#prContent [data-pr-field=actual]').fill('138000000')
            assert await p.locator('#prContent [data-pr-field=achievement]').input_value() == '92', 'achievement otomatis'
            assert 'Hampir' in await p.locator('#prAchSt').inner_text()
            await p.locator('#prContent [data-pr-field=issues]').fill('NIHIL')
            await p.locator('#prContent [data-pr-field=followup]').fill('NIHIL')
            await p.evaluate('()=>submitPeriodReport()')
            await p.wait_for_timeout(150)
            assert await p.evaluate('()=>__pr.writes.length') == 1, 'tanpa reason tidak boleh terkirim'
            await p.locator('#prContent select[data-pr-field=reason_category]').select_option('Traffic / pengunjung')
            await p.locator('#prContent [data-pr-field=reason]').fill('Traffic turun karena hujan, konversi bagus berkat bundling')
            # unggah foto bukti sales (galeri)
            await p.locator('#prContent [data-ev=sales_report] input[accept="image/*"][multiple]').set_input_files(files=[{'name': 'a.png', 'mimeType': 'image/png', 'buffer': PNG}])
            await p.wait_for_function('()=>v10Ids(S.pr.form.evidence.sales_report).length===1')
            await p.evaluate('()=>submitPeriodReport()')
            await p.wait_for_function('()=>__pr.writes.length===2')
            w = await p.evaluate('()=>__pr.writes[1]')
            assert w['payload']['target'] == '150000000' and w['payload']['achievement'] == '92' and w['payload']['achievement_status'] == 'Hampir tercapai', w['payload']
            assert w['payload']['reason_category'] == 'Traffic / pengunjung' and w['evidence']['sales_report'], w
            assert w['date'] == await p.evaluate('()=>S.meta.today'), w['date']
            await p.wait_for_function('()=>S.pr.row&&S.pr.row.validation_status==="Pending"')
            checks.append(role + ':sales_reason_submit')

            # APAR: semua poin + foto
            await p.locator('#prType').select_option('MONTHLY_APAR')
            await p.wait_for_function('()=>document.querySelector("#prContent [data-pr-field=pressure]")')
            for k in ['pressure', 'seal', 'pin', 'rust', 'placement', 'access']:
                await p.locator(f'#prContent select[data-pr-field={k}]').select_option('1')
            await p.locator('#prContent [data-pr-field=expired_date]').fill('2027-10-01')
            await p.locator('#prContent [data-pr-field=expired_date]').dispatch_event('change')
            await p.locator('#prContent [data-ev=attachment] input[accept="image/*"][multiple]').set_input_files(files=[{'name': 'b.png', 'mimeType': 'image/png', 'buffer': PNG}])
            await p.wait_for_function('()=>v10Ids(S.pr.form.evidence.attachment).length===1')
            await p.evaluate('()=>submitPeriodReport()')
            await p.wait_for_function('()=>__pr.writes.length===3')
            assert (await p.evaluate('()=>__pr.writes[2]'))['payload']['expired_date'] == '2027-10-01'
            checks.append(role + ':apar_submit')

            # Kepatuhan, Reason Pencapaian, Riwayat
            await p.evaluate("()=>prTab('kepatuhan')")
            await p.wait_for_function('()=>document.querySelector("#prSumBody table.pr-mtx")')
            n = await p.locator('#prSumBody table.pr-mtx tbody tr').count()
            assert n == (1 if role == 'STORE' else 12), n
            await p.evaluate("()=>prTab('reason')")
            await p.wait_for_function('()=>document.querySelector("#prRsBody table.pr-rs")')
            assert 'Traffic turun' in await p.locator('#prRsBody').inner_text()
            await p.evaluate("()=>prTab('riwayat')")
            await p.wait_for_function('()=>document.querySelector("#prHsBody table")')
            assert await p.locator('#prHsBody tbody tr').count() == 3
            await p.evaluate('()=>prDetail(S.pr.hist.rows.findIndex(r=>r.report_type==="WEEKLY_SALES"))')
            assert await p.locator('#prDetMdl .pr-dt tr').count() > 3
            approve = await p.locator('#prDetMdl button:has-text("Approve")').count()
            assert approve == (0 if role == 'STORE' else 1), (role, approve)
            if role != 'STORE':
                await p.locator('#prDetMdl button:has-text("Approve")').click()
                await p.locator('#prValGo').click()
                await p.wait_for_function('()=>__pr.validations.length===1')
                # Reject tanpa catatan ditolak
                await p.evaluate("()=>prValidate(__pr.rows[1].id,'Rejected')")
                await p.locator('#prValGo').click()
                await p.wait_for_timeout(100)
                assert await p.evaluate('()=>__pr.validations.length') == 1
                await p.locator('#prValNote').fill('Foto kurang jelas')
                await p.locator('#prValGo').click()
                await p.wait_for_function('()=>__pr.validations.length===2&&__pr.validations[1].note==="Foto kurang jelas"')
            checks.append(role + ':tabs_validasi')

            # Dashboard (SPV/Master): kartu Laporan Periodik
            if role != 'STORE':
                await p.evaluate("()=>go('dash')")
                await p.wait_for_function('()=>document.querySelector("#prDash .pr-dash-i")')
                checks.append(role + ':dashboard_card')
            # pindah menu lain tetap normal
            await p.evaluate("()=>go('ceklis')")
            assert await p.evaluate("()=>$('pPeriod').classList.contains('hid')&&!$('pCeklis').classList.contains('hid')")
            await c.close()
        await b.close()
    print(json.dumps({'checks': len(checks), 'list': checks, 'errors': errors}, ensure_ascii=False, indent=1))
    if errors: raise AssertionError(errors)

if __name__ == '__main__':
    asyncio.run(run())
