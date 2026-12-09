export const CHALLENGE_HOME='https://almaprintes.github.io/TopdownCraftrace/dev/';
export const CHALLENGE_PARAM='reto';
const QUEUED='tdr2:pendingLapChallenge:v1';
const TRACK=/^[a-z0-9][a-z0-9_-]{0,95}$/;
const CAR=/^[a-z0-9][a-z0-9_-]{0,47}$/;
const TTL=30*60*1000;

export function makeLapChallenge(value){
  const {trackId,targetMs,carId=null}=value||{};
  if(typeof trackId!=='string'||!TRACK.test(trackId)||trackId==='track01'||
    !Number.isSafeInteger(targetMs)||targetMs<1000||targetMs>7200000)return null;
  return {trackId,targetMs,carId:typeof carId==='string'&&CAR.test(carId)&&carId!=='stock'?carId:null};
}
export function encodeLapChallenge(value){
  const c=makeLapChallenge(value);if(!c)return null;
  return ['v1',c.trackId,c.targetMs,c.carId||'-'].join('.');
}
export function decodeLapChallenge(value){
  if(typeof value!=='string'||value.length>162)return null;
  const [v,trackId,ms,car,...rest]=value.split('.');
  if(v!=='v1'||rest.length||!/^\d{4,7}$/.test(ms??'')||(car!=='-'&&!CAR.test(car??'')))return null;
  return makeLapChallenge({trackId,targetMs:Number(ms),carId:car==='-'?null:car});
}
export function lapChallengeUrl(value){
  const token=encodeLapChallenge(value);if(!token)return null;
  const url=new URL(CHALLENGE_HOME);url.searchParams.set(CHALLENGE_PARAM,token);return url.href;
}
export function formatChallengeTime(ms){
  if(!Number.isSafeInteger(ms)||ms<0)return '—';
  return `${Math.floor(ms/60000)}:${String(Math.floor(ms/1000)%60).padStart(2,'0')}.${String(ms%1000).padStart(3,'0')}`;
}
export function challengeFromUrl(href){
  try{
    const url=new URL(href);
    if(url.origin+url.pathname!==CHALLENGE_HOME)return null;
    const raw=url.searchParams.getAll(CHALLENGE_PARAM);
    return raw.length===1?decodeLapChallenge(raw[0]):null;
  }catch{return null;}
}
// Keep a valid incoming link across the Google consent round-trip in this tab.
export function rememberIncomingLapChallenge(href,storage=globalThis.sessionStorage,now=Date.now()){
  const value=challengeFromUrl(href);if(!value)return null;
  try{storage.setItem(QUEUED,JSON.stringify({token:encodeLapChallenge(value),at:now}));}catch{}
  return value;
}
export function pendingLapChallenge(href,storage=globalThis.sessionStorage,now=Date.now()){
  try{
    const url=new URL(href);
    if(url.origin+url.pathname!==CHALLENGE_HOME)return null;
    if(url.searchParams.has(CHALLENGE_PARAM))return challengeFromUrl(href);
    const row=JSON.parse(storage.getItem(QUEUED)||'null');
    return Number.isFinite(row?.at)&&now>=row.at&&now-row.at<=TTL?decodeLapChallenge(row.token):null;
  }catch{return null;}
}
export function clearPendingLapChallenge(href=globalThis.location.href,storage=globalThis.sessionStorage,history=globalThis.history){
  try{storage.removeItem(QUEUED);}catch{}
  const url=new URL(href);
  if(url.searchParams.has(CHALLENGE_PARAM)){
    url.searchParams.delete(CHALLENGE_PARAM);
    history.replaceState(history.state,'',url.pathname+url.search+url.hash);
  }
}
// Use the same validity as the recorded personal best. Clean-lap bonuses
// are separate from validity in ordinary time trial.
export function bestLapForChallenge(rows,since){
  const times=(Array.isArray(rows)?rows:[]).filter(row=>Number(row?.t??row?.timestamp)>=since&&
    row.valid!==false&&row.invalid!==true).map(row=>Math.round(Number(row.lapMs)));
  const valid=times.filter(n=>Number.isSafeInteger(n)&&n>=1000&&n<=7200000);
  return valid.length?Math.min(...valid):null;
}
