// Tokushima's public food-voucher campaign. The exact boundaries are Japan time,
// independent of browser timezone. Primary source: pref.tokushima.lg.jp/.../7315636/.
const start=Date.parse('2026-10-01T00:00:00+09:00');
const end=Date.parse('2027-01-01T00:00:00+09:00');

export function foodCampaignState(now){
 if(!Number.isFinite(now))return 'inactive';
 return now<start?'inactive':now<end?'active':'archived';
}

export function initFoodCampaign(active,archive,onExpiry){
 let enabled=false,timer,previous;
 function refresh(){
  clearTimeout(timer);
  const now=Date.now(),state=enabled?foodCampaignState(now):'hidden';
  const moveFocus=state==='archived'&&active.contains(document.activeElement);
  active.hidden=state!=='active';
  archive.hidden=state!=='archived';
  if(state!=='archived')archive.open=false;
  if(previous==='active'&&state==='archived')onExpiry?.();
  previous=state;
  if(moveFocus)archive.querySelector('summary').focus({preventScroll:true});
  if(state==='active'||state==='inactive'){
   // Browsers cap setTimeout to 2^31−1 ms. Recheck without relying on a server.
   timer=setTimeout(refresh,Math.max(1,Math.min(2147483647,(state==='active'?end:start)-now)));
  }
  return state;
 }
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
 window.addEventListener('pageshow',refresh);
 window.addEventListener('focus',refresh);
 return visible=>{enabled=visible;return refresh();};
}
