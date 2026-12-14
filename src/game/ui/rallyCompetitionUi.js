import {attachWorkshopNotice,settleCurrentWorkshop} from './competitionWorkshopNotice.js';
import {returnFromRace} from '../navigation/gameNavigation.js';
import {IS_PROD_BUILD} from '../buildTarget.js';
import {procedureOrder,RECALVI_PROCEDURE_TRACK} from '../rally/recalviProcedure.mjs';
import {getRallyCompetitionEdition,getEditionForStage} from '../rally/rallyCompetition.mjs';
import {withRallyCompetition} from '../rally/rallyCompetitionPersistence.mjs';
import {getPilotProfile} from '../social/pilotProfile.js';
import {savedRaceControlIdentity} from '../online/raceControlOnline.js';
import {getTrackPublicName} from '../tracks/trackPublicNames.js';
import {getLanguage} from '../i18n/index.js';
import {AI_ELO_PILOTS} from '../ai/craftraceAiEloLeague.js';
import {currentAiCareerScope} from '../ai/aiPilotCareerScope.js';
import {buildAiPilotCareers,readAiCareer,saveAiCareerRace,saveRatedAiCareerRace,readAiRaceElo,readAiRouteRepetitions,readCurrentPlayerAiElo,newAiRaceId} from '../ai/aiPilotCareer.js';
import {timedRallyAiLine,timedRallyAiRunIn,simulateLocalRallyGrid,localRallyFinishers} from '../rally/localRallyAi.js';
import {showRallyBroadcastAfter} from '../rally/rallyBroadcast.js';
import {mountRallyRoadTraffic} from '../rally/rallyTrafficVisual.js';
import {METERS_PER_PX} from '../cars/speedUnits.js';
import {isSoloRallyTrack} from '../tracks/rallyDrivingProfile.js';
import {rallyClassification} from '../rally/rallyClassification.js';
import {resultPortrait} from './raceResultsPresentation.js';
import {aiRaceEloBadge} from './aiRaceEloBadge.js';
import './rallyCompetition.css';
import './racingMenu.css';
import './app-header.css';

const T=(es,en)=>getLanguage()==='en'?en:es;
const node=(tag,text='',cls='')=>{
  const e=document.createElement(tag);e.className=cls;e.textContent=text;return e;
};
const clock=ms=>Number.isSafeInteger(ms)?Math.floor(ms/60000)+':'+(ms%60000/1000).toFixed(3).padStart(6,'0'):'—';
const ratedOptions=entry=>({rated:entry?.rated===true,soloTrackId:entry?.soloTrackId||null});
const competitionOptions=(options={})=>{
  const scope=options.rated?currentAiCareerScope():null;
  const ownerId=scope?scope.split(':').slice(-2).join('_'):savedRaceControlIdentity()||getPilotProfile().id;
  return {ownerId,...options};
};
const localCompetition=(options,rallyId,write,change)=>withRallyCompetition(competitionOptions(options),rallyId,write,change);
const prepareEntry=(options,rallyId,begin=null)=>localCompetition(options,rallyId,true,comp=>{
  if(begin&&!comp.getActive(rallyId))comp.begin(rallyId,begin.car,begin.options);
  const entry=comp.launch(rallyId);
  return {...entry,active:comp.getActive(rallyId)};
});
const entryActive=entry=>entry?.active&&entry.active.id===entry.attemptId?entry.active:null;
const seasonCar='helix_spark';
const careers=()=>buildAiPilotCareers(readAiCareer(currentAiCareerScope()));
const leagueSeed=()=>Object.fromEntries(careers().map(p=>[p.id,p.elo]));
const formatName=(opts)=>opts.rated
  ?opts.soloTrackId?T('TRAMO CONTRA LA IA','STAGE AGAINST AI'):T('RALLY CONTRA LA IA','RALLY AGAINST AI')
  :T('RALLY EN SOLITARIO','SOLO RALLY');
const route=(scene,context)=>scene.scene.start('race',{gameMode:'timeattack',
  trackKey:context.trackId,carId:context.carId,rallyCompetitionEntry:context,rallyFromCatalog:scene._rallyCatalogOnly===true});
const restart=(scene,context)=>scene.scene.restart({gameMode:'timeattack',trackKey:context.trackId,
  carId:context.carId,rallyCompetitionEntry:context,rallyFromCatalog:scene._raceEntryData?.rallyFromCatalog===true});
