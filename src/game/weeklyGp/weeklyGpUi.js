import {currentAiCareerScope} from '../ai/aiPilotCareerScope.js';
import {AI_ELO_PILOTS} from '../ai/craftraceAiEloLeague.js';
import {prepareOfflineFourLaunch} from '../ai/offlineFourRace.js';
import {getPilotProfile} from '../social/pilotProfile.js';
import {getLanguage} from '../i18n/index.js';
import {getTrackPublicName} from '../tracks/trackPublicNames.js';
import {selectorPhotoPath} from '../tracks/trackSelectorPhotos.js';
import {formatRaceResultTime} from '../ui/raceResultTime.js';
import {resultPortrait} from '../ui/raceResultsPresentation.js';
import {raceChronicle} from '../ui/raceChronicle.js';
import {raceChronicleArticle} from '../ui/raceChronicleUi.js';
import {attachWorkshopNotice,settleCurrentWorkshop} from '../ui/competitionWorkshopNotice.js';
import {weeklyGpResultCard} from './weeklyGpResultCard.js';
import {GP_QUAL_LAPS,GP_RACE_LAPS,gpIdentity,gpRoundConfig,weeklyGpWeek,weeklyGpWorkshopReceipt} from './weeklyGpState.js';
import {hydrateWeeklyGp,pendingWeeklyGp,persistWeeklyGp} from './weeklyGpPersistence.js';
import './weeklyGpUi.css';

