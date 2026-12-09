import Phaser from 'phaser';
import {createLiveHeat} from './liveHeat.mjs';
import route from './roc-jinamar-guide.json';
import groundUrl from './terrain-and-ground.svg?url';
import bridgeUrl from './bridge-above-lower-car.svg?url';
export async function makeDuelView(root,{signal,lang='es',qaProbe=null}={}){
const $=s=>root.querySelector(s), canvas=$('canvas'), ctx=canvas.getContext('2d');
// Rasterize each original drawing once. Repainting hundreds of SVG elements
// every frame hurts mobile compositing; two small 3 px/m bitmaps remain crisp.
const art=await Promise.all([groundUrl,bridgeUrl].map(async url=>{
 const image=new Image();image.src=url;await image.decode();
 const bitmap=document.createElement('canvas');bitmap.width=1710;bitmap.height=1212;
 bitmap.getContext('2d').drawImage(image,0,0,bitmap.width,bitmap.height);return bitmap;
}));
if(signal?.aborted)return;
const keys=new Set(), pointers=new Map(), steering=$('#steering'), stickBase=$('#stick-base');
let stickPointer=null,stickX=0,stickY=0;
function resetStick(){
 const old=stickPointer;stickPointer=null;stickX=stickY=0;
 steering.classList.remove('active');steering.style.removeProperty('--stick-x');steering.style.removeProperty('--stick-y');
 if(old!=null&&steering.hasPointerCapture(old))steering.releasePointerCapture(old);
}
// Match RaceScene's fixed circular pad and XY target; the extracted
// drivetrain applies its native radial .15 threshold and atan2 heading.
function steerAt(e){
 const b=stickBase.getBoundingClientRect(),r=Math.max(1,Math.floor(b.width*.5*.55));
 const x=e.clientX-(b.x+b.width*.5),y=e.clientY-(b.y+b.height*.5),h=Math.hypot(x,y),k=Math.min(1,r/Math.max(.0001,h));
 const dx=x*k,dy=y*k;
 stickX=Math.abs(dx/r)<.12?0:dx/r;stickY=Math.abs(dy/r)<.12?0:dy/r;
 steering.style.setProperty('--stick-x',dx+'px');steering.style.setProperty('--stick-y',dy+'px');
}
steering.addEventListener('pointerdown',e=>{if(stickPointer!==null||e.button!==0)return;e.preventDefault();
 stickPointer=e.pointerId;steering.setPointerCapture(e.pointerId);steering.classList.add('active');steerAt(e);},{signal});
steering.addEventListener('pointermove',e=>{if(stickPointer===e.pointerId)steerAt(e);},{signal});
for(const event of ['pointerup','pointercancel','lostpointercapture'])steering.addEventListener(event,e=>{if(stickPointer===e.pointerId)resetStick();},{signal});
const auto=qaProbe?.auto===true, en=lang==='en';
const bindings=new Set(['ArrowLeft','ArrowUp','ArrowDown','ArrowRight','w','a','s','d','r']);
const humans=['A','B'], colors=['#68e1fc','#ffd95b'], dt=1/60;
let raf=0, heat, last=performance.now(), ready=0, lag=0;
const clear=()=>{keys.clear();pointers.clear();resetStick();root.querySelectorAll('button.active').forEach(b=>b.classList.remove('active'));};
function restart(){heat?.world.shutdown();heat=createLiveHeat(Phaser);ready=performance.now()+2400;last=performance.now();lag=0;clear();}
function down(key){return keys.has(key)||[...pointers.values()].some(p=>p===key);}
const input=()=>({throttle:+(down('ArrowUp')||down('w')),brake:+(down('ArrowDown')||down('s')),left:down('ArrowLeft')||down('a'),right:down('ArrowRight')||down('d'),stickX,stickY,leftActive:stickPointer!==null});
window.addEventListener('keydown',e=>{const key=e.key.length===1?e.key.toLowerCase():e.key;if(!bindings.has(key))return;e.preventDefault();if(key==='r'&&!e.repeat)restart();keys.add(key);},{signal});
window.addEventListener('keyup',e=>keys.delete(e.key.length===1?e.key.toLowerCase():e.key),{signal});
window.addEventListener('blur',clear,{signal});
document.addEventListener('visibilitychange',()=>{clear();last=performance.now();lag=0;},{signal});
for(const button of root.querySelectorAll('[data-key]')){
 button.onpointerdown=e=>{e.preventDefault();button.setPointerCapture(e.pointerId);pointers.set(e.pointerId,button.dataset.key);button.classList.add('active');};
 button.onlostpointercapture=button.onpointercancel=button.onpointerup=e=>{pointers.delete(e.pointerId);if(!down(button.dataset.key))button.classList.remove('active');};
}
$('#restart').onclick=restart;$('#retire').onclick=()=>heat.retire('A');
function vehicle(actor,i,scale=1){
 const s=actor.chassis;
 ctx.save();ctx.translate(s.x,s.y);ctx.rotate(s.scene.car.rotation);ctx.scale(scale,scale);
 ctx.fillStyle='#211c1c81';ctx.beginPath();ctx.roundRect(-2.4,-1.26,4.9,2.54,.34);ctx.fill();
 ctx.fillStyle='#211f20';for(const ax of [-1.34,1.08])for(const ay of [-1.15,.84])ctx.fillRect(ax,ay,.71,.3);
 ctx.fillStyle=colors[i];ctx.beginPath();ctx.roundRect(-2.15,-.94,4.30,1.88,.34);ctx.fill();
 ctx.fillStyle='#f8f2dcbc';ctx.fillRect(-2.0,-.116,4.02,.232);
 ctx.fillStyle='#293e48';ctx.beginPath();ctx.roundRect(-.77,-.74,1.69,1.48,.29);ctx.fill();
 ctx.fillStyle='#b9ccce';ctx.fillRect(-.54,-.54,1.23,.16);
 ctx.fillStyle='#fff7c0';ctx.fillRect(1.75,-.78,.42,.29);ctx.fillRect(1.75,.49,.42,.29);
 ctx.fillStyle='#e44734';ctx.fillRect(-2.18,-.76,.4,.32);ctx.fillRect(-2.18,.44,.4,.32);
 ctx.restore();
}
const minimapPaths=Object.values(route.legs).map(leg=>{
 const path=new Path2D();leg.centerline.forEach(({x,y},i)=>i?path.lineTo(x,y):path.moveTo(x,y));return path;
});
const drawArt=image=>ctx.drawImage(image,-70,-185,570,404);
function draw(){
 const bounds=canvas.getBoundingClientRect(), w=bounds.width,h=bounds.height;
 const d=Math.min(2,devicePixelRatio);if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);}
 ctx.setTransform(d,0,0,d,0,0);ctx.fillStyle='#9b6e53';ctx.fillRect(0,0,w,h);
 const a=heat.actors.A,b=heat.actors.B,p=a.chassis;
 const zoom=Math.max(2,Math.min(7,Math.min(h/66,w/94)));
 ctx.save();ctx.translate(w*.5,h*.52);ctx.scale(zoom,zoom);ctx.translate(-p.x,-p.y);drawArt(art[0]);
 [a,b].forEach((v,i)=>{if((v.z??0)<2)vehicle(v,i);});
 drawArt(art[1]);
 [a,b].forEach((v,i)=>{if((v.z??0)>=2)vehicle(v,i);});ctx.restore();
 const miniW=Math.min(150,w*.28), miniH=miniW*404/570,z=miniW/570;
 ctx.fillStyle='#151a20ed';ctx.fillRect(w-miniW-13,8,miniW+5,miniH+5);
 ctx.save();ctx.translate(w-miniW-10+70*z,10+185*z);ctx.scale(z,z);
 ctx.lineCap='round';ctx.lineJoin='round';ctx.lineWidth=1.6/z;
 minimapPaths.forEach((v,i)=>{ctx.strokeStyle=i===0?'#84c1c1':'#d6b468';ctx.stroke(v);});
 [a,b].forEach((v,i)=>{ctx.beginPath();ctx.fillStyle=colors[i];ctx.arc(v.chassis.x,v.chassis.y,3/z,0,Math.PI*2);ctx.fill();});ctx.restore();
}
const time=x=>{if(x==null)return '—';const s=x/60;return Math.floor(s/60)+':'+(s%60).toFixed(2).padStart(5,'0');};
function report(now){
 const r=heat.race,t=r.lastTick;
 const line=r.pilots.map(p=>{const a=heat.actors[p.id];return [p.id==='A'?(en?'YOU':'TÚ'):'CPU',p.status==='dnf'?(en?'Retired':'Abandono'):time(p.finishTick??t),p.completedLegs+'/2',Math.round(heat.speed(a.chassis)*3.6),p.crossoverTick!=null?'P1 '+time(p.crossoverTick):''];});
 const s=$('#chrono');if(s.dataset.lines!==JSON.stringify(line)){s.dataset.lines=JSON.stringify(line);s.replaceChildren(...line.map((l,i)=>{
   const row=document.createElement('div');row.className='chrono-row';row.style.setProperty('--seat',colors[i]);
   for(const [j,label] of l.entries()){const c=document.createElement(j===1?'strong':'span');c.textContent=label+(j===3?' km/h':'');row.appendChild(c);}
   return row;
 }));}
 const done=r.result, banner=$('#phase'), detail=$('#result-detail');let caption;
 banner.dataset.phase=done?'result':r.phase;detail.hidden=!done;
 if(done){const ranked=done.order.map(p=>(p.id==='A'?(en?'You':'Tú'):'CPU')+' '+(p.elapsedMs==null?'—':(p.elapsedMs/1000).toFixed(2)+' s')).join('  ·  ');
   if(detail.textContent!==ranked)detail.textContent=ranked;
 }
 if(r.phase==='grid')caption=(en?'Shared start in ':'Salida conjunta en ')+Math.max(1,Math.ceil((ready-now)/1000));
 else if(done)caption=done.kind==='winner'?(done.winner==='A'?(en?'Winner: ':'Gana ')+(auto?'QA A':(en?'you':'tu coche')):(en?'CPU wins':'Gana CPU')):done.kind==='tie'?(en?'Tie':'Empate'):(en?'No winner':'Duelo sin vencedor');
 else if(r.pilots.some(p=>p.status==='finished'||p.status==='dnf'))caption=(en?'Waiting for the other driver':'Esperando al otro piloto');
 else caption=auto?'QA · DOS PILOTOS AUTOMÁTICOS':(en?'BOTH LANES · TWO PASSES':'DOS CARRILES · DOS PASADAS');
 if(banner.textContent!==caption)banner.textContent=caption;
}
function frame(now){
 if(signal?.aborted)return;
 if(heat.race.phase==='grid'&&now>=ready){heat.release();lag=0;last=now;}
 if(heat.race.phase==='racing'){
   lag+=Math.min(.2,Math.max(0,(now-last)/1000));
   while(lag>=dt){heat.step(auto?null:input());lag-=dt;}
 }
 last=now;draw();report(now);raf=requestAnimationFrame(frame);
}
signal?.addEventListener('abort',()=>{clear();cancelAnimationFrame(raf);heat?.world.shutdown();heat=null;if(qaProbe)delete qaProbe.session;},{once:true});
restart();raf=requestAnimationFrame(frame);
if(qaProbe)qaProbe.session={snapshot:()=>({race:heat.race,actors:humans.map(id=>{
 const a=heat.actors[id];return {x:a.chassis.x,y:a.chassis.y,yaw:a.chassis.scene.car.rotation,vx:a.chassis.body.velocity.x,vy:a.chassis.body.velocity.y,z:a.z,wall:a.wallContacts,bridges:a.bridge,dist:a.distanceM};}),controls:input(),arcade:humans.every(id=>heat.actors[id].chassis.body instanceof Phaser.Physics.Arcade.Body)}),
advance:(n,controls)=>{for(let i=0;i<Math.min(n,10000);i++)heat.step(controls);draw();report(performance.now());}};

}