const stateKey='data-tdr-rally-competition';
function frame(scene,edition,{dismissible=true,defer=false}={}){
  if(document.querySelector('['+stateKey+']'))return null;
  const dialog=node('dialog','','tdr-rally-competition tdr-racing-menu');
  dialog.setAttribute(stateKey,edition.id);
  const title=node('h2',edition.name);title.id='tdr-rally-competition-title';dialog.setAttribute('aria-labelledby',title.id);
  const kicker=node('p',T('RALLY COMPLETO','FULL RALLY'),'tdr-rally-competition-kicker');
  const body=node('div','','tdr-rally-competition-body');
  const actions=node('div','','tdr-rally-competition-actions');
  const status=node('p','','tdr-rally-competition-status');status.setAttribute('role','status');
  const header=node('header','','tdr-rally-competition-head'),heading=node('div');
  heading.append(kicker,title);header.append(heading);dialog.append(header,body,status,actions);
  const close=()=>{scene.events?.off?.('shutdown',close);dialog.remove();};
  dialog.addEventListener('cancel',e=>{e.preventDefault();if(dismissible)close();});
  scene.events?.once?.('shutdown',close);
  const button=(label,fn,primary=false,placement=actions)=>{
    const el=node('button',label,primary?'primary':'');el.type='button';
    el.onclick=async()=>{
      if(el.disabled)return;
      el.disabled=true;status.textContent='';
      try{await fn();}catch(e){status.textContent=e.message;}
      finally{if(el.isConnected)el.disabled=false;}
    };
    placement.append(el);return el;
  };
  document.body.append(dialog);
  if(!defer)dialog.showModal();
  return {dialog,body,kicker,status,actions,button,close,back:(label,fn,primary=false)=>button(label,fn,primary,header)};
}
function stageList(edition,attempt){
  const list=node('ol','','tdr-rally-competition-list');
  for(const [index,stage] of edition.stages.entries()){
    const item=node('li');
    const name=node('strong',getTrackPublicName(stage.trackId,getLanguage())||stage.name);
    const detail=node('small',((stage.distanceM||0)/1000).toLocaleString(getLanguage(),{maximumFractionDigits:2})+' km');
    const time=node('time',attempt?.stages?.[index]?clock(attempt.stages[index].elapsedMs):'—');
    if(attempt?.stageIndex===index)item.dataset.next='';
    item.append(name,detail,time);list.append(item);
  }
  return list;
}
function summary(ui,edition,attempt){
  const total=node('div','','tdr-rally-competition-total');
  total.append(node('span',attempt?.completed?T('TIEMPO TOTAL','TOTAL TIME'):T('ACUMULADO','RUNNING TOTAL')),
    node('strong',attempt?.stages?.length?clock(attempt.totalMs):'—'));
  ui.body.append(total,stageList(edition,attempt));
}
export async function resumeRatedRally(scene,rallyId){
  try{
    if(await globalThis.__tdrWarmRaceScene?.()!==true)throw Error('warmup');
    if(scene.sys?.isActive?.()===false)return;
    const context=await prepareEntry({rated:true,soloTrackId:null},rallyId);
    if(scene.sys?.isActive?.()!==false)route(scene,context);
  }catch{
    if(scene.sys?.isActive?.()!==false)openRallyCompetition(scene,rallyId,{rated:true});
  }
}
export function openRallyCompetition(scene,rallyId,options={}){
  const opts=ratedOptions(options),edition=getRallyCompetitionEdition(rallyId,opts.soloTrackId);if(!edition)return false;
  const ui=frame(scene,edition);if(!ui)return false;
  const back=ui.back(T('Volver','Back'),ui.close);
  back.classList.add('tdr-app-back');back.parentElement.prepend(back);
  ui.status.textContent=T('Cargando guardado…','Loading save…');
  async function load(){
   try{
    const scope=currentAiCareerScope();
    const {active,results,receipts}=await localCompetition(opts,rallyId,false,comp=>({
      active:comp.getActive(rallyId),results:comp.listResults(rallyId,{currentOnly:true}),
      receipts:comp.listWorkshopReceipts(rallyId,scope)
    }));
    if(!ui.dialog.isConnected)return;
    ui.status.textContent='';
    if(opts.rated&&opts.soloTrackId)
      void localCompetition({rated:false,soloTrackId:opts.soloTrackId},rallyId,false,comp=>comp.listWorkshopReceipts(rallyId,scope))
        .then(solo=>settleCurrentWorkshop(scope,receipts.concat(solo)),()=>settleCurrentWorkshop(scope,receipts));
    else void settleCurrentWorkshop(scope,receipts);
    const car=active?.carId||(opts.rated?seasonCar:localStorage.getItem('tdr2:carId')||'stock');
    ui.kicker.textContent=formatName(opts);
    // Same rally and same sheet; choose the session kind without reopening
    // Jugar or a second track catalogue.
    if(scene._rallyCatalogOnly&&!opts.soloTrackId){
      const modes=node('div','','tdr-rally-scoreboard-filters');
      for(const [rated,es,en] of [[false,'En solitario','Solo'],[true,'Contra la IA','Against AI']]){
        const b=node('button',T(es,en),'');b.type='button';b.setAttribute('aria-pressed',String(rated===opts.rated));
        b.onclick=()=>{if(rated!==opts.rated){ui.close();openRallyCompetition(scene,rallyId,{rated});}};
        modes.append(b);
      }
      ui.body.append(modes);
    }
    if(opts.rated&&active?.stages.length)competitionBoard(ui,edition,active);
    else summary(ui,edition,active);
    ui.body.append(node('p',active?T('Continúa desde el tramo que dejaste pendiente.','Pick up at the next stage.'):
      opts.rated?T('Sal en tu turno y bate a los otros pilotos.','Start in your slot and beat the other drivers.'):
      T('Corre a tu ritmo y mejora tu tiempo.','Drive at your own pace and beat your time.')));
    const rules=node('details','','tdr-rally-scoreboard-all');
    rules.append(node('summary',T('Reglas y puntuación','Rules and scoring')));
    rules.append(node('p',T('El rally suma tus tiempos de cada tramo. Corres todos con el mismo coche de serie.',
      'Your rally time is the sum of all stages in the same stock car.')));
    if(opts.rated)rules.append(node('p',T(
      'Un minuto de separación entre salidas. Solo la clasificación final modifica el Elo de este dispositivo.',
      'Starts are a minute apart. Only the final standings affect this device’s Elo.')));
    else rules.append(node('p',T('Verás otros coches en ruta, pero solo cuenta tu crono.',
      'You share the road, but only your own time counts.')));
    ui.body.append(rules);
    if(results.length){
      const history=node('details','','tdr-rally-competition-history');
      history.append(node('summary',T('Mis resultados en este dispositivo','My results on this device')));
      const list=node('ol');
      for(const row of results){
        const when=new Date(row.completedAt).toLocaleDateString(getLanguage());
        list.append(node('li',clock(row.totalMs)+' · '+when));
        if(opts.rated){
          syncCareer(edition,row);
          const details=node('details');details.append(node('summary',T('Ver clasificación','View standings')));
          competitionBoard({body:details},edition,row,null,{showItinerary:false});
          list.lastChild.append(details);
        }
      }
      history.append(list);ui.body.append(history);
    }
    ui.button(active?T('Continuar','Resume'):opts.soloTrackId?T('Correr tramo contra la IA','Race stage against AI'):opts.rated?T('Correr rally contra la IA','Race full rally against AI'):T('Correr rally completo','Race full rally'),async()=>{
      ui.status.textContent=T('Preparando salida…','Preparing the start…');
      if(await globalThis.__tdrWarmRaceScene?.()!==true)
        throw Error(T('No se pudo cargar la carrera. Puedes reintentar.','The race could not load. You can retry.'));
      if(!ui.dialog.isConnected||scene.sys?.isActive?.()===false)return;
      const begin=active?null:{car,options:opts.rated?{eloSnapshot:leagueSeed(),repetitions:readAiRouteRepetitions(currentAiCareerScope(),edition.stages.map(s=>s.trackId))}:{}};
      const context=await prepareEntry(opts,rallyId,begin);
      if(ui.dialog.isConnected&&scene.sys?.isActive?.()!==false)route(scene,context);
    },true);
    if(!IS_PROD_BUILD&&opts.soloTrackId===RECALVI_PROCEDURE_TRACK){
      const section=node('details','','tdr-rally-scoreboard-all');
      section.append(node('summary',T('Probar salida de rally · sin Elo','Try rally procedure · unrated')));
      const caption=node('p',T('Control horario, salida parada y STOP según el rutómetro del TC6. No guarda récords ni modifica tu rally.',
        'Time control, standing start and STOP from the TC6 road book. Does not save records or change your rally.'));
      const label=node('label',T('Orden de salida ','Starting order '));
      const order=node('select');
      for(const [id,title] of [['normal',T('Por prioridad','By priority')],['reverse',T('Invertido','Reverse')]]){
        const option=node('option',title);option.value=id;order.append(option);
      }
      label.append(order);
      const launch=node('button',T('Iniciar prueba en Recalvi','Start Recalvi test'),'tdr-ts-rally-compete');
      launch.type='button';launch.onclick=async()=>{
        if(launch.disabled)return;launch.disabled=true;
        try{
          if(await globalThis.__tdrWarmRaceScene?.()!==true)
            throw Error(T('No se pudo cargar la carrera. Puedes reintentar.','The race could not load. You can retry.'));
          if(!ui.dialog.isConnected||scene.sys?.isActive?.()===false)return;
          scene.scene.start('race',{gameMode:'timeattack',trackKey:RECALVI_PROCEDURE_TRACK,carId:seasonCar,
            recalviProcedure:{humanElo:readCurrentPlayerAiElo(currentAiCareerScope()),reverse:order.value==='reverse',seed:newAiRaceId()}});
        }catch(error){ui.status.textContent=error.message;}finally{launch.disabled=false;}
      };
      section.append(caption,label,launch);ui.body.append(section);
    }
    if(!opts.rated&&!scene._rallyCatalogOnly)ui.button(T('Competir contra la IA','Race against AI'),()=>{
      ui.close();openRallyCompetition(scene,rallyId,{rated:true});
    });
    if(scene._rallyCatalogOnly&&opts.soloTrackId)ui.button(T('Correr tramo en solitario','Race stage solo'),async()=>{
      if(await globalThis.__tdrWarmRaceScene?.()!==true)throw Error(T('No se pudo cargar el tramo.','Could not load the stage.'));
      if(!ui.dialog.isConnected||scene.sys?.isActive?.()===false)return;
      const context=await prepareEntry({soloTrackId:opts.soloTrackId},rallyId,{car:localStorage.getItem('tdr2:carId')||seasonCar});
      if(ui.dialog.isConnected&&scene.sys?.isActive?.()!==false){ui.close();route(scene,context);}
    });
    if(active)ui.button(T('Abandonar intento','Abandon attempt'),async()=>{
      const warning=T('Se perderá solo el intento en curso. Tus resultados guardados no cambian.','Only the current attempt will be lost. Completed results stay saved.');
      if(ui.status.dataset.confirm!=='1'){ui.status.dataset.confirm='1';ui.status.textContent=warning+' '+T('Toca otra vez para confirmar.','Tap again to confirm.');return;}
      await localCompetition(opts,rallyId,true,comp=>comp.abandon(rallyId));
      if(ui.dialog.isConnected){ui.close();openRallyCompetition(scene,rallyId,opts);}
    });
   }catch(e){
     if(!ui.dialog.isConnected)return;
     ui.status.textContent=e.message;
     ui.button(T('Reintentar lectura','Retry loading'),()=>{ui.close();openRallyCompetition(scene,rallyId,opts);},true);
   }
  }
  void load();
  return true;
}
function careerRecord(edition,attempt){
  return {id:'rally-'+attempt.id,at:attempt.completedAt,track:edition.name,routes:attempt.stages.map(s=>s.trackId),finishers:localRallyFinishers(attempt)};
}
function syncCareer(edition,attempt,rate=false){
  const scope=currentAiCareerScope();
  if(!attempt.completed||!attempt.rated)return false;
  const record=careerRecord(edition,attempt);
  if(readAiCareer(scope).some(r=>r.id===record.id))return true;
  return (rate?saveRatedAiCareerRace:saveAiCareerRace)(scope,record);
}
const roster=new Map(AI_ELO_PILOTS.map(p=>[p.id,p.name]));
function rivalBoard(rows,elo){
  const list=node('ol','','tdr-rally-competition-list tdr-rally-rival-board');
  const label=T('Diferencia con el líder','Gap to leader');
  for(const row of rows){
    const item=node('li'),human=row.id==='human';
    if(human)item.dataset.next='';
    const name=human?getPilotProfile().name||T('Tú','You'):roster.get(row.id);
    const driver=node('strong',name),change=aiRaceEloBadge(elo?.get(row.id));
    if(human)driver.append(node('small',T('TÚ','YOU'),'tdr-rally-rival-you'));
    if(change)driver.append(change);
    const gap=node('small',row.gapMs?'+'+clock(row.gapMs):T('LÍDER','LEADER'),'tdr-rally-rival-gap');
    if(row.gapMs)gap.setAttribute('aria-label',label+': '+gap.textContent);
    item.append(node('span',String(row.position),'tdr-rally-rival-position'),
      resultPortrait({name,human,aiId:human?null:row.id}),driver,node('time',clock(row.elapsedMs)),gap);
    list.append(item);
  }
  return list;
}
function competitionBoard(ui,edition,attempt,elo=null,{stageFirst=false,showItinerary=true}={}){
  const count=attempt.stages.length;
  const multi=edition.stages.length>1;
  const panel=node('section','','tdr-rally-scoreboard');
  const caption=node('p','','tdr-rally-scoreboard-stage');
  const filters=node('div','','tdr-rally-scoreboard-filters');
  const status=node('p','','tdr-rally-scoreboard-status');status.setAttribute('aria-live','polite');
  const standings=node('div');
  const leg=node('select'),overall=node('button',attempt.completed?T('General final','Final overall'):T('General provisional','Provisional overall'));
  overall.type='button';
  leg.setAttribute('aria-label',T('Clasificación por tramo','Standings by stage'));
  const prompt=node('option',T('Elegir tramo','Choose stage')+' ('+count+')');
  prompt.value='';prompt.disabled=true;leg.append(prompt);
  const stageName=index=>{
    const stage=edition.stages[index];
    return getTrackPublicName(stage.trackId,getLanguage())||stage.name;
  };
  if(multi){
    for(let i=0;i<count;i++){
      const option=node('option',(i+1)+'. '+stageName(i));option.value=String(i);leg.append(option);
    }
    filters.append(leg,overall);panel.append(caption,filters);
  }
  panel.append(status,standings);
  function showStage(index){
    const legOnly=index!==null;
    overall.setAttribute('aria-pressed',String(!legOnly));
    leg.value=legOnly?String(index):'';
    leg.classList.toggle('is-current',legOnly);
    if(multi)caption.textContent=legOnly
      ?T('TRAMO ','STAGE ')+(index+1)+' / '+edition.stages.length+' · '+stageName(index)
      :count+' / '+edition.stages.length+T(' TRAMOS DISPUTADOS',' STAGES COMPLETED');
    const rows=rallyClassification(attempt,index);
    const human=rows.find(row=>row.id==='human');
    standings.replaceChildren();
    if(!human){status.textContent=T('Clasificación no disponible','Standings unavailable');return;}
    status.textContent=T('TU PUESTO','YOUR POSITION')+' '+human.position+' / '+rows.length+' · '+
      (human.gapMs?'+'+clock(human.gapMs)+T(' al líder',' to leader'):T('En cabeza','In the lead'));
    const featured=rows.filter((row,i)=>i<3||row.id==='human');
    standings.append(rivalBoard(featured,legOnly?null:elo));
    if(rows.length>featured.length){
      const rest=node('details','','tdr-rally-scoreboard-all');
      rest.append(node('summary',T('Ver resto de pilotos','View remaining drivers')),
        rivalBoard(rows.filter(row=>!featured.includes(row)),legOnly?null:elo));
      standings.append(rest);
    }
  }
  leg.onchange=()=>{if(leg.value!=='')showStage(Number(leg.value));};
  overall.onclick=()=>showStage(null);
  showStage(multi&&stageFirst?count-1:null);
  ui.body.append(panel);
  if(multi&&showItinerary){
    const itinerary=node('details','','tdr-rally-scoreboard-all');
    itinerary.append(node('summary',T('Ver itinerario y mis tiempos','View itinerary and my times')),stageList(edition,attempt));
    ui.body.append(itinerary);
  }
}
function competitionFinishSummary(ui,edition,attempt,rated,elo=null){
  const index=attempt.stages.length-1,latest=attempt.stages[index];
  const stage=edition.stages[index],hasOverall=edition.stages.length>1;
  const report=node('section','','tdr-rally-finish-report');
  const label=node('span',T('TRAMO ','STAGE ')+(index+1)+' / '+edition.stages.length);
  const title=node('h3',getTrackPublicName(stage.trackId,getLanguage())||stage.name);
  const heading=node('div','','tdr-rally-finish-stage');
  heading.append(label,title);
  const grid=node('div','','tdr-rally-finish-times');
  const metric=(caption,elapsedMs,row=null)=>{
    const card=node('div','','tdr-rally-finish-time');
    card.append(node('span',caption),node('time',clock(elapsedMs)));
    if(row){
      const gap=row.gapMs?'+'+clock(row.gapMs)+T(' al líder',' to leader'):T('En cabeza','In the lead');
      card.append(node('small','P'+row.position+' · '+gap));
    }
    grid.append(card);
  };
  const human=index=>rated?rallyClassification(attempt,index).find(row=>row.id==='human'):null;
  metric(T('TIEMPO DEL TRAMO','STAGE TIME'),latest.elapsedMs,human(index));
  if(hasOverall)metric(
    rated?(attempt.completed?T('GENERAL FINAL','FINAL OVERALL'):T('GENERAL PROVISIONAL','PROVISIONAL OVERALL')):
      (attempt.completed?T('TIEMPO TOTAL','TOTAL TIME'):T('ACUMULADO','RUNNING TOTAL')),
    attempt.totalMs,human(null));
  report.append(heading,grid);
  ui.body.append(report);
  const details=node('details','','tdr-rally-finish-details');
  details.append(node('summary',rated?T('Ver clasificación y parciales','View standings and splits'):T('Ver parciales','View splits')));
  const content=node('div','','tdr-rally-finish-detail-body');
  details.append(content);ui.body.append(details);
  // Build detail rows only when opened; the summary is immediately visible.
  details.addEventListener('toggle',()=>{
    if(!details.open||content.childElementCount)return;
    if(rated)competitionBoard({...ui,body:content},edition,attempt,elo,{showItinerary:false});
    if(latest.splitsMs?.length){
      const sectors=node('ul','','tdr-rally-finish-sectors');
      let previous=0;
      for(const [i,mark] of [...latest.splitsMs,latest.elapsedMs].entries()){
        const sector=node('li');
        sector.append(node('span',T('Sector ','Sector ')+(i+1)),node('time',clock(mark-previous)));
        sectors.append(sector);previous=mark;
      }
      content.append(node('h4',T('Mis sectores del tramo','My stage sectors')),sectors);
    }
    content.append(node('h4',T('Mis tiempos por tramo','My stage times')),stageList(edition,attempt));
  });
}
const ratedPaceOptions=(scene,entry,stage,attempt)=>({
 points:timedRallyAiLine(scene),distanceM:stage.distanceM,
 paceVersion:attempt.paceVersion,repetitions:attempt.repetitions?.[entry.trackId],trackMeta:scene.track?.meta,
 runInM:timedRallyAiRunIn(scene),chicane:scene._virtualStageChicane,
 stockParams:scene.carParams,seed:entry.attemptId,trackId:entry.trackId,eloSnapshot:attempt.eloSnapshot
});
export function ratedRallyRoadSpec(scene){
 const entry=scene._raceEntryData?.rallyCompetitionEntry;
 if(!entry?.rated)return null;
 try{
  const opts=ratedOptions(entry),edition=getRallyCompetitionEdition(entry.rallyId,opts.soloTrackId);
  const current=entryActive(entry);
  const stage=edition?.stages?.[entry.stageIndex];
  if(!stage||stage.trackId!==scene.trackKey||current?.id!==entry.attemptId||current.stageIndex!==entry.stageIndex)return null;
  const roster=careers().map(p=>({...p,elo:current.eloSnapshot[p.id]??p.elo}));
  return {entry,roster,options:ratedPaceOptions(scene,entry,stage,current)};
 }catch{return null;}
}
export function startRegularRallyRoadTraffic(scene){
 if(scene._rallyRoadTrafficTried||scene._recalviProcedureSetup)return;
 scene._rallyRoadTrafficTried=true;
 const data=scene._raceEntryData??{}, entry=data.rallyCompetitionEntry;
 if(IS_PROD_BUILD||scene.track?.closed!==false||!isSoloRallyTrack(scene.trackKey)||
   (data.gameMode&&data.gameMode!=='timeattack')||data.lapChallenge||scene._localDuelIsolation||
   scene._jinamarDuel||scene._crafRaceLiveOnlineIntent||scene._physicsABPractice||
   scene._useFactorySpec||scene._isoraStudioTrack||scene._tdrStatsReplay||(scene._testMode&&!scene._practiceSession))return;
 try{
  const scope=currentAiCareerScope(),humanElo=readCurrentPlayerAiElo(scope);
  const pilots=buildAiPilotCareers(readAiCareer(scope));
  let options;
  if(entry?.rated){
   const opts=ratedOptions(entry),edition=getRallyCompetitionEdition(entry.rallyId,opts.soloTrackId);
   const current=entryActive(entry);
   const expected=edition?.stages?.[entry.stageIndex];
   if(!expected||expected.trackId!==scene.trackKey||current?.id!==entry.attemptId||
     current.stageIndex!==entry.stageIndex)return;
   options=ratedPaceOptions(scene,entry,expected,current);
  }else{
   const expected=getEditionForStage(scene.trackKey)?.stages.find(stage=>stage.trackId===scene.trackKey);
   const px=(scene._ttCl?.stageTo??0)-(scene._ttCl?.stageFrom??0);
   options={points:timedRallyAiLine(scene),distanceM:expected?.distanceM??px*METERS_PER_PX,
    repetitions:readAiRouteRepetitions(scope,[scene.trackKey])[scene.trackKey],trackMeta:scene.track?.meta,
    runInM:timedRallyAiRunIn(scene),chicane:scene._virtualStageChicane,
    stockParams:scene.carParams,seed:entry?.attemptId??('traffic-'+scene.trackKey),trackId:scene.trackKey,
    eloSnapshot:Object.fromEntries(pilots.map(p=>[p.id,p.elo]))};
  }
  const roster=pilots.map(p=>({...p,elo:options.eloSnapshot[p.id]??p.elo}));
  const motions=new Map();
  const rivals=simulateLocalRallyGrid({...options,onPilotMotion:(id,motion)=>motions.set(id,motion)});
  const live=mountRallyRoadTraffic(scene,procedureOrder(roster,humanElo),motions);
  if(live&&entry?.rated){live.entryId=entry.entryId;live.rivals=rivals;}
 }catch(error){console.warn('[rally road traffic]',error);}
}
export function showRallyCompetitionFinish(scene,finish){
  const entry=scene._raceEntryData?.rallyCompetitionEntry,opts=ratedOptions(entry),
    edition=getRallyCompetitionEdition(entry?.rallyId,opts.soloTrackId);
  if(!edition||scene._practiceSession||!scene._usesRallyCompetitionSpec||scene._testMode||scene._useFactorySpec||scene._isoraStudioTrack||scene._physicsABPractice||
      scene._raceEntryData?.lapChallenge||scene._crafRaceLiveOnlineIntent||scene._raceEntryData?.gameMode!=='timeattack'||
      scene.track?.closed!==false||!scene._openStageFinished)return false;
  const ui=frame(scene,edition,{dismissible:false,defer:true});if(!ui)return false;
  ui.dialog.classList.add('is-rally-finish');
  const goBack=()=>{ui.close();returnFromRace(scene);};
  const back=ui.back(T('Volver','Back'),goBack);
  back.disabled=true;
  ui.status.textContent=T('Guardando resultado…','Saving result…');
  async function save(){
   try{
    const expected=edition.stages[entry.stageIndex];
    if(!finish||!expected||finish.stageRevision?.slice(0,16)!==expected.routeRevision)
      throw Error(T('No se pudo validar el tramo. El acumulado anterior sigue guardado.','This stage could not be validated. Earlier stages are still saved.'));
    const {trackId,carId,elapsedMs,s1,s2}=finish;
    const splitsMs=[s1,s2].filter(ms=>Number.isFinite(ms)&&ms>0&&ms<elapsedMs);
    const current=entryActive(entry);
    const live=scene._rallyRoadTraffic;
    const rivals=opts.rated&&current?.id===entry.attemptId?
      (live?.entryId===entry.entryId&&live.rivals)||simulateLocalRallyGrid(ratedPaceOptions(scene,entry,expected,current)):null;
    const scope=currentAiCareerScope(),procedure=scene._recalviProcedure;
    // META alone (legacy/no run-out) and an expired STOP do not issue loot.
    const stopped=procedure?.phase==='done'&&procedure.stageRecord===finish;
    const {attempt,best,receipts}=await localCompetition(opts,edition.id,true,comp=>{
      const attempt=comp.accept(entry,{trackId,carId,elapsedMs,splitsMs,valid:true,rivals},
        {workshopScope:stopped?scope:null});
      return {attempt,best:attempt.completed?comp.listResults(edition.id,{currentOnly:true})[0]:null,
        receipts:stopped?comp.listWorkshopReceipts(edition.id,scope):[]};
    });
    if(!ui.dialog.isConnected)return;
    ui.status.textContent='';
    if(attempt.completed){
      ui.kicker.textContent=opts.rated?T('CLASIFICACIÓN FINAL · IA','FINAL STANDINGS · AI'):
        opts.soloTrackId?T('TRAMO COMPLETADO','STAGE COMPLETE'):T('RALLY COMPLETADO','RALLY COMPLETE');
      if(opts.rated){
        const saved=syncCareer(edition,attempt,true);
        const elo=saved?readAiRaceElo(currentAiCareerScope(),careerRecord(edition,attempt).id):null;
        competitionFinishSummary(ui,edition,attempt,true,elo);
        ui.body.append(node('p',saved?T('Palmarés y Elo local actualizados.','Local honours and Elo updated.'):
          T('Resultado guardado, pero no se pudo registrar el cambio de Elo.','Result saved, but the Elo change could not be recorded.')));
      }else competitionFinishSummary(ui,edition,attempt,false);
      ui.body.append(node('p',best?.id===attempt.id?T('Tu mejor rally en este dispositivo.','Your best rally on this device.'):
        T('Resultado guardado en este dispositivo.','Result saved on this device.')));
    }else{
      ui.kicker.textContent=opts.rated?T('PARCIAL · RALLY CONTRA LA IA','SPLIT · AI RALLY'):
        T('TRAMO GUARDADO · EN SOLITARIO','STAGE SAVED · SOLO');
      competitionFinishSummary(ui,edition,attempt,opts.rated);
      ui.body.append(node('p',T('Tramo guardado en este dispositivo.','Stage saved on this device.'),'tdr-rally-finish-saved'));
      ui.button(T('Siguiente tramo','Next stage'),async()=>{
        if(opts.rated){
          // Re-enter through the selector: a photo-native race restart can
          // retain the previous route or clear the rated entry on some devices.
          ui.close();scene.scene.start('TrackGarageScene',{mode:'player',
            rallyCompetitionReturn:edition.id,localAiRallyMode:true,rallyCatalogOnly:scene._raceEntryData?.rallyFromCatalog===true,localAiRallyContinue:edition.id});
        }else{
          const context=await prepareEntry(opts,edition.id);
          if(ui.dialog.isConnected){ui.close();restart(scene,context);}
        }
      },true);
    }
    if(stopped){
      const ids=['rally-stage:'+attempt.id+':'+trackId];
      if(attempt.completed&&edition.stages.length>1)ids.push('rally-full:'+attempt.id);
      attachWorkshopNotice(ui.body,{scope,ids,receipts});
    }
    back.textContent=attempt.completed?T('Volver al rally','Back to rally'):T('Volver a los tramos','Back to stages');
   }catch(e){
    if(!ui.dialog.isConnected)return;
    ui.status.textContent=e.message;
    back.textContent=T('Salir sin registrar','Exit without saving');
    if(['save_failed','storage_unavailable','read_failed'].includes(e.code))
      ui.button(T('Reintentar guardado','Retry saving'),async()=>{
        ui.actions.replaceChildren();
        back.disabled=true;ui.status.textContent=T('Guardando resultado…','Saving result…');
        await save();
      },true);
   }finally{back.disabled=false;}
  }
  void save();
  showRallyBroadcastAfter(scene,()=>{if(ui.dialog.isConnected&&!ui.dialog.open)ui.dialog.showModal();});
  return true;
}
