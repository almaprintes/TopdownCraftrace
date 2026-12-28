import {exportEloRankingPdf} from './aiEloRankingPdf.js';
// RACE CONTROL / DEV sports archive. AI careers are device-local.
// Public race results still belong to the existing records scene.
import {TRACK_REGISTRY} from '../tracks/trackRegistry.js';
import {AI_ELO_PILOTS} from '../ai/craftraceAiEloLeague.js';
import {seedAiWeekendChampionship} from '../ai/craftraceAiWeekendChampionship.js';
import {readAiCareer,hydrateAiCareer,buildAiPilotCareers,classifyAiRaceFinishers} from '../ai/aiPilotCareer.js';
import {currentAiCareerScope} from '../ai/aiPilotCareerScope.js';
import {resultPortrait} from './raceResultsPresentation.js';
import {formatRaceResultTime,formatRaceResultGap} from './raceResultTime.js';
import {getPilotProfile} from '../social/pilotProfile.js';
import './raceControlDirectory.css';
import './app-header.css';

const create=(tag,cls,text)=>{
 const el=document.createElement(tag);
 if(cls)el.className=cls;
 if(text!==undefined)el.textContent=String(text);
 return el;
};
const append=(parent,...children)=>{parent.append(...children);return parent;};
const officialTracks=()=>Object.values(TRACK_REGISTRY).filter(track=>
 !track?.meta?.hiddenFromTrackSelect&&track?.id&&track?.name
).sort((a,b)=>a.name.localeCompare(b.name,'es'));
const pilots=AI_ELO_PILOTS.slice().sort((a,b)=>b.elo-a.elo||a.id.localeCompare(b.id));
const strings={
 es:{
  pilots:'PILOTOS IA',circuits:'CIRCUITOS',events:'EVENTOS',back:'VOLVER A RACE CONTROL',
  pilotsLead:'16 pilotos permanentes. Sus coches se igualan al del jugador; en campeonatos oficiales todos usan el vehículo y desarrollo fijados para el evento.',
  provisional:'PLANTILLA DEV · ELO PROVISIONAL · SIN CARRERAS OFICIALES HOMOLOGADAS',
  position:'POS.',driver:'PILOTO',rating:'ELO',style:'ESTILO',noHistory:'Aún no hay resultados oficiales. Los historiales aparecerán cuando RACE Control publique y homologue campeonatos.',
  circuitsLead:'Circuitos registrados del juego. Los récords y las clasificaciones se consultan en el sistema actual, sin duplicar el garaje.',
  viewRecords:'VER RÉCORDS',none:'Sin circuitos disponibles.',
  eventsLead:'Campeonatos de fin de semana: 16 pilotos, cuatro clasificatorias, dos semifinales y una gran final.',
  noEvents:'Todavía no hay campeonatos oficiales publicados.',
  demo:'EJEMPLO DE CUADRO · NO ES UN EVENTO PUBLICADO',qualifying:'CLASIFICATORIAS · SÁBADO',
  semis:'SEMIFINALES · DOMINGO',final:'GRAN FINAL · DOMINGO',
  advances:'Pasan los dos primeros',pending:'Pendiente de resultados oficiales',
  season:'Las fichas, resultados y crónicas serán visibles cuando se homologuen y publiquen desde la dirección de carrera.',
  circuitType:'CIRCUITO',stage:'TRAMO', level:'DIFICULTAD'
 },
 en:{
  pilots:'AI DRIVERS',circuits:'TRACKS',events:'EVENTS',back:'BACK TO RACE CONTROL',
  pilotsLead:'16 permanent drivers. They use the player’s same car setup, or the common car chosen for official events.',
  provisional:'DEV ROSTER · PROVISIONAL ELO · NO HOMOLOGATED OFFICIAL RACES',
  position:'POS.',driver:'DRIVER',rating:'ELO',style:'STYLE',noHistory:'No homologated official race results yet. Histories will appear once events are published.',
  circuitsLead:'Registered tracks. View existing records without duplicating the garage.',
  viewRecords:'VIEW RECORDS',none:'No tracks available.',
  eventsLead:'Weekend championships: 16 AI drivers, four qualifiers, two semifinals and a grand final.',
  noEvents:'No official championships have been published yet.',
  demo:'BRACKET EXAMPLE · NOT A PUBLISHED EVENT',qualifying:'QUALIFYING · SATURDAY',
  semis:'SEMIFINALS · SUNDAY',final:'GRAND FINAL · SUNDAY',
  advances:'Top two advance',pending:'Awaiting official results',
  season:'Stories and results will appear once approved and published.',
  circuitType:'CIRCUIT',stage:'STAGE',level:'DIFFICULTY'
 }
};

