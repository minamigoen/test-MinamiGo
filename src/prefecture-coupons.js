import {foodCampaignState} from './food-campaign.js';
import {verifiedPositions, positionSummary, initCouponMap} from './coupon-map.js';
export const normalize = s => String(s??'').normalize('NFKC').toLowerCase().replace(/[\s\u200b-\u200f]/g,'').replace(/[−―ｰ]/g,'-');
export function filterCouponShops(shops,{city='',type='',query=''}={}){
 const words=String(query).normalize('NFKC').trim().split(/\s+/).map(normalize).filter(Boolean);
 return shops.filter(s=>(!city||s.city===city)&&(!type||(type==='drink'?s.coupon==='B'||s.coupon==='C':s.coupon===type))&&words.every(w=>normalize(s.name+' '+s.address+' '+s.city).includes(w)));
}
const TYPES=['','A','B','C','drink'];
const typeLabels={A:'食事',B:'お酒＋食事',C:'お酒＋軽食'};
const cities='徳島市 鳴門市 小松島市 阿南市 吉野川市 阿波市 美馬市 三好市 勝浦町 上勝町 佐那河内村 石井町 神山町 那賀町 牟岐町 美波町 海陽町 松茂町 北島町 藍住町 板野町 上板町 つるぎ町 東みよし町'.split(' ');
const PAGE_SIZE=24;
export function directionsURL(s){return 'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(s.name+' '+s.city+' '+s.address);}
function start(){
 const $=id=>document.getElementById(id), node=(tag,text='',cls='')=>{const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e;};
 const input=$('query'), city=$('city'), filters=[...document.querySelectorAll('[data-type]')], quick=$('quick-cities'), list=$('results');
 let type='',shops=[],shown=PAGE_SIZE,dataLoaded=false,timer,state='',lastState='',selectedShop=null,positions=null;
 const indices=new Map();const position=s=>positions?.[indices.get(s)]||null;
 const map=initCouponMap($('coupon-map'),$('map-fit'),selectFromMap);
 const params=new URLSearchParams(location.search);type=TYPES.includes(params.get('type'))?params.get('type'):'';input.value=(params.get('q')||'').slice(0,100);
 for(const c of cities){const option=node('option',c);option.value=c;city.append(option)}
 city.value=cities.includes(params.get('city'))?params.get('city'):'';
 for(const c of ['美波町','海陽町','牟岐町','阿南市','徳島市']){const b=node('button',c);b.type='button';b.dataset.city=c;b.addEventListener('click',()=>{city.value=city.value===c?'':c;change()});quick.append(b)}
 function syncURL(){const u=new URL(location.href);for(const [k,v]of Object.entries({city:city.value,type,q:input.value.trim()})){if(v)u.searchParams.set(k,v);else u.searchParams.delete(k);}history.replaceState(null,'',u);}
 function change(){shown=PAGE_SIZE;render();syncURL()}
 input.addEventListener('input',change);city.addEventListener('change',change);
 filters.forEach(b=>b.addEventListener('click',()=>{type=b.dataset.type;change()}));
 $('clear').addEventListener('click',()=>{input.value='';city.value='';type='';change()});
 $('more').addEventListener('click',()=>{shown+=PAGE_SIZE;render(false)});
 function external(text,url){const a=node('a',text);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a;}
 function selectFromMap(s){const matches=filterCouponShops(shops,{city:city.value,type,query:input.value});const i=matches.indexOf(s);if(i<0)return;selectedShop=s;shown=Math.max(shown,Math.ceil((i+1)/PAGE_SIZE)*PAGE_SIZE);render(false);const el=document.getElementById('coupon-shop-'+indices.get(s));el?.scrollIntoView({block:'nearest'});}
 function card(s){const el=node('article','','shop'),top=node('div','','shop-top'),tag=node('span',s.coupon+' '+typeLabels[s.coupon],'tag '+s.coupon);el.id='coupon-shop-'+indices.get(s);if(s===selectedShop)el.classList.add('selected');top.append(tag,node('span',s.city,'city'));el.append(top,node('h3',s.name),node('p',s.address));const p=position(s);el.append(node('p',p?(p[2]==='facility'?'店舗の公開座標（参考）':p[2]==='block'?'街区・地番の代表点（参考）':'町丁目の代表点（参考）'):'位置未照合','position-tag'));const actions=node('div','','actions');if(map&&p){const b=node('button','アプリ地図で表示');b.type='button';b.addEventListener('click',()=>{selectedShop=s;map.focus(s);$('coupon-map').scrollIntoView({block:'nearest'});});actions.append(b)}actions.append(external('外部地図 ↗',directionsURL(s)));const tel=String(s.phone||'').replace(/[^\d]/g,'');if(tel.length>=10&&tel.length<=11){const a=node('a','電話');a.href='tel:'+tel;actions.append(a)}el.append(actions);return el}
 function render(updateMap=true){
  filters.forEach(b=>b.setAttribute('aria-pressed',String(type===b.dataset.type)));quick.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(city.value===b.dataset.city)));
  if(!dataLoaded)return;
  const matches=filterCouponShops(shops,{city:city.value,type,query:input.value});if(!matches.includes(selectedShop))selectedShop=null;$('result-count').textContent=matches.length.toLocaleString('ja-JP')+'件';list.replaceChildren();
  if(!matches.length)list.append(node('p','該当する登録情報がありません。条件を変えてください。','empty'));
  else list.append(...matches.slice(0,shown).map(card));
  $('more').hidden=shown>=matches.length;$('more').textContent='もっと表示（残り '+Math.max(0,matches.length-shown)+'件）';
  const c=positionSummary(matches,position);$('map-count').textContent='地図：'+(c.facility+c.block+c.area)+'件（店舗 '+c.facility+'・住所参考 '+(c.block+c.area)+'）／未照合 '+c.unplaced+'件';
  if(!positions||!map)$('map-count').textContent='位置情報を読み込めません。店舗一覧で検索できます。';
  if(updateMap&&map)map.render(matches,position);
 }
 function refresh(){
  clearTimeout(timer);state=foodCampaignState(Date.now());
  const badge=$('campaign-state');badge.classList.toggle('archived',state==='archived');badge.textContent=state==='active'?'開催中｜2026年12月31日まで':state==='archived'?'終了｜過去の登録店（現在は利用できません）':'利用開始前｜2026年10月1日から';
  if(lastState!==state){document.title=state==='archived'?'過去の食事券登録店 | 美波をめぐる':'県内の食事券登録店 | 美波をめぐる';document.querySelector('.section-head h2').firstChild.textContent=state==='archived'?'当時の登録店 ':'対象店舗 ';$('title').textContent=state==='archived'?'県内の食事券 登録店アーカイブ':'県内の食事券登録店';}
  lastState=state;
  const end=Date.parse(state==='inactive'?'2026-10-01T00:00:00+09:00':'2027-01-01T00:00:00+09:00');
  if(state!=='archived')timer=setTimeout(refresh,Math.max(1,Math.min(2147483647,end-Date.now())));
 }
 window.addEventListener('focus',refresh);window.addEventListener('pageshow',refresh);document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});refresh();
 Promise.all([fetch('./data/tokushima-coupons.json').then(r=>{if(!r.ok)throw Error('data');return r.arrayBuffer()}),fetch('./data/tokushima-coupon-positions.json').then(r=>r.ok?r.json():null).catch(()=>null)]).then(async ([raw,overlay])=>{
  const data=JSON.parse(new TextDecoder().decode(raw));
  if(!Array.isArray(data.shops)||!data.shops.length||data.shops.some(s=>!s.name||!s.address||!['A','B','C'].includes(s.coupon)))throw Error('invalid data');
  shops=data.shops;shops.forEach((s,i)=>indices.set(s,i));positions=await verifiedPositions(raw,overlay,shops.length);dataLoaded=true;list.setAttribute('aria-busy','false');
  $('dataset-info').textContent='公式掲載マップ '+shops.length.toLocaleString('ja-JP')+'件・'+data.snapshot+'取得（登録情報、現在の営業は未確認）';render();
 }).catch(()=>{list.setAttribute('aria-busy','false');$('error').hidden=false;$('dataset-info').textContent='登録情報の取得に失敗しました';});
}
if(typeof document!=='undefined')start();
