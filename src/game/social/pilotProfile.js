import { openCloudAccountUi } from './cloudAccountUi.js';
import { claimRaceControlPilotNick, syncRaceControlProfile, getMyRaceControlProfile, hasSavedRaceControlSession } from '../online/raceControlOnline.js';
import { raceRankingFieldsHtml, bindRaceRankingFields, invalidateLocalRaceRankingCaches, resolveRaceRankingLocation } from './pilotRankingGeography.js';
const KEY='tdr2:pilotProfile:v1';
const LOCAL_GEO_KEY='tdr2:pilotRankingLocalLocation:v1';
function saveLocalRankingLocation(location){
  const value=resolveRaceRankingLocation(location);
  localStorage.setItem(LOCAL_GEO_KEY,JSON.stringify({version:1,...value}));
  return value;
}
function readLocalRankingLocation(){
  try{
    const value=JSON.parse(localStorage.getItem(LOCAL_GEO_KEY)||'null');
    return value?{continent_code:value.continentCode,country_code:value.countryCode,region_code:value.regionCode}:null;
  }catch{return null;}
}

const cleanName=value=>String(value??'').replace(/\s+/g,' ').trim().slice(0,16);

function randomId(){
  try{return crypto.randomUUID();}catch{}
  return `pilot-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,10)}`;
}

export function getPilotProfile(){
  let raw=null;
  try{raw=JSON.parse(localStorage.getItem(KEY)||'null');}catch{}
  const id=String(raw?.id||'').trim()||randomId();
  const name=cleanName(raw?.name||'');
  const profile={version:1,id,name,createdAt:Number(raw?.createdAt)||Date.now(),updatedAt:Number(raw?.updatedAt)||Date.now()};
  if(!raw?.id){try{localStorage.setItem(KEY,JSON.stringify(profile));}catch{}}
  return profile;
}

export async function setPilotName(value,{rankingLocation=null}={}){
  const name=cleanName(value);
  if(name.length<3)throw new Error('El nombre de piloto debe tener entre 3 y 16 caracteres.');
  if(hasSavedRaceControlSession()){
    // Legacy online identities are never replaced, even if the token expired.
    const confirmed=await claimRaceControlPilotNick(name);
    if(confirmed!==name)throw new Error('La reserva de nombre no coincide.');
    if(rankingLocation){
      await syncRaceControlProfile({nick:name,...rankingLocation});
      invalidateLocalRaceRankingCaches(localStorage);
    }
  }else if(rankingLocation){
    // Guest nickname and region are local-only, not reserved in Supabase.
    // A later social sign-in must confirm them before enabling online rankings.
    saveLocalRankingLocation(rankingLocation);
  }
  return rememberVerifiedPilotName(name);
}

// Used only with the nickname confirmed by the authenticated profile RPC.
export function rememberVerifiedPilotName(value){
  const name=cleanName(value);
  if(name.length<3)throw new Error('Nombre de piloto no válido.');
  const current=getPilotProfile();
  if(current.name===name)return current;
  const next={...current,name,updatedAt:Date.now()};
  localStorage.setItem(KEY,JSON.stringify(next));
  try{window.dispatchEvent(new CustomEvent('tdr:pilotprofile',{detail:next}));}catch{}
  return next;
}

