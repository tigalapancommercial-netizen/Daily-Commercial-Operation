#!/usr/bin/env python3
"""Penjelajah klik v2: menekan setiap tombol / elemen ber-onclick di setiap menu untuk tiap role,
menunggu semua permintaan server selesai, lalu memeriksa hasil yang DIHARAPKAN dari onclick-nya:
  go('X') / goWith('X') / execOpenModule('X') -> menu aktif = X (store: menu terlarang -> ceklis)
  switchDashTab('X') -> tab dashboard = X ;  open*(...) -> modal terbuka ;  lainnya -> tampilan berubah
Tombol yang mengubah/menghapus data dilewati. Pola yang sama (mis. 12 tombol "Buka" per toko) diuji 2 contoh.
Pemakaian: python3 tests/click_crawler.py [role ...]   (role: master spv tk-btp) ; hasil tests/screenshots/klik_<role>.json"""
import asyncio, json, os, re, sys
from playwright.async_api import async_playwright

BASE = os.environ.get('E2E_URL', 'http://localhost:54321')
OUT = os.environ.get('E2E_SHOTS', 'tests/screenshots'); os.makedirs(OUT, exist_ok=True)
MOBILE = os.environ.get('MOBILE') == '1'
SKIP = r"hapus|wipe|logout|keluar|backup|arsip|delete|del\(|remove|simpan|kirim|submit|save|validasi|approve|reject|tolak|sinkron|sync|gantiPin|bulk|batalValid|login\(|lgEye|addToko|userSave|cfgSave|defSave|ckSet|ckToggle|ckCheck|dsoFoto|visitFoto|uploadF|setStatus|jadwalSave|issueUpdate|doUpdate|updStatus|csv|export|exportActive|print|dlFile|window\.open|camPick|galPick|pickFoto|fotoPick"

INSTALL = """() => { if (window.__crawlWrapped) return; window.__crawlWrapped = true; window.__pend = 0; const orig = window.__dcoApi;
  window.__dcoApi = function () { window.__pend++; return orig.apply(this, arguments).finally(() => { window.__pend--; }); }; }"""
SIG = """() => { const vis = (e) => e && !e.classList.contains('hid') && e.offsetParent !== null;
  const modals = Array.from(document.querySelectorAll('.modal')).filter(m => m.classList.contains('on')).map(m => m.id).concat(Array.from(document.querySelectorAll('.v10-mdl,.v10-lb,.v6-sheet')).map(m => m.className)); if (document.getElementById('vApp').classList.contains('col')) modals.push('sidebar-ringkas');
  const panels = Array.from(document.querySelectorAll('main section, main > div[id]')).filter(vis).map(p => p.id);
  const txt = Array.from(document.querySelectorAll('main section, .modal.on, #notifBox.on')).filter(vis).map(p => p.innerText).join('|');
  let h = 0; for (let i = 0; i < txt.length; i++) h = (h * 31 + txt.charCodeAt(i)) | 0;
  const on = Array.from(document.querySelectorAll('.on')).map(e => (e.id || e.className) + ':' + (e.textContent || '').trim().slice(0, 20)).join(',');
  return { tab: S.tab, panels: panels.join(','), modals: modals.join(','), on, h, dashTab: S.dashTab || '', title: (document.getElementById('pageTitle') || {}).textContent,
    st: JSON.stringify({ck: S.ckMode, ds: S.dsMode, df: S.dsForm, it: S.issueTab, jd: S.jdView, st: S.setTab, an: S.anTab, gl: S.galTab}),
    lb: !!document.querySelector('.lb.on, #lightbox.on, .v10-lb.on') }; }"""
