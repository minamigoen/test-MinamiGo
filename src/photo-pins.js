// Group photographs in screen space without moving the source coordinates.
export const PHOTO_PIN_ZOOM=11;
export const PHOTO_PIN_LIMIT=12;
export function choosePhotoPins(points,{width,height,limit=PHOTO_PIN_LIMIT}){
 const visible=points.filter(p=>p.x>=0&&p.x<=width&&p.y>=0&&p.y<=height);
 const cx=width/2,cy=height/2,dist=p=>(p.x-cx)**2+(p.y-cy)**2;
 const order=(a,b)=>Number(Boolean(b.selected))-Number(Boolean(a.selected))||dist(a)-dist(b)||a.id.localeCompare(b.id);
 const candidates=visible.filter(p=>p.photo).sort(order);
 const used=new Set(),picks=[];
 for(const representative of candidates){
  if(picks.length>=limit)break;
  if(used.has(representative.id)||representative.x<36||representative.x>width-36||representative.y<32||representative.y>height-32)continue;
  const members=candidates.filter(p=>!used.has(p.id)&&Math.abs(p.x-representative.x)<74&&Math.abs(p.y-representative.y)<61);
  for(const p of members)used.add(p.id);
  picks.push({...representative,members});
 }
 return picks;
}
