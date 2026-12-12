// Device-local, per-pilot driving experiments. Whole laps decide whether a
// line is faster; a quick apex followed by a slow straight cannot score a win.
const KEY='tdr2:offlineLapLearning:v1:';
const PLANS=[
 null,
 {apex:-.085,amplitude:1.55,shift:-4,brake:.41,exit:.08},
 {apex:.090,amplitude:1.65,shift:4,brake:.41,exit:.10},
 {apex:0,amplitude:1.85,shift:-2,brake:.28,exit:.12}
];
// Start with match-ups verified against the previous released learner on
// unseen starting grids. Unknown cars, layouts and traffic stay on v1.
export function offlineLapLearningRecipe(trackKey,{carId,contact,capacity}={},vehicle){
 // Some loading paths can use a fallback spec even though the lobby card
 // still identifies the requested car. Gate both the request and real car.
 if(carId!=='avenir_gripline'||capacity!==17||vehicle?.steering?.profile!=='AVENIR_GRIPLINE')return null;
 if(trackKey==='circuito-atlantico'&&(contact==='ghost'||contact==='soft'))return 'broad';
 if(trackKey==='karting-tenerife-horario'&&contact==='ghost')return 'broad';
 if(contact==='soft'&&['karting-canarias-4096','karting-americas','karting-tenerife-horario'].includes(trackKey))return 'compact';
 return null;
}
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
const finite=Number.isFinite;
const median=(xs)=>[...xs].sort((a,b)=>a-b)[Math.floor(xs.length/2)];
const blank=()=>({turn:0,refs:Array(6).fill(null),scores:PLANS.map(()=>[])});
const good=(xs)=>xs.length>=4&&median(xs)<=-90&&
 xs.filter(v=>v<=-50).length>=Math.ceil(xs.length*.75);
const bestPlan=(row)=>[1,2,3].filter(i=>good(row.scores[i]))
 .sort((a,b)=>median(row.scores[a])-median(row.scores[b]))[0]||0;
