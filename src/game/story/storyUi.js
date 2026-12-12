import {returnFromRace} from '../navigation/gameNavigation.js';
import {currentAiCareerScope} from '../ai/aiPilotCareerScope.js';
import {currentAiPilotRatings} from '../ai/aiPilotCareer.js';
import {makeOfflineFourRace,prepareOfflineFourLaunch} from '../ai/offlineFourRace.js';
import {getPilotProfile} from '../social/pilotProfile.js';
import {getLanguage} from '../i18n/index.js';
import {getTrackPublicName} from '../tracks/trackPublicNames.js';
import {formatRaceResultTime} from '../ui/raceResultTime.js';
import {resultPortrait} from '../ui/raceResultsPresentation.js';
import {finishStoryStage} from './storyRuntime.js';
import {createStory,readStory,writeStory,storyRound,storyAge,storySkillLevel,
 nominateStorySuccessor,retireStoryHuman,pickStoryObjective,storyObjective,STORY_GOALS,STORY_CAR,STORY_SKILLS,STORY_SEASON_LENGTH} from './storyState.js';
import './storyUi.css';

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
function driverLine(p,{human=false,archived=false}={}){
 const row=node('div','','tdr-story-driver');
 row.append(resultPortrait({name:p.name,aiId:human?null:p.id,human}),
 node('strong',p.name),node('span',(archived?p.retiredAge:storyAge(p))+' '+T('años','yrs')+' · '+Math.round(p.elo)+' Elo'));
 return row;
}
function driverRecord(p,archived=false){
 const wrap=node('div');wrap.append(driverLine(p,{human:p.id==='human',archived}),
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
function resultsTable(result,{full=false}={}){
 const table=node('ol','','tdr-story-results');
 for(const line of result.rows.filter((r,i)=>full||i<3||r.id==='human')){
  const row=node('li','','tdr-story-result');
  row.append(node('b',line.place+'º'),resultPortrait({human:line.id==='human',name:line.name,aiId:line.id}),
    node('strong',line.name),node('time',formatRaceResultTime(line.ms)));
  const d=line.after-line.before;
  row.append(node('small',(d>0?'+':'')+d+' Elo'));
  table.append(row);
 }
 return table;
}
function historyBlock(s){
 const wrap=node('div');
 for(const row of s.results.slice(-10).reverse())
   wrap.append(detail(T('T','S')+row.season+' · '+(row.slot+1)+' · '+course(row.track),resultsTable(row,{full:true})));
 return wrap;
}
function showSaveError(target){target.textContent=T('No se pudo guardar en este dispositivo.','Could not save on this device.');}
export function renderStoryDashboard(card,scene){
 const scope=currentAiCareerScope();
 if(!scope){card.append(node('p',T('Falta el perfil local de piloto.','Local pilot profile is missing.')));return;}
 const container=node('div','','tdr-story-content');
 card.append(container);
 const render=()=>{
  container.replaceChildren();
  const status=node('p','','tdr-story-status');status.setAttribute('role','status');
  const save=s=>{try{writeStory(scope,s);render();}catch{showSaveError(status);}};
  const s=readStory(scope);
  if(!s){
   const form=node('form','','tdr-story-intro'),label=node('label',T('Nombre del piloto','Driver name')),input=node('input');
   input.required=true;input.maxLength=32;input.autocomplete='off';input.value=getPilotProfile().name||'';
   label.append(input);
   const debut=node('button',T('Debutar a los 18','Make your debut at 18'),'is-primary');debut.type='submit';
   form.append(node('p',T('Diez pruebas por temporada: circuitos y tramos, 16 rivales y una historia que puedes continuar con un sucesor.',
    'Ten events per season: circuits and stages, 16 rivals and a story you can continue with a successor.')),label,debut,status);
   form.onsubmit=e=>{e.preventDefault();try{save(createStory(input.value,currentAiPilotRatings(scope)));}catch(err){status.textContent=err.message;}};
   container.append(form);return;
  }
  const p=s.human,r=storyRound(s),panel=node('section','','tdr-story-live'),summary=node('div','','tdr-story-metrics');
  summary.append(metric(T('Generación','Generation'),p.generation),metric(T('Edad','Age'),storyAge(p)),
    metric(T('Pruebas','Events'),p.starts),metric('Elo',Math.round(p.elo)));
  panel.append(driverLine(p,{human:true}),summary);
  const bar=node('progress');bar.max=STORY_SEASON_LENGTH;bar.value=r.slot;
  bar.setAttribute('aria-label',T('Progreso de temporada','Season progress'));
  panel.append(node('p',T('Temporada ','Season ')+r.season+' · '+r.slot*10+' % · '+r.slot+'/10'),bar);
  const next=node('section','','tdr-story-round');
  next.append(node('small',T('PRÓXIMA PRUEBA ','NEXT EVENT ')+(r.slot+1)+'/10 · '+(r.kind==='rally'?'RALLY':T('CIRCUITO','CIRCUIT'))),
    node('h2',course(r.key)),node('p',(r.rally?r.rally+' · ':r.laps+' '+T('vueltas','laps')+' · ')+T('Hélix Spark de serie','Stock Hélix Spark')));
  const target=s.results.filter(x=>x.track===r.key&&x.generation===p.generation).flatMap(x=>x.rows.filter(y=>y.id==='human'));
  if(storySkillLevel(p.skills.trazada)>=2&&target.length)
    next.append(node('p',T('Trazada · Tu referencia: ','Racing line · Your benchmark: ')+formatRaceResultTime(Math.min(...target.map(x=>x.ms)))));
  if(storySkillLevel(p.skills.frenada)>=2)
    next.append(node('p',r.kind==='rally'?T('Frenada · Asegura los controles y evita penalizaciones.','Braking · Make each checkpoint and avoid penalties.'):
      T('Frenada · Frena antes de girar; vuelve al gas al enderezar.','Braking · Slow before turn-in; feed in throttle as you unwind.')));
  if(storySkillLevel(p.skills.regularidad)>=2)
    next.append(node('p',r.kind==='rally'?T('Regularidad · Mantén un ritmo limpio en los tres sectores.','Consistency · Keep a clean pace across all three sectors.'):
      T('Regularidad · Busca dos vueltas lanzadas con menos de un 3,5 % de diferencia.','Consistency · Aim for two flying laps within 3.5%.')));
  const start=button(T('Tomar la salida','Start next event'),async()=>{
    start.disabled=true;status.textContent=T('Preparando la pista…','Loading track…');
    try{
     if(currentAiCareerScope()!==scope||storyRound(readStory(scope)).token!==r.token)throw Error(T('La prueba cambió.','The event changed.'));
     const warm=()=>globalThis.__tdrWarmRaceScene?.();
     const entry=r.kind==='circuit'
       ?await prepareOfflineFourLaunch(makeOfflineFourRace({trackKey:r.key,carId:STORY_CAR,
          capacity:17,laps:r.laps,rated:true,seed:r.token.replace(':','-'),
          humanSeat:(s.eventNumber*7+4)%17}),async()=>await warm()===true&&
          typeof (await import('../ai/offlineFourRaceBridge.js')).attachOfflineFourRace==='function')
       :await warm()===true?{gameMode:'timeattack',trackKey:r.key,carId:STORY_CAR}:null;
     if(!entry)throw Error(T('No se pudo cargar la prueba.','Could not load the event.'));
     if(!card.isConnected||scene.sys?.isActive?.()===false)return;
     scene.scene.start('race',{...entry,storyRoundToken:r.token});
    }catch(err){status.textContent=err.message;}finally{start.disabled=false;}
  },'is-primary');
  if(r.playable)next.append(start);else next.append(node('p',T('Has llegado a los 40. Nombra un sucesor para continuar.','You reached 40. Name a successor to continue.')));
  panel.append(next,status);
  if(s.news.length){const news=node('aside','','tdr-story-news');for(const n of s.news)
   news.append(node('p',T(n.retired+' se retira a los '+n.age+'. Debuta '+n.joined+'.',
     n.retired+' retires at '+n.age+'. '+n.joined+' makes their debut.')));
   panel.append(news);}
  const content=node('div','','tdr-story-columns');content.append(panel);
  const side=node('section','','tdr-story-sidebar'),skills=node('div','','tdr-story-skills');
  for(const k of STORY_SKILLS){
   const xp=p.skills[k],level=storySkillLevel(xp),next=4*(level+1)**2;
   skills.append(metric(skillName(k),T('Nivel ','Level ')+level+' · '+xp+' XP'),
    node('small',Math.max(0,next-xp)+' XP '+T('hasta el siguiente nivel','to next level')));
  }
  side.append(detail(T('Habilidades del piloto','Driver skills'),skills));side.firstElementChild.open=true;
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
  side.append(detail(T('Objetivo y rival de la temporada','Season goal and rival'),targets));
  const drivers=node('div');for(const rival of [...s.grid].sort((a,b)=>b.elo-a.elo))
   drivers.append(detail(rival.name+' · '+Math.round(rival.elo),driverRecord(rival)));
  side.append(detail(T('Parrilla · 16 rivales','Grid · 16 rivals'),drivers));
  side.append(detail(T('Últimos resultados','Recent results'),historyBlock(s)));
  const hall=node('div');
  if(!s.lineage.length&&!s.legends.length)hall.append(node('p',T('Tu historia acaba de empezar.','Your story has just begun.')));
  for(const retired of [...s.lineage,...s.legends].reverse())
   hall.append(detail(retired.name+(retired.generation?' · G'+retired.generation:''),driverRecord(retired,true)));
  if(s.results.length)hall.append(lazyDetail(T('Archivo de temporadas','Season archives'),()=>{
   const archive=node('div');
   for(let season=1;season<=s.results.at(-1).season;season++)
    archive.append(lazyDetail(T('Temporada ','Season ')+season,()=>{
     const block=node('div');
     for(const result of s.results.filter(x=>x.season===season))
      block.append(lazyDetail(course(result.track),()=>resultsTable(result,{full:true})));
     return block;
    }));
   return archive;
  }));
  side.append(detail(T('Salón de la Fama','Hall of Fame'),hall));
  if(storyAge(p)>=35){
   const f=node('div','','tdr-story-mentor'),field=node('label',T('Nombre del sucesor','Successor name')),inp=node('input');
   inp.value=s.mentee?.name||'';inp.maxLength=32;field.append(inp);
   const pick=node('select');pick.setAttribute('aria-label',T('Habilidad que transmites','Skill to pass on'));
   for(const k of STORY_SKILLS){const o=node('option',skillName(k));o.value=k;pick.append(o);}
   if(s.mentee)pick.value=s.mentee.skill;
   f.append(field,pick,button(T('Nombrar sucesor','Name successor'),()=>{
    const n=nominateStorySuccessor(s,{name:inp.value,skill:pick.value});
    if(n)save(n);else status.textContent=T('Escribe un nombre válido para el sucesor.','Enter a valid successor name.');
   }));
   if(s.mentee){
    let confirm=false;
    const retire=button(T('Retirarme y empezar generación '+(p.generation+1),'Retire and start generation '+(p.generation+1)),()=>{
     if(!confirm){confirm=true;retire.textContent=T('Confirmar el relevo a '+s.mentee.name,'Confirm handover to '+s.mentee.name);return;}
     const n=retireStoryHuman(s);if(n)save(n);
    },'is-primary');
    f.append(node('p',s.mentee.name+' · '+skillName(s.mentee.skill)),retire);
   }
   const d=detail(T('Sucesión · Preparar el relevo','Succession · Prepare a handover'),f);
   if(!r.playable)d.open=true;
   side.append(d);
  }
  content.append(side);container.append(content);
 };
 render();
}
export function showStoryStageFinish(scene,finish){
 if(scene._storyRaceContext?.round.kind!=='rally')return false;
 const dialog=node('dialog','','tdr-story-stage-end');
 dialog.addEventListener('cancel',e=>e.preventDefault());
 let s=null;
 try{s=finishStoryStage(scene,finish);}catch{}
 dialog.append(node('h2',s?T('Tramo de Campaña','Campaign stage'):T('Tramo no registrado','Stage not recorded')));
 if(s){
  const result=s.results.at(-1);
  dialog.append(resultsTable(result),detail(T('Clasificación completa','Full standings'),resultsTable(result,{full:true})),
   node('p',Object.entries(result.skillGain).map(([skill,xp])=>skillName(skill)+' +'+xp+' XP').join(' · ')));
 }else dialog.append(node('p',T('La prueba sigue pendiente en Campaña.','The event is still pending in Campaign.')));
 dialog.append(button(T('Volver a Campaña','Back to Campaign'),()=>returnFromRace(scene),'is-primary'));
 scene.events.once('shutdown',()=>dialog.remove());document.body.append(dialog);dialog.showModal();
 return true;
}
