// Choose thumbnails in screen space, not from the data's geographical order.
export const PHOTO_PIN_ZOOM=15;
export const PHOTO_PIN_LIMIT=12;
export function choosePhotoPins(points,{width,height,limit=PHOTO_PIN_LIMIT}){
 const picks=[],ids=new Set();
 const visible=points.filter(p=>p.x>=-12&&p.x<=width+12&&p.y>=-12&&p.y<=height+12);
 const centerX=width/2,centerY=height/2;
 const dist=p=>(p.x-centerX)**2+(p.y-centerY)**2;
 const candidates=visible.filter(p=>p.photo&&p.x>=24&&p.x<=width-24&&p.y>=24&&p.y<=height-24);
 candidates.sort((a,b)=>Number(Boolean(b.selected))-Number(Boolean(a.selected))||dist(a)-dist(b)||a.id.localeCompare(b.id));
 for(const p of candidates){
  if(picks.length>=limit)break;
  if(ids.has(p.id))continue;
  if(visible.some(q=>q!==p&&Math.abs(p.x-q.x)<27&&Math.abs(p.y-q.y)<25))continue;
  if(picks.some(q=>Math.abs(p.x-q.x)<44&&Math.abs(p.y-q.y)<40))continue;
  picks.push(p);ids.add(p.id);
 }
 return picks;
}