function select(row){
 const best=bestPlan(row);
 // Choices are independent of this lap's die. The die is used only to
 // decide which observations are comparable; it cannot select a brake plan.
 const n=row.turn;
 if(n<3||n%7===6)return 0;
 if(best&&n%7!==5)return best;
 return 1+(best?Math.floor(n/7):n-Math.floor(n/7))%(PLANS.length-1);
}
function update(row,{die,arm,ms,entry,exit,dirty}){
 if(!Number.isInteger(arm)||arm<0||arm>=PLANS.length||die<1||die>6)return;
 const ref=row.refs[die-1];
 row.turn++;
 if(dirty){
   // A bad line may not quietly disappear from its own evidence.
   if(arm)row.scores[arm]=[...row.scores[arm].slice(-7),500];
   return;
 }
 if(!finite(ms)||ms<2000||ms>420000||!finite(entry)||!finite(exit))return;
 if(!arm){row.refs[die-1]={ms,entry,exit};return;}
 if(!ref||Math.abs(entry-ref.entry)>Math.max(14,ref.entry*.035))return;
 const delta=Math.round(ms-ref.ms);
 const weakExit=exit<ref.exit-Math.max(14,ref.exit*.035);
 row.scores[arm]=[...row.scores[arm].slice(-7),clamp(weakExit?Math.max(100,delta):delta,-10000,10000)];
}
function read(storage,key){
 try{const x=JSON.parse(storage.getItem(key));if(x&&typeof x==='object'&&!Array.isArray(x))return x;}
 catch{}
 return {};
}
function validate(raw){
 const r=blank();
 if(!raw||typeof raw!=='object')return r;
 r.turn=Number.isSafeInteger(raw.turn)&&raw.turn>=0?raw.turn:0;
 for(let d=0;d<6;d++){
   const ref=raw.refs?.[d];
   if(ref&&finite(ref.ms)&&ref.ms>=2000&&ref.ms<=420000&&finite(ref.entry)&&finite(ref.exit))
     r.refs[d]={ms:ref.ms,entry:ref.entry,exit:ref.exit};
 }
 for(let a=1;a<PLANS.length;a++)if(Array.isArray(raw.scores?.[a]))
   r.scores[a]=raw.scores[a].slice(-8).filter(v=>finite(v)&&Math.abs(v)<=10000);
 return r;
}
export function createOfflineLapLearner({scope,trackKey,carId,vehicle,calibration,trace,storage,contact="soft",capacity=4}){
 if(!scope||!calibration?.zones.length)return null;
 try{storage??=globalThis.localStorage;}catch{return null;}
 if(!storage)return null;
 const key=KEY+scope;
 const tune=[vehicle?.accel,vehicle?.brakeForce,vehicle?.maxFwd,vehicle?.linearDrag,
  vehicle?.turnRate,...['yawSpeedMin','steerSat','lowSpeedSteer','highSpeedLimit','lateralGrip'].map(k=>vehicle?.steering?.[k])]
  .map(v=>Number(v||0).toPrecision(8)).join(',');
 const route=[trackKey,carId,contact,capacity,calibration.fingerprint,tune].join('|');
 const names=read(storage,key)[route];
 const rows=new Map(),pending=[];
 const get=(id)=>{
   if(!rows.has(id))rows.set(id,validate(names&&Object.hasOwn(names,id)?names[id]:null));
   return rows.get(id);
 };
 const {zones,indexMap,side,clear,samples,cue}=calibration;
 // Fit every plan once per race, against the entire range of the die offset.
 // No trigonometry or painted-mask search for each steering target at 60 Hz.
 const offsets=PLANS.map(plan=>{
   if(!plan)return null;
   const out=new Float32Array(samples.length*2);
   for(const z of zones)for(let i=z.start;i<=z.end;i++){
     const u=(i-z.start)/(z.end-z.start);
     const apex=(z.apex-z.start)/(z.end-z.start)+plan.apex;
     const clip=plan.amplitude*(Math.cos((u-apex)*2*Math.PI)-.23);
     const px=samples[i].x,py=samples[i].y,t=trace?.[i];
     for(const scale of [1,.75,.5,.25,.125]){
       const dx=side[i*2]*clip*scale,dy=side[i*2+1]*clip*scale;
       if([0,.5,1].every(b=>clear(i,px+dx+(t?.x||0)*b,py+dy+(t?.y||0)*b,6))){
         out[i*2]=dx;out[i*2+1]=dy;break;
       }
     }
   }
   // Removing a clipped sample must not create a steering step at the edge.
   const src=out.slice();
   for(const z of zones)for(let i=z.start+1;i<z.end;i++){
     const x=.5*src[i*2]+.25*(src[(i-1)*2]+src[(i+1)*2]);
     const y=.5*src[i*2+1]+.25*(src[(i-1)*2+1]+src[(i+1)*2+1]);
     const t=trace?.[i];
     if([0,.5,1].every(b=>clear(i,samples[i].x+x+(t?.x||0)*b,samples[i].y+y+(t?.y||0)*b,6))){
       out[i*2]=x;out[i*2+1]=y;
     }
   }
   return out;
 });
 function drive(bot,{index,targetIndex,body,speed,dtMs,distance}){
   const id=bot.aiPilot?.id,die=bot.guidedRoll;
   if(!id||!Number.isInteger(die)||die<1||die>6||!bot.completedLaps)return null;
   let lap=bot._offlineCornerLap;
   if(!lap||lap.lap!==bot.completedLaps){
     lap=bot._offlineCornerLap={lap:bot.completedLaps,die,arm:select(get(id)),entry:speed,dirty:false};
   }
   lap.exit=speed;
   if(!finite(dtMs)||dtMs<=0||dtMs>80){lap.interrupted=true;return null;}
   if(lap.interrupted)return null;
   const i=indexMap[index],ti=indexMap[targetIndex];
   // Record actual limits, not just a nominal path that happens to be safe.
   if(distance>67||((i>=0||ti>=0)&&!clear(index,body.x,body.y)))lap.dirty=true;
   const plan=PLANS[lap.arm];
   if(!plan||distance>30||speed<20)return null;
   const offset=offsets[lap.arm];
   const x=ti>=0?offset[targetIndex*2]:0,y=ti>=0?offset[targetIndex*2+1]:0;
   if(i<0)return x||y?{x,y}:null;
   const z=zones[i],w=cue[index];
   const release=clamp((index-z.apex)/7,0,1);
   return {x,y,speedIndex:clamp(index+plan.shift,z.start,z.end),
     speedBlend:plan.brake*w*(1-release),speedFactor:1+plan.exit*w*release};
 }
 function finishLap(bot){
   const lap=bot._offlineCornerLap,id=bot.aiPilot?.id;
   if(!lap||!id||lap.lap!==bot.completedLaps-1)return;
   bot._offlineCornerLap=null;
   if(lap.touched||lap.interrupted)return;
   const o={die:lap.die,arm:lap.arm,entry:lap.entry,exit:lap.exit,
     ms:bot.lapTimes.at(-1),dirty:lap.dirty};
   update(get(id),o);pending.push({id,o});
 }
 function save(){
   if(!pending.length)return false;
   try{
     const fresh=read(storage,key),saved=Object.assign(Object.create(null),fresh[route]);
     const loaded=new Set();
     for(const {id,o} of pending){
       if(!loaded.has(id)){saved[id]=validate(saved[id]);loaded.add(id);}
       update(saved[id],o);
     }
     delete fresh[route];
     fresh[route]=saved;
     storage.setItem(key,JSON.stringify(Object.fromEntries(Object.entries(fresh).slice(-24))));
     pending.length=0;return true;
   }catch{return false;}
 }
 return {drive,finishLap,save};
}
