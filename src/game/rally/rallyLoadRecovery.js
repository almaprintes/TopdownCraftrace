// Recover a failed lazy race import on DEV without starting an attempt twice,
// touching race results, or redirecting away from the trusted game URL.
const KEY='tdr2:ui:rally-load-recovery:v1';
const PARAM='rallyUpdate';
const identifier=v=>typeof v==='string'&&/^[a-z0-9][a-z0-9_-]{0,95}$/i.test(v)?v:null;
export function normalizeRallyLoadRecovery(value){
  const rallyId=identifier(value?.rallyId),soloTrackId=identifier(value?.soloTrackId);
  if(!rallyId||(value?.soloTrackId!=null&&!soloTrackId)||typeof value?.rated!=='boolean')return null;
  return {rallyId,soloTrackId,rated:value.rated};
}
function gameUrl(location){
  try{
    const url=new URL(location.href);
    return /\/TopdownCraftrace\/dev(?:-live)?\/(?:index\.html)?$/i.test(url.pathname)?url:null;
  }catch{return null;}
}
export function recoverRallyLoad({selection,storage,location,now=Date.now()}){
  const payload=normalizeRallyLoadRecovery(selection),url=gameUrl(location),token=String(Math.trunc(now));
  if(!payload||!url||url.searchParams.has(PARAM)||!/^\d{10,16}$/.test(token))return false;
  try{
    storage.setItem(KEY,JSON.stringify({token,selection:payload}));
    url.searchParams.set(PARAM,token);
    location.replace(url.href);
    return true;
  }catch{try{storage.removeItem(KEY);}catch{}return false;}
}
export function takeRallyLoadRecovery({storage,location,now=Date.now()}){
  const token=gameUrl(location)?.searchParams.get(PARAM);
  if(!token||!/^\d{10,16}$/.test(token))return null;
  try{
    const row=JSON.parse(storage.getItem(KEY)||'null');
    if(row?.token!==token)return null;
    storage.removeItem(KEY);
    if(now-Number(token)>15*60*1000||now<Number(token)-60000)return null;
    return normalizeRallyLoadRecovery(row.selection);
  }catch{return null;}
}
export async function prepareRallyRaceLaunch({warmRace,resourceFailed,isCurrent,recover}){
  if(!isCurrent())return 'cancelled';
  let ready=false;
  try{ready=await warmRace()===true;}catch{}
  if(!isCurrent())return 'cancelled';
  if(ready)return 'ready';
  if(!resourceFailed())return 'failed';
  // A transient connection may succeed without restarting the document.
  try{ready=await warmRace()===true;}catch{}
  if(!isCurrent())return 'cancelled';
  if(ready)return 'ready';
  return resourceFailed()&&recover()?'reload':'failed';
}
