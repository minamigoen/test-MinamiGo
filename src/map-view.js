import {CATEGORIES,isVisibleMapSpot,mapPointsForSpot} from './data.js';
import {PHOTO_PIN_ZOOM,choosePhotoPins} from './photo-pins.js';

export const AERIAL_URL='https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/{z}/{x}/{y}.jpg';
const aerialCredit='出典：<a href="https://maps.gsi.go.jp/development/ichiran.html">国土地理院</a> / Landsat8 (GSI, TSIC, GEO Grid/AIST; USGS), GEBCO / 一部施設座標 © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a> (ODbL) / 地点：<a href="https://geoshape.ex.nii.ac.jp/nrct-poi/resource/37/370000162300.html">CODH / CC BY 4.0</a>';
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e;};
let map,markers,referenceLines,bases,userDot,userAccuracy,base='map',signature='';
let photoMode=false,photoFrame=0,activePhotoPopup=null;
const failedPhotos=new Set();
export function setPhotoPinMode(enabled){
 photoMode=Boolean(enabled);
 if(photoMode)failedPhotos.clear();else activePhotoPopup?.remove();
 document.getElementById('photo-pins-toggle').setAttribute('aria-pressed',photoMode);
 queuePhotoPins();
}
function queuePhotoPins(){
 if(!photoFrame)photoFrame=requestAnimationFrame(()=>{photoFrame=0;renderPhotoPins();});
}
function renderPhotoPins(){
 const note=document.getElementById('photo-pins-note');
 const canvas=document.getElementById('map');
 const active=photoMode&&map&&!canvas.hidden&&!canvas.closest('.map-stage').inert;
 const large=active&&map.getZoom()>=PHOTO_PIN_ZOOM;
 const points=[];
 if(large)markers.eachLayer(marker=>{
  const pos=map.latLngToContainerPoint(marker.getLatLng()),el=marker.getElement();
  const url=marker.photoUrl;
  if(el)points.push({id:marker.spotId,x:pos.x,y:pos.y,el,marker,url,photo:Boolean(url&&!failedPhotos.has(url)),selected:el.classList.contains('selected')});
 });
 const size=large?map.getSize():null;
 const groups=size?choosePhotoPins(points,{width:size.x,height:size.y,limit:size.x<600?8:12}):[];
 const chosen=new Map(groups.map(g=>[g.el,g]));
 const suppressed=new Set(groups.filter(g=>g.el.classList.contains('has-pin-thumb')).flatMap(g=>g.members.filter(m=>m.el!==g.el&&!m.selected).map(m=>m.el)));
 if(markers)markers.eachLayer(marker=>{
  const el=marker.getElement();
  if(!el)return;
  const group=chosen.get(el),url=group?.url,current=el.querySelector('.pin-thumb');
  const hidden=suppressed.has(el)&&!el.matches(':focus');
  el.classList.toggle('photo-group-member',hidden);
  if(hidden){el.setAttribute('aria-hidden','true');el.tabIndex=-1;}
  else{el.removeAttribute('aria-hidden');el.tabIndex=0;}
  let badge=el.querySelector('.photo-group-size');
  marker.photoGroup=group?.members.length>1?group.members.map(m=>m.marker):null;
  if(marker.photoGroup){
   if(!badge){badge=document.createElement('b');badge.className='photo-group-size';badge.setAttribute('aria-hidden','true');el.append(badge);}
   badge.textContent='+'+(marker.photoGroup.length-1);
   el.setAttribute('aria-label',marker.photoGroup.length+'件の写真を開く');
  }else{badge?.remove();el.removeAttribute('aria-label');}
  if(current&&url===current.getAttribute('src'))return;
  if(current){current.remove();el.classList.remove('has-pin-thumb');}
  if(!url)return;
  const img=document.createElement('img');
  img.className='pin-thumb';img.alt='';img.loading='lazy';img.decoding='async';img.referrerPolicy='no-referrer';img.setAttribute('fetchpriority','low');img.setAttribute('aria-hidden','true');
  img.addEventListener('load',()=>{if(img.isConnected&&img.naturalWidth){el.classList.add('has-pin-thumb');queuePhotoPins();}},{once:true});
  img.addEventListener('error',()=>{if(img.isConnected){failedPhotos.add(url);img.remove();el.classList.remove('has-pin-thumb');queuePhotoPins();}},{once:true});
  el.append(img);img.src=url;
 });
 note.hidden=!active;
 const msg=!active?'':!large?'写真を見るには地図を拡大してください。':groups.length?'「＋」は近くの写真の枚数です。写真の出典はスポットの詳細へ。':'この範囲は通常のピンで表示しています。';
 if(note.textContent!==msg)note.textContent=msg;
}

