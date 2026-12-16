import {parseLiveCode} from './craftraceLiveProtocol.js';

const PARAM='sala';
const PENDING='tdr2:jinamarInvite:v1';
export function jinamarInviteUrl(code){
 const value=parseLiveCode(code);
 if(!value)return null;
 const url=new URL('https://almaprintes.github.io/TopdownCraftrace/dev/');
 url.hash=new URLSearchParams({[PARAM]:value}).toString();
 return url.href;
}
export function jinamarWhatsAppInvite(code,intro){
 const url=jinamarInviteUrl(code);
 return url?'https://wa.me/?text='+encodeURIComponent(intro+' '+url):null;
}
export function takeJinamarInvite({location=globalThis.location,history=globalThis.history,storage,now=Date.now()}={}){
 if(!location?.href)return null;
 // Storage can be disabled or inaccessible in some web views.
 if(storage===undefined)try{storage=globalThis.sessionStorage;}catch{}
 const url=new URL(location.href);
 let pending=null;
 try{
  const saved=JSON.parse(storage?.getItem(PENDING)||'null');
  storage?.removeItem(PENDING);
  if(saved&&saved.expires>now)pending=parseLiveCode(saved.code);
 }catch{}
 const fragment=new URLSearchParams(url.hash.slice(1));
 if(!fragment.has(PARAM))return pending;
 const invite=parseLiveCode(fragment.get(PARAM));
 fragment.delete(PARAM);
 url.hash=fragment.toString();
 try{history?.replaceState(history.state,'',url);}catch{}
 return invite;
}
export function rememberJinamarInvite(code,{storage,now=Date.now()}={}){
 const value=parseLiveCode(code);
 if(value)try{(storage??globalThis.sessionStorage)?.setItem(PENDING,JSON.stringify({code:value,expires:now+30*60*1000}));}catch{}
}

// Preserve the invite when a first visit opens the existing Google account
// welcome and the OAuth callback returns without the original fragment.
export function stashJinamarInviteFromUrl(href){
 const url=new URL(href);
 const code=parseLiveCode(new URLSearchParams(url.hash.slice(1)).get(PARAM));
 if(code)rememberJinamarInvite(code);
}
