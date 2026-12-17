import {campaignWorkshopId} from './storyResultRecovery.js';
import {attachWorkshopNotice,settleCurrentWorkshop} from '../ui/competitionWorkshopNotice.js';
import {storyFinishReceipt} from './storyFinishReceipt.js';
import {storyJinamarTile,storyJinamarPanel} from './storyJinamarUi.js';
import {consumeStoryJinamarReturn} from './storyJinamarRuntime.js';
import {consumeStoryQualifyingPress,pendingStoryQualifying,persistStoryQualifying,storyCircuitConfig,storyCircuitQualifying} from './storyCircuitWeekend.js';
import {GP_QUAL_LAPS} from '../weeklyGp/weeklyGpState.js';
import {storyHandling} from './storyHandling.js';
import {currentStory,hydrateStory,mutateStory,sameStoryVersion} from './storyPersistence.js';
import {returnFromRace} from '../navigation/gameNavigation.js';
import {currentAiCareerScope} from '../ai/aiPilotCareerScope.js';
import {currentAiPilotRatings} from '../ai/aiPilotCareer.js';
import {prepareOfflineFourLaunch} from '../ai/offlineFourRace.js';
import {getPilotProfile} from '../social/pilotProfile.js';
import {getLanguage} from '../i18n/index.js';
import {getTrackPublicName} from '../tracks/trackPublicNames.js';
import {selectorPhotoPath} from '../tracks/trackSelectorPhotos.js';
import {formatRaceResultTime} from '../ui/raceResultTime.js';
import {storyChronicle,storyChronicleTeaser} from './storyChronicle.js';
import {raceChronicleArticle} from '../ui/raceChronicleUi.js';
import {normalizeStoryIdentity} from './storyIdentity.js';
import {commitDurableStoryReceipt,pendingStoryResult,prepareStoryRecovery} from './storyResultRecovery.js';
import {storyDriver,storyDriverKey,storyStandings,storyJournal,storyPoints,storySeasonFinale,pendingStorySeasonFinale,acknowledgeStorySeasonFinale} from './storyLeague.js';
import {storySeasonPodium} from './storySeasonPodium.js';
import {storyPortrait,storyIdentityFields,styleName,standingsUi,journalUi} from './storyLeagueUi.js';
import {showRallyBroadcastAfter} from '../rally/rallyBroadcast.js';
import {finishStoryStage} from './storyRuntime.js';
import {createStory,storyRound,storyAge,storySkillLevel,
 nominateStorySuccessor,retireStoryHuman,pickStoryObjective,storyObjective,STORY_GOALS,STORY_CAR,STORY_EVENTS,STORY_SKILLS,STORY_SEASON_LENGTH} from './storyState.js';
import './storyUi.css';
import {pressShareButton} from './storyPressShare.js';
import {storyDebutStory} from './storyDebut.js';
import {storyPreviewJournal,storyPreviewNews} from './storyPreviewNews.js';
import {campaignPressArticle,campaignDebutArticle,pressMasthead,pressTrackFigure} from './storyPressUi.js';

const T=(es,en)=>getLanguage()==='en'?en:es;
const course=id=>getTrackPublicName(id,getLanguage())||id;
const node=(tag,text='',cls='')=>{
 const n=document.createElement(tag);n.className=cls;n.textContent=text;return n;
};
const skillName=k=>({trazada:T('Trazada','Racing line'),frenada:T('Frenada','Braking'),regularidad:T('Regularidad','Consistency')})[k];
const goalName=k=>({podium:T('Consigue un podio','Finish on the podium'),
 top10:T('Acaba seis veces entre los diez primeros','Finish in the top ten six times'),
 rival:T('Vence a tu rival cuatro veces','Beat your rival four times')})[k];
