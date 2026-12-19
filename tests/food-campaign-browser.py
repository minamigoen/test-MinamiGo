"""Check official-only food notice and automatic JST archive in the shipped app."""
import os
from playwright.sync_api import sync_playwright, expect
from browser_env import start_site, launch_browser
live=os.getenv('MINAMIGO_VERIFY_URL')
finder='https://tokushima-tabenomi.com/searchresult/?area=%E6%B5%B7%E9%83%A8%E9%83%A1%E7%BE%8E%E6%B3%A2%E7%94%BA#shop-intro'
with sync_playwright() as p:
 if live:
  url=live
  browser=p.chromium.launch(executable_path=os.getenv('MINAMIGO_CHROMIUM'),proxy={'server':os.environ['HTTPS_PROXY']})
 else:
  tmp,site,server,url=start_site()
  browser=launch_browser(p)
 for width,mobile in [(1280,False),(390,True),(320,True)]:
  ctx=browser.new_context(viewport={'width':width,'height':820},is_mobile=mobile,has_touch=mobile,ignore_https_errors=True,timezone_id='America/Los_Angeles')
  page=ctx.new_page()
  errors=[]
  page.on('pageerror',lambda e:errors.append(str(e)))
  page.route('https://script.google.com/**',lambda r:r.abort())
  page.clock.install(time='2026-12-31T12:00:00Z') # 2026-12-31 12:00 UTC
  page.goto(url,wait_until='domcontentloaded',timeout=45000)
  notice=page.locator('#food-campaign')
  archive=page.locator('#food-campaign-archive')
  expect(notice).to_have_count(1)
  expect(notice).to_be_hidden()
  expect(archive).to_be_hidden()
  page.locator('#categories [data-category=food]').click()
  expect(notice.locator('#food-campaign-title')).to_have_text('徳島県の食事券をお持ちの方')
  expect(notice).to_be_visible()
  expect(notice.locator('a')).to_have_attribute('href',finder)
  expect(archive).to_be_hidden()
  for ticket,count in [('A',6),('B',1),('C',1)]:
   notice.locator('button[data-coupon="'+ticket+'"]').click()
   expect(page.locator('.map-pin.coupon-'+ticket.lower())).to_have_count(count)
   expect(page.locator('.map-pin')).to_have_count(count)
   expect(page.locator('.map-pin').first.locator('span')).to_have_text(ticket)
  pin=page.locator('.map-pin.coupon-c')
  pin.press('Enter')
  expect(page.locator('#detail-title')).to_have_text('喫茶店HOLBOX')
  expect(page.locator('#detail-coupon')).to_contain_text('C登録店')
  page.locator('#close-detail').click()
  assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
  # Simulate a device crossing midnight JST without navigating or using a server.
  page.clock.set_system_time('2026-12-31T14:59:50Z') # 2026-12-31 14:59:50 UTC
  page.evaluate('window.dispatchEvent(new Event("focus"))')
  expect(notice).to_be_visible()
  page.clock.fast_forward(10500)
  expect(notice).to_be_hidden()
  expect(archive).to_be_visible()
  expect(page.locator(".map-pin.coupon-pin")).to_have_count(0)
  expect(archive.locator('summary')).to_have_text('過去のキャンペーン')
  archive.locator('summary').click()
  expect(archive).to_contain_text('現在は利用できません')
  expect(archive.locator('a')).to_have_attribute('href','https://www.pref.tokushima.lg.jp/ippannokata/kurashi/shokunoanzen/7315636/')
  expect(archive.locator('a[href*="searchresult"]')).to_have_count(0)
  page.locator('#categories [data-category=nature]').click()
  expect(archive).to_be_hidden()
  if width==320 and not live:
   page.evaluate('navigator.serviceWorker.ready')
   page.wait_for_function('navigator.serviceWorker.controller !== null')
   ctx.set_offline(True)
   page.reload(wait_until='domcontentloaded')
   page.locator('#categories [data-category=food]').click()
   expect(archive).to_be_visible()
   expect(notice).to_be_hidden()
  assert not errors,errors
  print(f'PASS {width}px: food-only verified link; archives at JST boundary; no active link after expiry')
  ctx.close()
 browser.close()