function enableIntentionalWheel(canvas){
 const hint=document.getElementById('map-wheel-help');
 const desktop=matchMedia('(hover: hover) and (pointer: fine)');
 const setActive=active=>{
  active=active&&desktop.matches;
  if(active)map.scrollWheelZoom.enable();else map.scrollWheelZoom.disable();
  canvas.classList.toggle('wheel-active',active);
  hint.textContent=active?'ホイールで拡大・縮小できます。地図の外へ出すかEscキーで解除します。':'地図をクリックすると、マウスホイールで拡大・縮小できます。';
 };
 canvas.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse')setActive(true);});
 canvas.addEventListener('focusin',()=>{if(canvas.matches(':focus-visible'))setActive(true);});
 canvas.addEventListener('pointerleave',()=>setActive(false));
 canvas.addEventListener('focusout',e=>{if(!canvas.contains(e.relatedTarget))setActive(false);});
 canvas.addEventListener('keydown',e=>{if(e.key==='Escape')setActive(false);});
 window.addEventListener('blur',()=>setActive(false));
 desktop.addEventListener('change',()=>setActive(false));
}

function openPhotoGroup(marker,onSelect){
 const origin=marker.getElement(),list=document.createElement('div');
 list.className='photo-group-list';
 list.append(el('h3','この周辺の写真 '+marker.photoGroup.length+'件'));
 const gallery=el('div',undefined,'photo-group-gallery');list.append(gallery);
 let selecting=false;
 for(const m of marker.photoGroup){
  const b=el('button');b.type='button';b.dataset.spotId=m.spotId;
  const img=el('img');img.alt='';img.loading='lazy';img.decoding='async';img.referrerPolicy='no-referrer';img.src=m.photoUrl;
  img.addEventListener('error',()=>img.remove(),{once:true});
  b.append(img,el('span',m.spotRecord.name));gallery.append(b);
  b.onclick=()=>{selecting=true;map.closePopup();onSelect(m.spotRecord,origin);};
 }
 activePhotoPopup=L.popup({className:'photo-group-popover',maxWidth:310,autoPanPadding:[16,18],closeButton:true}).setLatLng(marker.getLatLng()).setContent(list).openOn(map);
 activePhotoPopup.once('remove',()=>{if(!selecting&&origin.isConnected&&!origin.classList.contains('photo-group-member'))origin.focus({preventScroll:true});});
 gallery.firstElementChild?.focus({preventScroll:true});
}
export function setMapLocation(point,focus=false){
 if(!map)return;
 if(!point){userDot?.remove();userAccuracy?.remove();return;}
 const position=[point.lat,point.lng],radius=Number.isFinite(point.accuracy)?Math.min(10000,Math.max(0,point.accuracy)):0;
 if(!userDot){userDot=L.circleMarker(position,{radius:8,weight:3,color:'#fff',fillColor:'#085cc2',fillOpacity:1,interactive:false,className:'minamigo-user-position'});userAccuracy=L.circle(position,{radius,weight:1,color:'#085cc2',fillOpacity:.12,interactive:false,className:'minamigo-user-accuracy'});}
 userAccuracy.setLatLng(position).setRadius(radius).addTo(map);userDot.setLatLng(position).addTo(map).bringToFront();
 if(focus)map.setView(position,Math.max(map.getZoom(),Math.min(15,Math.round(18-Math.log2(Math.max(radius,10)/10)))),{animate:false});
}
export function mapViewport(){if(!map)return null;const p=map.getCenter();return {lat:p.lat,lng:p.lng,zoom:map.getZoom()};}
export function setMapBase(value){
 base=value==='aerial'?'aerial':'map';
 for(const id of ['map','aerial'])document.getElementById('base-'+id).setAttribute('aria-pressed',id===base);
 document.getElementById('map-imagery-note').hidden=base!=='aerial';
 document.getElementById('map-tile-status').textContent='';
 if(map){for(const layer of Object.values(bases))if(map.hasLayer(layer))map.removeLayer(layer);bases[base].addTo(map);}
}
export function visibleMapIds(){
 if(!map||!markers)return new Set();
 const bounds=map.getBounds(),ids=new Set();
 markers.eachLayer(marker=>{if(bounds.contains(marker.getLatLng()))ids.add(marker.spotId);});
 return ids;
}
export function renderSpotMap(items,{tileUrl,onSelect,onViewport,couponTag='',offline=false,course=null,guideLines=null}){
 const canvas=document.getElementById('map'),status=document.getElementById('map-status');
 const points=items.filter(isVisibleMapSpot).flatMap(s=>{const locations=mapPointsForSpot(s);return locations.map(p=>({...s,lat:p.lat,lng:p.lng,pointName:p.name,markerPhoto:locations.length===1?s.photoUrl:''}));});const segments=(guideLines?.segments||[]).filter(s=>s.course===course?.id);let created=false;
 canvas.hidden=!points.length||!navigator.onLine||offline;canvas.closest('.map-stage').hidden=canvas.hidden;canvas.closest('.map-workspace').classList.toggle('without-map',canvas.hidden);if(!points.length&&markers){markers.clearLayers();referenceLines?.clearLayers();signature='';}
 if(!points.length)status.textContent='この条件のスポットは、地図に表示できる位置情報が確認できていません。';
 else if(!navigator.onLine||offline)status.textContent='オフラインのため地図を表示できません。保存済みの情報は下で確認できます。';
 else{
  if(!map){
   created=true;map=L.map(canvas,{center:[33.73,134.53],zoom:12,scrollWheelZoom:false,zoomAnimation:false,fadeAnimation:false,markerZoomAnimation:false});
   enableIntentionalWheel(canvas);
   map.on("moveend zoomend resize",()=>{onViewport?.();queuePhotoPins();});
   bases={map:L.tileLayer(tileUrl,{maxZoom:18,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors / 地点：<a href="https://geoshape.ex.nii.ac.jp/nrct-poi/resource/37/370000162300.html">CODH / CC BY 4.0</a>'}),aerial:L.tileLayer(AERIAL_URL,{maxZoom:18,attribution:aerialCredit})};
   for(const layer of Object.values(bases))layer.on('tileerror',()=>{if(map.hasLayer(layer))document.getElementById('map-tile-status').textContent='背景を読み込めません。地図・空中写真の切替をお試しください。';});
   referenceLines=L.layerGroup().addTo(map);markers=L.layerGroup().addTo(map);setMapBase(base);
  }
  const next=JSON.stringify([course?.id||'',couponTag,points.map(s=>[s.id,s.lat,s.lng,s.name,s.photoUrl,s.photoLink,s.pointName]),segments]);
  if(next!==signature){
   activePhotoPopup?.remove();signature=next;markers.clearLayers();referenceLines.clearLayers();for(const segment of segments){L.polyline(segment.points,{color:'#fff',weight:8,opacity:.95,interactive:false,className:'course-reference-outline'}).addTo(referenceLines);L.polyline(segment.points,{color:'#963c3a',weight:4,opacity:1,dashArray:'8 6',interactive:false,className:'course-reference-line'}).addTo(referenceLines);}
   for(const s of points){
    const number=course?.stops.find(p=>p.id===s.id)?.number;
    const marker=L.marker([s.lat,s.lng],{autoPanOnFocus:false,icon:L.divIcon({className:'map-pin category-'+s.category+(number?' course-pin':'')+(['A','B','C'].includes(couponTag)?' coupon-pin coupon-'+couponTag.toLowerCase():'')+(s.mapScope==='sheet-reference'?' reference-pin':''),html:'<span aria-hidden="true">'+(number||(['A','B','C'].includes(couponTag)?couponTag:''))+'</span>',iconSize:[44,44],iconAnchor:[22,22]}),title:(number?number+'. ':'')+s.pointName+'（参考地点）',alt:s.pointName+'の詳細を開く'}).addTo(markers);
    marker.spotId=s.id;marker.photoUrl=s.markerPhoto;marker.spotRecord=s;
    const select=()=>marker.photoGroup&&marker.getElement().classList.contains('has-pin-thumb')?openPhotoGroup(marker,onSelect):onSelect(s,marker.getElement());
    marker.on('click',select);
    marker.getElement().addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();select();}});
   }
   map.fitBounds([...points.map(s=>[s.lat,s.lng]),...segments.flatMap(s=>s.points)],{maxZoom:course?16:15,padding:[30,30],animate:false});if(created&&points.length>40)map.setView([33.73,134.53],12,{animate:false});
  }
  const refs=points.filter(s=>s.mapScope==='sheet-reference').length;
  status.textContent=`${points.length}件の参考地点（道路区間・複数会場を含む）${refs?'（宿泊元表の参考座標 '+refs+'件）':''}。入口・経路・現況は未確認です。`;
  const size=map.getSize();if(size.x!==canvas.clientWidth||size.y!==canvas.clientHeight)map.invalidateSize();
 }
 queuePhotoPins();
}
export function revealSelectedMarker(id,preferred){
 const panel=document.getElementById('detail');
 if(!map||!panel.open||panel.dataset.sheetSize==='detail'||!panel.classList.contains('map-detail')||!matchMedia('(max-width:900px)').matches)return;
 const marker=preferred?.classList?.contains('map-pin')&&preferred?.isConnected&&preferred.dataset.spotId===id?preferred:map.getContainer().querySelector('.map-pin.selected');
 if(!marker||marker.dataset.spotId!==id)return;
 const pin=marker.getBoundingClientRect(),sheet=panel.getBoundingClientRect(),canvas=map.getContainer().getBoundingClientRect();
 if(pin.right<canvas.left||pin.left>canvas.right||pin.top>canvas.bottom||pin.bottom<canvas.top)return;
 const needed=Math.ceil(pin.bottom-sheet.top+15);
 const available=Math.floor(pin.top-canvas.top-12);
 if(needed>0&&available>0)map.panBy([0,Math.min(needed,available)],{animate:false});
}
export function selectMapSpot(id,pan=false){
 if(photoMode)queuePhotoPins();
 if(map){map.closePopup();const selectedMarkers=[];markers.eachLayer(m=>{const selected=m.spotId===id;const e=m.getElement();if(e){e.classList.toggle('selected',selected);e.setAttribute('aria-pressed',selected);e.setAttribute('role','button');e.dataset.spotId=m.spotId;}if(selected)selectedMarkers.push(m);});if(pan&&selectedMarkers.length){map.stop();if(selectedMarkers.length===1)map.panTo(selectedMarkers[0].getLatLng(),{animate:false});else map.fitBounds(selectedMarkers.map(m=>m.getLatLng()),{padding:[30,30],maxZoom:13,animate:false});}}
}
