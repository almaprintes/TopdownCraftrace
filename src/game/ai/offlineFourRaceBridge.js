import {createSpeedRingDraft,isCircuitDraftTest,isCircuitDraftVenue} from './speedRingDraft.js';
import {isLegacyCircuit} from '../tracks/classicCircuitIds.js';
import {isStockCarCircuit} from '../tracks/stockCarCircuitIds.js';
import {campaignWorkshopId} from '../story/storyResultRecovery.js';
import {attachWorkshopNotice} from '../ui/competitionWorkshopNotice.js';
import {compactRaceReceipt,storyFinishReceipt} from '../story/storyFinishReceipt.js';
import {advanceLive4PhysicalLap} from '../online/craftraceLive4LapGates.js';
import {returnFromRace} from '../navigation/gameNavigation.js';
import {finishWeeklyGp} from '../weeklyGp/weeklyGpRuntime.js';
import {gpBestLap,weeklyGpWorkshopReceipt} from '../weeklyGp/weeklyGpState.js';
import {weeklyGpResultCard} from '../weeklyGp/weeklyGpResultCard.js';
import {raceChronicle} from '../ui/raceChronicle.js';
import {completeStoryRace} from '../story/storyRuntime.js';
import {finishStoryQualifying,openStoryQualifyingPress} from '../story/storyCircuitWeekend.js';
import {AI_ELO_PILOTS} from './craftraceAiEloLeague.js';
import {recordAiExhibitionRace,flushAiExhibition,retryAiExhibitionSave,aiExhibitionSessionOnly,AI_EXHIBITION_HUMAN} from './aiWeekendExhibition.js';
import {storyRivalJudgment} from '../story/storyState.js';
import {newAiRaceId,persistAiCareerRace,readAiRaceElo,readAiCircuitRecord,currentAiPilotRatings,readAiRouteRepetitions} from './aiPilotCareer.js';
import {aiRaceEloBadge} from '../ui/aiRaceEloBadge.js';
import {currentAiCareerScope} from './aiPilotCareerScope.js';
import {getTrackPublicName} from '../tracks/trackPublicNames.js';
import {GARAGE_ITEMS} from '../garage/partsCatalog.js';
import {circuitWorkshopMarker} from './circuitWorkshopRules.js';
import {saveCircuitWorkshopRace} from './circuitWorkshopRuntime.js';
import {competitionRewardPreview} from './offlineCompetitionRewards.js';
import {matchesAtlanticoAuthorWorld} from '../online/craftraceAtlanticoAuthorBezier.js';
// Reuse the physical LIVE4 bot director, never the network race bridge.
import '../ui/craftraceLiveV2Lobby.css';
import './offlineFourRace.css';
import {createOfflineContactPhysics} from './offlineContactPhysics.js';
import {dressResultPanel,resultHero,resultPortrait} from '../ui/raceResultsPresentation.js';
import {makeOfflineStandingsRoute,offlineRouteProgress,rankOfflineLive,offlineCommonLapGap,offlineFastestLap} from './offlineFourStandings.js';
import {getLanguage} from '../i18n/index.js';
import {CrafRaceLive4BotDirector} from '../online/craftraceLiveV2BotDirector.js';
import {live4SeatName} from '../online/craftraceLiveV2PilotNames.js';
import {isLive4GuidedGSupported} from '../online/craftraceLive4GuidedGExperiment.js';
import {OFFLINE_FOUR_TRACKS,offlineFourRoster,rankOfflineFour,offlineFullPilotIds,offlineHudEntries} from './offlineFourRace.js';
import {formatRaceResultTime as fmt,formatRaceResultGap as gapFmt} from '../ui/raceResultTime.js';
export function attachOfflineFourRace(scene,config){
  const roster=offlineFourRoster(config.difficulty,config.humanSeat,config.capacity),hostId='local-player';
  const event=scene._participantExhibition;
  const story=scene._storyRaceContext,gp=scene._weeklyGpContext,qual=(story?.phase??gp?.phase)==='qualifying';
  const draftTest=isCircuitDraftTest(config,scene.track?.meta)&&scene.trackKey===config.trackKey&&!story&&!gp&&!scene._crafRaceLiveV2RoomId&&scene._raceEntryData?.raceProgramOrigin==='circuit-ai';
  const seed=config.seed,careerScope=story||gp||event?null:currentAiCareerScope(),careerId=newAiRaceId();
  let careerSaved=false,careerRecorded=false,careerElo=null,careerRecord=null,careerSaving=false,storyResult=null,storyError=null;
  let workshop=null,workshopSaving=false,saveWorkshop=null;
  let saveStoryClassification=null,storySaving=false,gpResult=null,storyQualResult=null;
  let eventRecorded=false,eventSaved=false,eventSaving=false,eventError=null;
  const en=getLanguage()==='en',tr=(es,eng)=>en?eng:es;
  const guided=!event&&(isLive4GuidedGSupported({trackId:config.trackKey,dev:true,aiDifficulty:config.difficulty})||(config.difficulty===3&&matchesAtlanticoAuthorWorld(scene.track?.meta)));
  const full=config.capacity===17;
  const stockIds=gp?.grid?.aiIds??(full?offlineFullPilotIds(roster,seed):null);
  let storyPilots=null,aiPilotIds=event?Object.fromEntries(roster.filter(row=>row.kind==='ai').map(row=>[row.seat,event.pilots[row.seat]])):stockIds;
  if(story){
    const ref=new Map(story.state.grid.map(p=>[p.id,{...p,storyMargin:storyRivalJudgment(p).margin}]));
    const mapped=Object.fromEntries(AI_ELO_PILOTS.map((p,i)=>[p.id,story.state.grid[i].id]));
    aiPilotIds=Object.fromEntries(roster.filter(row=>row.kind==='ai').map(({seat})=>
      [seat,story.qualifying?.[seat]?.id??mapped[stockIds[seat]]]));
    storyPilots=Object.fromEntries(Object.entries(aiPilotIds).map(([seat,id])=>[seat,ref.get(id)]));
  }
  const name=entry=>event?event.names[entry.seat]:entry.kind==='human'?(story?.state.human.name||tr('TÚ','YOU')):
    storyPilots?.[entry.seat]?.name||live4SeatName(entry,[],seed,aiPilotIds);
  const director=new CrafRaceLive4BotDirector(scene,{roster,hostId,localId:hostId,
    startingGrid:scene._crafRaceLiveV2Grid,laps:config.laps,
    live4GuidedGTrial:guided,aiIdentitySeed:seed,aiPilotIds,storyPilots,
    offlineCareerRatings:story?Object.fromEntries(story.state.grid.map(p=>[p.id,p.elo])):
      gp?Object.fromEntries(AI_ELO_PILOTS.map(p=>[p.id,p.elo])):
      config.rated?currentAiPilotRatings(careerScope):null,
    offlineLearningScope:story?(qual?null:'story-'+story.state.id):!gp&&config.rated?careerScope:null,
    offlineRouteRepetitions:story?Object.fromEntries(story.state.grid.map(p=>[p.id,p.reps?.[config.trackKey]||0])):
      !gp&&config.rated?readAiRouteRepetitions(careerScope,[config.trackKey])[config.trackKey]:null});
  const contacts=config.contact==='ghost'?null:createOfflineContactPhysics(scene,director,config);
  const centerline=scene.track?.meta?.raceCenterline||scene.track?.meta?.centerline;
  const extension=scene.track?.meta?.meta?.paddockFinishLine;
  if(config.trackKey.startsWith('karting-americas')&&extension)director.lapGates.localFinishExtension=extension;
  const route=makeOfflineStandingsRoute(centerline,director.lapGates,scene._crafRaceLiveV2Grid?.gridBackDistance);
  const element=(tag,cls,copy)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(copy!=null)node.textContent=copy;return node;};
  const hud=element('aside','tdr-offline-hud');hud.style.display='none';hud.dataset.tdrRaceUi='1';
  // The legacy prototype ribbons were not homologated for the lateral
  // passes tuned on Speed Ring. Keep aero, but preserve their proven line
  // planner instead of steering them across tighter adjacent bends.
  const passing=!qual&&!isLegacyCircuit(config.trackKey)&&
    (isStockCarCircuit(config.trackKey)||(draftTest&&OFFLINE_FOUR_TRACKS.includes(config.trackKey)));
  const drafting=isCircuitDraftVenue(scene.track?.meta)?createSpeedRingDraft(scene,director.bots,passing?{
    spacing:director.spacing,profileFor:bot=>bot._bezierProfile||director.profiles.get(bot.difficulty)
  }:{}):null;
  const hudHead=element('div','tdr-offline-hud-head'),position=element('b','','—/'+config.capacity),lap=element('small');
  hudHead.append(position,lap);hud.append(hudHead);
  const hudRows=roster.slice(0,4).map(()=>{const row=element('div','tdr-offline-hud-row');const cells=[element('span'),element('span'),element('span')];row.append(...cells);hud.append(row);return {row,cells};});
  const contactLabel=config.contact==='soft'?tr('CONTACTO SUAVE','SOFT CONTACT'):config.contact==='full'?tr('CONTACTO COMPLETO','FULL CONTACT'):tr('FANTASMA','GHOST');
  const foot=element('div','tdr-offline-hud-foot',qual?tr('Mejor vuelta lanzada','Best flying lap'):tr('Posición en pista · Δ última vuelta común','On-track position · Δ last common lap'));hud.append(foot);const perf=full?element('div','tdr-offline-hud-foot','17 · EXP'):null;if(perf)hud.append(perf);const contactHud=contacts?element('div','tdr-offline-hud-foot',contactLabel+' · EXP'):null;if(contactHud)hud.append(contactHud);document.body.append(hud);
  if(draftTest)hud.append(element('div','tdr-offline-hud-foot',tr('REBUFO · SIN ELO','DRAFTING · UNRATED')));
  const labels=director.bots.map(bot=>({bot,label:scene.add.text(0,0,name(roster.find(r=>r.seat===bot.seat)),{
    fontFamily:'system-ui,sans-serif',fontSize:'11px',fontStyle:'bold',color:'#ffffff',stroke:'#07111d',strokeThickness:3
  }).setOrigin(.5,1).setDepth(75).setVisible(false)}));
  const results=document.createElement('section');
  results.className='cr4-result-shell tdr-offline-results';
  results.style.display='none';
  results.setAttribute('role','dialog');
  results.setAttribute('aria-label','Resultados carrera IA');
  document.body.append(results);
  let stopped=false,started=false,clock=1,lapTimes=[],playerFinish=null,lastSnapshot='',lastHudAt=-Infinity,frameSum=0,frameCount=0;
  const playerLap={plannerBody:scene.carBody,gatePhase:0,completedLaps:0,lapTimes,
    lastPhysicalPosition:{x:scene.carBody.x,y:scene.carBody.y},lastLapAt:null,finished:false};
  const lastProgress=new Map();
  const liveRows=()=>rankOfflineLive(roster.map(entry=>{
    const human=entry.kind==='human',bot=human?null:director.bots.find(b=>b.seat===entry.seat);
    const body=human?scene.carBody:bot?.plannerBody;
    const times=human?lapTimes:(bot?.lapTimes||[]);
    const elapsedMs=human?playerFinish?.elapsedMs:bot?.finished?times.reduce((a,b)=>a+b,0):null;
    const here={x:body?.x,y:body?.y,laps:times.length,phase:Math.max(0,Math.min(2,
      Math.floor(human?scene._cpState:bot?.gatePhase)||0))};
    const progress=offlineRouteProgress(route,here,lastProgress.get(entry.seat));
    lastProgress.set(entry.seat,{...here,progress});
    return {seat:entry.seat,name:name(entry),human,elapsedMs,lapTimes:times,progress};
  }));
  const renderHud=()=>{
    if(playerFinish){hud.style.display='none';return;}
    if(!started||clock-lastHudAt<250)return;
    lastHudAt=clock;
    if(contactHud)contactHud.textContent=contactLabel+' · '+contacts.playerImpacts+' '+tr('contactos','contacts');
    const rows=liveRows();
    if(qual)rows.sort((a,b)=>(gpBestLap(a.lapTimes)??Infinity)-(gpBestLap(b.lapTimes)??Infinity)||a.seat-b.seat);
    const leader=rows[0],index=rows.findIndex(r=>r.human);
    position.textContent=(index+1)+'º / '+config.capacity;
    if(perf){perf.textContent='EXP · '+(frameSum>0?Math.round(1000*frameCount/frameSum):'—')+' FPS';frameSum=0;frameCount=0;}
    lap.textContent=tr('VUELTA ','LAP ')+Math.min(config.laps,lapTimes.length+1)+'/'+config.laps;
    const visible=offlineHudEntries(rows,config.capacity);
    hudRows.forEach(({row:node,cells},i)=>{
      const entry=visible[i];node.style.display=entry?'':'none';if(!entry)return;
      const {row,rank}=entry,g=offlineCommonLapGap(row,leader);
      node.dataset.human=row.human?'1':'0';cells[0].textContent=String(rank);cells[1].textContent=row.name;
      cells[2].textContent=qual?fmt(gpBestLap(row.lapTimes)):rank===1?'—':g?gapFmt(g.ms):'—';
    });
    // Never force visibility while the pause overlay owns the controls.
    if(!scene._pauseModal?.isConnected)hud.style.display='';
    else hud.style.display='none';
  };
  const paintLabels=()=>{
    const zoom=Math.max(.1,Number(scene.cameras?.main?.zoom)||1);
    for(const {bot,label} of labels){
      const body=bot.plannerBody;
      const nearby=!full||Math.hypot(body.x-scene.carBody.x,body.y-scene.carBody.y)*zoom<Math.max(280,scene.scale.width*.55);
      label.setVisible(nearby&&!playerFinish&&!bot.finished&&bot.visual?.visible!==false);
      label.setPosition(body.x,body.y-24/zoom).setScale(1/zoom);
    }
  };
  const show=()=>{
    const bots=director.results();
    const rows=rankOfflineFour(roster.map(entry=>{
      const result=entry.kind==='human'?playerFinish:bots.find(b=>b.seat===entry.seat);
      return {seat:entry.seat,name:result?.aiPilotName||name(entry),human:entry.kind==='human',aiId:storyPilots?.[entry.seat]?.id||director.bots.find(b=>b.seat===entry.seat)?.aiPilot?.id,elapsedMs:result?.elapsedMs??null,lapTimes:result?.lapTimes||[]};
    }));
    if(qual)rows.sort((a,b)=>(gpBestLap(a.lapTimes)??Infinity)-(gpBestLap(b.lapTimes)??Infinity)||a.seat-b.seat);
    const snapshot=JSON.stringify(rows);
    if(snapshot===lastSnapshot)return;
    lastSnapshot=snapshot;
    const allFinished=rows.every(x=>x.elapsedMs!==null);
    const compactGp=Boolean(gp&&!qual&&allFinished);
    const compactEvent=Boolean(event&&allFinished);
    const compactAi=allFinished&&!story&&!gp&&!event&&scene._raceEntryData?.raceProgramOrigin==='circuit-ai';
    const gpReport=compactGp?raceChronicle(gpResult?.race??rows.map(r=>({
      id:r.human?'human':r.aiId,elapsedMs:Math.round(r.elapsedMs)
    }))):null;
    const gpCard=gpReport?weeklyGpResultCard(gpReport,id=>rows.find(r=>(r.human?'human':r.aiId)===id)?.name||id):null;
    if(allFinished&&!event)director.saveOfflineLearning();
    results.style.display='flex';
    results.classList.toggle('cr4-results-waiting',!allFinished);
    results.replaceChildren();
    const panel=document.createElement('div');panel.className='cr4-result-panel';dressResultPanel(panel);
    const body=element('div','tdr-result-body');panel.append(body);
    const title=element('h2','',event?tr('ELIMINATORIA · ','KNOCKOUT · ')+event.raceId:story?(qual?tr('CAMPAÑA · CLASIFICACIÓN','CAMPAIGN · QUALIFYING'):tr('CAMPAÑA · GRAN PREMIO','CAMPAIGN · GRAND PRIX')):gp?(qual?tr('CLASIFICACIÓN · GRAN PREMIO','QUALIFYING · GRAND PRIX'):tr('GRAN PREMIO · RESULTADO','GRAND PRIX · RESULT')):config.capacity===2?tr('DUELO IA · RESULTADOS','AI DUEL · RESULTS'):full?tr('PARRILLA COMPLETA · RESULTADOS','FULL GRID · RESULTS'):tr('CARRERA IA · RESULTADOS','AI RACE · RESULTS'));body.append(title);
    const savedResult=storyResult?.results.at(-1);
    const campaignCard=savedResult?storyFinishReceipt(savedResult):null;
    let technical=body,campaignHeader=null;
    if(campaignCard||compactAi||compactEvent){
      campaignHeader=element('header','tdr-campaign-finish-head');
      const label=element('div');
      label.append(title,element('small','',getTrackPublicName(config.trackKey)));
      campaignHeader.append(label);
      panel.prepend(campaignHeader);
      if(campaignCard){
        body.append(campaignCard);
        const id=campaignWorkshopId(storyResult,savedResult);
        if(storyResult.workshopReceipts?.some(r=>r.id===id))
          attachWorkshopNotice(body,{scope:story.scope,receipts:storyResult.workshopReceipts,ids:[id]});
      }
      technical=element('details','tdr-campaign-finish-details');
      technical.append(element('summary','',tr('Ver clasificación y vueltas','View standings and laps')));
    }else if(gpCard){
      panel.classList.add('tdr-gp-finish-panel');
      const header=element('header');
      header.append(title);
      panel.prepend(header);
      body.append(gpCard);
      const receipt=weeklyGpWorkshopReceipt(gpResult);
      if(receipt)attachWorkshopNotice(body,{scope:gp.scope,receipts:[receipt],ids:[receipt.id]});
      technical=element('details','tdr-gp-finish-details');
      technical.append(element('summary','',tr('Ver clasificación y vueltas','View standings and laps')));
    }
    const status=element('p','',allFinished?(story?tr('CLASIFICACIÓN FINAL · CAMPAÑA','FINAL CLASSIFICATION · CAMPAIGN'):gp?tr('CLASIFICACIÓN FINAL · GRAN PREMIO','FINAL CLASSIFICATION · GRAND PRIX'):config.rated?tr('CLASIFICACIÓN FINAL · ELO LOCAL','FINAL CLASSIFICATION · LOCAL ELO'):tr('CLASIFICACIÓN FINAL · SIN ELO','FINAL CLASSIFICATION · NO ELO')):tr('ESPERANDO A LOS RIVALES…','WAITING FOR RIVALS…'));if(!gpCard&&!campaignCard&&!compactAi&&!compactEvent)body.append(status);
    if(!qual&&!gpCard&&!campaignCard&&!compactAi&&!compactEvent){
      // A checked finish uses the same timed rows as the final classification.
      // Never promote the last proximity-based HUD estimate to a finish place.
      const place=rows.findIndex(r=>r.human&&Number.isFinite(r.elapsedMs))+1;
      if(place>0)body.append(element('p','tdr-offline-finish-place',
        tr('PUESTO EN META · ','FINISH POSITION · ')+'P'+place+' / '+config.capacity+' · '+fmt(playerFinish.elapsedMs)));
    }
    if((gp||story||event)&&!allFinished)body.append(element('p','',
      tr('Tu crono está listo. Espera a que terminen los rivales para guardar la parrilla o el resultado.',
        'Your time is ready. Wait for rivals to finish to save the grid or result.')+
      ' ('+rows.filter(r=>r.elapsedMs!==null).length+'/'+config.capacity+')'));
    if(contacts)technical.append(element('p','tdr-offline-hud-foot',contactLabel+' · '+contacts.playerImpacts+' '+tr('contactos del jugador','player contacts')));
    if(allFinished){
      if(event&&!careerSaved){
        careerSaved=true;eventSaving=true;
        try{
          recordAiExhibitionRace(event,rows.map(r=>({seat:r.seat,aiPilotId:r.human?AI_EXHIBITION_HUMAN:r.aiId,
            elapsedMs:Math.round(r.elapsedMs),lapTimes:r.lapTimes.map(Math.round)})));
          eventRecorded=true;
          void flushAiExhibition('player').then(saved=>{
            eventSaved=saved;
            if(!saved)eventError=aiExhibitionSessionOnly('player')?tr('No se pudo guardar. Reintenta sin correr de nuevo.','Could not save. Retry without racing again.'):tr('El cuadro cambió en otra ventana. Consulta el resultado guardado.','The bracket changed in another window. Check the saved result.');
          }).finally(()=>{eventSaving=false;lastSnapshot='';if(!stopped)show();});
        }catch(error){
          eventSaving=false;eventError=tr('Resultado no validado: ','Result not validated: ')+error.message;
        }
      }
      if(!event&&!careerSaved&&!draftTest){
        careerSaved=true;
        const record=careerRecord??={id:careerId,at:Date.now(),track:getTrackPublicName(config.trackKey),routes:[config.trackKey],
          finishers:rows.map(r=>({id:r.human?'human':r.aiId,elapsedMs:Math.round(r.elapsedMs)}))};
        const marker=circuitWorkshopMarker(config,rows,scene._raceEntryData?.raceProgramOrigin,{story:!!story,gp:!!gp,qual});
        if(marker){
          record.workshop=marker;
          record.circuit={carId:config.carId,contact:config.contact,lapTimes:playerFinish.lapTimes.map(Math.round)};
          saveWorkshop=async()=>{
            if(workshopSaving)return;
            workshopSaving=true;
            try{
              const outcome=await saveCircuitWorkshopRace(careerScope,record,{activeScope:currentAiCareerScope});
              careerRecorded=outcome.saved;
              workshop=outcome.reward;
              if(careerRecorded)careerElo=readAiRaceElo(careerScope,careerId);
            }catch{}
            finally{workshopSaving=false;lastSnapshot='';if(!stopped)show();}
          };
          void saveWorkshop();
        }else if(gp){
          saveStoryClassification=async()=>{
            if(storySaving)return;
            storySaving=true;storyError=null;
            try{
              gpResult=await finishWeeklyGp(gp,rows);
              if(!gpResult)throw Error('gp-result-rejected');
            }catch(error){
              console.warn('[weekly-gp] Could not confirm the finished session',error);
              storyError=tr('No se guardó la sesión. Puedes reintentar sin volver a correr.',
                'The session was not saved. You can retry without racing again.');
            }finally{
              storySaving=false;lastSnapshot='';
              if(!stopped)show();
            }
          };
          void saveStoryClassification();
        }else if(story){
          const times=playerFinish.lapTimes.slice(1);
          saveStoryClassification=async()=>{
            if(storySaving)return;
            storySaving=true;
            storyError=null;
            try{
              if(qual){
                storyQualResult=await finishStoryQualifying(story,rows);
                if(!storyQualResult)throw Error('campaign-qualifying-rejected');
              }else{
                const facts={grid:story.qualifying?.map(({id,lapMs})=>({id,lapMs})),
                  laps:rows.map(r=>({id:r.human?'human':r.aiId,times:r.lapTimes.map(Math.round)})),
                  ...(contacts&&{humanContacts:contacts.playerImpacts})};
                storyResult=await completeStoryRace(story,record.finishers,{clean:!contacts||contacts.playerImpacts===0,
                  consistent:times.length>1&&(Math.max(...times)-Math.min(...times))/Math.min(...times)<.035,facts});
                if(!storyResult)throw Error('campaign-result-rejected');
                careerElo=new Map(storyResult.results.at(-1).rows.map(r=>[r.id,{before:r.before,after:r.after,delta:r.after-r.before}]));
              }
              storyError=null;
            }catch(error){
              console.warn('[campaign] Could not confirm the finished round',error);
              storyError=tr('No se guardó el resultado de Campaña. Puedes volver a intentarlo sin repetir la carrera.',
                'The Campaign result was not saved. You can retry without racing again.');
            }finally{
              storySaving=false;
              lastSnapshot='';
              if(!stopped)show();
            }
          };
          void saveStoryClassification();
        }else{
          careerSaving=true;
          void persistAiCareerRace(careerScope,config.rated?record:{...record,unrated:true},
            {rated:config.rated,activeScope:currentAiCareerScope}).then(saved=>{
            careerRecorded=saved;
            if(saved&&config.rated)careerElo=readAiRaceElo(careerScope,careerId);
          }).catch(error=>console.warn('[ai-career] result',error)).finally(()=>{
            careerSaving=false;lastSnapshot='';if(!stopped)show();
          });
        }
      }
      if(compactEvent){
        const index=rows.findIndex(r=>r.human),last=event.raceId==='F';
        const verdict=last?(index===0?tr('¡Campeón de la eliminatoria!','Knockout champion!'):tr('Finalista','Finalist')):
          index<2?tr('¡Clasificado para la siguiente ronda!','Through to the next round!'):tr('Eliminado. Puedes ver el resto del torneo.','Eliminated. You can watch the rest of the tournament.');
        body.append(compactRaceReceipt({place:index+1,ms:rows[index].elapsedMs,verdict,
          metricLabel:tr('MANGA','HEAT'),metric:event.raceId,saved:eventSaved,
          saveLabel:eventSaving?tr('Guardando resultado…','Saving result…'):eventError||null}));
        if(eventRecorded&&!eventSaved&&!eventSaving&&aiExhibitionSessionOnly('player')){
          const retry=element('button','tdr-ai-save-retry',tr('Reintentar guardado','Retry save'));retry.type='button';
          retry.onclick=()=>{eventSaving=true;eventError=null;lastSnapshot='';show();
            void retryAiExhibitionSave('player').then(saved=>{eventSaved=saved;if(!saved)eventError=tr('No se pudo guardar.','Could not save.');})
              .finally(()=>{eventSaving=false;lastSnapshot='';if(!stopped)show();});};
          body.append(retry);
        }
      }
      if(compactAi){
        const index=rows.findIndex(r=>r.human),winner=rows[0],player=rows[index];
        const gap=Math.round(player.elapsedMs)-Math.round(winner.elapsedMs);
        const margin=Math.round(rows[1].elapsedMs)-Math.round(winner.elapsedMs);
        const verdict=index===0?(margin>0?tr('Victoria por ','Victory by ')+gapFmt(margin).slice(1):
          tr('Primero con el mismo crono','First with the same time')):
          tr('Ganó ','Winner: ')+winner.name+(gap>0?' · '+gapFmt(gap):' · '+tr('mismo crono','same time'));
        const elo=careerElo?.get('human'),signed=n=>n>0?'+'+n:n<0?'−'+Math.abs(n):'0';
        const card=compactRaceReceipt({place:index+1,ms:player.elapsedMs,verdict,saved:careerRecorded,
          saveLabel:draftTest?tr('Prueba sin premios ni récords','Test with no rewards or records'):(careerSaving||workshopSaving)&&!careerRecorded?tr('Guardando resultado…','Saving result…'):null,
          metricLabel:draftTest?tr('REBUFO','DRAFTING'):elo?'ELO':tr('CARRERA','RACE'),metric:elo?signed(elo.delta):!config.rated?tr('Sin Elo','Unrated'):null,
          metricDetail:elo?elo.before+' → '+elo.after:null});
        card.classList.add('tdr-ai-finish-receipt');
        body.append(card);
        const pb=careerRecorded?readAiCircuitRecord(careerScope,careerId):null;
        if(pb){
          const line=element('p','tdr-ai-workshop-award',
            (pb.newLap?tr('🏆 Nuevo récord de vuelta IA','🏆 New AI lap record'):tr('Mejor vuelta IA','AI lap best'))+
            ' · '+fmt(pb.bestLap)+(pb.newRace?' · '+tr('🏆 Nuevo récord de carrera','🏆 New race record'):'')+
            ' · '+tr('Mejor carrera','Race best')+' '+fmt(pb.bestRace));
          body.append(line);
        }
        if(saveWorkshop){
          if(workshop){
            const prize=element('p','tdr-ai-workshop-award',tr('Enviado al taller','Sent to workshop'));
            prize.setAttribute('role','status');
            body.append(prize);
            const loot=element('p','tdr-offline-reward-preview',
              Object.entries(workshop.items).map(([id,n])=>n+' × '+(en?({scrap:'Scrap',rubber:'Rubber',compound:'Compound',
                alloy:'Alloy',disc:'Brake disc',spring:'Spring',gear:'Gear'}[id]??id):(GARAGE_ITEMS[id]?.name??id))).join(' · '));
            technical.append(loot);
          }else if(workshopSaving)body.append(element('p','tdr-ai-workshop-award',tr('Guardando resultado y premio…','Saving result and reward…')));
          else if(careerRecorded){
            body.append(element('p','tdr-ai-workshop-award',tr('Premio pendiente. Se volverá a intentar al entrar en Contra la IA.','Reward pending. It will retry when you open Against AI.')));
            const retry=element('button','tdr-ai-save-retry',tr('Reintentar premio','Retry reward'));
            retry.type='button';retry.onclick=()=>{void saveWorkshop();lastSnapshot='';show();};body.append(retry);
          }
        }
        if(!draftTest&&!careerRecorded&&!workshopSaving&&!careerSaving){
          const retry=element('button','tdr-ai-save-retry',tr('Reintentar guardado','Retry save'));
          retry.type='button';
          retry.onclick=()=>{careerSaved=false;lastSnapshot='';show();};
          body.append(retry);
        }
      }
      if(!gpCard&&!campaignCard&&!compactAi&&!compactEvent)body.append(resultHero(rows.map(r=>({...r,time:fmt(qual?gpBestLap(r.lapTimes):r.elapsedMs)}))));
      if(storySaving)body.append(element('p','tdr-offline-hud-foot',tr('Guardando resultado…','Saving result…')));
      if(savedResult)technical.append(element('p','tdr-offline-hud-foot',
        Object.entries(savedResult.skillGain).map(([skill,xp])=>skill+' +'+xp+' XP').join(' · ')));
      if(storyQualResult)body.append(element('p','tdr-offline-hud-foot',
        tr('Clasificación guardada. Verás tu puesto de salida en Campaña.','Qualifying saved. See your starting position in Campaign.')));
      if(gpResult)body.append(element('p','tdr-offline-hud-foot',qual?
        tr('Clasificación guardada. Ya puedes correr el Gran Premio.','Qualifying saved. You can now race the Grand Prix.'):
        tr('Resultado del Gran Premio guardado.','Grand Prix result saved.')));
      if(storyError)body.append(element('p','tdr-offline-hud-foot',storyError));
      const preview=!story&&!gp&&!event&&!compactAi?competitionRewardPreview(config,rows,route.metrics.total):null;
      if(preview){
        const reward=element('section','tdr-offline-reward-preview');
        reward.append(element('strong','',tr('PREMIO SIMULADO','SIMULATED PRIZE')+' · '+preview.total+' '+tr('monedas','coins')),
          element('small','',tr('Finalización','Completion')+' +'+preview.base+' · '+tr('Competición','Competition')+' +'+preview.bonus+' · '+preview.position+'/'+preview.capacity),
          element('small','',tr('DEV · No se abona al garaje','DEV · Not credited to garage')));
        (compactAi?technical:body).append(reward);
      }
    }
    const officialRanks=new Map(savedResult?.rows.map(r=>[r.id,r.place]));
    const list=element('ol','cr4-result-list');
    for(const [i,row] of rows.entries()){
      const li=element('li');li.dataset.human=row.seat===config.humanSeat?'1':'0';
      const driver=element('div','tdr-result-name-with-avatar');const driverName=element('strong','',row.name);driver.append(resultPortrait(row),driverName);
      const change=aiRaceEloBadge(careerElo?.get(row.human?'human':row.aiId));
      if(change)driverName.append(change);
      const rank=officialRanks.get(row.human?'human':row.aiId)??i+1;
      li.append(element('b','',row.elapsedMs==null?'—':String(rank)+'º'),driver,element('span','',fmt(qual?gpBestLap(row.lapTimes):row.elapsedMs)));
      if(allFinished)li.append(element('span','tdr-offline-gap',rank===1?(qual?tr('POLE','POLE'):tr('GANADOR','WINNER')):gapFmt(qual?gpBestLap(row.lapTimes)-gpBestLap(rows[0].lapTimes):row.elapsedMs-rows[0].elapsedMs)));
      list.append(li);
    }
    technical.append(list);
    if(allFinished){
      const fastest=qual?null:offlineFastestLap(rows);
      if(fastest){const driver=rows.find(r=>r.seat===fastest.seat);technical.append(element('div','tdr-offline-fastest',tr('VUELTA RÁPIDA · ','FASTEST LAP · ')+driver.name+' · V'+fastest.lap+' · '+fmt(fastest.ms)));}
      const scroll=element('div','tdr-offline-laps-scroll'),table=element('table','cr4-laps');
      const header=table.insertRow();for(const label of [tr('PILOTO','DRIVER'),...Array.from({length:config.laps},(_,i)=>'V'+(i+1))])header.append(element('th','',label));
      for(const row of rows){const line=table.insertRow();line.insertCell().textContent=row.name;
        for(let i=0;i<config.laps;i++){const cell=line.insertCell();cell.textContent=fmt(row.lapTimes[i]);if(fastest?.seat===row.seat&&fastest.lap===i+1)cell.dataset.fastest='1';}
      }
      scroll.append(table);technical.append(scroll);
    }
    if(gpCard||campaignCard||compactAi||compactEvent)body.append(technical);
    const actions=element('div','tdr-offline-actions');
    if(allFinished&&!story&&!gp&&!event){const repeat=element('button','',tr('REVANCHA · MISMA PARRILLA','REMATCH · SAME GRID'));repeat.type='button';repeat.disabled=workshopSaving||careerSaving;
      repeat.onclick=()=>scene.scene.restart({...scene._raceEntryData,gameMode:'offline-ai',offlineFourRace:config,trackKey:config.trackKey,carId:config.carId});
      if(compactAi){repeat.textContent=tr('Revancha','Rematch');repeat.className='tdr-ai-rematch';}
      actions.append(repeat);
    }
    if(storyQualResult){
      const read=element('button','tdr-story-article-link',tr('Leer crónica de clasificación','Read qualifying report'));
      read.type='button';
      read.onclick=()=>{openStoryQualifyingPress(story);returnFromRace(scene);};
      actions.append(read);
    }
    const back=element('button','',event?(allFinished?tr('Volver al cuadro','Back to bracket'):tr('Abandonar sin guardar','Leave without saving')):story?(storyQualResult?tr('VER PARRILLA Y CORRER','VIEW GRID AND RACE'):tr('VOLVER A CAMPAÑA','BACK TO CAMPAIGN')):gp?(qual&&gpResult?tr('VER PARRILLA Y CORRER','VIEW GRID AND RACE'):!allFinished?tr('ABANDONAR SIN GUARDAR','LEAVE WITHOUT SAVING'):tr('VOLVER AL GRAN PREMIO','BACK TO GRAND PRIX')):scene._raceEntryData?.raceProgramOrigin==='circuit-ai'?tr('VOLVER A CARRERA IA','BACK TO AI RACE'):tr('VOLVER AL MENÚ','BACK TO MENU'));
    if((story||gp)&&storyError&&saveStoryClassification){
      const retry=element('button','',tr('REINTENTAR GUARDADO','RETRY SAVE'));
      retry.type='button';retry.onclick=()=>{void saveStoryClassification();lastSnapshot='';show();};actions.append(retry);
    }
    back.type='button';back.disabled=storySaving||workshopSaving||careerSaving||eventSaving;back.onclick=()=>{
      if((story||gp||event)&&!allFinished&&!globalThis.confirm(tr('Aún faltan pilotos. ¿Abandonar sin guardar la sesión?',
       'Drivers are still racing. Leave without saving the session?')))return;
      returnFromRace(scene);
    };
    if(compactEvent){
      back.className='tdr-ai-rematch';
      actions.className='tdr-ai-finish-actions';actions.append(back);
      if(!eventRecorded&&!eventSaving&&eventError){const repeat=element('button','tdr-ai-rematch',tr('Repetir manga','Retry heat'));repeat.type='button';repeat.onclick=()=>scene.scene.restart({...scene._raceEntryData});actions.prepend(repeat);}
      campaignHeader.append(actions);
    }else if(compactAi){
      back.textContent=tr('Volver a carrera IA','Back to AI race');
      actions.className='tdr-ai-finish-actions';
      actions.append(back);
      campaignHeader.append(actions);
    }else if(campaignHeader)campaignHeader.append(back);
    else{actions.append(back);panel.append(actions);}
    results.append(panel);
  };
  const update=(_now,deltaMs)=>{
    if(stopped)return;
    if(full&&Number.isFinite(deltaMs)&&deltaMs>0){frameSum+=deltaMs;frameCount++;}
    // Use the same local active-frame clock for both human and AI. Ignore long app suspension gaps.
    const frameMs=Math.max(0,Math.min(250,Number(deltaMs)||0));
    if(scene._raceStarted||playerFinish)clock+=frameMs;
    if(scene._raceStarted&&!started){
      started=true;
      playerLap.lastLapAt=clock;
      playerLap.localLapOrigin=clock;
      playerLap.lastPhysicalPosition={x:scene.carBody.x,y:scene.carBody.y};
    }
    if(started&&!playerFinish&&scene._raceStarted){
      const recorded=advanceLive4PhysicalLap(playerLap,director.lapGates,clock,config.laps,frameMs);
      scene._cpState=playerLap.gatePhase;
      if(recorded){
        scene.lapCount=playerLap.completedLaps;
        scene.lapStartTick=scene.simTick;
        if(scene.timing)scene.timing.lapStart=performance.now();
      }
      if(playerLap.finished){
        playerFinish={lapTimes:[...lapTimes],elapsedMs:playerLap.localLapTotal};
        scene._raceStarted=false;scene.carBody?.body?.setVelocity?.(0,0);scene.carBody?.body?.setAngularVelocity?.(0);
      }
    }
    drafting?.step(started,Boolean(playerFinish),(Number(deltaMs)||16.667)/1000);
    if(drafting)director.update(deltaMs,clock,started,frameMs,drafting);
    else director.update(deltaMs,clock,started,frameMs);
    if(contacts&&started&&!scene.physics?.world?.isPaused)contacts.update(deltaMs,clock,Boolean(playerFinish));
    paintLabels();renderHud();
    if(playerFinish)show();
  };
  const stop=()=>{if(stopped)return;stopped=true;for(const {label} of labels)label.destroy();hud.remove();drafting?.destroy();director.destroy();results.remove();};
  scene.events.once('shutdown',stop);
  return {update,stop,ready:true,drafting,get lastLapMs(){return lapTimes.at(-1)??null;},
    get bestLapMs(){return lapTimes.length?Math.min(...lapTimes):null;}};
}
