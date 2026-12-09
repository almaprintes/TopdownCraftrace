import {IS_PROD_BUILD} from '../buildTarget.js';
import {getIsoraPhotoManifest} from '../tracks/isoraPhotoTiles.js';
import {photoRallyAssetTrackId} from '../tracks/rallyDrivingProfile.js';
import {paintIsoraAsphaltOnCanvas} from '../tracks/isoraAsphalt.js';
import {buildWorldAtlasPlan,paintWorldAtlas,worldCaptureDimensions} from './raceWorldAtlas.js';

const MAX_OUTPUT_EDGE=8192;
const MAX_OUTPUT_PIXELS=48000000;
const ATLAS_MAX_EDGE=6144;
const ATLAS_MAX_PIXELS=12000000;
const TILE_SIZE=1536;
const REPLAY_MAX_EDGE=4096;

function pointXY(p){if(Array.isArray(p))return{x:Number(p[0]),y:Number(p[1])};return{x:Number(p?.x),y:Number(p?.y)};}
function safeName(value){return String(value||'track').trim().replace(/[^a-z0-9_-]+/gi,'_').replace(/^_+|_+$/g,'')||'track';}
function captureDimensions(scene,maxEdge,maxPixels){
  return worldCaptureDimensions(Number(scene?.worldW||scene?.track?.meta?.worldW),Number(scene?.worldH||scene?.track?.meta?.worldH),maxEdge,maxPixels);
}
function getStreamedRallyAtlas(scene,dimensions){
  if(IS_PROD_BUILD||!scene?._isoraBackdropActive)return null;
  const photos=getIsoraPhotoManifest(scene.trackKey),track=scene.track?.meta;
  const assetId=photoRallyAssetTrackId(scene.trackKey);
  if(!photos||!track||!scene.track?.geom||photos.assetStageId&&photos.assetStageId!==assetId)throw Error('Missing race atlas');
  const root=import.meta.env.BASE_URL+'assets/tracks/'+assetId+'/';
  return buildWorldAtlasPlan(photos,root,Number(track.meta?.photoWorldOffset)||0,dimensions,scene._isoraStudioTrack?'photo':'rally');
}
function makeProgress(kind){if(typeof document==='undefined')return{update:()=>{},remove:()=>{}};const root=document.createElement('div');root.dataset.tdrCaptureProgress='1';root.style.cssText='position:fixed;inset:0;z-index:2147483600;display:flex;align-items:center;justify-content:center;background:rgba(4,10,18,.80);color:#fff;font-family:system-ui,-apple-system,Segoe UI,sans-serif;pointer-events:none';root.innerHTML=`<div style="min-width:250px;padding:20px 24px;border:1px solid rgba(88,232,255,.45);border-radius:16px;background:#07101b;text-align:center;box-shadow:0 18px 50px rgba(0,0,0,.45)"><div style="font-size:14px;font-weight:900;letter-spacing:.10em">${kind==='technical'?'CAPTURA TÉCNICA':'CAPTURA MUNDO'}</div><div data-p style="margin-top:9px;font-size:12px;color:#9cc7dc">PREPARANDO · 0%</div></div>`;document.body.appendChild(root);return{update:(value,label='GENERANDO')=>{const p=root.querySelector('[data-p]');if(p)p.textContent=`${label} · ${Math.max(0,Math.min(100,Math.round(Number(value)||0)))}%`;},fail:()=>{const p=root.querySelector('[data-p]');if(p){p.textContent='No se pudo completar el mapa. Vuelve a intentarlo.';p.setAttribute('role','status');}},remove:()=>{try{root.remove();}catch{}}};}
function setVisible(obj,value){try{obj?.setVisible?.(value);}catch{try{obj.visible=value;}catch{}}}
function temporarilyHideCaptureUi(scene){const changed=[];const hide=obj=>{if(!obj||obj.visible===false)return;changed.push(obj);setVisible(obj,false);};for(const obj of scene?.children?.list||[]){const sx=Number(obj?.scrollFactorX),sy=Number(obj?.scrollFactorY);if(sx===0&&sy===0)hide(obj);}hide(scene?.cpGfx);hide(scene?.gridDebug);hide(scene?.finishLineDebug);hide(scene?._touchDbg);return()=>{for(const obj of changed)setVisible(obj,true);};}
function temporarilyHideReplayDynamics(scene){const changed=[];const hide=obj=>{if(!obj||obj.visible===false)return;changed.push(obj);setVisible(obj,false);};hide(scene?.car);hide(scene?.carBody);hide(scene?.carRig);for(const ai of scene?.gridCars||[]){hide(ai?.body);hide(ai?.rig);}hide(scene?._ghostSprite);hide(scene?._replayCar);return()=>{for(const obj of changed)setVisible(obj,true);};}
function carVisualMetrics(scene){const rig=scene?.carRig;const child=rig?.list?.find?.(item=>Number(item?.displayWidth)>0&&Number(item?.displayHeight)>0);return{width:Number(child?.displayWidth)||Number(scene?.car?.displayWidth)||0,height:Number(child?.displayHeight)||Number(scene?.car?.displayHeight)||0,rotation:Number(child?.rotation)||0};}
function snapshotTexture(rt){return new Promise((resolve,reject)=>{try{rt.snapshot(image=>image?resolve(image):reject(new Error('Empty render snapshot')),'image/png',1);}catch(err){reject(err);}});}
function canvasBlob(canvas){return new Promise((resolve,reject)=>{try{canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('PNG encoder returned no data')),'image/png');}catch(err){reject(err);}});}
function deliverBlob(blob,name){const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;a.rel='noopener';a.style.display='none';document.body.appendChild(a);try{a.click();}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}}
function tracePolyline(ctx,points){let started=false;for(const raw of points||[]){const p=pointXY(raw);if(!Number.isFinite(p.x)||!Number.isFinite(p.y))continue;if(!started){ctx.moveTo(p.x,p.y);started=true;}else ctx.lineTo(p.x,p.y);}return started;}
function drawGate(ctx,gate,color,width){if(!gate?.a||!gate?.b)return;const a=pointXY(gate.a),b=pointXY(gate.b);if(![a.x,a.y,b.x,b.y].every(Number.isFinite))return;ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();}
function drawTechnicalOverlay(ctx,scene,scale){const meta=scene?.track?.meta||{};ctx.save();ctx.scale(scale,scale);ctx.lineCap='round';ctx.lineJoin='round';const lineW=Math.max(3,5/Math.max(.1,scale));const cl=Array.isArray(meta.centerline)?meta.centerline:(Array.isArray(scene?.centerlinePoints)?scene.centerlinePoints:[]);if(cl.length>1){ctx.strokeStyle='#00eaff';ctx.lineWidth=lineW;ctx.shadowColor='rgba(0,0,0,.85)';ctx.shadowBlur=Math.max(2,3/scale);ctx.beginPath();if(tracePolyline(ctx,cl))ctx.stroke();ctx.shadowBlur=0;}const finish=meta.finishLine||meta.finish;drawGate(ctx,finish,'#ffffff',Math.max(lineW*1.35,6/scale));let checkpoints=[];if(scene?.checkpoints&&typeof scene.checkpoints==='object')checkpoints=Object.values(scene.checkpoints);else if(Array.isArray(meta.checkpoints))checkpoints=meta.checkpoints;const colors=['#ffd400','#38ff75','#ff7a3d','#d86cff'];checkpoints.forEach((gate,i)=>drawGate(ctx,gate,colors[i%colors.length],Math.max(lineW,5/scale)));ctx.strokeStyle='rgba(255,255,255,.55)';ctx.lineWidth=Math.max(1,2/scale);ctx.setLineDash([12/scale,8/scale]);ctx.strokeRect(1/scale,1/scale,Math.max(0,(Number(scene.worldW)||0)-2/scale),Math.max(0,(Number(scene.worldH)||0)-2/scale));ctx.restore();}
function cleanupRaceDom(){if(typeof document==='undefined')return;try{document.querySelectorAll('[data-tdr-capture-progress="1"]').forEach(node=>node.remove?.());}catch{}}
async function renderSceneWorldToCanvas(scene,{maxEdge=MAX_OUTPUT_EDGE,maxPixels=MAX_OUTPUT_PIXELS,hideDynamics=false,onProgress}={}){
  if(typeof document==='undefined')throw new Error('Capture requires a browser document');
  const streamed=!IS_PROD_BUILD&&scene?._isoraBackdropActive;
  const dimensions=captureDimensions(scene,streamed?Math.min(maxEdge,ATLAS_MAX_EDGE):maxEdge,streamed?Math.min(maxPixels,ATLAS_MAX_PIXELS):maxPixels);
  const {worldW,worldH,scale,outW,outH}=dimensions;
  const atlas=getStreamedRallyAtlas(scene,dimensions);
  const canvas=document.createElement('canvas');
  canvas.width=outW;canvas.height=outH;
  const ctx=canvas.getContext('2d',{alpha:false});
  if(!ctx)throw new Error('Unable to create output canvas');
  ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
  ctx.fillStyle=atlas?'#414538':'#0b1020';
  ctx.fillRect(0,0,outW,outH);
  if(atlas){
    const controller=new AbortController();
    const abort=()=>controller.abort();
    scene.events?.once?.('shutdown',abort);
    try{
      await paintWorldAtlas(ctx,atlas,dimensions,{signal:controller.signal,onProgress});
      paintIsoraAsphaltOnCanvas(ctx,scene.track.geom,scene.track.meta,scale);
    }finally{scene.events?.off?.('shutdown',abort);}
  }else{
    // Keep the existing renderer for static image-native and closed circuits.
    const restoreUi=temporarilyHideCaptureUi(scene),restoreDynamics=hideDynamics?temporarilyHideReplayDynamics(scene):()=>{};
    try{
      try{scene.children?.depthSort?.();}catch{}
      const cols=Math.ceil(worldW/TILE_SIZE),rows=Math.ceil(worldH/TILE_SIZE);
      for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
        const x=col*TILE_SIZE,y=row*TILE_SIZE,w=Math.min(TILE_SIZE,worldW-x),h=Math.min(TILE_SIZE,worldH-y);
        const rt=scene.make.renderTexture({x:0,y:0,width:w,height:h,add:false});
        try{
          rt.draw(scene.children,-x,-y);
          const image=await snapshotTexture(rt);
          const dx=Math.round(x*scale),dy=Math.round(y*scale);
          const dw=Math.round((x+w)*scale)-dx,dh=Math.round((y+h)*scale)-dy;
          if(dw>0&&dh>0)ctx.drawImage(image,0,0,w,h,dx,dy,dw,dh);
        }finally{try{rt.destroy();}catch{}}
        onProgress?.(row*cols+col+1,rows*cols);
        await new Promise(resolve=>setTimeout(resolve,0));
      }
    }finally{try{restoreDynamics();}catch{}try{restoreUi();}catch{}}
  }
  return {canvas,width:outW,height:outH,scale,worldW,worldH};
}