const T=(es,en)=>getLanguage()==='en'?en:es;
const course=id=>getTrackPublicName(id,getLanguage())||id;
const el=(tag,text='',cls='')=>{
 const n=document.createElement(tag);n.className=cls;n.textContent=text;return n;
};
const racer=new Map(AI_ELO_PILOTS.map(p=>[p.id,p]));
const labelFor=(fmt,date)=>fmt.format(new Date(date+'T12:00:00Z'));
const driverName=(id,humanName)=>id==='human'?humanName:racer.get(id)?.name||id;
function makeList(rows,time,humanName,grid=false){
 const list=el('ol','','tdr-gp-list'+(grid?' tdr-gp-grid':''));
 rows.forEach((row,i)=>{
  const human=row.id==='human',name=human?humanName:driverName(row.id,humanName);
  const li=el('li');li.dataset.human=human?'1':'0';
  li.append(el('b','P'+(i+1)),resultPortrait({human,name,aiId:human?null:row.id}),
   el('strong',name),el('time',formatRaceResultTime(row[time])));
  if(grid&&i===0)li.dataset.pole='1';
  list.append(li);
 });
 return list;
}
function details(label,node,{open=false}={}){
 const x=el('details');x.open=open;x.append(el('summary',label),node);return x;
}
function raceArticle(item,humanName,dates){
 const report=raceChronicle(item.race,{grid:item.qualifying});
 if(!report)return el('p',T('Aún no hay resultado oficial.','No official result yet.'));
 const name=id=>driverName(id,humanName);
 return raceChronicleArticle(report,{venue:course(item.week.trackKey),
  label:T('CRÓNICA DEL GRAN PREMIO · ','GRAND PRIX REPORT · ')+labelFor(dates,item.week.id),name,
  portrait:id=>resultPortrait({human:id==='human',name:name(id),aiId:id}),
  results:()=>makeList(item.race,'elapsedMs',humanName)});
}
function lazyReport(label,build){
 const x=el('details');x.append(el('summary',label));
 x.addEventListener('toggle',()=>{if(x.open&&x.childElementCount===1)x.append(build());});
 return x;
}
export async function renderWeeklyGp(card,scene){
 const root=el('div','','tdr-gp'),status=el('p','','tdr-gp-status');status.setAttribute('role','status');
 card.append(root);
 const scope=currentAiCareerScope(),week=weeklyGpWeek();
 if(!scope){root.append(el('p',T('No se pudo identificar la partida local.','Could not identify your local save.')));return;}
 const loading=el('p',T('Cargando Gran Premio…','Loading Grand Prix…'));
 root.append(loading);
 const ledger=await hydrateWeeklyGp(scope);
 if(!root.isConnected||currentAiCareerScope()!==scope)return;
 loading.remove();
 const receipts=Object.values(ledger).map(weeklyGpWorkshopReceipt).filter(Boolean);
 let recovery;
 const receiptsIn=(container,item)=>{
  const receipt=weeklyGpWorkshopReceipt(item);
  if(!receipt)return;
  let first=true;
  attachWorkshopNotice(container,{scope,receipts,ids:[receipt.id],settle:()=>{
   if(!first)return settleCurrentWorkshop(scope,receipts);
   first=false;
   return recovery??=settleCurrentWorkshop(scope,receipts);
  }});
 };
 // Reopening the event recovers any durable but unpaid GP, even across Mondays.
 if(receipts.length)recovery=settleCurrentWorkshop(scope,receipts);
 const entry=ledger[week.id],pending=pendingWeeklyGp(scope);
 const lang=getLanguage(),dates=new Intl.DateTimeFormat(lang,{timeZone:'Atlantic/Canary',day:'numeric',month:'short',year:'numeric'});
 const humanName=getPilotProfile().name||T('Tú','You'),host=el('section','','tdr-gp-event tdr-entry-hero');
 const cover=selectorPhotoPath(week.trackKey);
 if(cover)host.style.setProperty('--tdr-entry-art',`url("${(import.meta.env.BASE_URL||'/')+cover}")`);
 host.append(el('small',T('EN CARTEL ESTA SEMANA','THIS WEEK')),
  el('h2',course(week.trackKey)),el('p',labelFor(dates,week.id)+' → '+labelFor(dates,week.until)));
 const rules=el('div');
 rules.append(el('p',T('Coche: Hélix Spark de serie. 16 rivales. Los resultados se guardan en este dispositivo.',
   'Stock Hélix Spark. 16 rivals. Results are saved on this device.')),
  el('p',T('Hasta el lunes a las 00:00 (hora canaria). No afecta al Elo ni a la Campaña.',
   'Until 00:00 on Monday (Canary Islands time). No effect on Elo or Campaign.')),
  el('p',T('Materiales para el taller al terminar el Gran Premio. La clasificación no da premio.',
   'Earn workshop materials by finishing the Grand Prix. Qualifying does not award materials.')),
  el('p',T('Sin contacto en clasificación. La primera vuelta es de lanzamiento; cuenta la mejor de las otras dos.',
   'No contact in qualifying. The first lap is a warm-up; the best of the other two counts.')));

 const launch=async(phase,button)=>{
  button.disabled=true;status.textContent=T('Preparando la pista…','Loading the track…');
  try{
   if(currentAiCareerScope()!==scope||weeklyGpWeek().id!==week.id)
    throw Error(T('La semana ha cambiado. Vuelve a abrir Gran Premio.','The week changed. Reopen Grand Prix.'));
   const cfg=gpRoundConfig(week,phase,(await hydrateWeeklyGp(scope))[week.id]);
   if(!cfg)throw Error(T('Esta sesión ya no está disponible.','This session is no longer available.'));
   const data=await prepareOfflineFourLaunch(cfg,async()=>await globalThis.__tdrWarmRaceScene?.()===true&&
     typeof (await import('../ai/offlineFourRaceBridge.js')).attachOfflineFourRace==='function');
   if(weeklyGpWeek().id!==week.id)throw Error(T('La semana ha cambiado.','The week changed.'));
   if(card.isConnected&&scene.sys?.isActive?.()!==false)
    scene.scene.start('race',{...data,weeklyGpPhase:phase,weeklyGpToken:gpIdentity(week)});
  }catch(e){status.textContent=e.message;}finally{button.disabled=false;}
 };
 if(entry?.race)host.append(el('p',T('Gran Premio completado. La próxima cita se abre el lunes.','Grand Prix complete. Next event opens Monday.')));

 if(pending?.week?.trackKey&&(pending.phase==='qualifying'||pending.phase==='race')){
  const retry=el('button',T('Guardar resultado pendiente','Save pending result'),'is-primary');
  retry.type='button';
  retry.onclick=async()=>{
   retry.disabled=true;status.textContent=T('Guardando resultado…','Saving result…');
   try{
    if(!await persistWeeklyGp(scope,pending,()=>currentAiCareerScope()===scope))throw Error();
    if(root.isConnected){root.remove();void renderWeeklyGp(card,scene);}
   }catch{
    status.textContent=T('No se pudo guardar el resultado pendiente. Puedes volver a intentarlo.',
     'The pending result could not be saved. You can try again.');
    retry.disabled=false;
   }
  };
  host.append(retry);
 }else if(!entry?.race){
  const phase=entry?'race':'qualifying',b=el('button',entry?T('Correr el Gran Premio','Race the Grand Prix'):T('Empezar clasificación','Start qualifying'),'is-primary');
  b.type='button';b.onclick=()=>launch(phase,b);
  host.append(el('p',entry?T(GP_RACE_LAPS+' vueltas desde tu puesto en parrilla.',
    GP_RACE_LAPS+' laps from your starting position.'):
    T(GP_QUAL_LAPS+' vueltas para ganarte un puesto en la parrilla.',
    GP_QUAL_LAPS+' laps to set your place on the grid.')),b);
 }
 host.append(details(T('Detalles del Gran Premio','Grand Prix details'),rules),status);
 const side=el('section','','tdr-gp-standings');
 if(entry){
  const gridPlace=entry.qualifying.findIndex(r=>r.id==='human')+1;
  side.append(details(T('Parrilla de salida','Starting grid')+' · P'+gridPlace,makeList(entry.qualifying,'lapMs',humanName,true),{open:!entry.race}));
  if(entry.race){
   const summary=weeklyGpResultCard(raceChronicle(entry.race,{grid:entry.qualifying}),id=>driverName(id,humanName));
   if(summary){
    const overview=document.createDocumentFragment();overview.append(summary);receiptsIn(overview,entry);
    side.prepend(overview,lazyReport(T('Ver clasificación y crónica','View standings and report'),
     ()=>raceArticle(entry,humanName,dates)));
   }
   else side.prepend(raceArticle(entry,humanName,dates));
  }
 }else side.append(el('p',T('La parrilla se publicará al terminar la clasificación.',
  'The starting grid will be published after qualifying.')));
 const old=Object.values(ledger).filter(x=>x.week.id!==week.id).sort((a,b)=>b.week.id.localeCompare(a.week.id));
 if(old.length){
  const history=el('div','','tdr-gp-archive');
  for(const item of old){
   const wrapper=el('div');
   wrapper.append(details(T('Parrilla','Starting grid'),makeList(item.qualifying,'lapMs',humanName,true)));
   if(item.race){
    receiptsIn(wrapper,item);
    wrapper.prepend(lazyReport(T('Leer crónica y resultados','Read report and results'),()=>raceArticle(item,humanName,dates)));
   }else wrapper.append(el('p',T('Edición cerrada · Solo clasificación','Event closed · Qualifying only')));
   history.append(details(labelFor(dates,item.week.id)+' · '+course(item.week.trackKey),wrapper));
  }
  side.append(details(T('Historial de Grandes Premios','Grand Prix history'),history));
 }
 root.append(host,side);
}