const button=(text,action,cls='')=>{
 const b=node('button',text,cls);b.type='button';b.onclick=action;return b;
};
const detail=(label,content)=>{
 const b=node('details','','tdr-story-detail');b.append(node('summary',label),content);return b;
};
const metric=(label,value)=>{
 const n=node('div','','tdr-story-metric');n.append(node('small',label),node('strong',value));return n;
};
function lazyDetail(label,build){
 const box=node('details','','tdr-story-detail');
 box.append(node('summary',label));
 box.addEventListener('toggle',()=>{
   if(box.open&&box.children.length===1)box.append(build());
 });
 return box;
}
function driverLine(p,{archived=false}={}){
 const row=node('div','','tdr-story-driver');
 row.append(storyPortrait(p),
 node('strong',p.name),node('span',(archived?p.retiredAge:storyAge(p))+' '+T('años','yrs')+' · '+Math.round(p.elo)+' Elo · '+(archived?T('Retirado','Retired'):T('Activo','Active'))));
 return row;
}
function driverRecord(p,archived=false){
 const wrap=node('div');wrap.append(driverLine(p,{archived}),
   node('p',T('Pruebas: ','Events: ')+p.starts+' · '+T('Victorias: ','Wins: ')+p.wins+' · '+T('Podios: ','Podiums: ')+p.podiums),
   node('p',T('Mejor Elo: ','Peak Elo: ')+Math.round(p.peakElo)));
 if(p.eloTrail?.length>=2){
  const values=p.eloTrail.map(row=>row[1]),min=Math.min(...values),max=Math.max(...values);
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 240 52');
  svg.setAttribute('role','img');
  svg.setAttribute('aria-label',T('Evolución del Elo','Elo history')+': '+values[0]+' → '+values.at(-1));
  const trace=document.createElementNS(svg.namespaceURI,'polyline');
  trace.setAttribute('points',values.map((v,i)=>[3+234*i/(values.length-1),49-46*(v-min)/Math.max(1,max-min)].join(',')).join(' '));
  trace.setAttribute('fill','none');trace.setAttribute('stroke','#efbd79');trace.setAttribute('stroke-width','2');
  svg.append(trace);wrap.append(svg);
 }
 return wrap;
}
function resultsTable(result,{full=false,state=null}={}){
 const table=node('ol','','tdr-story-results');
 for(const line of result.rows.filter((r,i)=>full||i<3||r.id==='human')){
  const row=node('li','','tdr-story-result');
  const pilot=state&&storyDriver(state,storyDriverKey({id:line.id,generation:result.generation}));
  row.append(node('b',line.place+'º'),storyPortrait(pilot??line),
    node('strong',line.name),node('time',formatRaceResultTime(line.ms)));
  const d=line.after-line.before;
  row.append(node('small',storyPoints(line.place)+' pts · '+(d>0?'+':'')+d+' Elo'));
  table.append(row);
 }
 return table;
}
function showSaveError(target){target.textContent=T('No se pudo guardar en este dispositivo.','Could not save on this device.');}
export function renderStoryDashboard(card,scene){
 const scope=currentAiCareerScope();
 if(!scope){card.append(node('p',T('Falta el perfil local de piloto.','Local pilot profile is missing.')));return ()=>false;}
 card.classList.add('tdr-story-page');
 const container=node('div','','tdr-story-content'),scroller=card.parentElement;
 const heading=card.querySelector('h1'),stack=[];
 const focusName=b=>b?.getAttribute('aria-label')||b?.textContent?.trim();
 let view={kind:'league'},writing=false,notice='';
 if(consumeStoryJinamarReturn(scope)){stack.push({view,scroll:0});view={kind:'jinamar'};}
 card.append(container);
 const go=(next)=>{
  stack.push({view,scroll:scroller.scrollTop,focus:focusName(document.activeElement)});
  view=next;render();scroller.scrollTop=0;heading?.focus({preventScroll:true});
 };
 if(heading)heading.tabIndex=-1;
 const back=()=>{
  const past=stack.pop();if(!past)return false;
  view=past.view;render();scroller.scrollTop=past.scroll;
  [...container.querySelectorAll('button')].find(x=>past.focus&&focusName(x)===past.focus)?.focus({preventScroll:true});return true;
 };
 const openDriver=id=>go({kind:'driver',id});
 const openReport=event=>go({kind:'report',event});
 const openPodium=season=>go({kind:'podium',season});
 const openDebut=()=>go({kind:'debut-article'});
 const openPreview=entry=>go({kind:'preview-article',entry});
 const render=()=>{
  container.replaceChildren();
  const status=node('p','','tdr-story-status');status.setAttribute('role','status');
  const s=currentStory(scope);
  if(notice){status.textContent=notice;notice='';}
  const save=async (n,afterSave)=>{
   if(writing)return;writing=true;status.textContent=T('Guardando…','Saving…');
   try{
    if(currentAiCareerScope()!==scope)throw Error('campaign-owner-changed');
    const saved=await mutateStory(scope,latest=>sameStoryVersion(latest,s)?n:null);
    if(card.isConnected){if(saved&&afterSave)afterSave();else render();}
   }catch{showSaveError(status);}
   finally{writing=false;}
  };
  if(!s){
   heading.textContent=T('Debut en Campaña','Campaign debut');
   const form=node('form','','tdr-story-intro'),label=node('label',T('Nombre del piloto','Driver name')),input=node('input');
   input.required=true;input.maxLength=32;input.autocomplete='off';input.value=getPilotProfile().name||'';
   label.append(input);
   const appearance=storyIdentityFields({required:true,prefix:'debut'});
   const extras=detail(T('Personalizar piloto','Customize driver'),appearance.element.querySelector('.tdr-story-identity-meta'));
   const debut=node('button',T('Debutar a los 18','Make your debut at 18'),'is-primary');debut.type='submit';
   const actions=node('div','','tdr-story-debut-actions');
   actions.append(debut,extras);
   form.append(node('p',T('Tu primera temporada empieza aquí.','Your first season starts here.')),
     label,appearance.element,actions,status);
   form.onsubmit=e=>{e.preventDefault();try{
    const identity=appearance.read();if(!identity.avatar)return;
    const fresh=createStory(input.value,currentAiPilotRatings(scope),undefined,identity);
    save(fresh,openDebut);
   }catch(err){status.textContent=err.message;}};
   container.append(form);return;
  }
  if(view.kind==='jinamar'){
   heading.textContent=T('Jinámar · Carrera de Campeones','Jinámar · Race of Champions');
   container.append(storyJinamarPanel(s,scene,scope,()=>{if(card.isConnected)render();}));
   return;
  }
  const p=s.human,r=storyRound(s),playerId=storyDriverKey(p);
  const own=()=>openDriver(playerId);
  const recent=new Map(s.results.slice(-36).map(event=>[event.event+1,event]));
  const teaser=id=>{
   const event=recent.get(id);
   return event&&storyChronicleTeaser(event,{venue:course(event.track),language:getLanguage(),state:s});
  };
  const previews=storyPreviewJournal(s);
  const preview=entry=>entry&&storyPreviewNews(s,entry,{venue:course(entry.track),language:getLanguage()});
  const opening=previews.find(e=>e.kind==='opening'&&e.season===r.season);
  const gridNews=previews.find(e=>e.live);
  const feed=(limit)=>{
   const order={result:0,qualifying:1,opening:2};
   return [...storyJournal(s,limit),...previews].sort((a,b)=>b.event-a.event||(order[a.kind]??-1)-(order[b.kind]??-1)).slice(0,limit);
  };
  const firstVenue=course(STORY_EVENTS[0].key);
  const debutNews=storyDebutStory(s,{venue:firstVenue,language:getLanguage()});
  const editOwn=()=>go({kind:'driver',id:playerId,edit:true});
  const pendingFinale=view.kind==='league'?pendingStorySeasonFinale(s):null;
  const finale=pendingFinale||(view.kind==='podium'?storySeasonFinale(s,view.season):null);
  if(finale){
   heading.textContent=T('Fin de temporada','Season finale');
   container.append(storySeasonPodium(s,finale,{
    onStandings:()=>go({kind:'season',season:finale.season}),
    onContinue:pendingFinale?async()=>{
     if(currentAiCareerScope()!==scope)throw Error('campaign-owner-changed');
     const saved=await mutateStory(scope,latest=>latest?.id===s.id?acknowledgeStorySeasonFinale(latest,finale.season):null);
     if(!saved&&pendingStorySeasonFinale(currentStory(scope)))throw Error('campaign-finale-not-saved');
     if(card.isConnected){render();scroller.scrollTop=0;heading?.focus({preventScroll:true});}
    }:null
   }));return;
  }
  heading.textContent=({league:T('Campaña','Campaign'),driver:T('Ficha de piloto','Driver profile'),
    news:T('Noticias de la parrilla','Grid news'),report:T('Crónica de la prueba','Race report'),recovery:T('Recuperar resultado','Recover result'),archive:T('Archivo deportivo','Race archives'),
    'preview-article':view.entry?.kind==='opening'?T('Apertura de temporada','Season opener'):T('Crónica de clasificación','Qualifying report'),
    'debut-article':T('El debut','The debut'),season:T('Temporada ','Season ')+view.season})[view.kind]||T('Campaña','Campaign');
  if(view.kind==='news'){
   const panel=node('section','','tdr-press tdr-press-front');
   const newsFeed=feed(36),latest=newsFeed[0];
   if(debutNews)newsFeed.push(debutNews);
   panel.append(pressMasthead(latest?T('TEMPORADA ','SEASON ')+latest.season:T('TEMPORADA 1 · EDICIÓN INAUGURAL','SEASON 1 · INAUGURAL EDITION')),
    journalUi(newsFeed,course,openDriver,{openReport,openDebut,openPodium,openPreview,preview,teaser,frontPage:true,pressTrackFigure,shareNews:pressShareButton}));
   container.append(panel);return;
  }
  if(view.kind==='debut-article'&&debutNews){
   container.append(campaignDebutArticle(debutNews,firstVenue,()=>openDriver(storyDriverKey(debutNews.pilot)),
    stack.at(-1)?.view.kind==='league'?()=>back():null));return;
  }
  if(view.kind==='preview-article'){
   const entry=view.entry,editorial=preview(entry);
   if(!editorial){container.append(node('p',T('No hay clasificación oficial.','No official qualifying result.')));return;}
   const qualifying=entry.kind==='qualifying',venue=course(entry.track);
   const label=qualifying?T('CLASIFICACIÓN · PREVIA','QUALIFYING · PREVIEW'):T('NUEVA TEMPORADA','NEW SEASON');
   const article=node('article');
   const copy=node('section','','tdr-chronicle-copy');
   copy.append(node('p',editorial.lead,'tdr-chronicle-lead'));
   for(const paragraph of editorial.paragraphs)copy.append(node('p',paragraph));
   article.append(node('p',label+' · '+T('TEMPORADA ','SEASON ')+entry.season,'tdr-chronicle-kicker'),
    node('h2',editorial.headline),copy);
   if(entry.live&&stack.at(-1)?.view.kind==='league')
    article.append(button(T('Ver parrilla y correr','View grid and race'),back,'tdr-story-article-link'));
   container.append(campaignPressArticle(article,{track:entry.track,venue,edition:label,
    cover:{...editorial,slug:entry.kind+'-'+entry.event}}));
   return;
  }
  if(view.kind==='report'){
   const event=s.results.find(x=>x.event+1===view.event);
   const editorial=event&&storyChronicle(s,event,{
    venue:course(event.track),language:getLanguage(),kind:STORY_EVENTS.find(x=>x.key===event.track)?.kind??'circuit'
   });
   if(!editorial){container.append(node('p',T('No hay resultado oficial.','No official result.')));return;}
   const {report,name}=editorial;
   const portrait=id=>storyPortrait(storyDriver(s,storyDriverKey({id,generation:event.generation}))??{id,name:name(id)});
   const article=raceChronicleArticle(report,{
    venue:course(event.track),label:T('CAMPAÑA · TEMPORADA ','CAMPAIGN · SEASON ')+event.season+' · '+T('PRUEBA ','EVENT ')+(event.slot+1),
    name,portrait,editorial,points:report.player?storyPoints(report.player.rank):null,
    results:()=>resultsTable(event,{full:true,state:s})
   });
   container.append(campaignPressArticle(article,{track:event.track,venue:course(event.track),edition:T('EDICIÓN ','EDITION ')+String(event.event+1).padStart(2,'0'),
    cover:{headline:editorial.headline,lead:editorial.lead,slug:'prueba-'+(event.event+1),
     podium:report.podium.slice(0,3).map(p=>({rank:p.rank,name:name(p.id),time:formatRaceResultTime(p.ms)}))}
   }));return;
  }
  if(view.kind==='recovery'){
   const panel=node('section','','tdr-story-sidebar'),receipt=pendingStoryResult(scope);
   const result=prepareStoryRecovery(s,receipt)?.results?.at(-1);
   if(result){
    const human=result.rows.find(x=>x.id==='human');
    panel.append(node('p',course(result.track)+' · P'+human.place+' · '+formatRaceResultTime(human.ms)+' · '+storyPoints(human.place)+' pts'),
     button(T('Guardar este resultado','Save this result'),async()=>{
      if(writing)return;writing=true;
      status.textContent=T('Guardando clasificación…','Saving standings…');
      try{
       if(currentAiCareerScope()!==scope){
        status.textContent=T('La cuenta ha cambiado. Vuelve a abrir la Campaña de este piloto.',
          'The account changed. Reopen this driver’s Campaign.');return;
       }
       if(!await commitDurableStoryReceipt(scope,receipt)){
        status.textContent=T('El resultado ya no corresponde a la prueba pendiente.',
          'The result no longer matches the pending event.');return;
       }
       view={kind:'league'};stack.length=0;notice=T('Resultado guardado.','Result saved.');
       if(card.isConnected){render();scroller.scrollTop=0;heading?.focus({preventScroll:true});}
      }catch(error){
       console.warn('[campaign] Could not recover the race',error);
       status.textContent=T('No se pudo guardar en el dispositivo. El resultado sigue pendiente.',
        'Could not save on this device. The result remains pending.');
      }finally{writing=false;}
     },'is-primary'));
   }else panel.append(node('p',T('No hay un resultado pendiente de esta partida.','No pending result for this save.')));
   panel.append(status);container.append(panel);return;
  }
  if(view.kind==='archive'){
   const panel=node('section','','tdr-story-sidebar');
   panel.append(node('h2',T('Temporadas y resultados','Seasons and results')));
   for(let season=r.season;season>=1;season--){
    if(season!==r.season&&!s.results.some(x=>x.season===season))continue;
    panel.append(button(T('Temporada ','Season ')+season,()=>go({kind:'season',season})));
   }
   if(!s.results.length)panel.append(node('p',T('Todavía no hay resultados.','There are no results yet.')));
   if(s.lineage.length||s.legends.length){
    panel.append(node('h2',T('Salón de la Fama','Hall of Fame')));
    for(const pilot of [...s.lineage,...s.legends].reverse()){
     const link=button('',()=>openDriver(storyDriverKey(pilot)),'tdr-story-archive-pilot');
     link.append(storyPortrait(pilot),node('span',pilot.name));panel.append(link);
    }
   }
   container.append(panel);return;
  }
  if(view.kind==='season'){
   const result=node('section','','tdr-story-sidebar');
   result.append(node('h2',T('Resultados por prueba','Event results')));
   if(storySeasonFinale(s,view.season)&&!stack.some(p=>p.view.kind==='podium'||(p.view.kind==='league'&&pendingStorySeasonFinale(s))))
    result.append(button(T('Ver podio de temporada','View season podium'),()=>openPodium(view.season)));
   const events=s.results.filter(x=>x.season===view.season);
   for(let slot=0;slot<STORY_SEASON_LENGTH;slot++){
    const event=events.find(e=>e.slot===slot);
    if(event){
     const resultBox=lazyDetail((slot+1)+'. '+course(event.track),()=>{
      const content=node('div');
      content.append(button(T('Leer crónica','Read report'),()=>openReport(event.event+1)),resultsTable(event,{full:true,state:s}));
      return content;
     });
     result.append(resultBox);
    }
    else{
     const planned=storyRound({...s,eventNumber:(view.season-1)*STORY_SEASON_LENGTH+slot});
     const row=node('div','','tdr-story-scheduled');
     row.append(node('b',(slot+1)+'. '+course(planned.key)),
      node('small',planned.token===r.token?T('PRÓXIMA','NEXT'):T('PENDIENTE','UPCOMING')));
     result.append(row);
    }
   }
   const layout=node('div','','tdr-story-columns');
   layout.append(standingsUi(s,storyStandings(s,view.season),openDriver,{activeCount:view.season===r.season?17:null}),result);
   container.append(layout);return;
  }
  if(view.kind==='driver'){
   const pilot=storyDriver(s,view.id);
   if(!pilot){container.append(node('p',T('No se encuentra la ficha.','Driver card not found.')));return;}
   const mine=view.id===playerId,retired=Number.isFinite(pilot.retiredAge);
   const profile=node('section','','tdr-story-sidebar'),extra=node('section','','tdr-story-sidebar');
   profile.append(driverRecord(pilot,retired));
   const identity=normalizeStoryIdentity(pilot.identity);
   const copy=[identity.number?'#'+identity.number:'',identity.home,styleName(identity.style||pilot.style||'')].filter(Boolean);
   if(copy.length)profile.append(node('p',copy.join(' · ')));
   if(mine||pilot.generation)profile.append(metric(T('Generación','Generation'),pilot.generation));
   const seasonRank=storyStandings(s,r.season).find(x=>x.id===view.id);
   if(seasonRank)profile.append(node('p',T('Temporada ','Season ')+r.season+' · '+(seasonRank.rank?'P'+seasonRank.rank+' · ':'')+seasonRank.points+' pts'));
   const pilotRows=s.results.filter(ev=>ev.rows.some(row=>
    storyDriverKey({id:row.id,generation:ev.generation})===view.id)).slice(-8).reverse();
   if(pilotRows.length)extra.append(lazyDetail(T('Últimos resultados','Recent results'),()=>{
    const history=node('div');
    for(const row of pilotRows)history.append(lazyDetail(T('T','S')+row.season+' · '+(row.slot+1)+' · '+course(row.track),()=>resultsTable(row,{full:true,state:s})));
    return history;
   }));
   if(mine){
    const skills=node('div','','tdr-story-skills'),handling=storyHandling(pilot.skills);
    const effects={
     trazada:T('Respuesta al girar','Turn-in response'),
     frenada:T('Eficacia al frenar hacia delante','Forward braking effectiveness'),
     regularidad:T('Control del deslizamiento al girar','Slip control while turning')
    };
    skills.append(node('p',T('La experiencia cambia cómo conduces en Campaña. 100 % es la referencia de serie; el motor no cambia.',
     'Experience changes how you drive in Campaign. 100% is the stock reference; engine power does not change.')));
    for(const k of STORY_SKILLS){
     const xp=pilot.skills?.[k]??0,level=storySkillLevel(xp),next=4*(level+1)**2;
     const percent=new Intl.NumberFormat(getLanguage(),{style:'percent',maximumFractionDigits:1}).format(handling[k]);
     skills.append(metric(skillName(k),T('Nivel ','Level ')+level+' · '+xp+' XP'),
      node('small',effects[k]+' · '+percent),
      node('small',Math.max(0,next-xp)+' XP '+T('hasta el siguiente nivel','to next level')));
    }
    const sk=detail(T('Habilidades del piloto','Driver skills'),skills);sk.open=true;extra.prepend(sk);
    const edit=lazyDetail(T('Editar avatar y ficha','Edit avatar and profile'),()=>{
     const form=node('form'),fields=storyIdentityFields({identity,required:true,prefix:'edit'});
     const apply=node('button',T('Guardar ficha','Save driver profile'),'is-primary');apply.type='submit';
     form.append(fields.element,apply);
     form.onsubmit=e=>{e.preventDefault();const choice=fields.read();if(choice.avatar)save({...s,human:{...p,identity:choice}});};
     return form;
    });
    edit.open=!!view.edit;extra.append(edit);
    const goal=storyObjective(s),targets=node('div');
    targets.append(node('p',T('Tu rival: ','Your rival: ')+goal.rivalName+' · '+goal.rivalWins+'–'+goal.rivalLosses));
    if(goal.goal)targets.append(node('p',goalName(goal.goal)+' · '+goal.score+'/'+STORY_GOALS[goal.goal].target+
     (goal.met?T(' · Cumplido',' · Complete'):'')));
    else if(r.playable){
     const pick=node('select');pick.setAttribute('aria-label',T('Objetivo de temporada','Season goal'));
     for(const k of Object.keys(STORY_GOALS)){const o=node('option',goalName(k));o.value=k;pick.append(o);}
     targets.append(pick,button(T('Elegir objetivo','Choose goal'),()=>{
      const n=pickStoryObjective(s,pick.value);if(n)save(n);
     }));
    }
    extra.append(detail(T('Objetivo y rival de la temporada','Season goal and rival'),targets));
    if(storyAge(p)>=35){
     const f=node('form','','tdr-story-mentor'),field=node('label',T('Nombre del sucesor','Successor name')),inp=node('input');
     inp.value=s.mentee?.name||'';inp.maxLength=32;inp.required=true;field.append(inp);
     const pick=node('select');pick.setAttribute('aria-label',T('Habilidad que transmites','Skill to pass on'));
     for(const k of STORY_SKILLS){const o=node('option',skillName(k));o.value=k;pick.append(o);}
     if(s.mentee)pick.value=s.mentee.skill;
     const fields=storyIdentityFields({identity:s.mentee?.identity,required:true,prefix:'successor'});
     const submit=node('button',T('Nombrar sucesor','Name successor'));submit.type='submit';
     f.append(field,pick,fields.element,submit);
     f.onsubmit=e=>{e.preventDefault();const nextIdentity=fields.read();if(!nextIdentity.avatar)return;
      const n=nominateStorySuccessor(s,{name:inp.value,skill:pick.value,identity:nextIdentity});
      if(n)save(n);else status.textContent=T('Escribe un nombre válido para el sucesor.','Enter a valid successor name.');
     };
     const handover=node('div');handover.append(f);
     if(s.mentee){
      let confirm=false;
      const retire=button(T('Retirarme y empezar generación '+(p.generation+1),'Retire and start generation '+(p.generation+1)),()=>{
       if(!confirm){confirm=true;retire.textContent=T('Confirmar el relevo a '+s.mentee.name,'Confirm handover to '+s.mentee.name);return;}
       const n=retireStoryHuman(s);if(n){view={kind:'league'};stack.length=0;save(n);scroller.scrollTop=0;}
      },'is-primary');
      handover.append(node('p',s.mentee.name+' · '+skillName(s.mentee.skill)),retire);
     }
     const d=detail(T('Sucesión · Preparar el relevo','Succession · Prepare a handover'),handover);
     if(!r.playable)d.open=true;
     extra.append(d);
    }
   }
   if(!extra.childElementCount)extra.append(node('p',T('Este piloto aún no tiene resultados en la liga.','This driver has no league results yet.')));
   const layout=node('div','','tdr-story-columns');
   layout.append(profile,extra);container.append(layout,status);return;
  }
  const side=node('section','','tdr-story-sidebar tdr-story-event-panel'),rows=storyStandings(s,r.season);
  const top=node('div','','tdr-story-strip'),live=node('div','','tdr-story-season-tag');
  live.append(node('small',T('CAMPEONATO DE PILOTOS','DRIVERS’ CHAMPIONSHIP')),
    node('b',T('Temporada ','Season ')+String(r.season).padStart(2,'0')),
    node('span',r.slot+'/'+STORY_SEASON_LENGTH+T(' pruebas completadas',' events completed')));
  const avatar=button('',own,'tdr-story-own');
  avatar.setAttribute('aria-label',T('Abrir mi ficha de piloto','Open my driver profile'));
  const userStanding=rows.find(x=>x.id===playerId);
  avatar.append(storyPortrait(p),node('span',(userStanding?.rank?'P'+userStanding.rank+' · ':'')+p.name));
  const links=node('nav','','tdr-story-links');
  links.setAttribute('aria-label',T('Secciones de Campaña','Campaign sections'));
  if(r.season>1&&storySeasonFinale(s,r.season-1))
   links.append(button(T('Último podio','Latest podium'),()=>openPodium(r.season-1)));
  links.append(button(T('Noticias','News'),()=>go({kind:'news'})),
    button(T('Temporadas','Seasons'),()=>go({kind:'archive'})),avatar);
  top.append(live,links);container.append(top);
  const next=node('section','','tdr-story-round tdr-entry-hero');
  const cover=selectorPhotoPath(r.key);
  if(cover)next.style.setProperty('--tdr-entry-art',`url("${(import.meta.env.BASE_URL||'/')+cover}")`);
  const bar=node('progress');bar.max=STORY_SEASON_LENGTH;bar.value=r.slot;
  bar.setAttribute('aria-label',T('Progreso de temporada','Season progress'));
  next.append(node('small',T('PRÓXIMA PRUEBA ','NEXT EVENT ')+(r.slot+1)+'/10 · '+(r.kind==='rally'?'RALLY':T('CIRCUITO','CIRCUIT'))),
    node('h2',course(r.key)),node('p',r.rally||T('Gran Premio','Grand Prix')),bar);
  if(r.slot===0&&opening)next.append(button(T('Leer apertura de temporada','Read season opener'),()=>openPreview(opening)));
  if(s.eventNumber===0&&debutNews)next.append(button(T('Leer la noticia del debut','Read the debut story'),openDebut));
  if(p.careerRaces===0)next.append(node('p',T(
   'Tu debut. Termina la prueba y gana experiencia.',
   'Your debut. Finish the event to gain experience.')));
  const target=s.results.filter(x=>x.track===r.key&&x.generation===p.generation).flatMap(x=>x.rows.filter(y=>y.id==='human'));
  const tips=node('div');
  if(storySkillLevel(p.skills.trazada)>=2&&target.length)
    tips.append(node('p',T('Trazada · Tu referencia: ','Racing line · Your benchmark: ')+formatRaceResultTime(Math.min(...target.map(x=>x.ms)))));
  if(storySkillLevel(p.skills.frenada)>=2)
    tips.append(node('p',r.kind==='rally'?T('Frenada · Asegura los controles y evita penalizaciones.','Braking · Make each checkpoint and avoid penalties.'):
      T('Frenada · Frena antes de girar; vuelve al gas al enderezar.','Braking · Slow before turn-in; feed in throttle as you unwind.')));
  if(storySkillLevel(p.skills.regularidad)>=2)
    tips.append(node('p',r.kind==='rally'?T('Regularidad · Mantén un ritmo limpio en los tres sectores.','Consistency · Keep a clean pace across all three sectors.'):
      T('Regularidad · Busca dos vueltas lanzadas con menos de un 3,5 % de diferencia.','Consistency · Aim for two flying laps within 3.5%.')));
  const qualifying=storyCircuitQualifying(s);
  const phase=r.kind==='circuit'?(qualifying?'race':'qualifying'):null;
  const pendingQualifying=phase==='qualifying'?pendingStoryQualifying(scope,s):null;
  if(phase==='qualifying')next.append(node('p',T(
   GP_QUAL_LAPS+' vueltas para ganarte un puesto en la parrilla.',
   GP_QUAL_LAPS+' laps to set your place on the grid.')));
  const eventDetails=node('div');
  eventDetails.append(node('p',T('Coche: Hélix Spark de serie.','Car: Stock Hélix Spark.')));
  if(r.kind==='rally')eventDetails.append(node('p',T(
   'Control horario → Salida con cuenta de 5 s → Meta → Control STOP. Los enlaces no cuentan en el crono.',
   'Time control → Five-second countdown → Finish → STOP control. Link sections are untimed.')));
  if(phase==='qualifying')eventDetails.append(node('p',T(
   'Sin contacto. La primera vuelta es de lanzamiento; cuenta la mejor de las otras dos.',
   'No contact. The first lap is a warm-up; the best of the other two counts.')));
  if(qualifying){
    const place=qualifying.findIndex(row=>row.id==='human')+1;
    const names=new Map([s.human,...s.grid].map(driver=>[driver.id,driver.name]));
    const grid=node('ol','','tdr-story-qualifying-grid');
    qualifying.forEach((row,i)=>{
      const item=node('li');
      if(row.id==='human')item.dataset.human='1';
      item.append(node('b','P'+(i+1)),node('span',names.get(row.id)),node('time',formatRaceResultTime(row.lapMs)));
      grid.append(item);
    });
    next.append(node('p',T('Gran Premio: ','Grand Prix: ')+r.laps+T(' vueltas. Sales P',' laps. You start P')+place+'.'),
      detail(T('Parrilla de salida','Starting grid'),grid));
    if(gridNews)next.append(button(T('Leer crónica de clasificación','Read qualifying report'),()=>openPreview(gridNews)));
  }
  const start=button(pendingQualifying?T('Guardar clasificación pendiente','Save pending qualifying'):
   phase==='qualifying'?T('Empezar clasificación','Start qualifying'):
   phase==='race'?T('Correr el Gran Premio','Race the Grand Prix'):T('Tomar la salida','Start next event'),async()=>{
    start.disabled=true;status.textContent=T('Preparando la pista…','Loading track…');
    try{
     const latest=await hydrateStory(scope);
    if(writing||!latest||currentAiCareerScope()!==scope||storyRound(latest).token!==r.token)throw Error(T('La prueba cambió.','The event changed.'));
     if(pendingQualifying){
       status.textContent=T('Guardando clasificación…','Saving qualifying…');
       if(!await persistStoryQualifying(scope,pendingQualifying))
         throw Error(T('No se pudo guardar la clasificación.','Qualifying could not be saved.'));
       if(card.isConnected)render();
       return;
     }
     const warm=()=>globalThis.__tdrWarmRaceScene?.();
     const cfg=phase?storyCircuitConfig(latest,phase):null;
     const entry=phase
       ?cfg&&await prepareOfflineFourLaunch(cfg,async()=>await warm()===true&&
          typeof (await import('../ai/offlineFourRaceBridge.js')).attachOfflineFourRace==='function')
       :await warm()===true?{gameMode:'timeattack',trackKey:r.key,carId:STORY_CAR}:null;
     if(!entry)throw Error(T('No se pudo cargar la prueba.','Could not load the event.'));
     if(!card.isConnected||!start.isConnected||scene.sys?.isActive?.()===false)return;
     scene.scene.start('race',{...entry,storyRoundToken:r.token,...(phase&&{storyCircuitPhase:phase})});
    }catch(err){status.textContent=err.message;}finally{start.disabled=false;}
  },'is-primary');
  if(r.playable)next.append(start);else next.append(node('p',T('Has llegado a los 40. Nombra un sucesor para continuar.','You reached 40. Name a successor to continue.')),
   button(T('Preparar el relevo','Prepare the handover'),own,'is-primary'));
  next.append(detail(T('Detalles de la prueba','Event details'),eventDetails));
  if(tips.childElementCount)next.append(detail(T('Consejos del piloto','Driving tips'),tips));
  if(!normalizeStoryIdentity(p.identity).avatar)next.append(button(T('Elegir mi avatar','Choose my avatar'),editOwn));
  const pending=pendingStoryResult(scope);
  if(pending&&prepareStoryRecovery(s,pending))
   next.prepend(button(T('Recuperar resultado pendiente','Recover unsaved result'),()=>go({kind:'recovery'})));
  side.append(next,storyJinamarTile(s,()=>go({kind:'jinamar'})),status);
  const news=node('aside','','tdr-story-news');
  news.append(node('h2',T('Desde el paddock','From the paddock')),journalUi(feed(2),course,openDriver,{compact:true,teaser,openReport,openPreview,preview}));
  side.append(news);
  const layout=node('div','','tdr-story-columns tdr-story-main');
  layout.append(standingsUi(s,rows,openDriver,{activeCount:1+s.grid.length}),side);container.append(layout);
 };
 container.append(node('p',T('Cargando Campaña…','Loading Campaign…')));
 void hydrateStory(scope).then(s=>{
  void settleCurrentWorkshop(scope,s?.workshopReceipts);
  if(!card.isConnected)return;
  if(consumeStoryQualifyingPress(scope,s)){
   const entry=storyPreviewJournal(s).find(e=>e.live);
   if(entry){openPreview(entry);return;}
  }
  render();
 });
 return back;
}
export function showStoryStageFinish(scene,finish){
 if(scene._storyRaceContext?.round.kind!=='rally')return false;
 const dialog=node('dialog','','tdr-story-stage-end');
 dialog.addEventListener('cancel',e=>e.preventDefault());
 const header=node('header','','tdr-campaign-finish-head'),title=node('h2',T('Tramo de Campaña','Campaign stage'));
 const label=node('div');
 label.append(title,node('small',course(scene._storyRaceContext.round.key)));
 const back=button(T('Volver a Campaña','Back to Campaign'),()=>returnFromRace(scene),'is-primary');
 const body=node('div','','tdr-campaign-stage-body');
 header.append(label,back);dialog.append(header,body);
 const submit=async()=>{
  back.disabled=true;
  body.replaceChildren(node('p',T('Guardando clasificación…','Saving standings…')));
  let s=null;
  try{s=await finishStoryStage(scene,finish);}catch(error){console.warn('[campaign] Could not save stage',error);}
  if(!dialog.isConnected)return;
  title.textContent=s?T('Tramo de Campaña','Campaign stage'):T('Tramo no registrado','Stage not recorded');
  body.replaceChildren();back.disabled=false;
  if(s){
   const result=s.results.at(-1);
   const receipt=storyFinishReceipt(result);
   if(receipt)body.append(receipt);
   const id=campaignWorkshopId(s,result);
   if(s.workshopReceipts?.some(r=>r.id===id))
    attachWorkshopNotice(body,{scope:scene._storyRaceContext.scope,receipts:s.workshopReceipts,ids:[id]});
   const full=lazyDetail(T('Ver clasificación y parciales','View standings and splits'),()=>{
    const content=node('div');
    if(result.facts?.humanSplits?.length)content.append(node('p',result.facts.humanSplits
      .map((ms,i)=>T('Sector ','Sector ')+(i+1)+' · '+formatRaceResultTime(ms)).join('  /  ')));
    if(result.facts?.penaltyMs>0)content.append(node('p',T('Penalización: ','Penalty: ')+'+'+formatRaceResultTime(result.facts.penaltyMs)));
    content.append(resultsTable(result,{full:true,state:s}),
     node('p',Object.entries(result.skillGain).map(([skill,xp])=>skillName(skill)+' +'+xp+' XP').join(' · ')));
    return content;
   });
   full.classList.add('tdr-campaign-finish-details');
   body.append(full);
  }else body.append(node('p',T('La prueba sigue pendiente en Campaña.','The event is still pending in Campaign.')),
   button(T('Reintentar guardado','Retry save'),submit));
 };
 scene.events.once('shutdown',()=>dialog.remove());document.body.append(dialog);
 showRallyBroadcastAfter(scene,()=>{if(dialog.isConnected&&!dialog.open)dialog.showModal();});
 void submit();
 return true;
}
