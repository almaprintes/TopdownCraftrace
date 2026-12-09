import {googleWebAvailable,startGoogleWebSignIn} from '../online/googleWebAuth.js';
import {appleWebAvailable,startAppleWebSignIn} from '../online/appleWebAuth.js';
import {currentRaceControlAccount,getMyRaceControlProfile,savedRaceControlIdentity,getRaceControlAuthProviders,switchRaceControlAccount} from '../online/raceControlOnline.js';
import {getPilotProfile,setPilotName,rememberVerifiedPilotName} from './pilotProfile.js';
import {getLanguage} from '../i18n/index.js';
import {inspectLocalProgress,localProgressSnapshot,readCloudBackup,cloudDataDigest,cloudConfirmedMarker,
  restoreCloudBackup,markCloudConfirmed,enableWelcomeCloud,welcomeCloudOwner,chooseLocalWelcomeBackup,cloudBackupStatus} from './cloudProgress.js';
import {welcomeProgressPlan} from './welcomeProgressPlan.js';
import {IS_PROD_BUILD} from '../buildTarget.js';
import './driver-welcome.css';

export const requiresDriverWelcome=()=>!IS_PROD_BUILD&&(googleWebAvailable()||appleWebAvailable());

export function mountDriverWelcome({callbackResult,onReady}={}){
  const en=getLanguage()==='en',t=(es,english)=>en?english:es;
  const root=document.createElement('main');root.id='tdr-driver-welcome';root.setAttribute('aria-labelledby','tdr-welcome-title');
  const base=import.meta.env.BASE_URL||'/';
  root.innerHTML=`
    <div class="tw-wrap">
      <section class="tw-art"><img alt="Top Down Race" src="${base}assets/logo.webp" fetchpriority="high"><span>${t('TU PRÓXIMA CARRERA','YOUR NEXT RACE')}</span></section>
      <section class="tw-card">
        <p class="tw-kicker">CRAFTRACE STUDIO</p><h1 id="tdr-welcome-title">${t('Bienvenido, piloto','Welcome, driver')}</h1>
        <p class="tw-intro">${t('Una cuenta para tu perfil y tu progreso.','One account for your driver and your progress.')}</p>
        <div data-tw-auth>
          <button type="button" class="tw-google" data-tw-google><span aria-hidden="true">G</span>${t('Continuar con Google','Continue with Google')}</button>
          <button type="button" class="tw-apple" data-tw-apple disabled><svg aria-hidden="true" viewBox="0 0 24 24"><path fill="currentColor" d="M17.1 12.2c0-2 1.6-3 1.7-3.1-.9-1.4-2.4-1.6-2.9-1.7-1.2-.1-2.4.7-3 .7-.7 0-1.7-.7-2.7-.6-1.4 0-2.7.8-3.4 2.1-1.5 2.5-.4 6.2 1.1 8.3.7 1 1.5 2.1 2.6 2 1.1 0 1.5-.7 2.8-.7 1.3 0 1.7.7 2.9.7s1.9-1 2.6-2c.8-1.1 1.1-2.2 1.1-2.3-.1 0-2.8-1.1-2.8-3.4ZM15.2 6.2c.6-.7 1-1.6.9-2.5-.8.1-1.8.6-2.4 1.2-.6.6-1 1.6-.9 2.4.9.1 1.8-.4 2.4-1.1Z"/></svg>${t('Continuar con Apple','Continue with Apple')}</button>
          <small data-tw-apple-note>${t('Comprobando Apple…','Checking Apple…')}</small>
          <button type="button" class="tw-text" data-tw-recovery>${t('Ya tengo una cuenta con correo','I already have an email account')}</button>
        </div>
        <form data-tw-email hidden>
          <label>${t('Correo de tu cuenta','Account email')}<input type="email" name="email" required autocomplete="username"></label>
          <label>${t('Contraseña','Password')}<input type="password" name="password" required autocomplete="current-password"></label>
          <button type="submit">${t('Entrar con mi cuenta','Sign into my account')}</button>
          <button type="button" class="tw-text" data-tw-back>${t('Volver','Back')}</button>
        </form>
        <form data-tw-name hidden>
          <label>${t('¿Cómo te llamamos en pista?','What should we call you on the track?')}<input name="nick" required minlength="3" maxlength="16" autocomplete="nickname" autocapitalize="words" spellcheck="false"></label>
          <button type="submit">${t('Crear perfil y jugar','Create profile and play')}</button>
        </form>
        <div data-tw-offline hidden><p>${t('Tu cuenta está verificada, pero no se pudo sincronizar. Tu partida seguirá guardándose en este dispositivo.','Your account is verified, but sync is unavailable. Progress will keep saving on this device.')}</p>
          <button type="button" data-tw-play-local>${t('Jugar por ahora','Play for now')}</button></div>
        <div data-tw-conflict hidden><p data-tw-conflict-note></p>
          <button type="button" data-tw-use-cloud>${t('Usar partida de la nube','Use cloud progress')}</button>
          <button type="button" data-tw-use-local>${t('Usar partida de este móvil','Use this device’s progress')}</button></div>
        <p class="tw-status" role="status" aria-live="polite" data-tw-status></p>
        <button type="button" class="tw-text" data-tw-retry hidden>${t('Volver a comprobar mi cuenta','Check my account again')}</button>
        <p class="tw-footer">${t('Tu cuenta guarda tu progreso. No necesitas descargar archivos.','Your account saves your progress. No files to download.')} <a href="https://almaprintes.github.io/TopdownCraftrace/studio/privacidad/" target="_blank" rel="noopener noreferrer">${t('Privacidad','Privacy')}</a></p>
      </section>
    </div>`;
  const q=(s)=>root.querySelector('[data-tw-'+s+']');
  const auth=q('auth'),email=q('email'),name=q('name'),conflict=q('conflict'),google=q('google'),apple=q('apple'),status=q('status'),retry=q('retry');
  let providers={google:googleWebAvailable(),apple:false},busy=false,finished=false,decision=null,offlineAccount=null;
  function show(stage){for(const [key,el] of Object.entries({auth,email,name,conflict,offline:q('offline')}))el.hidden=stage!==key;}
  function tell(value){status.textContent=value||'';}
  function block(value){
    busy=value;root.setAttribute('aria-busy',String(value));
    for(const button of root.querySelectorAll('button'))button.disabled=value;
    google.disabled=value||!providers.google;apple.disabled=value||!providers.apple;
  }
  function finish(id,nick){
    if(finished)return;
    if(savedRaceControlIdentity()!==id)throw new Error('Cuenta distinta');
    rememberVerifiedPilotName(nick);
    finished=true;root.remove();onReady?.();
  }
  async function afterProfile(id,nick){
    try{
      const local=inspectLocalProgress(),receipt=cloudConfirmedMarker(id);
      // The usual returning-device path only needs a small revision check.
      if(receipt&&local.meaningful){
        const current=await cloudBackupStatus();
        if(current.id===id&&current.revision===receipt.revision&&current.existing){
          enableWelcomeCloud(id);finish(id,nick);return;
        }
      }
      const [cloud,digest]=await Promise.all([readCloudBackup(),cloudDataDigest(localProgressSnapshot({allowEmpty:true}).data)]);
      if(savedRaceControlIdentity()!==id||(cloud&&cloud.id!==id))throw new Error('Cuenta distinta');
      const remote=cloud?{revision:cloud.revision,digest:await cloudDataDigest(cloud.snapshot.data)}:null;
      if(savedRaceControlIdentity()!==id)throw new Error('Cuenta distinta');
      const plan=welcomeProgressPlan({localMeaningful:local.meaningful,localDigest:digest,remote,
        receipt,previousOwner:welcomeCloudOwner(),currentId:id});
      if(plan==='restore')await restoreCloudBackup({expectedAccountId:id,expectedRevision:cloud.revision});
      else if(plan==='same')await markCloudConfirmed(id,cloud.revision,cloud.snapshot.data);
      else if(plan==='choose'||plan==='different-player'){
        decision={id,nick,revision:cloud?.revision||0};
        q('use-cloud').hidden=!cloud;
        q('conflict-note').textContent=cloud
          ?t('Hay una partida distinta en cada sitio. La que elijas sustituirá a la otra como partida activa.','This device and the cloud have different progress. Your choice will replace the other as the active save.')
          :t('Este móvil ya tiene otra partida. Confirma si quieres vincularla a esta cuenta.','This device already has progress. Confirm if you want to attach it to this account.');
        show('conflict');tell('');return;
      }
      enableWelcomeCloud(id);
    }catch{
      // Account and nickname are verified already. A cloud outage must not
      // delete local progress or authorize an unverified cloud overwrite.
      if(savedRaceControlIdentity()!==id)throw new Error('Cuenta distinta');
      offlineAccount={id,nick};show('offline');tell('');retry.hidden=false;return;
    }
    finish(id,nick);
  }
  async function checkAccount({initial=false}={}){
    retry.hidden=true;
    if(!savedRaceControlIdentity())return;
    if(!initial)tell(t('Comprobando tu cuenta…','Checking your account…'));
    block(true);
    try{
      const account=await currentRaceControlAccount({timeoutMs:10000});
      if(account.anonymous!==false||account.id!==savedRaceControlIdentity()){
        show('auth');tell(t('Vincula tu cuenta para conservar tu perfil y tu partida.','Connect your account to keep your profile and progress.'));return;
      }
      const profile=await getMyRaceControlProfile({timeoutMs:10000});
      if(account.id!==savedRaceControlIdentity())throw new Error('Cuenta distinta');
      if(profile?.nick?.length>=3){await afterProfile(account.id,profile.nick);return;}
      name.dataset.account=account.id;name.elements.nick.value=getPilotProfile().name;
      show('name');tell('');
    }catch{
      show('auth');retry.hidden=false;
      tell(t('No se pudo comprobar tu cuenta. Reintenta o vuelve a iniciar sesión.','We could not verify your account. Retry or sign in again.'));
    }finally{if(!finished)block(false);}
  }
  async function start(begin){
    if(busy)return;
    block(true);tell(t('Abriendo el acceso seguro…','Opening secure sign-in…'));
    try{await begin();}
    catch{block(false);tell(t('No se pudo abrir el acceso. Reintenta; tu partida no ha cambiado.','Sign-in could not open. Try again; your progress is unchanged.'));}
  }
  google.addEventListener('click',()=>void start(startGoogleWebSignIn));
  apple.addEventListener('click',()=>void start(startAppleWebSignIn));
  retry.addEventListener('click',()=>void checkAccount());
  q('recovery').addEventListener('click',()=>{show('email');tell('');email.elements.email.focus();});
  q('back').addEventListener('click',()=>{show('auth');tell('');google.focus();});
  email.addEventListener('submit',async e=>{
    e.preventDefault();if(busy)return;
    block(true);tell(t('Comprobando tu cuenta…','Checking your account…'));
    try{
      await switchRaceControlAccount(email.elements.email.value,email.elements.password.value);
      email.elements.password.value='';show('auth');await checkAccount();
    }catch{
      email.elements.password.value='';
      tell(t('No se pudo entrar con ese correo. Prueba con la cuenta de Google que ya utilizabas.','Email sign-in failed. Try the Google account you used before.'));block(false);
    }
  });
  name.addEventListener('submit',async e=>{
    e.preventDefault();if(busy)return;
    const id=name.dataset.account;block(true);tell(t('Guardando tu perfil…','Saving your profile…'));
    try{
      if(savedRaceControlIdentity()!==id)throw new Error('Cuenta distinta');
      const profile=await setPilotName(name.elements.nick.value);
      await afterProfile(id,profile.name);
    }catch(error){tell(en?'Could not save your name. Try a different name or retry.':
      /nombre|nick|reserv/i.test(error?.message||'')?String(error.message):'No se pudo guardar tu nombre. Inténtalo otra vez.');}
    finally{if(!finished)block(false);}
  });
  async function useProgress(source){
    if(busy||!decision)return;
    const {id,nick,revision}=decision;block(true);tell(t('Sincronizando tu partida…','Syncing your progress…'));
    try{
      if(savedRaceControlIdentity()!==id)throw new Error('Cuenta distinta');
      if(source==='cloud')await restoreCloudBackup({expectedAccountId:id,expectedRevision:revision});
      else await chooseLocalWelcomeBackup(id,revision);
      enableWelcomeCloud(id);finish(id,nick);
    }catch{
      tell(t('No se pudo sincronizar. Vuelve a comprobar la cuenta antes de elegir.','Could not sync. Check your account again before choosing.'));
      retry.hidden=false;block(false);
    }
  }
  q('play-local').addEventListener('click',()=>{
    if(!busy&&offlineAccount&&!q('offline').hidden){
      if(savedRaceControlIdentity()!==offlineAccount.id){void checkAccount();return;}
      finish(offlineAccount.id,offlineAccount.nick);
    }
  });
  q('use-cloud').addEventListener('click',()=>void useProgress('cloud'));
  q('use-local').addEventListener('click',()=>void useProgress('local'));
  window.addEventListener('pageshow',event=>{if(event.persisted&&!finished){block(false);tell('');}});
  root.style.setProperty('--tw-background',`url("${base}assets/ui/lobby/lobby_background_topdown_garage.webp")`);
  document.body.append(root);
  if(callbackResult?.ok===false)tell(t('El acceso no se completó. Vuelve a intentarlo.','Sign-in was not completed. Try again.'));
  else if(savedRaceControlIdentity()){
    tell(t('Comprobando tu cuenta…','Checking your account…'));
    void checkAccount({initial:true});
  }
  void getRaceControlAuthProviders().then(value=>{
    providers={google:value.google&&googleWebAvailable(),apple:value.apple&&appleWebAvailable()};block(busy);
    q('apple-note').textContent=providers.apple?'':t('Apple aún no está disponible.','Apple is not available yet.');
    if(!providers.google&&!providers.apple&&!savedRaceControlIdentity())tell(t('El acceso con Google o Apple no está disponible.','Google and Apple sign-in are unavailable.'));
  }).catch(()=>{q('apple-note').textContent=t('Apple aún no está disponible.','Apple is not available yet.');});
}
