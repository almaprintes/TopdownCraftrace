import {CAR_SPECS} from '../cars/carSpecs.js';
import {isCarUnlocked} from '../cars/carUnlocks.js';
import {getTrackPublicName} from '../tracks/trackPublicNames.js';
import {hasTrack,TRACK_REGISTRY} from '../tracks/trackRegistry.js';
import {getLanguage} from '../i18n/index.js';
import {IS_PROD_BUILD} from '../buildTarget.js';
import {makeLapChallenge,lapChallengeUrl,formatChallengeTime,pendingLapChallenge,
  clearPendingLapChallenge,bestLapForChallenge} from '../social/lapChallengeLink.js';
import {carPreviewCandidates,attachCarPreviewFallback} from './carPreviewAssets.js';
import {makeLapChallengeCard} from '../social/lapChallengeCard.js';
import './lap-challenge.css';

const english=()=>getLanguage()==='en';
const tr=(a,b)=>english()?b:a;
function node(tag,cls,text){
  const el=document.createElement(tag);if(cls)el.className=cls;if(text)el.textContent=text;return el;
}
const isKnownTrack=id=>Object.hasOwn(TRACK_REGISTRY,id)&&hasTrack(id);
const isKnownCar=id=>id&&Object.hasOwn(CAR_SPECS,id);
const carName=id=>isKnownCar(id)?CAR_SPECS[id]?.name||id:'';
const manualSelect=input=>{input.focus();input.select();};

export function mountLapChallengeShare(card,record,lapDetail,{victory=false}={}){
  if(IS_PROD_BUILD||!isKnownTrack(record.trackId))return;
  const carId=lapDetail?.carId||null;
  const data=makeLapChallenge({trackId:record.trackId,targetMs:record.bestLapMs,carId:isKnownCar(carId)?carId:null});
  const url=lapChallengeUrl(data);
  if(!url)return;
  const actions=node('div','pd-lap-share');
  const button=node('button','tdr-challenge-primary',victory?tr('Compartir victoria','Share victory'):tr('Compartir reto','Share challenge'));button.type='button';
  actions.append(button);card.append(actions);
  const title=tr('Top Down RACE · Reto amistoso','Top Down RACE · Friendly challenge');
  const name=getTrackPublicName(data.trackId);
  const time=formatChallengeTime(data.targetMs),car=carName(data.carId);
  const text=victory?tr(`Te gané 😏 Hice ${time} en ${name}. ¿Revancha?`,
    `I beat you 😏 I ran ${time} at ${name}. Rematch?`):tr(`¿Puedes batir mi ${time} en ${name}${car?' con el '+car:''}?`,
    `Can you beat my ${time} at ${name}${car?' in the '+car:''}?`);
  const track=TRACK_REGISTRY[data.trackId];
  button.addEventListener('click',()=>openShareCard({title,name,time,car,carId:data.carId,text,url,victory,track}));
}

function loadChallengeCar(carId){
  return new Promise(resolve=>{
    const img=new Image();
    const paths=carPreviewCandidates(carId,CAR_SPECS[carId]);
    let dispose=()=>{};
    const finish=value=>{clearTimeout(timer);dispose();resolve(value);};
    const timer=setTimeout(()=>finish(null),1500);
    dispose=attachCarPreviewFallback(img,paths,{onLoad:()=>finish(img),onExhausted:()=>finish(null)});
  });
}

