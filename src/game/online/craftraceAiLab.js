// Bounded, read-only DEV G telemetry; no effect on controller commands.
const list=v=>Array.isArray(v)?v:[];
const number=v=>typeof v==='number'&&Number.isFinite(v)?v:null;
const round=(v,d=2)=>Number(v.toFixed(d));
const mean=a=>a.length?round(a.reduce((s,v)=>s+v,0)/a.length):null;
const avg=(rows,key)=>mean(rows.map(r=>number(r[key])).filter(v=>v!==null));
const limit=24;
export function makeAiLabLayout(samples){
 const n=list(samples).length;if(n<12)return null;
 // Fixed canonical (die-free) samples; same IDs for every die and seat.
 const curvy=samples.map((_,i)=>{
  let sum=0;for(let j=-4;j<=4;j++)sum+=Math.abs(number(samples[(i+j+n)%n]?.curvature)||0);
  return sum/9>=.025;
 });
 let runs=[];
 for(let i=0;i<n;i++){
  const type=curvy[i]?'curva':'recta';
  if(i===0||type!==runs.at(-1).tipo)runs.push({inicio:i,fin:i+1,tipo:type});
  else runs.at(-1).fin=i+1;
 }
 // Merge very short fluctuations; retain contiguous, bounded coverage.
 for(let i=0;i<runs.length&&runs.length>1;){
  if(runs[i].fin-runs[i].inicio>=5){i++;continue;}
  if(i===0){runs[1].inicio=0;runs.shift();}
  else{runs[i-1].fin=runs[i].fin;runs.splice(i,1);i--;}
 }
 if(runs.length>limit){
  runs=Array.from({length:limit},(_,i)=>{
   const inicio=Math.floor(i*n/limit),fin=Math.floor((i+1)*n/limit);
   return{inicio,fin,tipo:curvy.slice(inicio,fin).some(Boolean)?'curva':'recta'};
  });
 }
 let hash=2166136261;
 const mix=v=>{hash=Math.imul(hash^(Math.round(v)||0),16777619)>>>0;};
 const index=new Uint8Array(n);
 const zonas=runs.map((r,i)=>{
  index.fill(i,r.inicio,r.fin);mix(r.inicio);mix(r.fin);mix(r.tipo==='curva'?1:0);
  const mid=samples[Math.floor((r.inicio+r.fin-1)/2)];
  return{id:i+1,tipo:r.tipo,x:round(number(mid.x)||0,1),y:round(number(mid.y)||0,1)};
 });
 for(const s of samples){mix((number(s.x)||0)*10);mix((number(s.y)||0)*10);}
 return{id:'v1-'+n+'-'+hash.toString(16),index,zonas};
}
export function newAiLabLap(layout){
 return layout?{layout,rows:layout.zonas.map(()=>({n:0,ms:0,speed:0,error:0,gas:0,brake:0,min:Infinity,maxError:0}))}:null;
}
export function observeAiLabLap(lap,control,dt,n){
 if(!lap||!control?.valid||n!==lap.layout.index.length||!Number.isInteger(control.nearestIndex)||
   control.nearestIndex<0||control.nearestIndex>=n||!Number.isFinite(dt)||dt<=0||dt>.05)return;
 const speed=number(control.speed),error=number(control.distanceToLine);
 if(speed===null||error===null)return;
 const row=lap.rows[lap.layout.index[control.nearestIndex]];
 const ms=dt*1000;row.n++;row.ms+=ms;row.speed+=speed*ms;row.error+=Math.abs(error)*ms;
 row.gas+=(number(control.throttle)||0)*ms;row.brake+=(number(control.brake)||0)*ms;
 row.min=Math.min(row.min,speed);row.maxError=Math.max(row.maxError,Math.abs(error));
}
export function closeAiLabLap(lap){
 if(!lap)return null;
 return{mapa:lap.layout.id,zonas:lap.rows.flatMap((r,i)=>r.n?[{
  ...lap.layout.zonas[i],muestras:r.n,msIntegrados:round(r.ms,0),
  velocidadMediaPxS:round(r.speed/r.ms),velocidadMinPxS:round(r.min),
  errorMedioPx:round(r.error/r.ms),errorMaxPx:round(r.maxError),
  gasPct:round(r.gas/r.ms*100),frenoPct:round(r.brake/r.ms*100)
 }]:[])};
}
export function aiLabReports(input){
 const rows=Array.isArray(input)?input:input?.tipo==='CRAFT_RACE_CALIBRACION'?input.carreras:[input];
 return list(rows).slice(0,100).filter(r=>r?.formato==='CRAFT_RACE_LIVE4_G_V1'&&Array.isArray(r.pilotoDatos));
}
export function aiLabGroupKey(r){
 return JSON.stringify([r.circuito,r.coche,r.sentido,r.versionFisicas,r.nivelIA]);
}
export function aiLabAnalyze(reports){
 const pilots=new Map(),dice=Array.from({length:6},(_,i)=>({dado:i+1,rows:[]}));
 const zones=new Map();let total=0,rolling=0;
 for(const r of reports){
  for(const p of list(r.pilotoDatos).slice(0,20)){
   const key=JSON.stringify([p.piloto,p.tipo,p.elo??null]);
   if(!pilots.has(key))pilots.set(key,{key,nombre:String(p.piloto||'Piloto'),tipo:p.tipo,elo:number(p.elo),rows:[],all:[]});
   const pilot=pilots.get(key);
   for(const l of list(p.vueltas).slice(0,50)){
    if(number(l.ms)===null||l.ms<=0)continue;total++;pilot.all.push(l);
    if(!(l.n>1))continue;rolling++;pilot.rows.push(l);
    if(p.tipo==='IA'&&Number.isInteger(l.dado)&&l.dado>=1&&l.dado<=6)dice[l.dado-1].rows.push(l);
    if(p.tipo==='IA'&&typeof l.zonasIA?.mapa==='string'){
     for(const z of list(l.zonasIA.zonas).slice(0,limit)){
      if(!Number.isInteger(z.id)||z.id<1||z.id>limit||!(z.muestras>0)||!(z.msIntegrados>0))continue;
      const k=JSON.stringify([l.zonasIA.mapa,z.id,key]);
      if(!zones.has(k))zones.set(k,{mapa:l.zonasIA.mapa,id:z.id,tipo:z.tipo,pilot:key,rows:[]});
      zones.get(k).rows.push(z);
     }
    }
   }
  }
 }
 return{total,rolling,pilotos:[...pilots.values()].map(p=>({
  key:p.key,nombre:p.nombre,tipo:p.tipo,elo:p.elo,n:p.rows.length,
  media:avg(p.rows,'ms'),mejor:p.all.length?Math.min(...p.all.map(l=>l.ms)):null,
  gas:avg(p.rows,'gasAplicadoMedioPct'),error:avg(p.rows,'errorObjetivoMedioPx'),
  dados:dice.map(d=>({dado:d.dado,n:p.rows.filter(l=>l.dado===d.dado).length,media:avg(p.rows.filter(l=>l.dado===d.dado),'ms')}))
 })).sort((a,b)=>(a.media??Infinity)-(b.media??Infinity)),
 dados:dice.map(d=>({dado:d.dado,n:d.rows.length,media:avg(d.rows,'ms')})),
 zonas:[...zones.values()].map(z=>({mapa:z.mapa,id:z.id,tipo:z.tipo,pilot:z.pilot,n:z.rows.length,
  ms:avg(z.rows,'msIntegrados'),velocidad:avg(z.rows,'velocidadMediaPxS'),min:avg(z.rows,'velocidadMinPxS'),
  error:avg(z.rows,'errorMedioPx'),gas:avg(z.rows,'gasPct'),freno:avg(z.rows,'frenoPct')})).sort((a,b)=>a.id-b.id)};
}
