import {initFoodCampaign} from './food-campaign.js';
import {couponTypeForSpot} from './food-campaign-spots.js';
import {GUIDE_COURSES,guideCourse,validateGuideLines} from './guide-courses.js';
import {validateEvents,renderAnnualCalendar,renderSpotEvents,japanToday} from './events.js';
import {parseRoute,routeURL} from './routing.js';
import {initAppUtilities} from './app-utilities.js';
import {CATEGORIES,LIFE_TYPES,validateData,filterSpots,distanceKm,isVisibleMapSpot} from './data.js';
import {photoFigure,externalLink} from './media.js';
import {mergeFoodSource} from './food-source.js';
import {renderSpotMap,setMapBase,selectMapSpot,setMapLocation,revealSelectedMarker,visibleMapIds,setPhotoPinMode} from './map-view.js';
import {QUIZZES} from './quiz.js';
const $=id=>document.getElementById(id);
for(const id of ['coupon-prefecture','coupon-history'])$(id).addEventListener('click',()=>location.assign('./coupons.html'));
let couponFilter='',couponActive=false;
const renderFoodCampaign=initFoodCampaign($('food-campaign'),$('food-campaign-archive'),()=>queueMicrotask(render));
const KEY='minamigo-test-v2';
let learned=[];try{const x=JSON.parse(localStorage.getItem('minamigo-test-v2-learned')||'[]');learned=Array.isArray(x)?x.filter(id=>QUIZZES.some(q=>q.id===id)):[];}catch{}
let networkFallback=false,foodSyncing=false,foodSyncInfo='',lastRenderedSearch=null,fallbackState='',selectedPinId='';
let eventData=null,guideLines=null,locationPending=false;
const mapCategoryOrder=['','food','nature','culture','experience','stay','festival','heritage','life','shop','powerspot','other'];
let data=null,config={dataUrl:'./data/spots.json',tileUrl:'https://tile.openstreetmap.org/{z}/{x}/{y}.png'},favorites=[],locationPoint=null,map=null,markers=null,waitingWorker=null,updateRequested=false,lastOpener=null,lastOpenerId='',loading=false;
try { const saved=JSON.parse(localStorage.getItem(KEY+'-favorites')||'[]'); favorites=Array.isArray(saved)?saved.filter(x=>typeof x==='string').slice(0,2000):[]; } catch {}
function node(tag,text,className){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(className)e.className=className;return e;}
function route(){return {...parseRoute(location.href),view:"map"};}
function navigate(patch,replace=false){const prev=route(),r={...prev,...patch},url=routeURL(document.baseURI,r);
 if(['q','page','category','foodType','lifeType','course'].some(k=>r[k]!==prev[k])){photoLimit=photoBatch;storedFeedScroll=0;restoreFeedScroll=true;if(r.page!==prev.page)photoMode=false;}if(url!==location.href)history[replace?'replaceState':'pushState'](null,'',url);render();}