async function renderWholeWorld(scene,technical){
  if(typeof document==='undefined')throw new Error('Capture requires a browser document');
  if(scene?._tdrRaceCaptureBusy)return null;
  scene._tdrRaceCaptureBusy=true;
  const progress=makeProgress(technical?'technical':'world');
  let failed=false;
  try{
    progress.update(5,'PREPARANDO');
    const result=await renderSceneWorldToCanvas(scene,{onProgress:(count,total)=>progress.update(5+83*count/total)});
    if(technical){
      progress.update(92,'DIBUJANDO GUÍAS');
      drawTechnicalOverlay(result.canvas.getContext('2d'),scene,result.scale);
    }
    progress.update(96,'CODIFICANDO PNG');
    const blob=await canvasBlob(result.canvas);
    const track=safeName(scene?.trackKey||scene?.track?.meta?.id||'track');
    const stamp=new Date().toISOString().replace(/[:.]/g,'-');
    deliverBlob(blob,`tdr_${track}_${technical?'technical':'world'}_${result.width}x${result.height}_${stamp}.png`);
    progress.update(100,'PNG LISTO');
    return {width:result.width,height:result.height,scale:result.scale,bytes:blob.size};
  }catch(error){
    if(error?.name==='AbortError')return null;
    console.warn('[race-capture] unable to finish the whole map',error);
    failed=true;
    progress.fail?.();
    await new Promise(resolve=>setTimeout(resolve,2400));
    return null;
  }finally{scene._tdrRaceCaptureBusy=false;setTimeout(()=>progress.remove(),failed?0:250);}
}
async function cacheReplayWorld(scene){if(typeof window==='undefined'||!scene)return null;const trackKey=String(scene?.trackKey||scene?.track?.meta?.id||'track01');window.__tdrReplayWorldCache=window.__tdrReplayWorldCache||{};const existing=window.__tdrReplayWorldCache[trackKey];if(existing?.canvas)return existing;if(scene._tdrReplayWorldCapturePromise)return scene._tdrReplayWorldCapturePromise;scene._tdrReplayWorldCapturePromise=(async()=>{try{const carVisual=carVisualMetrics(scene);const result=await renderSceneWorldToCanvas(scene,{maxEdge:REPLAY_MAX_EDGE,maxPixels:12000000,hideDynamics:true});const entry={trackKey,canvas:result.canvas,scale:result.scale,width:result.width,height:result.height,worldW:result.worldW,worldH:result.worldH,carVisual,capturedAt:Date.now()};window.__tdrReplayWorldCache[trackKey]=entry;return entry;}catch(err){console.warn('[race-replay-world] capture failed',err);return null;}finally{scene._tdrReplayWorldCapturePromise=null;}})();return scene._tdrReplayWorldCapturePromise;}
export function installRaceCaptureRuntime(RaceSceneClass){const proto=RaceSceneClass?.prototype;if(!proto||proto.__tdrRaceCaptureInstalled)return;proto.exportCaptureWorld=function(){return renderWholeWorld(this,false);};proto.exportTechnicalCapture=function(){return renderWholeWorld(this,true);};proto.cacheReplayWorldSnapshot=function(){return cacheReplayWorld(this);};const originalCreate=proto.create;proto.create=function(...args){const result=originalCreate?.apply(this,args);this.events?.once?.('shutdown',()=>{cleanupRaceDom();});this.events?.once?.('destroy',()=>{cleanupRaceDom();});return result;};proto.__tdrRaceCaptureInstalled=true;}
