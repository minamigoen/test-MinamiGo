"""Read approved facility photos through the details panel on the actual HTTPS test site."""
import json,os,shutil
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
from browser_env import open_spot
URL=os.environ.get('MINAMIGO_PHOTO_TEST_URL','https://minamigoen.github.io/test-MinamiGo/')
OUT=Path('live-evidence');OUT.mkdir(exist_ok=True)
expected=json.loads(Path('data/spots.json').read_text(encoding='utf-8'))
with sync_playwright() as p:
 chrome=os.environ.get('MINAMIGO_CHROMIUM') or shutil.which('google-chrome') or shutil.which('chromium')
 b=p.chromium.launch(headless=True,**({'executable_path':chrome} if chrome else {}));runs=[]
 for width in [390,1440]:
  c=b.new_context(viewport={'width':width,'height':900},service_workers='block');page=c.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  page.goto(URL,wait_until='domcontentloaded');page.wait_for_selector('.map-pin');page.wait_for_function('()=>/共通データ 37件|取得できません/.test(document.getElementById("food-sync-info").textContent)',timeout=20000)
  result={'width':width,'categories':{}}
  for category in ['food','stay']:
   records=[s for s in expected['spots'] if s['category']==category]
   with_photo=[s for s in records if s.get('photoUrl')]
   page.locator(f'#categories button[data-category={category}]').click()
   expect(page.locator('#count')).to_have_text(f'{len(records)}件')
   for idx,s in enumerate(with_photo):
    open_spot(page,s['id']);expect(page.locator('#detail-title')).to_have_text(s['name'])
    expect(page.locator('#detail-media .photo-credit')).to_contain_text('写真の出典')
    page.wait_for_function('()=>{const i=document.querySelector("#detail-media img");return i&&i.complete&&i.naturalWidth>0}',timeout=20000)
    if idx==0: page.screenshot(path=str(OUT/f'photo-detail-{category}-{width}.png'))
    page.locator('#close-detail').click()
   result['categories'][category]={'photos':len(with_photo),'total':len(records)}
  first=next(s for s in expected['spots'] if s['category']=='food' and s.get('photoUrl'))
  page.route(first['photoUrl'],lambda r:r.abort());page.goto(URL+'?category=eat&id='+first['id'],wait_until='domcontentloaded')
  expect(page.locator('#detail-media .photo-fallback-label')).to_contain_text('写真を表示できません')
  assert not errors,errors
  runs.append(result);c.close();print('PASS public spot photos',width,flush=True)
 b.close()
(OUT/'live-photos-result.json').write_text(json.dumps(runs,ensure_ascii=False,indent=2),encoding='utf-8')
