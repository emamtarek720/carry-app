import json, pathlib, urllib.parse
from playwright.sync_api import sync_playwright
exec(pathlib.Path('/home/claude/test/run_ui.py').read_text().split('with sync_playwright() as p:')[0])
fails = []
def check(name, ok):
    print(('PASS ' if ok else 'FAIL ') + name)
    if not ok: fails.append(name)

def page(b, hashq):
    pg = b.new_page(viewport={'width':390,'height':844})
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.route('**/*', route)
    pg.add_init_script(f"history.replaceState(null,'','#{hashq}')")
    pg.goto('http://app.test/index.html'); pg.wait_for_timeout(700)
    return pg
def tabs(pg): return [a.get_attribute('data-v') for a in pg.query_selector_all('#tabs a') if a.is_visible()]
def P(rows): return urllib.parse.quote(json.dumps(rows))

with sync_playwright() as p:
    b = p.chromium.launch()
    # 1) orders view only
    pg = page(b, 'role=manager&perms=' + P([['orders',1,0,0,0]]))
    check('orders-only tabs = home+orders', tabs(pg) == ['home','orders'])
    pg.evaluate("location.hash='orders'"); pg.wait_for_timeout(600)
    check('orders-only no new-order button', pg.query_selector('#oNew') is None)
    if pg.query_selector('[data-o]'):
        pg.click('[data-o]'); pg.wait_for_timeout(500)
        check('orders-only order detail renders', pg.query_selector('#oDet') is not None and 'بيحمّل' not in pg.inner_text('#oDet'))
        check('orders-only no status save / delete', pg.query_selector('#oUpd') is None and pg.query_selector('#oDel') is None)
    pg.close()
    # 2) read-only with ticked add everywhere
    allp = [[r,1,1,1,1] for r in ['attendance','production','orders','receipts','payments','expenses','deliveries','reports','money_figures','workers','departments','stages','models','materials','clients','assets']]
    pg = page(b, 'role=manager&ro=1&perms=' + P(allp))
    for v in ['attendance','production','orders','data']:
        pg.evaluate(f"location.hash='{v}'"); pg.wait_for_timeout(500)
        check(f'read-only no save on {v}', pg.query_selector('#aSave,#pSave,#oNew,#dSave,[data-ed]') is None)
    pg.evaluate("location.hash='production'"); pg.wait_for_timeout(400)
    check('read-only voice hidden', pg.query_selector('#vPanel,#vMic') is None)
    pg.close()
    # 3) no permission rows at all
    pg = page(b, 'role=supervisor&perms=' + P([]))
    check('no perms -> empty message', 'مفيش صلاحيات لسه' in pg.inner_text('#view'))
    pg.close()
    # 4) permission removed after load: DB refuses, app shows Arabic message
    pg = page(b, 'role=accountant')
    pg.evaluate("location.hash='attendance'"); pg.wait_for_timeout(500)
    pg.evaluate("__DB.user_permissions.forEach(x=>{if(x.resource==='attendance')x.can_add=false})")
    pg.select_option('#aW', index=1); pg.click('#aSave'); pg.wait_for_timeout(500)
    check('DB refusal -> Arabic toast', 'مش مسموحلك' in pg.inner_text('body'))
    pg.close()
    # 5) wages only with money_figures; merged from rate_rows
    pg = page(b, 'role=owner')
    ADD = "(()=>{const d=new Date(),t=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');__DB.attendance.push({id:'at9',work_date:t,worker_id:'w2',start_time:'08:00:00',end_time:'18:00:00',hours:10,hourly_rate_snapshot:86,worker_name_snapshot:'احمد حلوان'})})()"
    pg.evaluate(ADD); pg.evaluate("location.hash='attendance'"); pg.wait_for_timeout(600)
    check('owner sees wage 860 from rates', '860' in pg.inner_text('#aList'))
    pg.close()
    pg = page(b, 'role=supervisor')
    pg.evaluate(ADD); pg.evaluate("location.hash='attendance'"); pg.wait_for_timeout(600)
    check('supervisor no wage column', 'الأجر' not in pg.inner_text('#aList'))
    pg.evaluate("location.hash='home'"); pg.wait_for_timeout(600)
    check('supervisor no wages tile', 'أجور' not in pg.inner_text('#kp'))
    pg.close()
    b.close()
print('ERRORS:', errors)
print('FAILS:', fails)