const careerCopy={
 es:{grid:'PARRILLA IA LOCAL',profile:'FICHA DE PILOTO',back:'VOLVER A LA PARRILLA',view:'Ver ficha de ',
  lead:'16 rivales. Sus resultados y Elo se guardan en este dispositivo para tu partida, sin afectar al online.',
  results:'Resultados',honours:'Palmarés',elo:'Evolución Elo',initial:'Elo inicial',latest:'Elo actual',
  noResults:'Aún no ha terminado ninguna carrera contra ti en este dispositivo.',
  noHonours:'Aún no hay méritos registrados.', noElo:'Todavía no hay resultados que cambien su Elo.',
  note:'Los duelos y carreras oficiales contra IA modifican el Elo local. La práctica no puntúa.',
  exportPdf:'Exportar ranking Elo a PDF',pdfError:'No se pudo guardar el ranking en PDF.',
  podium:'Podio',classification:'Clasificación',showAll:'Ver clasificación completa',showLess:'Ver menos',you:'Tú',
  starts:'Carreras',wins:'Victorias',podiums:'Podios',notRated:'Sin cambio de Elo',chart:'Gráfico de evolución del Elo'},
 en:{grid:'LOCAL AI GRID',profile:'DRIVER PROFILE',back:'BACK TO GRID',view:'View profile of ',
  lead:'16 rivals. Their results and Elo are saved on this device for your game and do not affect online play.',
  results:'Results',honours:'Honours',elo:'Elo history',initial:'Starting Elo',latest:'Current Elo',
  noResults:'This driver has not finished a race against you on this device.',
  noHonours:'No honours recorded yet.',noElo:'No Elo-changing results yet.',
  note:'Official AI duels and races update local Elo. Practice is unrated.',
  exportPdf:'Export Elo ranking to PDF',pdfError:'The ranking PDF could not be saved.',
  podium:'Podium',classification:'Classification',showAll:'View full classification',showLess:'Show less',you:'You',
  starts:'Races',wins:'Wins',podiums:'Podiums',notRated:'No Elo change',chart:'Elo history chart'}
};
const eloNumber=n=>String(Math.round(n));
const portrait=(p,large=false)=>{
 const node=resultPortrait({name:p.name,aiId:p.id});node.classList.add('rc2-driver-portrait');
 if(large)node.classList.add('is-large');
 const img=node.querySelector('img');if(img&&!large)img.loading='lazy';
 return node;
};
const rankPlate=(p,i)=>create('span','rc2-driver-rank','P'+String(i+1).padStart(2,'0'));