export async function updatePilotRankingLocation(rankingLocation){
  const name=getPilotProfile().name;
  if(name.length<3)throw new Error('Primero configura tu nombre de piloto.');
  if(!hasSavedRaceControlSession())return saveLocalRankingLocation(rankingLocation);
  // Do not silently overwrite another device/account with a different nick.
  const existing=await getMyRaceControlProfile();
  if(existing&&existing.nick!==name)
    throw new Error('La cuenta online pertenece a otro piloto. Revisa Ajustes → Cuenta antes de guardar la región.');
  if(!existing)await claimRaceControlPilotNick(name);
  const rows=await syncRaceControlProfile({nick:name,...rankingLocation});
  invalidateLocalRaceRankingCaches(localStorage);
  return rows;
}
function mountPrompt(){
  if(typeof document==='undefined'||document.documentElement.hasAttribute('data-tdr-welcome-required')||document.querySelector('[data-tdr-pilot-prompt]'))return;
  const profile=getPilotProfile();
  if(profile.name)return;
  const en=String(document.documentElement?.lang||'').toLowerCase().startsWith('en');
  const root=document.createElement('div');
  root.dataset.tdrPilotPrompt='1';
  root.style.cssText='position:fixed;inset:0;z-index:2147483646;display:grid;place-items:center;padding:max(14px,env(safe-area-inset-top)) max(18px,env(safe-area-inset-right)) max(14px,env(safe-area-inset-bottom)) max(18px,env(safe-area-inset-left));box-sizing:border-box;background:rgba(2,8,14,.94);font-family:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:#fff';
  root.innerHTML=`<div style="width:min(520px,92vw);box-sizing:border-box;padding:18px;border:1px solid rgba(85,234,255,.42);background:linear-gradient(145deg,#081b27,#030b12);box-shadow:0 24px 70px rgba(0,0,0,.55);max-height:calc(100dvh - 22px);overflow-y:auto;-webkit-overflow-scrolling:touch">
    <div style="font-size:9px;font-weight:1000;letter-spacing:.18em;color:#62eaff">PERFIL DE PILOTO</div>
    <div style="margin-top:7px;font-size:clamp(24px,5vw,38px);line-height:1;font-weight:1000">¿CÓMO TE LLAMAMOS EN PISTA?</div>
    <div style="margin-top:11px;color:#9ab3c0;font-size:12px;line-height:1.45">Juega sin cuenta. Tu progreso se guarda en este dispositivo y podrás protegerlo más adelante.</div>
    <input data-pilot-name maxlength="16" autocomplete="nickname" autocapitalize="characters" spellcheck="false" placeholder="${en?'PILOT NICK':'NOMBRE DE PILOTO'}" style="display:block;width:100%;height:44px;margin-top:12px;box-sizing:border-box;border:1px solid #3e7184;background:#06131d;color:#fff;padding:0 14px;font-size:18px;font-weight:900;letter-spacing:.05em;outline:none" />
    ${raceRankingFieldsHtml(en,{localOnly:!hasSavedRaceControlSession()})}
    <div data-pilot-error style="min-height:18px;margin-top:7px;color:#ff8a93;font-size:10px;font-weight:800"></div>
    <button data-pilot-save type="button" style="width:100%;height:46px;border:1px solid #59eaff;background:#0d5265;color:#fff;font-size:13px;font-weight:1000;letter-spacing:.08em;touch-action:manipulation">JUGAR SIN CUENTA</button>
    <button data-pilot-existing type="button" style="width:100%;height:40px;margin-top:10px;border:1px solid #658fa1;background:#0b2331;color:#c8f2ff;font-size:11px;font-weight:900;touch-action:manipulation">YA TENGO CUENTA · RECUPERAR PARTIDA</button>
    <div style="margin-top:9px;text-align:center;color:#607b89;font-size:9px">3–16 caracteres · podrás cambiarlo más adelante</div>
  </div>`;
  document.body.appendChild(root);
  const input=root.querySelector('[data-pilot-name]'),error=root.querySelector('[data-pilot-error]'),save=root.querySelector('[data-pilot-save]');
  const geoFields=bindRaceRankingFields(root);
  let submitting=false,lastPointerAt=0;
  const submit=async()=>{
    if(submitting)return;
    submitting=true;
    if(save){save.disabled=true;save.textContent=hasSavedRaceControlSession()?'COMPROBANDO EN SUPABASE…':'GUARDANDO PARTIDA…';}
    if(error)error.textContent='';
    try{
      const rankingLocation=geoFields.read();
      await setPilotName(input?.value||'',{rankingLocation});
      root.remove();
    }catch(err){
      if(error)error.textContent=String(err?.message||'No se pudo reservar el nombre');
      input?.focus?.();
    }finally{
      submitting=false;
      if(save){save.disabled=false;save.textContent='JUGAR SIN CUENTA';}
    }
  };
  root.querySelector('[data-pilot-existing]')?.addEventListener('click',()=>openCloudAccountUi());
  save?.addEventListener('pointerup',e=>{e.preventDefault();lastPointerAt=Date.now();void submit();});
  save?.addEventListener('click',()=>{if(Date.now()-lastPointerAt<500)return;void submit();});
  input?.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();submit();}});
  setTimeout(()=>input?.focus?.(),180);
}

