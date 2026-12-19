"""Mobile map-first, chip rail, spot share, and opt-in location."""
from playwright.sync_api import sync_playwright, expect
from browser_env import PROJECT, start_site, launch_browser
temp, site, server, root = start_site()

def mocked(page):
    page.route('https://script.google.com/**', lambda route: route.abort())
    for origin in ('tile.openstreetmap.org','cyberjapandata.gsi.go.jp','www.town.minami.lg.jp','lh3.googleusercontent.com','upload.wikimedia.org'):
        page.route(f'https://{origin}/**', lambda route: route.fulfill(content_type='image/png',path=str(PROJECT/'icon-192.png')))

with sync_playwright() as p:
    browser=launch_browser(p)
    ctx=browser.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,
        device_scale_factor=2, geolocation={'latitude':33.731,'longitude':134.532,'accuracy':24}, permissions=['geolocation'], service_workers='allow')
    page=ctx.new_page()
    mocked(page)
    errors=[]
    page.on('pageerror',lambda error:errors.append(str(error)))
    page.goto(root)
    expect(page.locator('#map')).to_be_visible()
    page.wait_for_selector('.map-pin')
    assert page.evaluate('scrollY') == 0
    page.screenshot(path='/tmp/minamigo-ui-pilot-screen.png'); assert page.locator('#map').bounding_box()['y'] < 295
    assert page.locator('#map').bounding_box()['height']>400
    assert page.locator('#search').bounding_box()['y'] < 160
    assert page.locator('#categories').bounding_box()['y'] < 240
    assert page.evaluate('document.documentElement.scrollWidth === innerWidth')
    expect(page.locator('.minamigo-user-position')).to_have_count(0)
    page.locator('#categories button[data-category=food]').click()
    expect(page.locator('#categories button[data-category=food]')).to_have_attribute('aria-pressed','true')
    expect(page.locator('#list-view,#map-open-list,#map-list')).to_have_count(0)
    y_before=page.evaluate('scrollY')
    pin=page.locator('.map-pin').first
    sid=pin.get_attribute('data-spot-id')
    pin.evaluate("""el=>{ const icon=el.querySelector('span');const stage=document.querySelector('.map-stage').getBoundingClientRect();const b=el.getBoundingClientRect();const dx=stage.left+stage.width/2-b.left-b.width/2;const dy=stage.bottom-48-b.bottom;icon.style.transform='none';el.style.left=dx+'px';el.style.top=dy+'px'; }""")
    pin.press('Enter')
    assert page.evaluate('scrollY') == y_before
    page.wait_for_function("""sid=>{const pin=document.querySelector('.map-pin.selected[data-spot-id='+CSS.escape(sid)+']');return pin && pin.getBoundingClientRect().bottom < document.getElementById('detail').getBoundingClientRect().top;}""",arg=sid)
    expect(page.locator('#detail')).to_be_visible()
    expect(page.locator('#detail-actions')).to_contain_text('お気に入りに保存')
    page.locator('#detail-share').click()
    expect(page.locator('#share-dialog')).to_be_visible()
    assert 'id=' in page.locator('#share-link').input_value()
    assert '33.731' not in page.locator('#share-link').input_value()
    page.locator('#close-share').click()
    page.locator('#detail-actions button').first.click()
    expect(page.locator('#detail-actions')).to_contain_text('お気に入りから外す')
    page.locator('#close-detail').click()
    page.locator('.bottom-nav a[data-page=saved]').click()
    expect(page.locator('#count')).to_have_text('1件')
    page.locator('.bottom-nav a[data-page=explore]').click()
    page.locator('#map-locate').click()
    expect(page.locator('.minamigo-user-position')).to_have_count(1)
    expect(page.locator('#map-location-feedback')).to_contain_text('目安')
    page.locator('#base-aerial').click()
    expect(page.locator('#base-aerial')).to_have_attribute('aria-pressed','true')
    expect(page.locator('.minamigo-user-position')).to_have_count(1)
    ctx.set_geolocation({'latitude':35.68,'longitude':139.76,'accuracy':20})
    page.reload()
    page.locator('#map-locate').click()
    expect(page.locator('#map-location-feedback')).to_contain_text('離れて')
    expect(page.locator('.minamigo-user-position')).to_have_count(0)
    page.locator('#close-detail').is_visible()
    assert not errors, errors
    ctx.close()
    denied=browser.new_context(viewport={'width':320,'height':710}, is_mobile=True,has_touch=True, service_workers='block')
    p2=denied.new_page()
    p2.add_init_script("""Object.defineProperty(navigator.geolocation,'getCurrentPosition',{value:(_,fail)=>fail({code:1})})""")
    mocked(p2)
    p2.goto(root)
    p2.locator('#map-locate').click()
    expect(p2.locator('#map-location-feedback')).to_contain_text('許可されていません')
    expect(p2.locator('.minamigo-user-position')).to_have_count(0)
    assert p2.evaluate('document.documentElement.scrollWidth === innerWidth')
    p2.locator('#search').click()
    expect(p2.locator('#search')).to_be_focused()
    denied.close();browser.close()
server.shutdown();temp.cleanup()
print('PASS: mobile map-only, category rail, pin selection, details/share/save, current location opt-in/denial/outside, width 320/390')