LIST = """(skip) => { const re = new RegExp(skip, 'i'); const vis = (e) => e.offsetParent !== null && !e.closest('.hid');
  const scope = Array.from(document.querySelectorAll('main section:not(.hid), main > div[id]:not(.hid), #filterCard, .top'));
  const els = []; let k = 0;
  scope.forEach(sc => sc.querySelectorAll('button,[onclick],a[href]').forEach(e => {
    if (!vis(e) || e.disabled || e.dataset.crawl) return; e.dataset.crawl = String(k++);
    const oc = e.getAttribute('onclick') || e.getAttribute('href') || '';
    const t = (e.innerText || e.title || e.getAttribute('aria-label') || '').trim().replace(/\\s+/g, ' ').slice(0, 50);
    els.push({ id: e.dataset.crawl, oc, t, aktif: e.classList.contains('on'), skip: !oc || re.test(oc) || /^(Hapus|Simpan|Kirim|Validasi|Approve|Tolak)/i.test(t) }); }));
  return els; }"""

def pattern(oc):
    return re.sub(r"'[^']*'|\"[^\"]*\"|\d+", "_", oc)

def expected(oc, role):
    m = re.search(r"(?:^|[;\s(])(?:go|goWith|execOpenModule)\(\s*['\"]([A-Za-z_]+)['\"]", oc)
    if m:
        t = m.group(1)
        if role == 'STORE' and t not in ('ceklis', 'dso', 'MASALAH', 'period') and not t.startswith('pr_'): t = 'ceklis'
        if t.startswith('pr_'): t = 'period'
        return ('tab', t)
    m = re.search(r"switchDashTab\('([^']+)'\)", oc)
    if m: return ('dashTab', m.group(1))
    if re.search(r"\bopen[A-Z]\w*\(|lightbox\(|showDetail|detail\(", oc): return ('modal', None)
    return ('change', None)

async def idle(pg, extra=250):
    for _ in range(80):
        if await pg.evaluate("() => (window.__pend || 0) === 0"): break
        await pg.wait_for_timeout(100)
    await pg.wait_for_timeout(extra)