function eloChart(values,label){
 const svg=(tag,attrs={})=>{const el=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);return el;};
 const root=svg('svg',{viewBox:'0 0 360 112',role:'img','aria-label':label,class:'rc2-elo-chart'});
 const min=Math.min(...values),max=Math.max(...values),padding=Math.max(2,(max-min)*.12),span=max-min+padding*2;
 const xy=values.map((n,i)=>[12+i*(336/Math.max(1,values.length-1)),96-((n-min+padding)/span)*80]);
 for(const y of [16,56,96])root.append(svg('line',{x1:12,y1:y,x2:348,y2:y,stroke:'#24495b'}));
 root.append(svg('polyline',{points:xy.map(p=>p.join(',')).join(' '),fill:'none',stroke:'#76e5ff','stroke-width':3,'stroke-linecap':'round','stroke-linejoin':'round'}));
 const [cx,cy]=xy.at(-1);root.append(svg('circle',{cx,cy,r:4,fill:'#ffe18a'}));
 return root;
}
function pilotDirectory(main,{copy,language,l,headline,back,onBack}){
 const initialHeadline=headline.textContent,gridClass='rc2-driver-grid',body=main;
 const races=readAiCareer(currentAiCareerScope());
 const raceById=new Map();
 for(const race of races)if(!raceById.has(race.id))raceById.set(race.id,race);
 const drivers=buildAiPilotCareers(races);
 const driverById=new Map(drivers.map(d=>[d.id,d]));
 let selected=null,lastButton=null,listScroll=0;
 const setTitle=(title,button)=>{headline.textContent=title;back.setAttribute('aria-label',button);};
 const dateFmt=new Intl.DateTimeFormat(language==='en'?'en':'es',{dateStyle:'medium'});
 const backFrom=()=>{if(selected)showGrid();else onBack?.();};
 const showGrid=()=>{
  selected=null;setTitle(initialHeadline,l.back);
  const grid=create('div',gridClass);
  for(const [i,p] of drivers.entries()){
   const button=create('button','rc2-driver-card');
   button.type='button';button.dataset.pilot=p.id;button.setAttribute('aria-label',copy.view+p.name);
   const nameplate=append(create('span','rc2-driver-nameplate'),create('strong','',p.name),
     create('small','',p.style+' · '+eloNumber(p.elo)+' ELO'));
   append(button,portrait(p),rankPlate(p,i),nameplate,create('span','rc2-driver-arrow','›'));grid.append(button);
   button.addEventListener('click',()=>{lastButton=p.id;listScroll=body.scrollTop;showProfile(p,i);});
  }
  const toolbar=create('div','rc2-driver-toolbar');
  const lead=create('p','rc2-dir-lead',copy.lead);
  const exportButton=create('button','rc2-dir-cta rc2-elo-export',copy.exportPdf);
  const status=create('p','rc2-elo-export-status');status.setAttribute('role','status');
  exportButton.type='button';
  exportButton.addEventListener('click',async()=>{
   if(exportButton.disabled)return;
   status.textContent='';exportButton.disabled=true;
   try{await exportEloRankingPdf(drivers,{language});}
   catch{status.textContent=copy.pdfError;}
   finally{exportButton.disabled=false;}
  });
  toolbar.append(lead,exportButton);
  body.replaceChildren(toolbar,status,grid);
  if(lastButton){grid.querySelector('[data-pilot="'+lastButton+'"]')?.focus({preventScroll:true});body.scrollTop=listScroll;}
 };
 const showProfile=(p,i)=>{
  selected=p.id;setTitle(copy.profile,copy.back);body.scrollTop=0;
  const hero=append(create('section','rc2-driver-hero'),portrait(p,true),
   append(create('div',''),rankPlate(p,i),create('h2','',p.name),
    create('p','',l.style+' · '+p.style)),
   append(create('div','rc2-driver-elo'),create('small','',copy.latest),create('strong','',eloNumber(p.elo))));
  const tabs=create('div','rc2-driver-tabs'),panel=create('section','rc2-driver-panel');
  const buttons=[];
  const views=[copy.results,copy.honours,copy.elo];
  const render=tab=>{
   buttons.forEach((b,index)=>b.setAttribute('aria-pressed',String(index===tab)));
   panel.replaceChildren();
   panel.setAttribute('aria-label',views[tab]);
   if(tab===1){
    const tiles=append(create('div','rc2-driver-stats'),
      ...[[copy.starts,p.results.length],[copy.wins,p.wins],[copy.podiums,p.podiums]].map(([k,v])=>
       append(create('div'),create('strong','',v),create('small','',k))));
    panel.append(tiles);
    if(!p.results.length)panel.append(create('p','rc2-dir-muted',copy.noHonours));
    const wins=p.results.filter(r=>r.position===1).slice().reverse();
    if(wins.length)panel.append(resultList(wins,false));
    return;
   }
   if(tab===2){
    panel.append(create('p','rc2-driver-elo-summary',copy.initial+': '+eloNumber(p.initialElo)+'  /  '+copy.latest+': '+eloNumber(p.elo)));
    const rated=p.results.filter(r=>r.rated);
    if(rated.length){
     panel.append(eloChart([p.initialElo,...rated.map(r=>r.after)],copy.chart),resultList(rated.slice().reverse(),true));
    }else panel.append(create('p','rc2-dir-muted',copy.noElo));
    panel.append(create('p','rc2-dir-muted',copy.note));return;
   }
   if(p.results.length)panel.append(resultList(p.results.slice().reverse(),false));
   else panel.append(create('p','rc2-dir-muted',copy.noResults));
  };
  function resultList(rows,elo){
   const list=create('ol','rc2-driver-result-list');
   for(const r of rows){
    const row=create('li'),diff=Math.round(r.after)-Math.round(r.before);
    const number=elo?eloNumber(r.before)+' → '+eloNumber(r.after):r.position+' / '+r.total+' · '+formatRaceResultTime(r.elapsedMs);
    const delta=elo?(diff>0?'+':'')+String(diff):!r.rated?copy.notRated:'';
    const label=append(create('span'),create('strong','',r.track),create('small','',dateFmt.format(r.at)));
    const time=append(create('span','rc2-driver-result-number'),create('strong','',number),create('small',diff>0?'is-up':diff<0?'is-down':'',delta));
    const race=elo?null:raceById.get(r.id);
    if(!race){row.className='rc2-driver-result-static';append(row,label,time);}
    else{
     const detail=create('details','rc2-driver-race-details');
     append(detail,append(create('summary','rc2-driver-result-summary'),label,time,create('span','rc2-driver-result-arrow','›')));
     row.append(detail);
     detail.addEventListener('toggle',()=>{
      if(!detail.open)return;
      for(const opened of list.querySelectorAll('details.rc2-driver-race-details[open]'))if(opened!==detail)opened.open=false;
      if(detail.childElementCount===1)detail.append(raceClassification(race));
     });
    }
    list.append(row);
   }
   return list;
  }
  function raceClassification(race){
   const standings=classifyAiRaceFinishers(race.finishers);
   const podium=standings.filter(f=>f.position<=3);
   const preview=podium.some(f=>f.id===p.id)?podium:standings.filter(f=>f.position<=3||f.id===p.id);
   const panel=create('div','rc2-driver-race-panel');
   const title=create('strong','rc2-driver-race-heading');
   const table=create('ol','rc2-driver-race-order');
   const toggle=create('button','rc2-dir-cta rc2-driver-race-more');
   toggle.type='button';
   let all=false;
   const playerName=getPilotProfile()?.name||copy.you;
   const renderOrder=()=>{
    title.textContent=all||standings.length<3?copy.classification:copy.podium;
    table.replaceChildren(...(all?standings:preview).map(f=>{
     const human=f.id==='human',name=human?playerName:driverById.get(f.id)?.name||f.id;
     return append(create('li',f.id===p.id?'is-current':''),
      create('b','rc2-driver-race-rank',String(f.position).padStart(2,'0')),
      resultPortrait({name,human,aiId:f.id}),
      create('strong','rc2-driver-race-name',name),
      append(create('span','rc2-driver-result-number'),create('strong','',formatRaceResultTime(f.elapsedMs)),
       ...(f.gapMs>0?[create('small','', formatRaceResultGap(f.gapMs))]:[])));
    }));
    toggle.textContent=all?copy.showLess:copy.showAll;
    toggle.setAttribute('aria-expanded',String(all));
   };
   toggle.addEventListener('click',()=>{all=!all;renderOrder();});
   renderOrder();panel.append(title,table);
   if(preview.length<standings.length)panel.append(toggle);
   return panel;
  }
  for(const [tab,name] of views.entries()){
   const button=create('button','',name);button.type='button';button.addEventListener('click',()=>render(tab));buttons.push(button);tabs.append(button);
  }
  body.replaceChildren(hero,tabs,panel);render(0);body.focus({preventScroll:true});
 };
 showGrid();return backFrom;
}

