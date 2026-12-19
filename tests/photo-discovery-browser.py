"""PC photo column and opt-in phone feed, with production-style static files."""
import os, re
from playwright.sync_api import sync_playwright, expect
from browser_env import start_site, launch_browser
URL=os.environ.get("MINAMIGO_VERIFY_URL")
def verify(b, url, mobile, width, height, mock, offline=False):
 ctx=b.new_context(viewport={'width':width,'height':height},is_mobile=mobile,has_touch=mobile,ignore_https_errors=True)
 page=ctx.new_page()
 errors=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.route('https://script.google.com/**',lambda r:r.abort())
 if mock:
  page.route(re.compile(r'https://(?:tile\.openstreetmap\.org|upload\.wikimedia\.org|lh3\.googleusercontent\.com|www\.town\.minami\.lg\.jp)/'),lambda r:r.fulfill(content_type='image/svg+xml',body='<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#5d9881"/></svg>'))
 page.goto(url,wait_until='domcontentloaded',timeout=45000)
 expect(page.locator('.map-pin').first).to_be_attached(timeout=20000)
 expect(page.locator('#map')).to_be_visible()
 rail=page.locator('#photo-rail')
 tab=page.locator('#browse-photos')
 gallery=page.locator('#photo-cards')
 detail=page.locator('#detail')
 if mobile:
  expect(rail).to_be_hidden()
  expect(tab).to_be_in_viewport()
  tab.click()
  expect(rail).to_be_visible()
  expect(tab).to_have_text('地図に戻る')
  expect(page.locator('#map')).to_be_hidden()
  expect(page.locator('.map-stage')).to_have_attribute('inert','')
  expect(gallery.locator('article')).to_have_count(10)
  page.locator('#more-photos').click()
  expect(gallery.locator('article')).to_have_count(20)
 else:
  expect(tab).to_be_hidden()
  expect(rail).to_be_visible()
  expect(gallery.locator('article').first).to_be_visible()
  assert rail.bounding_box()['x'] < page.locator('#map').bounding_box()['x']
  assert abs(rail.bounding_box()['height'] - page.locator('#map').bounding_box()['height'])<=2
  view=lambda: gallery.locator('button').evaluate_all('(buttons)=>buttons.map(b=>b.dataset.spotId)')
  prior=view()
  page.locator('#map .leaflet-control-zoom-in').click()
  page.wait_for_timeout(300)
  assert prior!=view()
  # Spot cards are in bounds, not just present somewhere in the DOM.
  assert page.evaluate("""() => {
    const box=document.getElementById('map').getBoundingClientRect();
    return [...document.querySelectorAll('#photo-cards button')].every(b=>[...document.querySelectorAll('#map .map-pin')].some(p=>{
     const loc=p.getBoundingClientRect();
     return p.dataset.spotId===b.dataset.spotId && (loc.left+loc.width/2)>=box.left-1 && (loc.left+loc.width/2)<=box.right+1 && (loc.top+loc.height/2)>=box.top-1 && (loc.top+loc.height/2)<=box.bottom+1;
    }));
  }""")
 page.locator('#categories button[data-category=food]').click()
 expect(gallery.locator('article').first).to_be_visible()
 expect(gallery.locator('.photo-card-category').first).to_have_text('食べる')
 card=gallery.locator('button').first
 spot=card.get_attribute('data-spot-id')
 title=card.locator('strong').inner_text()
 assert gallery.locator('figcaption a').count()>0
 if mock:
  # Validate decoded bitmap dimensions, not just the presence of an img.
  expect(gallery.locator('figure[data-state=loaded]').first).to_be_attached(timeout=8000)
 card.focus()
 card.press('Enter')
 expect(detail).to_be_visible()
 expect(page.locator('#detail-title')).to_have_text(title)
 expect(page.locator('#map')).to_be_visible()
 expect(page.locator('.map-pin.selected').first).to_have_attribute('data-spot-id',spot)
 expect(detail.locator('img').first).to_be_visible()
 assert detail.evaluate('el=>el.parentElement.id' if not mobile else "el=>el.parentElement.className") == ('photo-rail' if not mobile else 'map-stage')
 page.locator('#close-detail').click()
 expect(detail).to_be_hidden()
 if not mobile: expect(card).to_be_focused()
 else:
  expect(tab).to_have_text('写真で探す')
  assert page.locator('.map-pin.selected').count()==0
  tab.click()
  expect(gallery.locator('article').first).to_be_visible()
  expect(page.locator('#map')).to_be_hidden()
  tab.click()
  pin=page.locator('.map-pin[data-spot-id="'+spot+'"]').first
  pin.press('Enter');expect(page.locator('#detail-title')).to_have_text(title)
 if offline:
  page.evaluate("navigator.serviceWorker.ready")
  page.wait_for_function("navigator.serviceWorker.controller !== null")
  ctx.set_offline(True);page.reload(wait_until="domcontentloaded")
  expect(page.locator('#notice')).to_contain_text('オフライン')
  expect(rail).to_be_hidden();expect(tab).to_be_hidden()
  expect(page.locator('#spot-fallback')).to_be_visible()
 if not offline:
  page.locator('#search').fill('no-matching-spot-001');page.locator('#search').press('Enter')
  expect(page.locator('#empty')).to_contain_text('条件に合う')
  expect(rail).to_be_hidden()
 assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
 assert not errors,errors
 print(f'PASS {width}px: '+('no initial feed; optional photo scrolling and map handoff' if mobile else 'scoped photo rail, bounds on zoom and keyboard focus restoration')+('; offline fallback' if offline else ''))
 ctx.close()
with sync_playwright() as p:
 if URL:
  b=p.chromium.launch(executable_path=os.environ.get("MINAMIGO_CHROMIUM"),proxy={'server':os.environ['HTTPS_PROXY']})
 else:
  tmp,site,server,URL=start_site()
  b=launch_browser(p)
 try:
  mock=not URL.startswith('https')
  verify(b,URL,False,1280,800,mock)
  verify(b,URL,True,390,844,mock)
  if mock:verify(b,URL,True,320,690,mock,offline=True)
 finally:
  b.close()
