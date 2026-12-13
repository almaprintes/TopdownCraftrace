const KEY='tdr2:ui:practice-recovery:v1';
const PARAM='practiceUpdate';

// A browser can keep a failed dynamic import cached until the next document.
export function isRaceResourceLoadFailure(error){
 const message=String(error?.message||error||'');
 return /unable to preload css|dynamically imported module|importing a module script failed|loading chunk|load failed|networkerror|failed to fetch/i.test(message);
}
function getUrl(location){
 try{
  const url=new URL(location.href);
  if(!/\/TopdownCraftrace\/dev(?:-live)?\/(?:index\.html)?$/i.test(url.pathname))return null;
  return url;
 }catch{return null;}
}
export function recoverPracticeLoad({storage,location,now=Date.now()}){
 const url=getUrl(location);
 if(!url||url.searchParams.has(PARAM))return false;
 try{
  const token=String(Math.trunc(now));
  if(!/^\d{10,16}$/.test(token))return false;
  storage.setItem(KEY,token);
  url.searchParams.set(PARAM,token);
  location.replace(url.href);
  return true;
 }catch{return false;}
}
export function takePracticeRecovery({storage,location}){
 const url=getUrl(location),token=url?.searchParams.get(PARAM);
 if(!token||!/^\d{10,16}$/.test(token))return false;
 try{
  if(storage.getItem(KEY)!==token)return false;
  storage.removeItem(KEY);return true;
 }catch{return false;}
}