document.addEventListener('click',e=>{const a=e.target.closest('a.brand,.bottom-nav a,#open-events,#calendar-back');if(!a||e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;const url=new URL(a.href);if(url.origin!==location.origin)return;e.preventDefault();history.pushState(null,'',url);render();});

function notice(text){$('notice').textContent=text;$('notice').hidden=!text;}
function saveFavorites(){try{localStorage.setItem(KEY+'-favorites',JSON.stringify(favorites));}catch{notice('この端末にお気に入りを保存できません。ブラウザの保存設定をご確認ください。');}}
function toggleFavorite(id){favorites=favorites.includes(id)?favorites.filter(x=>x!==id):[...favorites,id];saveFavorites();render();}
async function fetchJSON(url){const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),8000);try{const res=await fetch(url,{signal:controller.signal,cache:'no-cache',credentials:'omit'});if(!res.ok)throw new Error('HTTP '+res.status);if(res.headers.get('X-MinamiGo-Offline')==='1')networkFallback=true;return await res.json();}finally{clearTimeout(timer);}}
async function load(forceFood=false){if(loading)return;loading=true;networkFallback=false;detailId='';data=null;$('refresh').disabled=true;render();notice('');try {
  const cfg=await fetchJSON('./config.json');const endpoint=new URL(cfg.dataUrl,document.baseURI);
  // Public snapshots only. No credentials, private sheet IDs or API keys.
  if(endpoint.origin!==location.origin)throw new Error('データURLは同一ホストの公開JSONを指定してください');config.dataUrl=endpoint.href;
  if(typeof cfg.tileUrl==='string'&&cfg.tileUrl.startsWith('https://'))config.tileUrl=cfg.tileUrl;
  data=validateData(await fetchJSON(config.dataUrl));try{guideLines=validateGuideLines(await fetchJSON('./data/guide-lines.json'));}catch{guideLines=null;}try{eventData=validateEvents(await fetchJSON('./data/events.json'));}catch{};try{localStorage.setItem(KEY+'-data',JSON.stringify(data));}catch{notice('データを端末に保存できません。オフライン利用は制限されます。');}
}catch(error){try{data=validateData(JSON.parse(localStorage.getItem(KEY+'-data')));}catch{}
  notice(data?'最新情報を取得できませんでした。前回保存した情報を表示しています。':'掲載情報を読み込めませんでした。通信を確認し、もう一度お試しください。');
}finally{loading=false;$('refresh').disabled=false;render();if(data)refreshSharedFood(forceFood,!navigator.onLine||networkFallback);}}
async function refreshSharedFood(force=false,offlineOnly=false){if(foodSyncing)return;foodSyncing=true;try{const source=await fetchJSON('./data/food-source.json');if(!source.enabled)return;const local=await fetchJSON('./data/local-content.json');let saved=null;try{saved=JSON.parse(localStorage.getItem(KEY+'-shared-food')||'null');}catch{}
 if(saved&&saved.photoPolicy!==source.photoPolicy)saved=null;
 if(saved?.sourceRows){try{data=mergeFoodSource(saved.sourceRows,local,source,saved.fetchedAt).data;try{localStorage.setItem(KEY+'-data',JSON.stringify(data));}catch{}}catch{saved=null;}}
 if(offlineOnly){foodSyncInfo='オフライン／美波飯の'+(saved?'直近正常':'公開時の保存')+'データ '+data.spots.filter(s=>s.upstreamId).length+'件';return;}
 if(!force&&saved&&Date.now()-Date.parse(saved.fetchedAt)<source.refreshMinutes*60000){foodSyncInfo='美波飯の共通データ '+data.spots.filter(s=>s.upstreamId).length+'件／この端末での取得 '+new Date(saved.fetchedAt).toLocaleString('ja-JP');return;}
 foodSyncInfo='美波飯の共通データを確認しています…';$('food-sync-info').textContent=foodSyncInfo;const rows=await fetchJSON(source.url);const result=mergeFoodSource(rows,local,source);data=result.data;try{localStorage.setItem(KEY+'-data',JSON.stringify(data));localStorage.setItem(KEY+'-shared-food',JSON.stringify({sourceRows:result.sourceRows,fetchedAt:result.fetchedAt,photoPolicy:source.photoPolicy}));}catch{}
 foodSyncInfo='美波飯の共通データ '+result.foodCount+'件／この端末での取得 '+new Date(result.fetchedAt).toLocaleString('ja-JP');
 }catch{foodSyncInfo='美波飯の更新情報を取得できません。直近正常データを表示しています。';}finally{foodSyncing=false;render();}}