function circuitList(host,l,onTrack){
 append(host,create('p','rc2-dir-lead',l.circuitsLead));
 const grid=create('div','rc2-dir-track-grid');
 const tracks=officialTracks();
 if(!tracks.length)grid.append(create('p','rc2-dir-muted',l.none));
 for(const t of tracks){
  const card=create('article','rc2-dir-track-card');
  const label=create('div','rc2-dir-track-name',t.name);
  const details=create('p','rc2-dir-track-meta',
   (t.raceType==='stage'?l.stage:l.circuitType)+' · '+l.level+': '+String(t.difficulty||'—'));
  const btn=create('button','rc2-dir-cta',l.viewRecords);
  btn.type='button';btn.dataset.trackId=t.id;
  btn.addEventListener('click',()=>onTrack?.(t.id));
  append(card,label,details,btn);grid.append(card);
 }
 host.append(grid);
}

function eventList(host,l){
 append(host,create('p','rc2-dir-lead',l.eventsLead),
  create('div','rc2-dir-notice',l.noEvents),
  create('p','rc2-dir-muted',l.season));
 const header=create('h2','rc2-dir-section',l.demo);
 host.append(header);
 const bracket=seedAiWeekendChampionship(pilots,'preview-weekend-format');
 const seedName=id=>pilots.find(p=>p.id===id)?.name||id;
 const grid=create('div','rc2-dir-bracket');
 const quals=create('section','rc2-dir-bracket-stage');
 quals.append(create('h3','',l.qualifying));
 bracket.races.slice(0,4).forEach((race,i)=>{
  const box=create('article','rc2-dir-bracket-race');
  append(box,create('strong','',String.fromCharCode(65+i)+' · 4 IA'));
  race.pilots.forEach(id=>box.append(create('span','',seedName(id))));
  box.append(create('small','',l.advances));quals.append(box);
 });
 const semis=create('section','rc2-dir-bracket-stage');
 semis.append(create('h3','',l.semis));
 ['SEMIFINAL 1','SEMIFINAL 2'].forEach((title,i)=>{
  const box=create('article','rc2-dir-bracket-race');
  append(box,create('strong','',title),
   create('span','',i===0?'A1 · B2 · C1 · D2':'B1 · A2 · D1 · C2'),
   create('small','',l.advances));
  semis.append(box);
 });
 const end=create('section','rc2-dir-bracket-stage');
 end.append(create('h3','',l.final));
 const box=create('article','rc2-dir-bracket-race');
 append(box,create('strong','',l.final),
  create('span','',l.pending));
 end.append(box);append(grid,quals,semis,end);host.append(grid);
}