function openShareCard({title,name,time,car,carId,text,url,victory,track}){
  const dialog=node('dialog','tdr-challenge-dialog tdr-challenge-share-dialog');
  dialog.setAttribute('aria-label',title);
  const heading=node('h1',null,victory?tr('Comparte tu victoria','Share your victory'):tr('Comparte el reto','Share your challenge'));
  const close=node('button','tdr-challenge-close',tr('Cerrar','Close'));close.type='button';
  const header=node('div','tdr-challenge-share-heading');header.append(heading,close);
  const preview=node('img','tdr-challenge-share-preview');preview.hidden=true;
  preview.alt=[name,time,car].filter(Boolean).join(' · ');
  const status=node('p','tdr-challenge-note',tr('Preparando la tarjeta…','Preparing the card…'));status.setAttribute('role','status');
  const controls=node('div','tdr-challenge-actions');
  const share=node('button','tdr-challenge-primary',tr('Compartir tarjeta','Share card'));share.type='button';share.hidden=true;
  const download=node('a','tdr-challenge-download',tr('Guardar imagen','Save image'));download.hidden=true;
  const copy=node('button',null,tr('Copiar enlace','Copy link'));copy.type='button';
  const input=node('textarea','tdr-challenge-share-url');input.readOnly=true;input.hidden=true;input.rows=2;
  input.setAttribute('aria-label',tr('Enlace del reto','Challenge link'));input.value=url;
  const caption=text+'\n'+url;
  controls.append(share,download,copy);dialog.append(header,preview,status,controls,input);
  let objectUrl=null,file=null,busy=false;
  close.addEventListener('click',()=>dialog.close());
  dialog.addEventListener('close',()=>{
    if(objectUrl)URL.revokeObjectURL(objectUrl);
    dialog.remove();
  },{once:true});
  copy.addEventListener('click',async()=>{
    try{
      await navigator.clipboard.writeText(url);
      status.textContent=tr('Enlace copiado. Pégalo junto a la imagen.','Link copied. Paste it with the image.');
    }catch{
      input.hidden=false;manualSelect(input);
      status.textContent=tr('Copia este enlace y envíalo junto a la imagen.','Copy this link and send it with the image.');
    }
  });
  share.addEventListener('click',async()=>{
    if(!file||busy)return;
    busy=true;
    try{await navigator.share({files:[file],text:caption});}
    catch(error){
      if(error?.name!=='AbortError'){
        status.textContent=tr('Guarda la imagen y pega el enlace en el mismo chat.','Save the image and paste the link in the same chat.');
        download.focus();
      }
    }finally{busy=false;}
  });
  document.body.append(dialog);dialog.showModal();
  makeLapChallengeCard({track:name,time,car,points:track?.raceCenterline||track?.centerline,closed:track?.closed,
    english:english(),victory},()=>loadChallengeCar(carId)).then(blob=>{
    if(!dialog.open)return;
    if(!blob)throw new Error('No challenge image');
    const filename='top-down-race-'+(victory?'rematch':'challenge')+'.png';
    objectUrl=URL.createObjectURL(blob);
    preview.src=objectUrl;preview.hidden=false;
    download.href=objectUrl;download.download=filename;download.hidden=false;
    try{
      file=new File([blob],filename,{type:'image/png'});
      share.hidden=!(typeof navigator.share==='function'&&navigator.canShare?.({files:[file]}));
    }catch{share.hidden=true;}
    status.textContent=tr('Si la app no adjunta el enlace, usa «Copiar enlace».','If the app drops the link, use “Copy link”.');
  }).catch(()=>{
    if(dialog.open)status.textContent=tr('No se pudo crear la imagen. Aún puedes copiar el enlace.','Could not create the image. You can still copy the link.');
  });
}