function fallbackSpot(s){const b=node('button',undefined,'fallback-spot');b.type='button';b.dataset.spotId=s.id;b.setAttribute('aria-controls','detail');b.append(node('span',CATEGORIES[s.category],'pill'),node('strong',s.name),node('span','›','fallback-arrow'));b.lastChild.setAttribute('aria-hidden','true');b.onclick=()=>{lastOpener=b;lastOpenerId=s.id;navigate({id:s.id});};return b;}
function renderFallback(items,hasMap){const fallback=$('spot-fallback'),unmapped=hasMap?items.filter(s=>!isVisibleMapSpot(s)):items,show=unmapped.length>0;fallback.hidden=!show;const state=(hasMap?'unmapped:':'offline:')+unmapped.map(s=>s.id).join(',');if(state!==fallbackState){fallbackState=state;fallback.open=show&&!hasMap;$('fallback-spots').replaceChildren(...unmapped.map(fallbackSpot));}const title=hasMap?'地図に表示できないスポット':navigator.onLine&&!networkFallback?'位置確認中のスポット':'保存済みのスポット情報';$('fallback-title').textContent=title+'（'+unmapped.length+'件）';}
function categoryButton(id,label,r){const b=node('button',label);b.type='button';b.dataset.category=id;b.setAttribute('aria-pressed',r.category===id);b.onclick=()=>navigate({category:id,foodType:'',lifeType:'',id:'',course:''});return b;}
function renderMapCategories(r){const rail=$('categories');if(!rail.childElementCount)for(const id of mapCategoryOrder){rail.append(categoryButton(id,id?CATEGORIES[id]:'すべて',r));}for(const b of rail.children)b.setAttribute('aria-pressed',r.category===b.dataset.category);const active=rail.querySelector('[aria-pressed=true]');if(active&&document.activeElement!==active&&rail.clientWidth){const a=active.getBoundingClientRect(),bounds=rail.getBoundingClientRect();if(a.left<bounds.left)rail.scrollLeft-=bounds.left-a.left+10;if(a.right>bounds.right)rail.scrollLeft+=a.right-bounds.right+10;}}
function empty(title,text,retry=false){$('empty').replaceChildren(node('h3',title),node('p',text));if(retry){const b=node('button','もう一度読み込む','primary');b.onclick=()=>load(true);$('empty').append(b);}else if(data?.spots.length){const b=node('button','すべてのスポットを見る','primary');b.onclick=()=>navigate({q:'',category:'',foodType:'',lifeType:'',page:'explore',id:'',course:''});$('empty').append(b);}}
// The optional phone feed never replaces the normal map entry point.
const wideScreen=matchMedia('(min-width: 901px)'),photoBatch=10;
const workspace=document.querySelector('.map-workspace'),mapStage=document.querySelector('.map-stage');
let photoMode=false,railItems=[],railHasMap=false,photoLimit=photoBatch,renderedPhotos='',railFrame=0,forcePhotoPan=false,storedFeedScroll=0,restoreFeedScroll=false;
function queuePhotos(){if(!railFrame)railFrame=requestAnimationFrame(()=>{railFrame=0;renderPhotos();});}
function cardForSpot(s){
 const figure=photoFigure(s);
 const card=node('article',undefined,'photo-card');
 const button=node('button',undefined,'photo-card-button');
 button.type='button';button.dataset.spotId=s.id;button.setAttribute('aria-controls','detail');
 const caption=node('span',undefined,'photo-card-label');
 const meta=node('span',CATEGORIES[s.category],'photo-card-category');
 caption.append(meta,node('strong',s.name),node('span','地図で見る →','photo-card-link'));
 button.append(figure.querySelector('.photo-frame'),caption);
 figure.prepend(button);card.append(figure);
 button.onclick=()=>{
  if(photoMode){storedFeedScroll=$('photo-browse').scrollTop;photoMode=false;forcePhotoPan=true;restoreFeedScroll=true;syncPhotoLayout();}
  lastOpener=button;lastOpenerId=s.id;navigate({id:s.id});
 };
 return card;
}
function renderPhotos(){
 if(!railHasMap||(!wideScreen.matches&&!photoMode))return;
 const phone=photoMode&&!wideScreen.matches;
 const visible=phone?null:visibleMapIds();
 const candidates=railItems.filter(s=>s.photoUrl&&isVisibleMapSpot(s)&&(phone||visible.has(s.id)));
 const shown=candidates.slice(0,phone?photoLimit:12);
 const key=JSON.stringify([phone,shown.map(s=>[s.id,s.name,s.category,s.photoUrl,s.photoAlt,s.photoCredit,s.photoSource,s.photoLicense])]);
 if(key!==renderedPhotos){
  renderedPhotos=key;
  const container=$('photo-cards'),existing=new Map([...container.children].map(card=>[card.dataset.id,card]));
  const wanted=shown.map(s=>{
   const key=JSON.stringify([s.id,s.name,s.category,s.photoUrl,s.photoAlt,s.photoCredit,s.photoSource,s.photoLicense]);
   const old=existing.get(s.id);
   if(old?.dataset.key===key)return old;
   const card=cardForSpot(s);card.dataset.id=s.id;card.dataset.key=key;return card;
  });
  const focus=document.activeElement;
  const reclaim=container.contains(focus)&&!wanted.some(card=>card.contains(focus));
  const onlyAppend=container.childElementCount<=wanted.length&&[...container.children].every((x,i)=>x===wanted[i]);
  if(onlyAppend)container.append(...wanted.slice(container.childElementCount));else container.replaceChildren(...wanted);
  if(reclaim||wanted.some(card=>card.contains(focus))&&document.activeElement!==focus)(reclaim?$('photo-title'):focus).focus({preventScroll:true});
 }
 $('photo-count').textContent=candidates.length?shown.length<candidates.length?shown.length+' / '+candidates.length+'件':candidates.length+'件':'';
 $('photo-empty').hidden=Boolean(candidates.length);
 $('photo-empty').textContent=phone?'この条件には掲載できる写真がありません。「地図に戻る」からピンで確認できます。':'この範囲には掲載できる写真がありません。地図のピンからスポットを確認できます。';
 $('photo-note').textContent=phone?'写真を選ぶと、その場所を地図で確認できます。':candidates.length>shown.length?'地図の範囲内。拡大すると絞り込めます。':'地図に映っている範囲の写真';
 $('more-photos').hidden=!phone||shown.length>=candidates.length;
 if(phone&&restoreFeedScroll){$('photo-browse').scrollTop=storedFeedScroll;restoreFeedScroll=false;}
}
function syncPhotoLayout(){
 const phone=photoMode&&!wideScreen.matches&&railHasMap;
 const desktop=wideScreen.matches&&railHasMap;
 workspace.classList.toggle('photo-feed-open',phone);mapStage.inert=phone;
 $('photo-rail').hidden=!(desktop||phone);
 $('browse-photos').hidden=wideScreen.matches||!railHasMap;
 $('browse-photos').setAttribute('aria-expanded',phone);
 $('browse-photos').textContent=phone?'地図に戻る':'写真で探す';
 $('base-map').hidden=phone;$('base-aerial').hidden=phone;$('photo-pins-toggle').hidden=phone;
 $('photo-browse').hidden=desktop&&Boolean(route().id)&&railItems.some(s=>s.id===route().id&&isVisibleMapSpot(s));
}
$('browse-photos').onclick=()=>{
 if(!railHasMap||wideScreen.matches)return;
 if(photoMode){storedFeedScroll=$('photo-browse').scrollTop;restoreFeedScroll=true;photoMode=false;navigate({id:''},true);}
 else{photoMode=true;navigate({id:''},true);$('photo-title').focus({preventScroll:true});}
};
$('more-photos').onclick=()=>{const prior=photoLimit;photoLimit+=photoBatch;renderPhotos();const first=$('photo-cards').children[prior]?.querySelector('button');first?.focus();};
wideScreen.addEventListener('change',()=>{photoMode=false;render();});
function render(){const r=route();if(data&&r.id){const selected=data.spots.find(s=>s.id===r.id);if(!selected)return navigate({id:''},true);if(r.course&&!guideCourse(r.course).stops.some(p=>p.id===r.id))return navigate({course:''},true);if(!filterSpots([selected],r).length)return navigate({q:'',category:'',foodType:'',lifeType:''},true);}const help=r.page==='help',calendar=r.page==='events';couponActive=renderFoodCampaign(r.page==='explore'&&r.category==='food')==='active';
 if(!couponActive)couponFilter='';
 for(const b of $('coupon-filters').children)b.setAttribute('aria-pressed',b.dataset.coupon===couponFilter);document.body.classList.toggle('map-mode',r.view==='map'&&!help&&!calendar);document.body.classList.toggle('saved-page',r.page==='saved');$('explore').hidden=help||calendar;$('help').hidden=!help;$('events').hidden=!calendar;document.querySelectorAll('.bottom-nav a').forEach(a=>{a.href=routeURL(document.baseURI,{page:a.dataset.page,view:r.view});if(a.dataset.page===r.page)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});
 document.querySelector('.brand').href=routeURL(document.baseURI);$('open-events').href=routeURL(document.baseURI,{page:'events'});$('calendar-back').href=routeURL(document.baseURI);$('food-sync-info').textContent=foodSyncInfo;if(help||calendar){if($('detail').open)$('detail').close();if(calendar){const year=Number(r.year||japanToday().slice(0,4)),nowYear=Number(japanToday().slice(0,4)),years=[...new Set([year,nowYear,nowYear+1,...(eventData?.records||[]).map(e=>e.year).filter(Boolean),...(eventData?.yearNotes||[]).map(n=>n.year)])].sort((a,b)=>b-a);$('calendar-year').replaceChildren(...years.map(y=>{const o=node('option',y+'年');o.value=y;return o;}));$('calendar-year').value=String(year);renderAnnualCalendar($('calendar-months'),eventData,{year});$('calendar-note').textContent='対象年の公表日程・例年の目安・中止・未定を分けています。情報確認日：'+(eventData?.updatedAt.slice(0,10)||'未取得')+'。過去年から翌年への自動繰越しはしません。';}return;}renderCourse(r);if(lastRenderedSearch!==r.q){$('search').value=r.q;lastRenderedSearch=r.q;} renderMapCategories(r);
 $('life-filter').hidden=r.category!=='life';$('life-type').value=r.lifeType;
 $('food-filter').hidden=r.category!=='food';const types=[...new Set((data?.spots||[]).filter(s=>s.category==='food'&&s.foodType).flatMap(s=>s.foodType.split('・').map(t=>t.trim()).filter(Boolean)))].sort((a,b)=>a.localeCompare(b,'ja'));$('food-type').replaceChildren(node('option','すべての種類'));$('food-type').firstChild.value='';for(const type of types){const o=node('option',type);o.value=type;$('food-type').append(o);}$('food-type').value=types.includes(r.foodType)?r.foodType:'';
 $('map-page-title').textContent=r.page==='saved'?'お気に入り':'地図で探す';$('loading').hidden=!loading;$('reset').hidden=!(r.q||r.category||r.foodType||r.lifeType||r.course);
 let items=filterSpots(data?.spots||[],{...r,saved:r.page==='saved'},favorites);if(couponFilter)items=items.filter(s=>couponTypeForSpot(s)===couponFilter);const course=guideCourse(r.course);if(course)items=course.stops.map(p=>items.find(s=>s.id===p.id)).filter(Boolean);if(locationPoint&&!course)items.sort((a,b)=>(!isVisibleMapSpot(a)?Infinity:distanceKm(locationPoint,a))-(!isVisibleMapSpot(b)?Infinity:distanceKm(locationPoint,b)));
 $('map-locate').disabled=locationPending||!items.some(isVisibleMapSpot);$('count').textContent=data?items.length+'件':'';$('food-sync-info').textContent=foodSyncInfo;$('data-date').textContent=data?'掲載データ更新 '+new Date(data.updatedAt).toLocaleDateString('ja-JP',{timeZone:'Asia/Tokyo'}):'';
 $('empty').hidden=loading||items.length>0;$('map-section').hidden=!items.length||help;
 const photoCanMap=items.some(isVisibleMapSpot)&&navigator.onLine&&!networkFallback;
 railItems=items;railHasMap=photoCanMap;syncPhotoLayout();
 if(!loading&&!items.length){if(!data)empty('情報を取得できませんでした','通信が戻ったら再読み込みしてください。初めての利用には通信が必要です。',true);else if(!data.spots.length)empty('掲載情報を準備しています','資料の確認が完了したスポットから掲載します。お気に入りや使い方を先にお試しいただけます。');else if(r.page==='saved')empty('お気に入りはまだありません','「探す」で気になる場所の☆を押すと、ここに保存されます。検索条件がある場合はリセットしてください。');else if(couponFilter){empty('この条件で表示できる対象店はありません','検索・料理の種類を変えるか、公式の対象店一覧をご確認ください。');}else empty('条件に合うスポットがありません','名前やカテゴリを変えて、もう一度探してみてください。');}
 let hasMap=false;if(items.length&&!help){renderMap(items);hasMap=!$('map').hidden;}
 renderFallback(items,hasMap);document.querySelector('.map-base-switch').hidden=!hasMap;
 railHasMap=hasMap;syncPhotoLayout();renderPhotos();
 const s=items.find(x=>x.id===r.id);const inMap=Boolean(hasMap&&s&&isVisibleMapSpot(s));
 const newPin=inMap&&selectedPinId!==r.id;configureDetail(inMap);selectMapSpot(inMap?r.id:'',inMap&&(forcePhotoPan||newPin&&lastOpenerId!==r.id));forcePhotoPan=false;selectedPinId=inMap?r.id:'';
 if(s&&!help){detail(s);if(newPin)requestAnimationFrame(()=>{if(route().id===s.id)revealSelectedMarker(s.id,lastOpenerId===s.id?lastOpener:null);});}else if($('detail').open){$('detail').close();const opener=(lastOpener?.isConnected&&!lastOpener.closest('[hidden], [inert]')?lastOpener:null)||document.querySelector('#map [data-spot-id="'+lastOpenerId+'"]')||document.querySelector('#fallback-spots [data-spot-id="'+lastOpenerId+'"]')||$('search');opener.focus({preventScroll:true});}
 if((!navigator.onLine||networkFallback))notice(data?'オフラインです。保存済みの情報を表示しています。地図・外部リンクには通信が必要です。':'オフラインです。初めての利用には通信が必要です。');
}
let detailId='',sheetSize=1;
const SHEET_MODES=['map','half','detail'],SHEET_LABELS=['地図優先','半分','詳細優先'];
const detailHome=$('detail').parentElement;
function configureDetail(mapMode){
 const panel=$('detail');const modeChanged=panel.classList.contains('map-detail')!==mapMode;
 if(modeChanged&&panel.open)panel.close();
 panel.classList.toggle('map-detail',mapMode);$('toggle-detail').hidden=!mapMode;
 const parent=mapMode?(wideScreen.matches?$('photo-rail'):mapStage):detailHome;
 if(panel.parentElement!==parent){const open=panel.open;const top=panel.scrollTop;parent.append(panel);if(open){panel.scrollTop=top;$('detail-title').focus({preventScroll:true});}}
 const adjustable=mapMode&&!wideScreen.matches;
 panel.classList.toggle('collapsed',adjustable&&sheetSize===0);
 panel.dataset.sheetSize=adjustable?SHEET_MODES[sheetSize]:'';
 const handle=$('toggle-detail');handle.hidden=!adjustable;
 handle.textContent=SHEET_LABELS[sheetSize];
 handle.setAttribute('aria-label','詳細パネル：'+SHEET_LABELS[sheetSize]+'。タップまたは上下キーで高さを変更');
 handle.setAttribute('aria-expanded',sheetSize!==0);
 $('detail-body').hidden=adjustable&&sheetSize===0;
}

