"""Verify the nationwide mode via actual food-category entry at mobile/desktop widths."""
import os
from playwright.sync_api import sync_playwright, expect
from browser_env import start_site, launch_browser
with sync_playwright() as p:
 tmp,site,server,url=start_site()
 browser=launch_browser(p)
 for width,mobile in [(390,True),(1280,False),(320,True)]:
  ctx=browser.new_context(viewport={'width':width,'height':840},is_mobile=mobile,has_touch=mobile,timezone_id='America/Los_Angeles')
  page=ctx.new_page(); errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  page.route('https://script.google.com/**',lambda r:r.abort())
  page.clock.install(time='2026-12-27T02:00:00Z')
  page.goto(url,wait_until='domcontentloaded')
  page.locator('#categories [data-category=food]').click()
  expect(page.locator('#coupon-prefecture')).to_be_visible()
  page.locator('#coupon-prefecture').click()
  page.wait_for_url('**/coupons.html')
  expect(page.locator('#result-count')).to_have_text('1,151件')
  expect(page.locator('#campaign-state')).to_contain_text('開催中')
  page.get_by_role('button',name='海陽町',exact=True).click()
  page.locator('button[data-type="A"]').click()
  page.locator('#query').fill('豚皇 那佐')
  expect(page.locator('#result-count')).to_have_text('1件')
  expect(page.locator('.shop h3')).to_contain_text('豚皇')
  expect(page.locator('.shop .tag')).to_have_text('A 食事')
  expect(page.locator('.shop a').first).to_have_attribute('href',__import__('re').compile(r'^https://www.google.com/maps/search/'))
  assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
  page.locator('#clear').click();expect(page.locator('#result-count')).to_have_text('1,151件')
  expect(page.locator('.shop')).to_have_count(24);page.locator('#more').click();expect(page.locator('.shop')).to_have_count(48)
  page.locator('button[data-type="drink"]').click();expect(page.locator('#result-count')).to_have_text('476件')
  assert page.locator('#map-holder iframe').count()==0
  page.route('https://www.google.com/maps/d/embed?**',lambda r:r.fulfill(status=200,body='<p>test map</p>',content_type='text/html'))
  page.locator('#show-map').click()
  expect(page.locator('#map-holder iframe')).to_have_attribute('src',__import__('re').compile(r'^https://www.google.com/maps/d/embed\?mid=1l-Drt'))
  page.clock.set_system_time('2026-12-31T14:59:50Z');page.evaluate('window.dispatchEvent(new Event("focus"))');page.clock.fast_forward(10500)
  expect(page.locator('#campaign-state')).to_contain_text('現在は利用できません')
  expect(page.locator('#title')).to_contain_text('アーカイブ')
  assert not errors,errors
  ctx.close();print(f'PASS {width}px scope, filters, directions, official map, expiry')
 browser.close()