export function mountIncomingLapChallenge(scene){
  if(IS_PROD_BUILD)return;
  const challenge=pendingLapChallenge(location.href);
  if(!challenge)return;
  const available=isKnownTrack(challenge.trackId);
  const offered=isKnownCar(challenge.carId)&&isCarUnlocked(challenge.carId)?challenge.carId:null;
  const selected=scene.selectedCarId;
  const carId=offered||(isKnownCar(selected)&&isCarUnlocked(selected)?selected:'helix_spark');
  const dialog=node('dialog','tdr-challenge-dialog');dialog.setAttribute('aria-labelledby','tdr-challenge-title');
  const tag=node('p','tdr-challenge-kicker',tr('TOP DOWN RACE · RETO AMISTOSO','TOP DOWN RACE · FRIENDLY CHALLENGE'));
  const heading=node('h1',null,available?getTrackPublicName(challenge.trackId):tr('Pista no disponible','Track unavailable'));heading.id='tdr-challenge-title';
  const benchmark=node('p','tdr-challenge-target',formatChallengeTime(challenge.targetMs));
  const subtitle=node('p',null,tr('Tiempo a batir','Time to beat'));
  const carLine=node('p','tdr-challenge-car',tr('Correrás con: ','You’ll drive: ')+carName(carId));
  const note=node('p','tdr-challenge-note',available
    ?tr('Reto informal, sin clasificación. Las mejoras del coche pueden ser distintas.',
      'An informal challenge, not ranked. Car upgrades can differ.')
    :tr('Este trazado no está disponible en esta versión.','This track is not available in this version.'));
  if(available&&challenge.carId&&offered!==challenge.carId)
    carLine.textContent+=tr(' (el coche del récord no está disponible en tu garaje)',' (the record car is not available in your garage)');
  const actions=node('div','tdr-challenge-actions');
  const cancel=node('button',null,tr('Volver','Back'));cancel.type='button';
  actions.append(cancel);dialog.append(tag,heading,subtitle,benchmark);if(available)dialog.append(carLine);
  dialog.append(note,actions);
  const discard=()=>{clearPendingLapChallenge();dialog.close();dialog.remove();};
  cancel.addEventListener('click',discard);dialog.addEventListener('cancel',e=>{e.preventDefault();discard();});
  if(available){
    const accept=node('button','tdr-challenge-primary',tr('Correr el reto','Race the challenge'));accept.type='button';accept.autofocus=true;
    accept.addEventListener('click',()=>{
      accept.disabled=true;
      discard();
      scene.scene.start('race',{trackKey:challenge.trackId,carId,gameMode:'timeattack',lapChallenge:challenge});
    });
    actions.prepend(accept);
  }
  scene.events.once('shutdown',()=>dialog.remove());
  document.body.append(dialog);dialog.showModal();
}

export function mountLapChallengeResult(scene,root){
  const challenge=scene._lapChallenge;if(!challenge)return;
  const time=bestLapForChallenge(scene.ttHistory,scene._lapChallengeSince);
  const result=node('section','tdr-challenge-result');
  const target=formatChallengeTime(challenge.targetMs);
  result.append(node('p','tdr-challenge-kicker',tr('RETO AMISTOSO · OBJETIVO ','FRIENDLY CHALLENGE · TARGET ')+target));
  if(time==null)result.append(node('strong',null,tr('Todavía no hay una vuelta válida.','No valid lap yet.')));
  else{
    const delta=time-challenge.targetMs;
    result.append(node('strong',null,delta<0?tr('¡Reto superado!','Challenge beaten!'):
      delta===0?tr('¡Empate!','Dead heat!'):tr('Marca por batir','Target still stands')));
    result.append(node('p',null,tr('Tu tiempo: ','Your time: ')+formatChallengeTime(time)+
      (delta===0?'':` · ${delta<0?'−':'+'}${formatChallengeTime(Math.abs(delta))}`)));
    if(delta>0)result.append(node('p','tdr-challenge-banter',
      tr('Eh, no has podido conmigo 😏 ¿Te atreves otra vez?','Hey, you couldn’t beat me 😏 Up for another go?')));
    if(delta<0)mountLapChallengeShare(result,{trackId:challenge.trackId,bestLapMs:time},{carId:scene.carId},{victory:true});
  }
  if(scene._sessionFinalizing){
    const retry=node('button',null,tr('Reintentar reto','Try again'));retry.type='button';
    retry.addEventListener('click',()=>{
      scene._sessionReportLeaving=true;
      scene.scene.restart({trackKey:challenge.trackId,carId:scene.carId,gameMode:'timeattack',lapChallenge:challenge});
    });
    result.append(retry);
  }
  const summary=root.querySelector('[data-report-page="resumen"]')||root.querySelector('.report');
  summary?.prepend(result);
}