function detail(s){const mediaKey=JSON.stringify([s.id,s.photoUrl,s.photoAlt,s.photoSource,s.photoLicense,s.photoCredit,s.photoStatus]);if(detailId!==mediaKey){if(detailId&&!detailId.startsWith('["'+s.id+'"')){$('detail').scrollTop=0;}$('detail-media').replaceChildren(photoFigure(s,{detail:true}));detailId=mediaKey;$('detail-access-details').open=false;}
 $('detail-title').textContent=s.name;
 const coupon=couponActive?couponTypeForSpot(s):'';
 $('detail-coupon').hidden=!coupon;$('detail-coupon').textContent=coupon?'食事券 '+coupon+'登録店｜12/31まで・店内飲食のみ':'';const distance=$('detail-distance');const canShowDistance=locationPoint&&isVisibleMapSpot(s);distance.hidden=!canShowDistance;distance.textContent=canShowDistance?'現在地から直線約 '+distanceKm(locationPoint,s).toFixed(1)+' km（徒歩距離ではありません）':'';$('detail-service-status').textContent=s.serviceStatus||'';$('detail-service-status').hidden=!s.serviceStatus;$('detail-category').textContent=CATEGORIES[s.category]+(s.lifeTypes?' / '+s.lifeTypes:'');$('detail-description').textContent=s.description||'';$('detail-fields').replaceChildren();for(const [key,label]of[['address','住所'],['locationLabel','地点'],['hours','営業時間'],['closed','定休日'],['price','料金']])$('detail-fields').append(node('dt',label),node('dd',s[key]||'要確認'));if(s.lifeTypes)$('detail-fields').append(node('dt','生活サービス'),node('dd',s.serviceHours||s.hours||'要確認'),node('dt','利用条件'),node('dd',s.serviceStatus||'最新状況は公式案内へ'),node('dt','掲載情報確認'),node('dd',s.officialCheckedAt||s.verifiedAt));if(s.mapPoints)$('detail-fields').append(node('dt','複数会場の代表地点'),node('dd',s.mapPoints.map(p=>p.name+' '+p.lat.toFixed(6)+', '+p.lng.toFixed(6)).join(' / ')));if(s.lat!==undefined)$('detail-fields').append(node('dt','参考座標'),node('dd',s.lat.toFixed(6)+', '+s.lng.toFixed(6)));if(s.category==='food'){$('detail-fields').append(node('dt','種類'),node('dd',s.foodType||'要確認'),node('dt',s.upstreamId?'関連案内確認':'情報確認'),node('dd',s.officialCheckedAt||'未確認'));}
 renderSpotEvents($('detail-events'),eventData,s.id);$('detail-description').textContent=s.description||'';$('detail-access-note').textContent=s.accessNote||'現地の案内と公開範囲をご確認ください。';$('detail-access-details').hidden=!s.accessNote;$('detail-route-note').textContent=(s.navigationPolicy==='disabled'?'この地点の経路案内は提供していません。':s.category==='food'?'営業案内は来店前に確認。':'現地の案内・公開範囲に従ってください。')+(s.mapScope==='name-address'?'地図は名称・住所検索です。入口・経路は未検証です。':s.mapScope==='surroundings'?'地図は施設周辺の掲載地点です。像・入口は未確認です。':'正確な位置・公開範囲は未確認です。');
 $('detail-source').textContent=`出典：${s.source} ／ ${s.upstreamId?'元データ取得':'掲載内容確認'}：${s.verifiedAt}`;$('detail-actions').replaceChildren();$('detail-secondary-actions').replaceChildren();const save=node('button',favorites.includes(s.id)?'お気に入りから外す':'お気に入りに保存','primary');save.onclick=()=>toggleFavorite(s.id);$('detail-actions').append(save);
 const mapParams=s.mapQuery?new URLSearchParams({api:'1',query:s.mapQuery}):null;if(mapParams&&s.mapPlaceId)mapParams.set('query_place_id',s.mapPlaceId);const mapsHref=mapParams?'https://www.google.com/maps/search/?'+mapParams:'';
 const dirParams=s.directionsMode&&s.mapQuery?new URLSearchParams({api:'1',destination:s.mapQuery,travelmode:'walking'}):null;if(dirParams&&s.mapPlaceId)dirParams.set('destination_place_id',s.mapPlaceId);const dirHref=dirParams?'https://www.google.com/maps/dir/?'+dirParams:'';
 for(const [href,label] of [[s.url,s.category==='food'?'店舗案内を開く':s.category==='stay'?'公開施設案内を開く':'関連する公開情報'],[mapsHref,s.mapScope==='name-address'?'Google Mapsで名称・住所を検索':'Google Mapsで掲載地点を確認'],[dirHref,s.mapScope==='name-address'?'名称・住所から徒歩経路を調べる':'施設周辺への徒歩経路を調べる'],[s.streetViewUrl,`周辺をStreet Viewで見る（${s.imageryDate||'撮影年月不明'}）`],[s.tel?'tel:'+s.tel.replace(/[^0-9+]/g,''):'','電話する']])if(href){const a=node('a',href===dirHref?'徒歩経路 ↗':label);if(href===dirHref)a.setAttribute('aria-label',label+'（Google Maps）');a.href=href;if(!href.startsWith('tel:')){a.target='_blank';a.rel='noopener noreferrer';} $(href===dirHref?'detail-actions':'detail-secondary-actions').append(a);}const links=(s.relatedLinks||[]).filter(link=>link.url!==s.url);$('detail-links').hidden=!links.length;$('detail-link-list').replaceChildren(...links.map(link=>externalLink(link.url,link.label)));if(!$('detail').open){const panel=$('detail'),mapPanel=panel.classList.contains('map-detail'),x=window.scrollX,y=window.scrollY;if(mapPanel){panel.show();$('detail-title').focus({preventScroll:true});if(window.scrollX!==x||window.scrollY!==y)window.scrollTo(x,y);}else panel.showModal();panel.scrollTop=0;}}