function ensureSettingsStyle(){
  if(typeof document==='undefined'||document.getElementById('tdr-pilot-account-style'))return;
  const style=document.createElement('style');style.id='tdr-pilot-account-style';style.textContent=`
#tdr-settings2 [data-tdr-pilot-profile-settings] .tdr-pilot-name{min-width:180px;flex:1;height:40px;box-sizing:border-box;border:1px solid #3e7184;border-radius:8px;background:#06131d;color:#fff;padding:0 12px;font:900 14px system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;letter-spacing:.05em;outline:none}
#tdr-settings2 [data-tdr-pilot-profile-settings] .tdr-pilot-name:focus{border-color:#59eaff;box-shadow:0 0 0 2px rgba(89,234,255,.12)}
#tdr-settings2 [data-tdr-pilot-profile-settings] .tdr-pilot-save{min-height:40px;padding:0 18px;border:1px solid #45dfff;border-radius:8px;background:#123c4d;color:#fff;font-weight:1000;letter-spacing:.06em;cursor:pointer;touch-action:manipulation}
#tdr-settings2 [data-tdr-pilot-profile-settings] .tdr-pilot-status{min-height:14px;margin-top:8px;color:#6ff0b4;font-size:9px;font-weight:900;letter-spacing:.04em}
`;
  document.head.appendChild(style);
}

