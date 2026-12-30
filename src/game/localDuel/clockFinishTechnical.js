// Adapt only the final Contrarreloj report. Existing DOM nodes, sector rows,
// dynamic coaching, technical export and their listeners remain the source.
export function mountClockFinishTechnical(root,en=false){
  if(!root||root.dataset.clockTechnical==='1')return false;
  const summary=root.querySelector('[data-report-page="resumen"]');
  const driving=root.querySelector('[data-report-page="conduccion"]');
  const laps=root.querySelector('[data-report-page="vueltas"]');
  const summaryTab=root.querySelector('[data-report-tab="resumen"]');
  const drivingTab=root.querySelector('[data-report-tab="conduccion"]');
  const lapsTab=root.querySelector('[data-report-tab="vueltas"]');
  if(!summary||!driving||!laps||!summaryTab||!drivingTab||!lapsTab)return false;
  const doc=root.ownerDocument||document;
  const el=(tag,cls,text)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;};
  const rename=(node,from,to,title)=>{if(node?.textContent?.trim()===from){node.textContent=to;if(title)node.title=title;}};
  const labels=en?{
    pace:'PACE & DRIVING',laps:'LAPS & SECTORS',performance:'PACE',controls:'DRIVING',timings:'LAP TIMES',trend:'LAP PROGRESS',diagnostic:'Replay diagnostic (DEV)'
  }:{
    pace:'RITMO Y CONDUCCIÓN',laps:'VUELTAS Y SECTORES',performance:'RITMO',controls:'CONDUCCIÓN',timings:'TIEMPOS POR VUELTA',trend:'EVOLUCIÓN',diagnostic:'Diagnóstico de repetición (DEV)'
  };
  if(root.dataset.stageFinish==='1'){
    labels.laps=en?'STAGE & SECTORS':'TRAMO Y SECTORES';
    labels.timings=en?'STAGE TIMES':'TIEMPOS DEL TRAMO';
    labels.trend=en?'RESULT':'RESULTADO';
  }
  summaryTab.textContent=labels.pace;summary.setAttribute('aria-label',labels.pace);
  lapsTab.textContent=labels.laps;laps.setAttribute('aria-label',labels.laps);
  // Preserve the original pager's indices (0 and 2). Its optional third
  // route is no longer needed here because its actual content is moved.
  drivingTab.hidden=true;drivingTab.setAttribute('aria-hidden','true');

  const board=el('div','tdr-clock-tech-board');
  const pace=el('section','tdr-clock-tech-card tdr-clock-tech-pace');
  const control=el('section','tdr-clock-tech-card tdr-clock-tech-controls');
  pace.append(el('h3','tdr-clock-tech-title',labels.performance));
  control.append(el('h3','tdr-clock-tech-title',labels.controls));

  const headline=summary.querySelector('.headline'),stats=summary.querySelector('.grid');
  // The hero already gives the best lap. Put top speed with the other
  // metrics, so times aren't duplicated on the same display.
  if(headline&&stats){
    const speed=headline.children[1];
    if(speed){const label=speed.querySelector('small');if(label)label.textContent=en?'Top speed':'Velocidad máxima';stats.prepend(speed);}
    headline.hidden=true;
    for(const label of stats.querySelectorAll('small')){
      rename(label,'Consistencia σ',en?'Lap consistency':'Regularidad',en?'Standard deviation of lap times; lower is more consistent.':'Desviación típica de los tiempos. Menor significa más regular.');
      rename(label,'Delta vueltas',en?'Fastest vs slowest':'Mejor a peor vuelta',en?'Difference between fastest and slowest lap.':'Diferencia entre la mejor y la peor vuelta.');
      rename(label,'Salidas pista',en?'Off track':'Salidas de pista');
    }
    pace.append(stats);
  }
  const bars=driving.querySelector('.bars'),braking=driving.querySelector('.grid.compact');
  if(bars){
    // Use existing labels/percentages and bars: no telemetry is recomputed.
    const meter=el('div','tdr-clock-control-meter');
    meter.setAttribute('aria-hidden','true');
    for(const [i,label] of [...bars.querySelectorAll('label')].entries()){
      const span=label.querySelector('span'),textNode=span?.firstChild;
      if(textNode?.nodeType===3&&textNode.textContent.trim()==='Coasting'){
        textNode.textContent=en?'Coasting ':'Sin gas ni freno ';
        span.title=en?'Neither accelerating nor braking':'Tiempo sin acelerar ni frenar';
      }
      const segment=el('i','tdr-clock-control-segment');
      segment.dataset.control=String(i);
      // Read the original visual widths; the displayed percentages stay exact.
      const width=label.querySelector('u')?.style?.width||'0%';
      segment.style.flexBasis=/^\d+(?:\.\d+)?%$/.test(width)?width:'0%';
      meter.append(segment);
    }
    control.append(bars,meter);
  }
  if(braking){
    // Off-track events belong with driving; six pace values then fit two rows.
    const offtrack=[...stats?.children||[]].find(cell=>['Salidas de pista','Off track'].includes(cell.querySelector('small')?.textContent?.trim()));
    if(offtrack)braking.append(offtrack);
    for(const label of braking.querySelectorAll('small'))rename(label,'Frenada más larga',en?'Longest brake':'Mayor frenada',en?'Longest continuous brake application':'Duración de la frenada más larga');
    control.append(braking);
  }
  board.append(pace,control);
  summary.append(board);
  // DEV-only diagnostic is still available but not mixed with driver feedback.
  const diagnostic=summary.querySelector('[data-ghost-diagnostic]');
  const testButton=diagnostic?.previousElementSibling;
  if(testButton?.tagName==='BUTTON'){
    const advanced=el('details','tdr-clock-tech-diagnostic');
    advanced.append(el('summary','',labels.diagnostic),testButton,diagnostic);
    summary.append(advanced);
  }

  const lapBoard=el('div','tdr-clock-tech-board tdr-clock-tech-laps');
  const timing=el('section','tdr-clock-tech-card tdr-clock-tech-times');
  const trend=el('section','tdr-clock-tech-card tdr-clock-tech-trend');
  timing.append(el('h3','tdr-clock-tech-title',labels.timings));
  // Original table, sector legend, penalty and clean-combo information.
  const oldHeading=laps.querySelector('h3');if(oldHeading)oldHeading.hidden=true;
  const table=laps.querySelector('.f1laps')||laps.querySelector('.laps')||laps.querySelector('.empty');
  const legend=laps.querySelector('.f1legend');
  if(table){
    const scroller=el('div','tdr-clock-tech-lap-scroll');scroller.setAttribute('tabindex','0');
    scroller.setAttribute('aria-label',labels.timings);scroller.append(table);timing.append(scroller);
  }
  if(legend)timing.append(legend);
  // Keep the coaching card intact so RaceExperienceScene and its dynamic
  // graph continue using the same "LECTURA DE LA TANDA" anchor.
  trend.append(el('h3','tdr-clock-tech-title',labels.trend));
  for(const insight of [...laps.querySelectorAll('.insight')])trend.append(insight);
  lapBoard.append(timing,trend);laps.append(lapBoard);
  root.dataset.clockTechnical='1';
  return true;
}
