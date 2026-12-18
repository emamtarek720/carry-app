import pathlib
from playwright.sync_api import sync_playwright
exec(pathlib.Path('/home/claude/test/run_perms.py').read_text().split('\nwith sync_playwright() as p:')[0])
with sync_playwright() as p:
    b = p.chromium.launch()
    # #2 manager sees model price and asset cost as before
    pg = page(b, 'role=manager')
    pg.evaluate("location.hash='data'"); pg.wait_for_timeout(400); pg.click('[data-e=models]'); pg.wait_for_timeout(400)
    check('#2 manager sees model price', '230' in pg.inner_text('#dList'))
    pg.close()
    # #3 edit-only users: no new-entry form until they pick a row
    pg = page(b, 'role=manager&perms=' + P([['attendance',1,0,1,0],['workers',1,0,1,0]]))
    pg.evaluate("__DB.attendance.push({id:'at8',work_date:(()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')})(),worker_id:'w2',start_time:'08:00:00',end_time:'18:00:00',hours:10,hourly_rate_snapshot:86,worker_name_snapshot:'احمد حلوان'})")
    pg.evaluate("location.hash='attendance'"); pg.wait_for_timeout(500)
    check('#3 attendance edit-only: no save before choosing a row', pg.query_selector('#aSave') is None)
    pg.click('[data-ed]'); pg.wait_for_timeout(300)
    check('#3 attendance edit-only: save after choosing a row', pg.query_selector('#aSave') is not None)
    pg.evaluate("location.hash='data'"); pg.wait_for_timeout(500)
    check('#3 workers edit-only: no add form / bulk', pg.query_selector('#dSave') is None and pg.query_selector('#bSave,#bTxt') is None)
    pg.close()
    # #4 orders delete without edit
    pg = page(b, 'role=manager&perms=' + P([['orders',1,0,0,1]]))
    pg.evaluate("location.hash='orders'"); pg.wait_for_timeout(500); pg.click('[data-o]'); pg.wait_for_timeout(500)
    check('#4 delete-only sees delete', pg.query_selector('#oDel') is not None and pg.query_selector('#oUpd') is None)
    pg.close()
    # #9 ticking an action ticks view
    pg = page(b, 'role=owner')
    pg.evaluate("location.hash='data'"); pg.wait_for_timeout(400); pg.click('[data-e=users]'); pg.wait_for_timeout(400)
    pg.fill('#uE', 'x@carry.test'); pg.select_option('#uR', 'supervisor'); pg.click('#uSave'); pg.wait_for_timeout(600)
    pg.click('[data-perm]'); pg.wait_for_timeout(500)
    check('#9 payments.view starts off', not pg.query_selector('[data-r=payments][data-a=view]').is_checked())
    pg.check('[data-r=payments][data-a=add]'); pg.wait_for_timeout(200)
    check('#9 ticking add ticks view', pg.query_selector('[data-r=payments][data-a=view]').is_checked())
    pg.uncheck('[data-r=payments][data-a=view]'); pg.wait_for_timeout(200)
    check('#9 unticking view clears add', not pg.query_selector('[data-r=payments][data-a=add]').is_checked())
    # #5 database choice by host
    f = pg.evaluate("[['carry-app-pi.vercel.app'],['carry-app-abc123-carry22.vercel.app'],['carry-app-git-main-carry22.vercel.app'],['carry-app-git-feature-per-user-permissions-carry22.vercel.app'],['app.test'],['localhost']].map(([h])=>window.CARRY_DB_FOR(h))")
    check('#5 hosts -> db', f == ['live','live','live','staging','staging','staging'])
    pg.close()
    b.close()
print('ERRORS:', errors)
print('FAILS:', fails)
