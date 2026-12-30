import {partitionSelectorTracks} from '../tracks/trackSelectorRallyGroups.js';
const node=(tag,cls,value)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(value!==undefined)n.textContent=String(value);return n;};
const append=(parent,...children)=>{parent.append(...children);return parent;};
const fmt=ms=>Number.isFinite(ms)&&ms>0?Math.floor(ms/60000)+':'+((ms%60000)/1000).toFixed(3).padStart(6,'0'):'—';
const validMs=row=>row?.kind==='stage'?row.record?.elapsedMs:row.record?.bestLapMs;
export function mountRaceControlRecordsRail(rail,{catalog,selected,kind,language,onSelect,onKind,nameForTrack,carName}){
  const en=language==='en',tr=(es,eng)=>en?eng:es;
  rail.replaceChildren();
  rail.classList.add('rc-records-rail');
  const tabs=node('div','rc-records-tabs');
  for(const [key,name] of [['circuit',tr('Circuitos','Circuits')],['stage',tr('Tramos','Stages')]]){
    const button=node('button','',name);button.type='button';button.setAttribute('aria-pressed',String(kind===key));
    button.dataset.rcKind=key;button.onclick=()=>onKind(key);tabs.append(button);
  }
  const list=node('div','rc-records-list');
  const rows=kind==='stage'?catalog.stages:catalog.circuits;
  const rowButton=row=>{
    const button=node('button','rc-record-option'+(row.id===selected?' active':''));
    button.type='button';button.dataset.rcTrack=row.id;button.setAttribute('aria-pressed',String(row.id===selected));
    const details=node('span','rc-record-option-meta',row.record?carName(row.record.carId||row.record.bestCarId):row.history?.length?tr('Marca histórica','Historical time'):tr('Sin marca','No time'));
    const record=append(node('span','rc-record-option-copy'),node('strong','',nameForTrack(row.track)),details);
    append(button,record,node('time','',fmt(validMs(row))));
    button.onclick=()=>onSelect(row.id);list.append(button);
  };
  if(kind==='stage'){
    const {groups,circuitIndices}=partitionSelectorTracks(rows.map(row=>row.track));
    for(const group of groups){
      list.append(node('h3','rc-record-group',group.name));
      group.indices.forEach(i=>rowButton(rows[i]));
    }
    circuitIndices.forEach(i=>rowButton(rows[i]));
  }else rows.forEach(rowButton);
  if(!rows.length)list.append(node('p','',tr('No hay pistas disponibles.','No tracks available.')));
  append(rail,tabs,list);
  const active=list.querySelector('.active');
  if(active){list.scrollTop=Math.max(0,active.offsetTop-list.clientHeight/3);}
}
export function mountLocalRaceControlRecord(main,{selected,language,nameForTrack,carName}){
  const en=language==='en',tr=(es,eng)=>en?eng:es;
  main.replaceChildren();
  main.classList.add('rc-local-record');
  if(!selected){main.append(node('p','',tr('Selecciona una pista.','Select a track.')));return;}
  const stage=selected.kind==='stage',record=selected.record;
  const hero=node('section','rc-local-hero');
  append(hero,append(node('div'),node('small','rc-local-eyebrow',stage?tr('RÉCORD DEL TRAMO','STAGE RECORD'):tr('MEJOR VUELTA','BEST LAP')),
    node('h2','',nameForTrack(selected.track)),node('p','',record?carName(record.carId||record.bestCarId):tr('Todavía no tienes una marca válida.','No valid time yet.'))),
    append(node('div','rc-local-time'),node('small','',tr('MEJOR TIEMPO PERSONAL','PERSONAL BEST')),node('strong','',fmt(validMs(selected))),
      node('small','',record?.recordedAt?new Date(record.recordedAt).toLocaleDateString(en?'en-GB':'es-ES'):tr('Sin marca','No time'))));
  main.append(hero);
  if(stage&&record){
    const sectors=node('section','rc-local-metrics');
    for(const [label,value] of [['S1',record.s1],['S2',record.s2-record.s1],['S3',record.timedMs-record.s2],[tr('Penalización','Penalty'),record.penaltyMs]]){
      const tile=append(node('article'),node('small','',label),node('strong','',value===0?'0.000':fmt(value)));sectors.append(tile);
    }
    main.append(sectors);
  }
  if(!stage&&record){
    const list=node('section','rc-local-laps');list.append(node('h3','',tr('Tus mejores vueltas','Your best laps')));
    for(const [i,lap] of (record.topLaps||[]).slice(0,10).entries()){
      list.append(append(node('div'),node('span','',String(i+1).padStart(2,'0')),node('span','',carName(lap.carId)),node('time','',fmt(lap.lapMs))));
    }
    if(record.topLaps?.length)main.append(list);
  }
  if(stage&&selected.history?.length){
    const history=append(node('details','rc-local-history'),node('summary','',tr('Marcas históricas de otras versiones','Historical times from earlier versions')));
    for(const old of selected.history)history.append(node('p','',fmt(old.elapsedMs)+' · '+carName(old.carId)+' · '+new Date(old.recordedAt).toLocaleDateString(en?'en-GB':'es-ES')));
    main.append(history);
  }
  main.append(node('p','rc-record-notice',stage?
    tr('Marca personal del trazado actual. Los tramos todavía no tienen clasificación pública ni fantasmas online.','Personal time on the current stage. Public standings and online ghosts are not available for stages yet.'):
    tr('Este circuito tiene tiempos locales. Aún no dispone de clasificación pública.','This circuit has local times. Public standings are not available yet.')));
}
