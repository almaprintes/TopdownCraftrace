import {readLive4CalibrationHistory} from '../online/craftraceLive4CalibrationReport.js';
import {aiLabReports,aiLabGroupKey,aiLabAnalyze} from '../online/craftraceAiLab.js';

export function mountAdminAiLab(host){
 const make=(tag,txt,cls)=>{const e=document.createElement(tag);if(txt!=null)e.textContent=txt;if(cls)e.className=cls;return e;};
 const root=make('section',null,'tdr-ai-lab');
 root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');root.setAttribute('aria-label','CraftRace AI Lab');
 const css=make('style',`
 .tdr-ai-lab{position:fixed;inset:0;z-index:250002;background:#08121e;color:#eef6ff;overflow:auto;overscroll-behavior:contain;touch-action:pan-y;padding:calc(env(safe-area-inset-top,0px) + 10px) calc(env(safe-area-inset-right,0px) + 14px) calc(env(safe-area-inset-bottom,0px) + 14px) calc(env(safe-area-inset-left,0px) + 14px);font:13px system-ui;user-select:text}
 .tdr-ai-lab *{box-sizing:border-box}.tdr-ai-lab .lab-shell{max-width:1100px;margin:auto;display:grid;gap:12px}
 .tdr-ai-lab header,.tdr-ai-lab .lab-actions{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
 .tdr-ai-lab header h1{margin:0;color:#6ce8c3;font-size:clamp(20px,4vw,32px);font-style:italic;flex:1}
 .tdr-ai-lab button,.tdr-ai-lab select,.tdr-ai-lab textarea{font:inherit;color:#edf6ff;background:#15263a;border:1px solid #42627c;border-radius:8px;padding:9px;min-height:40px}
 .tdr-ai-lab button{cursor:pointer;touch-action:manipulation;font-weight:800}.tdr-ai-lab select{max-width:100%}
 .tdr-ai-lab textarea{display:block;width:100%;height:72px;resize:vertical;user-select:text;-webkit-user-select:text}
 .tdr-ai-lab .lab-panel{border:1px solid #344d63;border-radius:12px;background:#0d1b2a;padding:12px;min-width:0}
 .tdr-ai-lab h2{font-size:15px;margin:0 0 8px;color:#a6e9dc}.tdr-ai-lab p{margin:5px 0;color:#b1c6d6;line-height:1.45}
 .tdr-ai-lab .lab-scroll{overflow:auto;touch-action:pan-x pan-y}.tdr-ai-lab table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums;white-space:nowrap}
 .tdr-ai-lab th,.tdr-ai-lab td{text-align:right;border-bottom:1px solid #2a4053;padding:8px 7px}.tdr-ai-lab th:first-child,.tdr-ai-lab td:first-child{text-align:left}
 .tdr-ai-lab th{color:#a7bacd}.tdr-ai-lab .lab-status{color:#f4d28a}.tdr-ai-lab label{color:#c3dfeb;font-weight:700}
 `);
 root.append(css);
 const shell=make('div',null,'lab-shell');root.append(shell);
 const header=make('header');const close=make('button','VOLVER AL PADDOCK');close.type='button';
 header.append(make('h1','CRAFT RACE · AI LAB'),close);shell.append(header);
 shell.append(make('p','DEV · Telemetría observada, solo lectura. Sin API, sin subir datos y sin modificar físicas ni Elo.'));
 const imports=make('section',null,'lab-panel');
 imports.append(make('h2','CUADERNO DE CARRERAS'));
 const status=make('p',null,'lab-status');status.setAttribute('role','status');
 const area=make('textarea');area.placeholder='Pega un informe JSON de calibración anterior (opcional)';area.setAttribute('aria-label','Informe JSON de calibración');
 const actions=make('div',null,'lab-actions'),load=make('button','ANALIZAR JSON'),refresh=make('button','ACTUALIZAR CUADERNO');load.type=refresh.type='button';
 actions.append(load,refresh);imports.append(area,actions,status);shell.append(imports);
 const controls=make('section',null,'lab-panel'),group=make('select'),pilot=make('select');
 group.setAttribute('aria-label','Configuración de carrera');pilot.setAttribute('aria-label','Piloto para comparar dados y zonas');
 controls.append(make('h2','CONFIGURACIÓN COMPARABLE'),group,make('p','Se excluye la primera vuelta de las medias. No se mezclan circuitos, coches, sentidos, versiones de físicas ni dificultad.'),pilot);shell.append(controls);
 const output=make('div',null,'lab-shell');shell.append(output);
 let imported=[],reports=[],data=null;
 const fmt=(n,d=2)=>n==null?'—':Number(n).toLocaleString('es-ES',{minimumFractionDigits:d,maximumFractionDigits:d});
 const seconds=n=>n==null?'—':fmt(n/1000,3)+' s';
 function table(title,heads,rows,note){
  const panel=make('section',null,'lab-panel');panel.append(make('h2',title));
  const sc=make('div',null,'lab-scroll'),t=make('table'),h=make('tr');
  heads.forEach(x=>h.append(make('th',x)));const thead=make('thead');thead.append(h);t.append(thead);
  const body=make('tbody');rows.forEach(row=>{const tr=make('tr');row.forEach(x=>tr.append(make('td',String(x))));body.append(tr);});
  t.append(body);sc.append(t);panel.append(sc);if(note)panel.append(make('p',note));output.append(panel);
 }
 function render(){
  output.replaceChildren();
  if(!data||!data.pilotos.length){output.append(make('p','Sin carreras G en este dispositivo. Completa una carrera o importa un informe JSON.'));return;}
  output.append(make('p',data.total+' vueltas registradas · '+data.rolling+' vueltas lanzadas (humanos e IA)'));
  table('RITMO DE PILOTOS',['Piloto','Elo','Vueltas','Media lanzada','Mejor vuelta','Gas medio','Error objetivo'],
   data.pilotos.map(p=>[p.nombre,p.elo??'Humano',p.n,seconds(p.media),seconds(p.mejor),p.gas==null?'—':fmt(p.gas)+' %',p.error==null?'—':fmt(p.error)+' px']),
   'La mejor vuelta incluye todas las vueltas. El error se mide respecto a la trayectoria objetivo, no a la Bézier ideal.');
  const selected=data.pilotos.find(p=>p.key===pilot.value);
  if(!selected)return;
  table('DADOS · '+selected.nombre,['Dado','Muestras','Media lanzada'],selected.dados.map(d=>[d.dado,d.n,seconds(d.media)]),
   'Comparación observacional del mismo piloto. El dado por sí solo no demuestra la causa de la diferencia.');
  const own=data.zonas.filter(z=>z.pilot===selected.key);
  if(!own.length){output.append(make('p','Sin telemetría por zonas para este piloto. Los informes antiguos y el humano conservan sus tiempos de vuelta; las nuevas carreras G registran las zonas de IA.'));return;}
  for(const map of [...new Set(own.map(z=>z.mapa))]){
   const rows=own.filter(z=>z.mapa===map);
   table('ZONAS DE CURVA Y RECTA · '+selected.nombre,['Zona','Vueltas','Tiempo integrado','Vel. media','Vel. mínima','Error','Gas %','Freno %'],
    rows.map(z=>[z.id+' · '+z.tipo,z.n,seconds(z.ms),fmt(z.velocidad,1),fmt(z.min,1),fmt(z.error),fmt(z.gas),fmt(z.freno)]),
    'Mapa '+map+'. Zonas detectadas por curvatura de la trazada sin dado; no son cronometrajes oficiales de sector. Velocidad en px/s y error en px. La cobertura de muestras puede variar; no equivale a pérdida causal de tiempo.');
  }
 }
 function updateGroup(){
  data=aiLabAnalyze(reports.filter(r=>aiLabGroupKey(r)===group.value));
  pilot.replaceChildren();
  const options=data.pilotos.filter(p=>p.tipo==='IA');
  for(const p of options){const o=make('option',p.nombre+' · Elo '+(p.elo??'—'));o.value=p.key;pilot.append(o);}
  render();
 }
 function reload(message=''){
  let saved=[];try{saved=readLive4CalibrationHistory(globalThis.localStorage).map(x=>x.report);}catch{}
  const dedup=new Map();
  for(const r of [...aiLabReports(imported),...aiLabReports(saved)]){
   const key=JSON.stringify([r.fechaUTC,aiLabGroupKey(r),(r.pilotoDatos||[]).map(p=>[p.piloto,p.totalMs])]);
   dedup.set(key,r);
  }
  reports=[...dedup.values()];const previous=group.value;group.replaceChildren();
  for(const key of [...new Set(reports.map(aiLabGroupKey))]){
   const [track,car,dir,version,level]=JSON.parse(key);
   const o=make('option',[track,car,dir,'Físicas '+version,'IA '+level].join(' · '));o.value=key;group.append(o);
  }
  if([...group.options].some(o=>o.value===previous))group.value=previous;
  status.textContent=message||reports.length+' carreras disponibles · '+saved.length+' locales · importación temporal';
  updateGroup();
 }
 group.addEventListener('change',updateGroup);pilot.addEventListener('change',render);
 refresh.addEventListener('click',()=>reload());
 load.addEventListener('click',()=>{
  try{
   if(area.value.length>2000000)throw Error('Informe demasiado grande (máximo 2 MB).');
   const next=aiLabReports(JSON.parse(area.value));if(!next.length)throw Error('No contiene carreras de calibración G válidas.');
   imported=[...imported,...next].slice(-100);reload('Importadas '+next.length+' carreras (sin alterar el cuaderno local).');
  }catch(e){status.textContent='No se pudo importar: '+e.message;}
 });
 const dispose=()=>root.remove();close.addEventListener('click',dispose);host.append(root);reload();close.focus();
 return dispose;
}
