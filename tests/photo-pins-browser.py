"""Pin/thumbnail switch in the published or locally served test build."""
import os
from playwright.sync_api import sync_playwright,expect
from browser_env import start_site,launch_browser
live=os.getenv('MINAMIGO_VERIFY_URL')
with sync_playwright() as p:
 if live:
  b=p.chromium.launch(executable_path=os.getenv('MINAMIGO_CHROMIUM'),proxy={'server':os.environ['HTTPS_PROXY']})
  url=live
 else:
  tmp,site,server,url=start_site()
  b=launch_browser(p)
 for width,mob in [(1280,False),(390,True),(320,True)]:
  c=b.new_context(viewport={'width':width,'height':844},is_mobile=mob,has_touch=mob,ignore_https_errors=True)
  page=c.new_page()
  errors=[]
  requests=[]
  page.on('pageerror',lambda e:errors.append(str(e)))
  page.on('request',lambda req:requests.append(req.url))
  page.route('https://script.google.com/**',lambda r:r.abort())
  if not live:
   svg='<svg xmlns="http://www.w3.org/2000/svg" width="36" height="24"><rect width="36" height="24" fill="#578366"/></svg>'
   page.route('https://**/*',lambda r:r.fulfill(status=200,content_type='image/svg+xml',body=svg) if r.request.resource_type=='image' else r.fallback())
  page.goto(url,wait_until='domcontentloaded',timeout=45000)
  toggle=page.locator('#photo-pins-toggle')
  expect(page.locator('.map-pin').first).to_be_attached(timeout=20000)
  expect(toggle).to_have_attribute('aria-pressed','false')
  expect(page.locator('.map-pin img')).to_have_count(0)
  toggle.click()
  expect(toggle).to_have_attribute('aria-pressed','true')
  expect(page.locator('#photo-pins-note')).to_contain_text('近くの写真')
  expect(page.locator('.map-pin img').first).to_be_attached()
  if not live:
   group=page.locator('.map-pin.has-pin-thumb:has(.photo-group-size)').first
   expect(group).to_be_visible()
   group.press('Enter')
   expect(page.locator('.photo-group-popover h3')).to_contain_text('この周辺の写真')
   options=page.locator('.photo-group-gallery button')
   assert options.count()>1
   name=options.first.locator('span').inner_text()
   options.first.press('Enter')
   expect(page.locator('#detail-title')).to_have_text(name)
   page.locator('#close-detail').click()
   expect(page.locator('.photo-group-popover')).to_have_count(0)
  page.locator('#search').fill('田井ノ浜海水浴場');page.locator('#search').press('Enter')
  pin=page.locator('.map-pin').first
  expect(pin.locator('img')).to_have_count(1)
  expect(pin.locator('img')).to_have_attribute('referrerpolicy','no-referrer')
  if not live:expect(pin).to_have_class(__import__('re').compile('has-pin-thumb'))
  pin.press('Enter')
  expect(page.locator('#detail-title')).to_have_text('田井ノ浜海水浴場')
  if mob:
   sheet=page.locator('#detail')
   grip=page.locator('#toggle-detail')
   expect(sheet).to_have_attribute('data-sheet-size','half')
   grip.click()
   expect(sheet).to_have_attribute('data-sheet-size','detail')
   grip.click()
   expect(sheet).to_have_attribute('data-sheet-size','map')
   expect(page.locator('#detail-body')).to_be_hidden()
   grip.press('ArrowUp')
   expect(sheet).to_have_attribute('data-sheet-size','half')
   if not live:
    box=grip.bounding_box()
    page.mouse.move(box['x']+box['width']/2,box['y']+20)
    page.mouse.down();page.mouse.move(box['x']+box['width']/2,box['y']-30,steps=8);page.mouse.up()
    expect(sheet).to_have_attribute('data-sheet-size','detail')
    grip.press('ArrowDown')
    expect(sheet).to_have_attribute('data-sheet-size','half')
  page.locator('#close-detail').click()
  expect(pin).to_be_focused()
  for _ in range(5):page.locator('.leaflet-control-zoom-out').click()
  expect(page.locator('#photo-pins-note')).to_contain_text('拡大')
  expect(page.locator('.map-pin img')).to_have_count(0)
  for _ in range(5):page.locator('.leaflet-control-zoom-in').click()
  expect(pin.locator('img')).to_have_count(1)
  # Same selected marker instance survives display toggle and failures.
  toggle.click()
  expect(pin.locator('img')).to_have_count(0)
  assert pin.is_visible()
  if not live:
   page.unroute('https://**/*')
   page.route('https://**/*',lambda r:r.abort() if r.request.resource_type=='image' else r.fallback())
   page.locator('#search').fill('大浜海岸');page.locator('#search').press('Enter')
   toggle.click()
   expect(page.locator('.map-pin').first).to_be_visible()
   expect(page.locator('#photo-pins-note')).to_contain_text('通常')
   expect(page.locator('.map-pin img')).to_have_count(0)
  else:toggle.click()
  # Switch to the coupon C class, confirm its letter remains on a thumbnail.
  page.locator('#search').fill('');page.locator('#search').press('Enter')
  page.locator('#categories [data-category=food]').click()
  page.locator('#coupon-filters [data-coupon="C"]').click()
  expect(page.locator('.map-pin.coupon-c')).to_have_count(1)
  if not live:
   page.unroute('https://**/*')
   page.route('https://**/*',lambda r:r.fulfill(status=200,content_type='image/svg+xml',body=svg) if r.request.resource_type=='image' else r.fallback())
   toggle.click();toggle.click()
   expect(page.locator('.map-pin.coupon-c.has-pin-thumb')).to_have_count(1)
  expect(page.locator('.map-pin.coupon-c > span')).to_have_text('C')
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
  assert not errors,errors
  print(f'PASS {width}px: wide photo layer, groups, zoom gate, details, sheet heights, coupon label'+(' and failed-image fallback' if not live else ''))
  c.close()
 b.close()
