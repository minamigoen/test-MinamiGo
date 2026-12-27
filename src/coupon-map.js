// Independent map layer for the official voucher snapshot. Coordinates bind to
// byte-identical source JSON before any point is drawn.
export async function verifiedPositions(raw, overlay, count){
 if(!overlay||!Array.isArray(overlay.positions)||overlay.positions.length!==count||typeof overlay.sourceSha256!=='string')return null;
 if(!globalThis.crypto?.subtle)return null;
 const hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',raw))].map(b=>b.toString(16).padStart(2,'0')).join('');
 if(hash!==overlay.sourceSha256)return null;
 return overlay.positions.map(p=>Array.isArray(p)&&Number.isFinite(p[0])&&p[0]>33.4&&p[0]<34.45&&Number.isFinite(p[1])&&p[1]>133.5&&p[1]<134.95&&['facility','area','block'].includes(p[2])?p:null);
}
export function positionSummary(items,position){
 const counts={facility:0,block:0,area:0,unplaced:0};
 for(const s of items)counts[position(s)?.[2]||'unplaced']++;
 return counts;
}
export function initCouponMap(element,fitButton,onShop){
 const L=globalThis.L;if(!L)return null;
 const map=L.map(element,{zoomControl:true,scrollWheelZoom:false,preferCanvas:true}).setView([33.94,134.25],9);
 // The app uses the same map tiles and valid attribution as Minami mode.
 L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:18,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'}).addTo(map);
 const layer=L.layerGroup().addTo(map);let rows=[],selected=null,byShop=new Map;
 const toNode=(tag,t,cls)=>{const e=document.createElement(tag);if(t)e.textContent=t;if(cls)e.className=cls;return e};
 const groupBy=(list,key)=>{const m=new Map;for(const x of list){const k=key(x);if(!m.has(k))m.set(k,[]);m.get(k).push(x)}return [...m.values()]};
 const coordinate=r=>[r.p[0],r.p[1]];
 function popup(group){
  const wrap=toNode('div'),area=group.some(r=>r.p[2]!=='facility'),label=group.length===1?group[0].s.name:group.length+'件の登録情報';
  wrap.append(toNode('p',label,'coupon-popup-title'),toNode('p',area?'住所の代表点を含みます。実店舗の位置は要確認。':'営業施設の公開座標（現在の入口・営業は未確認）','coupon-popup-sub'));
  if(group.length===1&&group[0].p[3])wrap.append(toNode('p',group[0].p[3]+'（参考）','coupon-popup-sub'));
  const list=toNode('div','','coupon-popup-list');
  for(const {s,p} of group){
   const b=toNode('button',s.coupon+' '+s.name+(p[2]==='facility'?'':'（住所参考）'));b.type='button';b.addEventListener('click',()=>onShop(s));list.append(b);
  }
  wrap.append(list);return wrap;
 }
 function repaint(){
  layer.clearLayers();byShop=new Map;
  const z=map.getZoom(),groups=z<14?groupBy(rows,r=>{const q=map.project(coordinate(r),z);return Math.floor(q.x/60)+':'+Math.floor(q.y/60)}):
   groupBy(rows,r=>r.p[0]+':'+r.p[1]);
  for(const group of groups){
   const types=new Set(group.map(r=>r.s.coupon)),type=types.size===1?[...types][0]:'mixed',approx=group.every(r=>r.p[2]!=='facility'),size=group.length>1?42:34;
   const html=toNode('span',group.length>1?String(group.length):group[0].s.coupon);
   const classes=['coupon-marker',type,approx?'approx':'',group.length>1?'cluster':'',group.some(r=>r.s===selected)?'selected':''].filter(Boolean).join(' ');
   const title=group.length===1?group[0].s.name+(approx?'（住所参考）':''):group.length+'件（クリックで確認）';
   const marker=L.marker(coordinate(group[0]),{icon:L.divIcon({html,className:classes,iconSize:[size,size],iconAnchor:[size/2,size/2]}),title,alt:title,keyboard:true}).addTo(layer);
   marker.bindPopup(()=>popup(group),{maxWidth:265});
   marker.on('click',()=>{if(group.length>1&&map.getZoom()<14){const bounds=L.latLngBounds(group.map(coordinate));if(bounds.getNorthEast().distanceTo(bounds.getSouthWest())>40){map.closePopup();map.fitBounds(bounds.pad(.18),{maxZoom:16,padding:[25,25]});}}});
   for(const r of group){byShop.set(r.s,marker)}
  }
 }
 function fit(){
  if(!rows.length){map.setView([33.94,134.25],9);return}
  if(rows.length===1){map.setView(coordinate(rows[0]),rows[0].p[2]==='facility'?16:14);return}
  map.fitBounds(L.latLngBounds(rows.map(coordinate)),{maxZoom:15,padding:[30,30]});
 }
 fitButton.addEventListener('click',fit);map.on('zoomend',repaint);
 function render(items,position){rows=items.map(s=>({s,p:position(s)})).filter(r=>r.p);if(!items.includes(selected))selected=null;map.closePopup();fit();repaint()}
 function focus(s){const row=rows.find(r=>r.s===s);if(!row)return;selected=s;map.setView(coordinate(row),row.p[2]==='facility'?17:15);repaint();byShop.get(s)?.openPopup()}
 return {render,focus,fit,map};
}