function mountSettingsProfile(){
  if(typeof document==='undefined')return;
  const root=document.getElementById('tdr-settings2');
  if(!root)return;
  const accountTab=root.querySelector('[data-tab="account"]');
  if(!accountTab?.classList?.contains('on'))return;
  const grid=root.querySelector('.s2body .s2grid');
  if(!grid||grid.querySelector('[data-tdr-pilot-profile-settings]'))return;
  ensureSettingsStyle();
  const en=String(document.documentElement?.lang||'').toLowerCase().startsWith('en');
  const profile=getPilotProfile();
  const card=document.createElement('section');card.className='s2card wide';card.dataset.tdrPilotProfileSettings='1';
  card.innerHTML=`<div class="s2label">${en?'DRIVER PROFILE':'PERFIL DE PILOTO'}</div><div class="s2desc">${en?'This is the name attached to laps and replays you share with other testers. Changing it keeps your internal driver identity.':'Este es el nombre que acompaña a las vueltas y repeticiones que compartes con otros testers. Cambiarlo conserva tu identidad interna de piloto.'}</div><div class="s2row"><input class="tdr-pilot-name" data-pilot-settings-name maxlength="16" autocomplete="nickname" autocapitalize="characters" spellcheck="false" aria-label="${en?'Driver name':'Nombre de piloto'}"><button type="button" class="tdr-pilot-save" data-pilot-settings-save>${en?'SAVE NAME':'GUARDAR NOMBRE'}</button></div><div class="tdr-pilot-status" data-pilot-settings-status>${profile.name?(en?`CURRENT: ${profile.name}`:`ACTUAL: ${profile.name}`):''}</div>${raceRankingFieldsHtml(en)}<div class="s2row"><button type="button" class="tdr-pilot-save" data-pilot-ranking-save>${en?'SAVE RANKING REGION':'GUARDAR REGIÓN DE RANKING'}</button></div><div class="tdr-pilot-status" data-pilot-ranking-status role="status">${en?'Checking existing ranking region…':'Comprobando región de ranking…'}</div>`;
  // Keep the editor accessible, but inside More settings rather than a
  // competing account card. No duplicate profile on the main screen.
  const advanced=grid.querySelector('.tdr-account-extra');
  if(advanced){
    card.className='tdr-pilot-edit-panel';
    advanced.insertBefore(card,advanced.querySelector('.s2label'));
  }else{
    const firstCard=grid.querySelector('.s2card');
    if(firstCard?.nextSibling)grid.insertBefore(card,firstCard.nextSibling);else grid.appendChild(card);
  }
  const input=card.querySelector('[data-pilot-settings-name]'),button=card.querySelector('[data-pilot-settings-save]'),status=card.querySelector('[data-pilot-settings-status]');
  const geoFields=bindRaceRankingFields(card);
  const geoButton=card.querySelector('[data-pilot-ranking-save]'),geoStatus=card.querySelector('[data-pilot-ranking-status]');
  if(input)input.value=profile.name||'';
  // Only read the already-owned profile. Never infer geography from iOS,
  // GPS or the current network, and never mutate on account-tab entry.
  const rankingProfile=hasSavedRaceControlSession()
    ?getMyRaceControlProfile():Promise.resolve(readLocalRankingLocation());
  void rankingProfile.then(current=>{
    geoFields.prefill(current);
    if(!geoStatus?.isConnected)return;
    geoStatus.textContent=!hasSavedRaceControlSession()
      ?(en?'Saved on this device. Connect a verified account to join rankings.':'Guardada en este dispositivo. Protege tu partida para entrar en los rankings.')
      :current?.country_code==='XX'
      ?(en?'Region incomplete · choose it to join geographic rankings.':'Región incompleta · elígela para aparecer en los rankings geográficos.')
      :(en?'Current ranking region loaded.':'Región actual cargada.');
  }).catch(()=>{
    if(geoStatus?.isConnected)geoStatus.textContent=en?'Unable to read current region. You may retry.':'No se pudo consultar la región. Puedes volver a intentarlo.';
  });
  let lastPointerAt=0;
  let saving=false;
  const saveName=async()=>{
    if(saving)return;
    saving=true;
    if(button){button.disabled=true;button.textContent=en?'CHECKING…':'COMPROBANDO…';}
    try{
      const next=await setPilotName(input?.value||'');
      if(input)input.value=next.name;
      const heading=root.querySelector('#tdr-cloud-account-modal [data-cloud-pilot]');
      if(heading)heading.textContent=next.name;
      if(status){status.style.color='#6ff0b4';status.textContent=en?`SAVED: ${next.name}`:`GUARDADO: ${next.name}`;}
    }catch(err){
      if(status){status.style.color='#ff8a93';status.textContent=String(err?.message||'No se pudo verificar el nombre de piloto');}
      input?.focus?.();
    }finally{
      saving=false;
      if(button){button.disabled=false;button.textContent=en?'SAVE NAME':'GUARDAR NOMBRE';}
    }
  };
  let geoSaving=false;
  const saveGeo=async()=>{
    if(geoSaving)return;
    geoSaving=true;
    if(geoButton){geoButton.disabled=true;geoButton.textContent=en?'SAVING…':'GUARDANDO…';}
    try{
      const location=geoFields.read();
      await updatePilotRankingLocation(location);
      if(geoStatus){geoStatus.style.color='#6ff0b4';geoStatus.textContent=hasSavedRaceControlSession()?(en?'Region saved for online rankings.':'Región guardada para rankings online.'):(en?'Region saved on this device.':'Región guardada en este dispositivo.');}
    }catch(err){
      if(geoStatus){geoStatus.style.color='#ff8a93';geoStatus.textContent=String(err?.message||'No se pudo guardar la región.');}
    }finally{
      geoSaving=false;
      if(geoButton){geoButton.disabled=false;geoButton.textContent=en?'SAVE RANKING REGION':'GUARDAR REGIÓN DE RANKING';}
    }
  };
  geoButton?.addEventListener('click',()=>{void saveGeo();});
  button?.addEventListener('pointerup',e=>{e.preventDefault();lastPointerAt=Date.now();void saveName();});
  button?.addEventListener('click',()=>{if(Date.now()-lastPointerAt<500)return;void saveName();});
  input?.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();void saveName();}});
}

function installSettingsProfileBridge(){
  if(typeof window==='undefined'||typeof document==='undefined')return;
  const run=()=>{try{mountSettingsProfile();}catch{}};
  const start=()=>{
    run();
    const observer=new MutationObserver(()=>run());
    observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['class']});
  };
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
}

export function installPilotProfilePrompt(){
  if(typeof window==='undefined')return;
  const run=()=>setTimeout(mountPrompt,180);
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',run,{once:true});else run();
  window.addEventListener('tdr:bootready',run,{once:true});
}

try{window.__tdrPilotProfile={get:getPilotProfile,setName:setPilotName};}catch{}
installPilotProfilePrompt();
installSettingsProfileBridge();
