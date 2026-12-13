import {jinamarSceneryPlan as plan} from './nativeSceneryManifest.js';
import {getJinamarVenue} from './nativeVenueData.js';
import {formatRaceResultTime as format} from '../ui/raceResultTime.js';
import {resultPortrait} from '../ui/raceResultsPresentation.js';
import './storyAiReplay.css';

const colors=['#ffc084','#7bdceb'];
const el=(tag,copy='',cls='')=>{const n=document.createElement(tag);n.textContent=copy;n.className=cls;return n;};
const load=url=>new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=reject;img.src=url;});
function sample(frames,ms){
 let lo=0,hi=frames.length-1;
 while(lo+1<hi){const mid=(lo+hi)>>1;if(frames[mid][0]<=ms)lo=mid;else hi=mid;}
 const a=frames[lo],b=frames[hi],k=Math.min(1,Math.max(0,(ms-a[0])/(b[0]-a[0]||1))),yaw=b[3]-a[3];
 return {x:a[1]+(b[1]-a[1])*k,y:a[2]+(b[2]-a[2])*k,yaw:a[3]+Math.atan2(Math.sin(yaw),Math.cos(yaw))*k,above:!!(k<.5?a[4]:b[4])};
}
export function openJinamarAiReplay({pilotA,pilotB,trace,onClose,lang='es'}={}){
 const riders=[pilotA,pilotB],T=(es,en)=>lang==='en'?en:es;
 if(!Array.isArray(trace?.runners)||trace.runners.length!==2||!trace.runners.every(r=>r?.frames?.length>=2&&Number.isFinite(r.timeMs))||riders.some(p=>!p?.name)||!plan)return null;
 const modal=el('dialog','','tdr-jin-replay'),header=el('header','','tdr-jin-tv-head'),intro=el('div'),title=el('h2','Jinámar');
 title.id='tdr-jin-replay-title';modal.setAttribute('aria-labelledby',title.id);
 intro.append(el('small',T('CARRERA DE CAMPEONES','RACE OF CHAMPIONS')),title);
 const badge=el('span',T('REPETICIÓN IA','AI REPLAY'),'tdr-jin-tv-replay');header.append(intro,badge);
 const button=label=>{const b=el('button',label);b.type='button';return b;};
 const back=button(T('‹ Volver al cuadro','‹ Back to bracket'));back.autofocus=true;header.append(back);
 const cameras=el('div','','tdr-jin-tv-cameras'),canvas=el('canvas');canvas.setAttribute('aria-hidden','true');
 cameras.append(canvas,...riders.map((_,i)=>el('span',T('CÁMARA ','CAMERA ')+(i+1),'tdr-jin-tv-camera')));
 const ctx=canvas.getContext('2d');if(!ctx)return null;
 const timing=el('div','','tdr-jin-replay-timing'),passLabel=T('Pasada','Pass');
 const cards=riders.map((p,i)=>{
  const row=el('div','','tdr-jin-replay-driver');row.style.setProperty('--lane',colors[i]);
  const time=el('time','—'),pass=el('small',passLabel+' 1/2'),driver=el('div');
  const portrait=resultPortrait({name:p.name,aiId:p.id});
  driver.append(pass,el('strong',p.name));row.append(portrait,driver,time);timing.append(row);return {time,pass,row};
 });
 const total=Math.max(...trace.times),pause=T('Pausa','Pause'),play=T('Reproducir','Play');
 const toolbar=el('div','','tdr-jin-replay-playback'),toggle=button(pause),speed=button('1×'),seek=el('input');
 seek.type='range';seek.min='0';seek.max=String(total);seek.value='0';seek.step='1';
 seek.setAttribute('aria-label',T('Posición de la repetición','Replay position'));toolbar.append(toggle,speed,seek);
 const status=el('p',T('Cargando el circuito…','Loading circuit…'),'tdr-jin-tv-status');status.setAttribute('role','status');
 modal.append(header,cameras,timing,status,toolbar);
 const art=getJinamarVenue().artFrame;
 let alive=true,active=true,raf=0,clock=0,previous=null,speedFactor=1,images=null;
 function paint(){
  const {width:w,height:h}=canvas.getBoundingClientRect(),d=Math.min(2,globalThis.devicePixelRatio||1);
  if(w<1||h<1||!images)return;
  const px=Math.round(w*d),py=Math.round(h*d);
  if(canvas.width!==px||canvas.height!==py){canvas.width=px;canvas.height=py;}
  ctx.setTransform(d,0,0,d,0,0);ctx.fillStyle='#0b1521';ctx.fillRect(0,0,w,h);
  const views=trace.runners.map(r=>sample(r.frames,Math.min(clock,r.timeMs)));
  const stack=globalThis.matchMedia('(orientation: portrait)').matches&&w<500,gap=2,vw=stack?w:(w-gap)/2,vh=stack?(h-gap)/2:h;
  const box=(image,r)=>ctx.drawImage(image,r.x,r.y,r.width,r.height);
  function car(p,i,zoom){
   ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.yaw);
   ctx.strokeStyle=colors[i];ctx.lineWidth=Math.max(2,1.3/zoom);ctx.strokeRect(-48,-24,96,48);
   if(images[2]){ctx.rotate(Math.PI/2);ctx.drawImage(images[2],-24,-48,48,96);}
   else{ctx.fillStyle=colors[i];ctx.fillRect(-42,-20,84,40);ctx.fillStyle='#192e43';ctx.fillRect(-6,-14,21,28);}
   ctx.restore();
  }
  views.forEach((v,i)=>{
   const x=stack?0:i*(vw+gap),y=stack?i*(vh+gap):0,zoom=Math.max(.10,Math.min(.34,vw/1170,vh/960));
   ctx.save();ctx.beginPath();ctx.rect(x,y,vw,vh);ctx.clip();ctx.fillStyle='#263a37';ctx.fillRect(x,y,vw,vh);
   ctx.translate(x+vw/2,y+vh/2);ctx.scale(zoom,zoom);ctx.translate(-v.x,-v.y);
   box(images[0],art);views.forEach((p,n)=>{if(!p.above)car(p,n,zoom);});
   if(images[1]&&plan.deck)box(images[1],plan.deck);
   views.forEach((p,n)=>{if(p.above)car(p,n,zoom);});ctx.restore();
   ctx.fillStyle=colors[i];ctx.fillRect(x,y,Math.min(33,vw),3);
  });
 }
 function render(){
  paint();seek.value=String(Math.round(clock));
  trace.runners.forEach((r,i)=>{
   const time=format(Math.round(Math.min(clock,r.timeMs))),pass=clock>=r.timeMs?T('Meta','Finish'):passLabel+' '+(clock>=r.splitMs?'2':'1')+'/2';
   if(cards[i].time.textContent!==time)cards[i].time.textContent=time;
   if(cards[i].pass.textContent!==pass)cards[i].pass.textContent=pass;
  });
  const winner=clock>=total?riders.find(p=>p.id===trace.winner):null;
  const gap=Math.abs(trace.times[0]-trace.times[1]);
  const result=winner?T('GANADOR · ','WINNER · ')+winner.name+'  /  +'+(gap/1000).toFixed(3)+' s':T('DOS PASADAS · MANGA SIMULADA','TWO PASSES · SIMULATED HEAT');
  if(images&&status.textContent!==result)status.textContent=result;
  const winId=winner?.id;for(let i=0;i<cards.length;i++){
   const won=String(winId===riders[i].id);if(cards[i].row.dataset.winner!==won)cards[i].row.dataset.winner=won;
  }
 }
 function tick(now){
  if(!alive||!modal.isConnected){dispose();return;}
  if(active&&previous!==null&&!document.hidden)clock=Math.min(total,clock+Math.min(100,now-previous)*speedFactor);
  if(clock>=total&&active){active=false;toggle.textContent=play;}
  previous=now;render();if(active)raf=requestAnimationFrame(tick);
 }
 function dispose(){if(!alive)return;alive=false;cancelAnimationFrame(raf);globalThis.removeEventListener('resize',render);modal.remove();onClose?.();}
 back.onclick=dispose;
 toggle.onclick=()=>{
  cancelAnimationFrame(raf);
  if(clock>=total){clock=0;active=true;}else active=!active;
  previous=null;toggle.textContent=active?pause:play;render();if(active)raf=requestAnimationFrame(tick);
 };
 seek.oninput=()=>{clock=Number(seek.value);previous=null;render();};
 speed.onclick=()=>{speedFactor=speedFactor===1?2:speedFactor===2?4:1;speed.textContent=speedFactor+'×';};
 modal.addEventListener('cancel',e=>{e.preventDefault();dispose();});modal.addEventListener('close',dispose);
 const controls=[toggle,seek,speed];controls.forEach(n=>{n.disabled=true;});
 document.body.append(modal);
 try{modal.showModal();}catch{dispose();return null;}
 Promise.all([load(plan.root+plan.overview),plan.deck?load(plan.root+plan.deck.file):null,
  load((import.meta.env.BASE_URL||'/')+'assets/skins/skin_helix_spark.webp').catch(()=>null)]).then(decoded=>{
  if(!alive)return;images=decoded;controls.forEach(n=>{n.disabled=false;});globalThis.addEventListener('resize',render);raf=requestAnimationFrame(tick);
 }).catch(()=>{if(alive)status.textContent=T('No se pudo cargar el gráfico del circuito.','Could not load the circuit artwork.');});
 return dispose;
}