async def crawl(browser, user):
    vw = {'width': 390, 'height': 844} if MOBILE else {'width': 1366, 'height': 860}
    ctx = await browser.new_context(timezone_id='Asia/Makassar', locale='id-ID', viewport=vw, is_mobile=MOBILE, has_touch=MOBILE, accept_downloads=True)
    pg = await ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append('PAGEERROR ' + str(e)))
    pg.on('console', lambda m: errs.append('CONSOLE ' + m.text) if m.type == 'error' and 'favicon' not in m.text else None)
    pg.on('dialog', lambda d: asyncio.ensure_future(d.dismiss()))
    await pg.goto(BASE + '/'); await pg.evaluate("()=>{try{localStorage.clear()}catch(e){}}"); await pg.goto(BASE + '/')
    await pg.fill('#lUser', user); await pg.fill('#lPin', '1234'); await pg.click('#lgBtn')
    await pg.wait_for_function("() => window.S && S.me && S.meta", timeout=15000)
    await pg.evaluate(INSTALL); await idle(pg, 800)
    role = await pg.evaluate("() => S.me.role")
    navsel = '#bnav [data-t]' if MOBILE else '#sideNav [data-t]'
    menus = await pg.evaluate("(s) => Array.from(new Set(Array.from(document.querySelectorAll(s)).map(b=>b.dataset.t)))", navsel)
    report = []
    for m in menus:   # navigasi utama
        n0 = len(errs)
        await pg.evaluate("([s, m]) => document.querySelector(s + '[data-t=\"' + m + '\"]').click()", [navsel, m]); await idle(pg)
        sig = await pg.evaluate(SIG)
        report.append({'role': role, 'menu': m, 'el': 'NAV ' + m, 'ok': (sig['tab'] == m or (m.startswith('pr_') and sig['tab'] == 'period')) and not errs[n0:], 'errors': errs[n0:], 'got': sig['tab']})
    seen = {}
    for m in menus:
        reset = "(m) => { document.querySelectorAll('.modal.on').forEach(x => x.classList.remove('on')); document.querySelectorAll('.v10-mdl,.v6-sheet').forEach(x => x.remove()); S.dashTab = 'ringkasan'; S.pr && (S.pr.sum.date = '', S.pr.tab = 'kepatuhan'); S.ckMode = S.dsMode = 'isi'; S.rtSt = 'aktif'; S.jdView = 'week'; S.jdStart = ''; if (isMgr()) { $('ckToko').value = 'SEMUA'; $('dsToko').value = 'SEMUA'; } S.jdView = 'week'; try { $('notifBox').classList.remove('on'); } catch (e) {} document.querySelectorAll('[data-crawl]').forEach(e => delete e.dataset.crawl); go(m); }"
        await pg.evaluate(reset, m); await idle(pg, 500)
        base_items = await pg.evaluate(LIST, SKIP)
        for it in base_items:
            key = m + '|' + pattern(it['oc'])
            if it['skip']: continue
            seen[key] = seen.get(key, 0) + 1
            if seen[key] > 2: continue
            await pg.evaluate(reset, m); await idle(pg, 400)
            items = await pg.evaluate(LIST, SKIP)
            cand = [x for x in items if x['oc'] == it['oc'] and x['t'] == it['t']] or [x for x in items if x['oc'] == it['oc']]
            if not cand:
                report.append({'role': role, 'menu': m, 'el': it['t'], 'oc': it['oc'][:160], 'ok': False, 'why': 'elemen hilang setelah dimuat ulang'}); continue
            before = await pg.evaluate(SIG); n0 = len(errs)
            await pg.evaluate("(id) => { const e = document.querySelector('[data-crawl=\"' + id + '\"]'); e.scrollIntoView({block:'center'}); e.click(); }", cand[0]['id'])
            await idle(pg, 450)
            after = await pg.evaluate(SIG)
            toast = await pg.evaluate("() => { const t = document.getElementById('toast'); return t && t.className.indexOf('err') >= 0 ? t.textContent : ''; }")
            kind, target = expected(it['oc'], role)
            if kind == 'tab': ok = after['tab'] == target
            elif kind == 'dashTab': ok = after['dashTab'] == target
            elif kind == 'modal': ok = bool(after['modals']) or after['lb'] or any(before[k] != after[k] for k in ('h', 'st', 'on'))
            elif re.match(r'^(refresh|loadIssues|resetFilter)\(', it['oc']) or cand[0].get('aktif'): ok = True   # memuat ulang / tombol yang sudah aktif: cukup tanpa error
            else: ok = any(before[k] != after[k] for k in ('tab', 'panels', 'modals', 'on', 'h', 'st', 'title', 'dashTab', 'lb'))
            ok = ok and not errs[n0:] and not toast
            report.append({'role': role, 'menu': m, 'el': it['t'], 'oc': it['oc'][:160], 'expect': kind + ':' + str(target), 'ok': ok,
                           'got': after['tab'] + '/' + after['dashTab'] + '/' + after['modals'], 'errors': errs[n0:], 'toast': toast})
    await ctx.close()
    return report

async def main():
    users = sys.argv[1:] or ['master', 'spv', 'tk-btp']
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', args=['--no-sandbox'])
        for u in users:
            rep = await crawl(b, u)
            bad = [x for x in rep if not x['ok']]
            print('%s%s: %d diuji, %d bermasalah' % (u, ' (mobile)' if MOBILE else '', len(rep), len(bad)))
            for x in bad: print('   ✗ [%s] %s | %s | harap=%s dapat=%s %s %s %s' % (x['menu'], x['el'], x.get('oc', ''), x.get('expect'), x.get('got'), x.get('why', ''), x.get('errors') or '', x.get('toast') or ''))
            json.dump(rep, open(os.path.join(OUT, 'klik_%s%s.json' % (u, '_m' if MOBILE else '')), 'w'), indent=1, ensure_ascii=False)
        await b.close()

asyncio.run(main())
