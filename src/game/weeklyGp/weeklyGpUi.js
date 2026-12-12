import {currentAiCareerScope} from '../ai/aiPilotCareerScope.js';
import {AI_ELO_PILOTS} from '../ai/craftraceAiEloLeague.js';
import {prepareOfflineFourLaunch} from '../ai/offlineFourRace.js';
import {getPilotProfile} from '../social/pilotProfile.js';
import {getLanguage} from '../i18n/index.js';
import {getTrackPublicName} from '../tracks/trackPublicNames.js';
import {formatRaceResultTime} from '../ui/raceResultTime.js';
import {resultPortrait} from '../ui/raceResultsPresentation.js';
import {gpIdentity,gpRoundConfig,readWeeklyGp,weeklyGpWeek} from './weeklyGpState.js';
import './weeklyGpUi.css';

const T=(es,en)=>getLanguage()==='en'?en:es;
const course=id=>getTrackPublicName(id,getLanguage())||id;
const el=(tag,text='',cls='')=>{
 const n=document.createElement(tag);n.className=cls;n.textContent=text;return n;
};
const racer=new Map(AI_ELO_PILOTS.map(p=>[p.id,p]));
const labelFor=(fmt,date)=>fmt.format(new Date(date+'T12:00:00Z'));
function makeList(rows,time,humanName,grid=false){
 const list=el('ol','','tdr-gp-list'+(grid?' tdr-gp-grid':''));
 rows.forEach((row,i)=>{
  const human=row.id==='human',name=human?humanName:racer.get(row.id).name;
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
export function renderWeeklyGp(card,scene){
 const root=el('div','','tdr-gp'),status=el('p','','tdr-gp-status');status.setAttribute('role','status');
 card.append(root);
 const scope=currentAiCareerScope(),week=weeklyGpWeek();
 if(!scope){root.append(el('p',T('No se pudo identificar la partida local.','Could not identify your local save.')));return;}
 const ledger=readWeeklyGp(scope),entry=ledger[week.id];
 const lang=getLanguage(),dates=new Intl.DateTimeFormat(lang,{timeZone:'Atlantic/Canary',day:'numeric',month:'short',year:'numeric'});
 const humanName=getPilotProfile().name||T('Tú','You'),host=el('section','','tdr-gp-event');
 host.append(el('small',T('SEMANA DE COMPETICIÓN · HORA CANARIA','RACE WEEK · CANARY ISLANDS TIME')),
  el('h2',course(week.trackKey)),el('p',labelFor(dates,week.id)+' → '+labelFor(dates,week.until)),
  el('p',T('Hélix Spark de serie · 16 rivales IA · Resultados en este dispositivo',
   'Stock Hélix Spark · 16 AI rivals · Results on this device')));
 const launch=async(phase,button)=>{
  button.disabled=true;status.textContent=T('Preparando la pista…','Loading the track…');
  try{
   if(currentAiCareerScope()!==scope||weeklyGpWeek().id!==week.id)
    throw Error(T('La semana ha cambiado. Vuelve a abrir Gran Premio.','The week changed. Reopen Grand Prix.'));
   const cfg=gpRoundConfig(week,phase,readWeeklyGp(scope)[week.id]);
   if(!cfg)throw Error(T('Esta sesión ya no está disponible.','This session is no longer available.'));
   const data=await prepareOfflineFourLaunch(cfg,async()=>await globalThis.__tdrWarmRaceScene?.()===true&&
     typeof (await import('../ai/offlineFourRaceBridge.js')).attachOfflineFourRace==='function');
   if(weeklyGpWeek().id!==week.id)throw Error(T('La semana ha cambiado.','The week changed.'));
   if(card.isConnected&&scene.sys?.isActive?.()!==false)
    scene.scene.start('race',{...data,weeklyGpPhase:phase,weeklyGpToken:gpIdentity(week)});
  }catch(e){status.textContent=e.message;}finally{button.disabled=false;}
 };
 if(entry?.race)host.append(el('p',T('Gran Premio completado. La próxima cita se abre el lunes.','Grand Prix complete. Next event opens Monday.')));
 else{
  const phase=entry?'race':'qualifying',b=el('button',entry?T('Correr el Gran Premio','Race the Grand Prix'):T('Empezar clasificación','Start qualifying'),'is-primary');
  b.type='button';b.onclick=()=>launch(phase,b);
  host.append(el('p',entry?T('5 vueltas · Sales desde tu puesto en clasificación.',
    '5 laps · Start from your qualifying position.'):
    T('3 vueltas sin contacto. La primera es de lanzamiento; cuenta la mejor de las dos siguientes.',
    '3 laps with no contact. Best of the last two laps sets your grid position.')),b);
 }
 host.append(status);
 const side=el('section','','tdr-gp-standings');
 if(entry){
  const gridPlace=entry.qualifying.findIndex(r=>r.id==='human')+1;
  side.append(details(T('Parrilla de salida','Starting grid')+' · P'+gridPlace,makeList(entry.qualifying,'lapMs',humanName,true),{open:!entry.race}));
  if(entry.race){
   const finish=entry.race.findIndex(r=>r.id==='human')+1;
   side.append(details(T('Resultado oficial de la semana','Official weekly result')+' · P'+finish,makeList(entry.race,'elapsedMs',humanName),{open:true}));
  }
 }else side.append(el('p',T('La clasificación ordena la parrilla por la mejor vuelta lanzada. No modifica el Elo, la Campaña ni el garaje.',
  'Qualifying orders the grid by best flying lap. It does not change Elo, Campaign or the garage.')));
 const old=Object.values(ledger).filter(x=>x.week.id!==week.id).sort((a,b)=>b.week.id.localeCompare(a.week.id));
 if(old.length){
  const history=el('div','','tdr-gp-archive');
  for(const item of old){
   const wrapper=el('div');
   wrapper.append(details(T('Parrilla','Starting grid'),makeList(item.qualifying,'lapMs',humanName,true)));
   if(item.race)wrapper.append(details(T('Resultado','Result'),makeList(item.race,'elapsedMs',humanName)));
   history.append(details(labelFor(dates,item.week.id)+' · '+course(item.week.trackKey),wrapper));
  }
  side.append(details(T('Historial de Grandes Premios','Grand Prix history'),history));
 }
 root.append(host,side);
}