// Mount on the same statistics root; disposer never replaces existing game
// listeners or launches another scene. Escape and Back return to hub.
export function mountRaceControlDirectory(root,{type='pilots',language='es',onBack,onTrack}={}){
 if(!root)return()=>{};
 const l=strings[language==='en'?'en':'es'],title=l[type]||l.pilots;
 root.replaceChildren();
 const wrap=create('div','rc2-directory');
 wrap.setAttribute('role','region');wrap.setAttribute('aria-label',title);
 const head=create('header','rc2-dir-header');
 const headline=create('div'),heading=create('h1','',title);
 append(headline,create('span','rc2-dir-eyebrow','RACE CONTROL · CRAFTRACE'),
  heading);
 const back=create('button','rc2-dir-back tdr-app-back',language==='en'?'Back':'Volver');back.setAttribute('aria-label',l.back);
 back.type='button';let goBack=()=>onBack?.();back.addEventListener('click',()=>goBack());
 append(head,back,headline);
 const main=create('main','rc2-dir-body');main.setAttribute('tabindex','-1');
 if(type==='pilots'){
  const scope=currentAiCareerScope();
  main.append(create('p','',language==='en'?'Loading results…':'Cargando resultados…'));
  void hydrateAiCareer(scope).then(()=>{
   if(wrap.isConnected&&currentAiCareerScope()===scope)goBack=pilotDirectory(main,{copy:careerCopy[language==='en'?'en':'es'],language,l,headline:heading,back,onBack});
  });
 }
 else if(type==='circuits')circuitList(main,l,onTrack);
 else if(type==='events')eventList(main,l);
 wrap.append(head,main);root.append(wrap);
 const onKey=e=>{if(e.key==='Escape'){e.preventDefault();goBack();}};
 root.addEventListener('keydown',onKey);
 return()=>{root.removeEventListener('keydown',onKey);};
}