function renderMap(items){renderSpotMap(items,{tileUrl:config.tileUrl,offline:networkFallback,course:guideCourse(route().course),guideLines,couponTag:couponFilter,onViewport:queuePhotos,onSelect:(s,marker)=>{lastOpener=marker;lastOpenerId=s.id;navigate({id:s.id});}});setMapLocation(locationIsNear()?locationPoint:null);}
function locationIsNear(){return locationPoint&&distanceKm(locationPoint,{lat:33.73,lng:134.53})<=35;}
function showLocationFeedback(message){const box=$('map-location-feedback');box.hidden=!message;box.replaceChildren(node('span',message));if(message){const clear=node('button','×');clear.type='button';clear.setAttribute('aria-label','現在地の案内を閉じる');clear.onclick=()=>{box.hidden=true;};box.append(clear);}}
function renderCourse(r){const c=guideCourse(r.course);$('course-select').value=r.course;$('course-info').hidden=!c;$('course-map-note').hidden=!c;if(!c)return;$('course-picker').open=true;$('course-current-info').hidden=c.id!=='caretta';$('course-title').textContent=c.name+'コース';$('course-duration').textContent='公式の所要時間：'+c.duration+' ／ '+c.distance;$('course-note').textContent=c.note;$('course-step-list').replaceChildren(...c.steps.map(t=>node('li',t)));$('course-line-note').textContent=c.lineNote;const mapNotes={ohama:'大浜海岸：約40分。1→2は立寄り順の目安。点線は参道の参考歩道で、接続区間は未確認です。公式の確定経路ではありません。',yakuouji:'薬王寺：約1時間。1は寺院代表点です。境内の順序はコース欄へ。細部の位置・歩行線は未確認です。',awae:'あわえ：約1時間。A/Bは参考点です。出発・ルートは相談制のため固定の線はありません。',caretta:'博物館：約1時間の館内案内。入館料は別途。館内・駅からの歩行線は示していません。',ebisu:'えびす洞：約40分。点線は歩道・階段の参考区間で、公式の確定経路ではありません。集合場所は要確認。急な石段・小児危険・荒天中止。'};$('course-map-note').textContent=mapNotes[c.id]+(!guideLines&&['ohama','ebisu'].includes(c.id)?'参考線データを読み込めませんでした。':'');}
for(const c of GUIDE_COURSES){const o=node('option',c.name+'（'+c.duration+'）');o.value=c.id;$('course-select').append(o);}
$('course-select').onchange=()=>{navigate({course:$('course-select').value,page:'explore',view:'map',id:'',q:'',category:'',foodType:'',lifeType:''});$('course-steps').open=false;};
$('course-show-map').onclick=()=>{$('map-section').scrollIntoView({block:'start'});};$('map-courses').onclick=()=>{$('course-picker').open=true;$('course-picker').scrollIntoView({block:'start'});$('course-select').focus({preventScroll:true});};
$('coupon-filters').onclick=e=>{const button=e.target.closest('button[data-coupon]');if(!button||!couponActive)return;couponFilter=button.dataset.coupon;photoLimit=photoBatch;storedFeedScroll=0;restoreFeedScroll=true;navigate({id:''});};
$('photo-pins-toggle').onclick=()=>setPhotoPinMode($('photo-pins-toggle').getAttribute('aria-pressed')!=='true');
$('base-map').onclick=()=>setMapBase('map');$('base-aerial').onclick=()=>setMapBase('aerial');
$('calendar-year').onchange=()=>navigate({page:'events',year:$('calendar-year').value,id:'',q:'',category:'',foodType:'',lifeType:''});
$('search-form').onsubmit=e=>{e.preventDefault();navigate({q:$('search').value,id:'',course:''});};$('reset').onclick=()=>{$('search').value='';navigate({q:'',category:'',foodType:'',lifeType:'',id:'',course:''});};$('refresh').onclick=()=>load(true);$('life-type').onchange=()=>navigate({lifeType:$('life-type').value,id:''});$('food-type').onchange=()=>navigate({foodType:$('food-type').value,id:''});
function locateUser(fromMap){if(locationPending)return;if(!navigator.geolocation){showLocationFeedback('このブラウザでは現在地を利用できません。');return;}locationPending=true;$('map-locate').disabled=true;showLocationFeedback('現在地を確認しています…');navigator.geolocation.getCurrentPosition(p=>{locationPending=false;const {latitude:lat,longitude:lng,accuracy}=p.coords;if(!Number.isFinite(lat)||!Number.isFinite(lng)){locationPoint=null;render();showLocationFeedback('現在地を確認できませんでした。');return;}locationPoint={lat,lng,accuracy};render();const near=locationIsNear();if(fromMap&&near&&route().view==='map'&&!$('map').hidden)setMapLocation(locationPoint,true);showLocationFeedback(!near?'現在地が美波町周辺から離れているため、地図は移動しません。':route().course?'現在地を取得しました。コースの立寄り順は変わりません。':fromMap?'現在地の目安を表示しました。距離は目安です。':'近い順に表示しました。距離は直線の目安です。');},e=>{locationPending=false;locationPoint=null;render();showLocationFeedback(e.code===1?'位置情報は許可されていません。名前やカテゴリで探せます。':'現在地を取得できませんでした。通信や端末の設定をご確認ください。');},{timeout:10000,maximumAge:60000});}
$('map-locate').onclick=()=>locateUser(true);
$('close-detail').onclick=()=>navigate({id:''});
function setSheetSize(size){sheetSize=Math.max(0,Math.min(2,size));configureDetail(true);}
const sheetHandle=$('toggle-detail');
let dragStart=null,ignoreHandleClick=false;
sheetHandle.onclick=()=>{if(!ignoreHandleClick)setSheetSize((sheetSize+1)%3);};
sheetHandle.onkeydown=e=>{if(e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();setSheetSize(sheetSize+(e.key==='ArrowUp'?1:-1));}};
sheetHandle.onpointerdown=e=>{if(e.button!==0||!e.isPrimary)return;dragStart=e.clientY;sheetHandle.setPointerCapture(e.pointerId);};
sheetHandle.onpointercancel=()=>{dragStart=null;};
sheetHandle.onpointerup=e=>{
 if(dragStart===null)return;
 const motion=e.clientY-dragStart;dragStart=null;
 if(Math.abs(motion)<28)return;
 ignoreHandleClick=true;
 setSheetSize(sheetSize+(motion<0?1:-1));
 setTimeout(()=>{ignoreHandleClick=false;},160);
};
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&route().view==='map'&&route().id&&!document.querySelector('#share-dialog[open],#install-dialog[open],#terms-dialog[open]')){e.preventDefault();navigate({id:''});}});$('detail').addEventListener('cancel',e=>{e.preventDefault();navigate({id:''});});$('detail').onclick=e=>{if(! $('detail').classList.contains('map-detail')&&e.target===$('detail')){const rect=$('detail').getBoundingClientRect();if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)navigate({id:''});}};
$('clear').onclick=async()=>{try{for(const suffix of ['-favorites','-data','-learned','-shared-food'])localStorage.removeItem(KEY+suffix);favorites=[];learned=[];renderQuiz();if('caches'in window){for(const name of await caches.keys())if(name.startsWith('minamigo-test-'+new URL('./',document.baseURI).pathname+'-'))await caches.delete(name);}if('serviceWorker'in navigator){const reg=await navigator.serviceWorker.getRegistration('./');if(reg)await reg.unregister();}$('clear-status').textContent='この端末の保存データを削除しました。次回の利用には通信が必要です。';render();}catch{$('clear-status').textContent='保存データを削除できませんでした。ブラウザの設定からサイトデータを削除してください。';}};
window.addEventListener('hashchange',render);window.addEventListener('popstate',render);window.addEventListener('offline',render);window.addEventListener('online',()=>{networkFallback=false;detailId='';notice('通信が戻りました。掲載情報を再読み込みできます。');render();});
initAppUtilities(()=>data?.spots.find(s=>s.id===route().id),route);
if('serviceWorker'in navigator){navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(reg=>{const ready=()=>{waitingWorker=reg.waiting;if(waitingWorker&&navigator.serviceWorker.controller)$('update-notice').hidden=false;};ready();reg.addEventListener('updatefound',()=>{reg.installing?.addEventListener('statechange',ready);});}).catch(()=>notice('オフライン用の保存に失敗しました。オンラインでご利用ください。'));let refreshing=false,controlled=Boolean(navigator.serviceWorker.controller);navigator.serviceWorker.addEventListener('controllerchange',()=>{if(updateRequested&&!refreshing){refreshing=true;location.reload();}else if(controlled&&!refreshing){waitingWorker=navigator.serviceWorker.controller;$('update-notice').hidden=false;}controlled=true;});$('update').onclick=()=>{updateRequested=true;if(waitingWorker&&waitingWorker.state==='installed')waitingWorker.postMessage('ACTIVATE');else location.reload();};}
function renderQuiz(index=0){const q=QUIZZES[index];$('learn-progress').textContent=`学びスタンプ ${learned.length} / ${QUIZZES.length}`;const box=$('quiz-container');box.replaceChildren();const selector=node('div',undefined,'quiz-selector');QUIZZES.forEach((item,i)=>{const b=node('button',`第${i+1}問${learned.includes(item.id)?' ✓':''}`);b.setAttribute('aria-pressed',i===index);b.onclick=()=>renderQuiz(i);selector.append(b);});box.append(selector,node('h3',q.question));const result=node('p');result.setAttribute('role','status');const options=node('div',undefined,'quiz-options');q.choices.forEach((choice,i)=>{const b=node('button',choice);b.onclick=()=>{const correct=i===q.answer;result.textContent=(correct?'正解です。':'もう一度考えてみましょう。')+' '+q.explanation+' 出典：'+q.source;if(correct&&!learned.includes(q.id)){learned.push(q.id);try{localStorage.setItem(KEY+'-learned',JSON.stringify(learned));}catch{notice('学びスタンプを保存できませんでした。');}$('learn-progress').textContent=`学びスタンプ ${learned.length} / ${QUIZZES.length}`;}};options.append(b);});box.append(options,result);}
renderQuiz();render();load();
