import {clock} from './duelState.js';

// This is a read-only presentation of the existing report; no records,
// rewards, online publication or lap calculations are changed.
export function clockFinishOverviewData(report={}){
  const laps=Array.isArray(report.laps)?report.laps:[];
  const recent=laps.slice(-3).map((lap,index)=>({
    number:lap.n??(laps.length-Math.min(3,laps.length)+index+1),
    time:clock(lap.lapMs),
    best:lap.valid!==false&&lap.invalid!==true&&Number.isFinite(report.bestMs)&&Number(lap.lapMs)===report.bestMs
  }));
  const seconds=Math.max(0,Math.round(Number(report.durationSec)||0));
  return {count:laps.length,recent,remaining:Math.max(0,laps.length-recent.length),
    duration:Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0'),
    speed:Math.max(0,Math.round(Number(report.maxKmh)||0))};
}

export function mountClockFinishOverview(root,modal,report,en=false){
  const doc=root.ownerDocument||document;
  const data=clockFinishOverviewData(report);
  const el=(tag,cls,text)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;};
  const overview=el('section','tdr-clock-overview');
  overview.setAttribute('aria-label',en?'Race summary':'Resumen de la tanda');
  const laps=el('section','tdr-clock-lap-card');
  if(report.stage){
    laps.append(el('h3','tdr-clock-card-title',en?'YOUR STAGE':'TU TRAMO'));
    const timing=(label,ms)=>{const row=el('div','tdr-clock-session-stat');
      row.append(el('span','',label),el('strong','',clock(ms)));laps.append(row);};
    if(report.stage.completed){
      timing(en?'Timed run':'Tiempo cronometrado',report.stage.timedMs);
      // A zero penalty is explicitly zero, not an unknown duration.
      const penalty=el('div','tdr-clock-session-stat');
      penalty.append(el('span','',en?'Penalty':'Penalización'),el('strong','',
        report.stage.penaltyMs===null?'—':(report.stage.penaltyMs/1000).toFixed(3)+' s'));
      laps.append(penalty);
    }else laps.append(el('p','tdr-clock-no-laps',en?'No completed stage':'No has completado el tramo'));
    laps.append(el('p','tdr-clock-more-laps',report.verdict));
  }else{
  laps.append(el('h3','tdr-clock-card-title',data.remaining?(en?'LAST 3 LAPS':'ÚLTIMAS 3 VUELTAS'):(en?'YOUR LAPS':'TUS VUELTAS')));
  if(!data.count)laps.append(el('p','tdr-clock-no-laps',en?'No completed laps':'No has completado ninguna vuelta'));
  for(const lap of data.recent){
    const row=el('div','tdr-clock-lap-row');
    if(lap.best)row.dataset.best='1';
    row.append(el('span','tdr-clock-lap-name',(en?'Lap ':'Vuelta ')+lap.number),
      el('strong','tdr-clock-lap-time',lap.time),
      el('span','tdr-clock-best-tag',lap.best?(en?'BEST':'MEJOR'):''));
    laps.append(row);
  }
  if(data.remaining)laps.append(el('small','tdr-clock-more-laps',en?'All laps in technical details':'Todas las vueltas en detalles técnicos'));
  }
  const session=el('section','tdr-clock-session-card');
  session.append(el('h3','tdr-clock-card-title',en?'YOUR SESSION':'TU SESIÓN'));
  const duration=el('div','tdr-clock-session-stat');
  duration.append(el('span','',en?'Time on track':'Tiempo en pista'),el('strong','',data.duration));
  const speed=el('div','tdr-clock-session-stat');
  speed.append(el('span','',en?'Top speed':'Velocidad máxima'),el('strong','',data.speed+' km/h'));
  session.append(duration,speed);
  overview.append(laps,session);
  // Move the existing voluntary publication offer (including its original
  // listeners and status) instead of duplicating it or hiding it in a tab.
  const offer=root.querySelector('.tdr-session-pb-celebration');
  if(offer){
    overview.dataset.record='1';
    overview.append(offer);
  }
  const tabs=modal.querySelector('.tdr-report-tabs');
  modal.insertBefore(overview,tabs||modal.querySelector('.scroll'));
  return overview;
}
