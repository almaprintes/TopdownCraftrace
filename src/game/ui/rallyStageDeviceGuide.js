// The iPhone's stage guide has its own tiny 2D surface, outside the Phaser HUD
// and its clipping/compositing stack. It never writes to the race or storage.
import {stageDockStyle,STAGE_ARROW_VISUAL_STYLE,mountStageGuideDistance,updateStageGuideDistance,bindStageGuideDock} from './rallyGuideDock.js';
const SIZE=192;
const cssColor=n=>'#'+n.toString(16).padStart(6,'0');
export const isIosStageDevice=()=>{
  const n=globalThis.navigator;
  return /iPhone|iPad|iPod/i.test(n?.userAgent||'')||(n?.platform==='MacIntel'&&n?.maxTouchPoints>1);
};
export function mountStageDeviceGuide(doc,hud=null){
  if(!doc?.body)return null;
  const root=doc.createElement('div'),bitmap=doc.createElement('canvas'),fallback=doc.createElement('img'),label=doc.createElement('small');
  root.setAttribute('data-rally-arrow','');root.setAttribute('data-tdr-race-ui','1');root.setAttribute('data-rally-device-guide','1');
  root.setAttribute('role','status');root.setAttribute('aria-label','Copiloto');
  // No transform, percent-sized SVG, camera matrix, or HUD-parent overflow.
  root.style.cssText=stageDockStyle(true);
  bitmap.width=bitmap.height=SIZE;
  bitmap.style.cssText='display:block;'+STAGE_ARROW_VISUAL_STYLE;
  fallback.alt='';fallback.style.cssText='display:none;'+STAGE_ARROW_VISUAL_STYLE;
  label.style.cssText='display:none;flex-shrink:0;background:#0b1524f0;border-radius:5px;padding:4px 6px;color:#b9d1e0;font:800 9px/11px system-ui,sans-serif;letter-spacing:.07em;text-align:center;white-space:nowrap';
  label.textContent='COPILOTO';const distance=mountStageGuideDistance(doc);
  root.append(bitmap,fallback,label,distance);doc.body.appendChild(root);
  const disposeDock=bindStageGuideDock(root,hud,true);
  let ctx=null;try{ctx=bitmap.getContext('2d',{alpha:true});}catch{}
  return {doc,root,bitmap,fallback,label,distance,disposeDock,ctx,renderer:null,state:null,status:null};
}
function show(view,state,renderer){
  if(view.root.isConnected===false)view.doc.body.appendChild(view.root);
  // A stale spectator/HUD visibility snapshot must not suppress live guidance.
  if(view.root.style.getPropertyValue('display')!=='flex'||view.root.style.getPropertyPriority('display')!=='important')
    view.root.style.setProperty('display','flex','important');
  if(view.root.style.getPropertyValue('visibility')!=='visible'||view.root.style.getPropertyPriority('visibility')!=='important')
    view.root.style.setProperty('visibility','visible','important');
  if(view.state!==state){view.root.setAttribute('data-rally-arrow-state',state);view.state=state;}
  if(view.renderer!==renderer){view.root.setAttribute('data-rally-arrow-renderer',renderer);view.renderer=renderer;}
}
export function hideStageDeviceGuide(view){
  if(!view)return;
  if(view.root.style.getPropertyValue('display')!=='none'||view.root.style.getPropertyPriority('display')!=='important')
    view.root.style.setProperty('display','none','important');
  if(view.state!=='hidden'){view.root.setAttribute('data-rally-arrow-state','hidden');view.state='hidden';}
}
export function reportStageDeviceGuide(view,code){
  if(!view)return;
  if(view.status!==code){view.status=code;view.label.textContent='COPILOTO · '+code;view.label.style.display='block';view.bitmap.style.display='none';view.fallback.style.display='none';}
  updateStageGuideDistance(view,null,true);
  show(view,'diagnostic','none');
}
function paintBitmap(view,shape,color,presence){
  const ctx=view.ctx;if(!ctx)return false;
  const scale=SIZE/102;
  ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,SIZE,SIZE);
  ctx.setTransform(scale,0,0,scale,SIZE/2,SIZE/2);ctx.lineJoin='round';ctx.lineCap='round';
  for(const [width,ink,alpha] of [[29,cssColor(color),.05+presence*.24],[15+presence*3,'#101a22',.94],[9+presence*3,cssColor(color),1],[2,'#ffffff',.28]]){
    ctx.strokeStyle=ink;ctx.lineWidth=width;ctx.globalAlpha=alpha;ctx.beginPath();
    for(const points of [shape.line,shape.head]){
      ctx.moveTo(points[0].x,points[0].y);
      for(const p of points.slice(1))ctx.lineTo(p.x,p.y);
    }
    ctx.stroke();
  }
  ctx.globalAlpha=1;return true;
}
function paintFallback(view,shape,color,presence){
  const d=[shape.line,shape.head].map(points=>points.map((p,i)=>(i?'L':'M')+(p.x+51).toFixed(2)+' '+(p.y+51).toFixed(2)).join(' ')).join(' ');
  const c=cssColor(color);
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="102" height="102" viewBox="0 0 102 102"><g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="${d}" stroke="#101a22" stroke-width="${15+presence*3}"/><path d="${d}" stroke="${c}" stroke-width="${9+presence*3}"/></g></svg>`;
  view.fallback.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
}
export function paintStageDeviceGuide(view,shape,color,presence,state,meters=null){
  if(!view||!shape||!shape.line?.length||!shape.head?.length||![...shape.line,...shape.head].every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y))){reportStageDeviceGuide(view,'C03');return;}
  // No per-frame pixel readbacks. Repaint only when geometry or emphasis changes.
  const changed=view.shape!==shape||view.color!==color||view.presence!==presence||view.status!==null;
  if(changed){
    let drawn=false;try{drawn=paintBitmap(view,shape,color,presence);}catch{}
    if(!drawn){try{paintFallback(view,shape,color,presence);}catch{reportStageDeviceGuide(view,'C04');return;}}
    view.bitmap.style.display=drawn?'block':'none';view.fallback.style.display=drawn?'none':'block';
    view.shape=shape;view.color=color;view.presence=presence;view.status=null;view.label.textContent='COPILOTO';view.label.style.display='none';
    view.paintRenderer=drawn?'2d':'svg-image';
  }
  updateStageGuideDistance(view,meters);
  show(view,state,view.paintRenderer);
}

// Taken only when the player opens Pause, before any HUD is hidden. No remote
// transmission, per-frame readbacks, personal ID, or local save modification.
export function snapshotStageGuide(scene,adviceEnabled=true){
  const doc=globalThis.document,g=scene?._rallyPacenoteGuide,view=g?.device??g?.svg,root=view?.root;
  const image=g?.device?.bitmap??g?.svg?.canvas;
  let display=null,visibility=null,box=null,bitmapPixels=null,opacity=null;
  try{
    const css=root&&globalThis.getComputedStyle(root),r=root?.getBoundingClientRect();
    display=css?.display??null;visibility=css?.visibility??null;opacity=css?.opacity??null;
    if(r)box=[r.x,r.y,r.width,r.height].map(Math.round);
    if(g?.device?.ctx){const {data}=g.device.ctx.getImageData(0,0,g.device.bitmap.width,g.device.bitmap.height);bitmapPixels=0;for(let i=3;i<data.length;i+=4)if(data[i])bitmapPixels++;}
  }catch{}
  return JSON.stringify({version:doc?.querySelector('meta[name="tdr-dev-version"]')?.content??null,
    track:scene?.trackKey??null,advice:adviceEnabled,iosDetected:!!isIosStageDevice(),stagePhase:scene?._recalviProcedure?.phase??null,
    mode:scene?._tdrGameMode??null,timed:scene?.timing?.started===true,waiting:!!scene?._stageWaitingForStart,
    raceStarted:!!scene?._raceStarted,guide:!!g,kind:g?.kind??null,notes:g?.notes?.length??0,
    routeLength:g?.route?.length?Math.round(g.route.length):null,activeNote:g?.active?.enter??null,
    renderer:g?.device?.renderer??(g?.svg?'inline-svg':g?.arrow?'world':null),
    state:root?.getAttribute('data-rally-arrow-state')??null,connected:!!root?.isConnected,
    directBody:!!root&&root.parentNode===doc?.body,display,visibility,opacity,box,
    imageSize:image?[image.width?.baseVal?.value??image.width,image.height?.baseVal?.value??image.height]:null,
    bitmapPixels,mandatory:!!scene?._mandatoryStageTurnShowing,modal:!!scene?._devModalOpen,
    viewport:[globalThis.innerWidth??null,globalThis.innerHeight??null,globalThis.devicePixelRatio??null],
    standalone:globalThis.navigator?.standalone===true||globalThis.matchMedia?.('(display-mode: standalone)')?.matches===true
  },null,2);
}

