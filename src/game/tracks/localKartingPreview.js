// Karting Tenerife Image Mode, PRIVATE DEV PREVIEW (this browser only).
// Never replace the public track or send its new geometry to public leaderboards.
import { readCanvasImage, normalizeCanvasImageBlob } from '../studio/imageCanvasProject.js';
import { shapeIsValid, sampleShapeEdge } from '../studio/trackShapeGeometry.js';
import { spawnUpstreamOfFinish } from './imageNativeDriving.js';
import {writeTrackStudioWorkingCopy,readTrackStudioWorkingCopies}
 from '../studio/trackStudioPreviewStorage.js';

export const LOCAL_KARTING_PREVIEW_KEY='karting-tenerife-studio';
export const LOCAL_STUDIO_VECTOR_PREVIEW_KEY='trackstudio-vector-director';
const STORAGE_KEY='tdr:trackstudio:karting-tenerife-preview-v1';
const VECTOR_STORAGE_KEY='tdr:trackstudio:vector-director-preview-v1';
const bounded=(n,max)=>Number.isFinite(Number(n))&&Number(n)>0&&Number(n)<=max;
const jsonCopy=value=>JSON.parse(JSON.stringify(value));
// Local TrackStudio test races use the car's factory visual and collision size.
const STOCK_PREVIEW_CAR_SCALE=1;

// DEV <=1.2.119 wrote 0.65 into both preview fields. Phaser uses that value
// for the sprite AND hitbox. Recover saved previews in memory only: never
// rewrite localStorage, IndexedDB, image pixels, author geometry or .tdrtrack.
function restoreStockPreviewCarScale(record){
  const track=record?.track;
  if(!track) return record;
  if(track.carScale===STOCK_PREVIEW_CAR_SCALE &&
     track.meta?.carScale===STOCK_PREVIEW_CAR_SCALE)return record;
  return {
    ...record,
    track:{
      ...track,
      carScale:STOCK_PREVIEW_CAR_SCALE,
      meta:{...(track.meta||{}),carScale:STOCK_PREVIEW_CAR_SCALE}
    }
  };
}
/**
 * DEV 1.2.111–1.2.112 temporarily stored a THREE-times larger runtime world.
 * Roll those ephemeral previews back to the original image pixel coordinates
 * in memory, preserving the user's saved .tdrtrack and IndexedDB photograph.
 * The next ▶ PROBAR JUEGO save writes native (v1) coordinates again.
 */
function restoreNativePixels(record){
  if(record?.version!==2)return record;
  const track=record.track,scale=Number(record.worldScale||track?.imageWorldScale);
  const master=record.imageMeta;
  if(scale!==3||!master||track?.worldW!==master.width*scale||
     track?.worldH!==master.height*scale)return null;
  const t=jsonCopy(track),div=v=>Number.isFinite(v)?v/scale:v;
  const point=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)
    ? {...p,x:div(p.x),y:div(p.y)}:p;
  const gate=g=>g?{...g,a:point(g.a),b:point(g.b)}:g;
  t.worldW=master.width;t.worldH=master.height;
  for(const key of ['trackWidth','grassMargin','sampleStepPx','cellSize','shoulderPx']){
    if(Number.isFinite(t[key]))t[key]=div(t[key]);
  }
  t.centerline=t.centerline.map(p=>Array.isArray(p)
    ?p.map((v,i)=>i<=2&&Number.isFinite(v)?div(v):v)
    :{...point(p),...(Number.isFinite(p.width)?{width:div(p.width)}:{})});
  for(const side of ['leftEdge','rightEdge']){
    t.trackShape[side]=t.trackShape[side].map(p=>({
      ...point(p),handleIn:point(p.handleIn),handleOut:point(p.handleOut)
    }));
  }
  t.start=point(t.start);
  if(t.startLine)t.startLine=gate(t.startLine);
  if(t.finishLine)t.finishLine=gate(t.finishLine);
  if(t.finish)t.finish=gate(t.finish);
  if(Array.isArray(t.checkpoints))t.checkpoints=t.checkpoints.map(gate);
  if(t.grid){
    for(const key of ['rowSpacing','colOffset','backOffset'])
      if(Number.isFinite(t.grid[key]))t.grid[key]=div(t.grid[key]);
    if(Array.isArray(t.grid.slots))t.grid.slots=t.grid.slots.map(point);
  }
  delete t.imageWorldScale;
  if(t.meta)delete t.meta.imageWorldScale;
  return {version:1,imageId:record.imageId,imageMeta:jsonCopy(master),track:t};
}


export function getLocalKartingPreview(trackKey=LOCAL_KARTING_PREVIEW_KEY){
  const vector=trackKey===LOCAL_STUDIO_VECTOR_PREVIEW_KEY;
  if(!vector&&trackKey!==LOCAL_KARTING_PREVIEW_KEY)return null;
  const saved=readTrackStudioWorkingCopies(vector?VECTOR_STORAGE_KEY:STORAGE_KEY);
  for(const raw of saved){
    try{
      const stored=JSON.parse(raw);
      const p=restoreStockPreviewCarScale(vector?stored:restoreNativePixels(stored)),track=p?.track;
      if(!track||!Array.isArray(track.centerline)||track.centerline.length<20||
         !shapeIsValid(track.trackShape)||!bounded(track.worldW,8192)||
         !bounded(track.worldH,8192))continue;
      if(vector){
        if(p.previewKind!=='director-vector'||p.imageId||p.imageMeta||
           track.id!==trackKey||track.key!==trackKey||
           track.meta?.source!=='trackstudio-director-vector'||track.meta?.renderMode)continue;
      }else if(!p.imageId||track.worldW!==p.imageMeta?.width||
         track.worldH!==p.imageMeta?.height)continue;
      return p;
    }catch{/* A corrupt session record must not hide a good local preview. */}
  }
  return null;
}

export function makeKartingPreviewRecord(editor,gameTrack,{vectorOnly=false}={}){
  if(!vectorOnly&&!editor?.imageCanvas?.imageId)throw Error('El proyecto no tiene imagen maestra');
  if(!shapeIsValid(editor?.trackShape) || !shapeIsValid(gameTrack?.trackShape))
    throw Error('Primero convierte la centerline en pista editable');
  if(!editor.isClosed || !gameTrack.closed)throw Error('Este modo es para un circuito cerrado');
  if(!bounded(gameTrack.worldW,8192)||!bounded(gameTrack.worldH,8192))
    throw Error('Las dimensiones de la pista no son válidas');
  if(!vectorOnly&&(gameTrack.worldW!==editor.imageCanvas.width ||
      gameTrack.worldH!==editor.imageCanvas.height))
    throw Error('Las dimensiones de pista e imagen no coinciden');
  if(!Array.isArray(gameTrack.centerline)||gameTrack.centerline.length<20)
    throw Error('La centerline no está completa');
  if(!gameTrack.finishLine?.a||!gameTrack.finishLine?.b)
    throw Error('Configura la meta antes de probar el circuito');
  const first=gameTrack.centerline[0],next=gameTrack.centerline[1],
    theta=Math.atan2(next.y-first.y,next.x-first.x);
  if(!Number.isFinite(theta))throw Error('El punto inicial de la pista es inválido');
  const beforeFinish=spawnUpstreamOfFinish(gameTrack.centerline,gameTrack.finishLine,65);
  const start=beforeFinish||{x:first.x,y:first.y,r:theta};
  const previewKey=vectorOnly?LOCAL_STUDIO_VECTOR_PREVIEW_KEY:LOCAL_KARTING_PREVIEW_KEY;
  const meta={...(gameTrack.meta||{})};
  if(vectorOnly){
    // Imported JSON may carry metadata from a photo-native environment.
    // The vector preview must not impersonate an absent decoded photo.
    delete meta.renderMode;
    delete meta.imageNative;
  }
  const track={
    ...jsonCopy(gameTrack),
    id:previewKey,key:previewKey,
    name:String(gameTrack.name||'CIRCUITO').trim().slice(0,64)+
      (vectorOnly?' · REALIZADOR TÉCNICO DEV':' · TRACKSTUDIO DEV'),
    category:vectorOnly?'Circuito / Prueba técnica DEV':'Karting / DEV local',
    carScale:STOCK_PREVIEW_CAR_SCALE,
    start:{x:start.x,y:start.y,r:start.r},
    closed:true,raceType:'circuit',raceDirection:'forward',
    grid:null,checkpointMode:'authored',
    meta:{...meta,localPreview:true,carScale:STOCK_PREVIEW_CAR_SCALE,
      source:vectorOnly?'trackstudio-director-vector':'trackstudio-image-native'}
  };
  if(vectorOnly)
    return {version:1,previewKind:'director-vector',imageId:null,imageMeta:null,track};
  const imageId=editor.imageCanvas.imageId;
  return {version:1,imageId,imageMeta:jsonCopy(editor.imageCanvas),track};
}

export async function installKartingPreview(scene,{allowVectorOnly=false}={}){
  const editor=scene._getProjectData(),meta=scene._exportToGameTrack();
  const vectorOnly=allowVectorOnly&&!editor?.imageCanvas?.imageId;
  const record=makeKartingPreviewRecord(editor,meta,{vectorOnly});
  if(!vectorOnly){
    const stored=await readCanvasImage(record.imageId);
    if(!stored?.blob)throw Error('Imagen no encontrada: vuelve a importar el .tdrtrack');
    const img=await normalizeCanvasImageBlob(stored.blob,record.imageMeta);
    if(img.nested) {
      const {saveCanvasImage}=await import('../studio/imageCanvasProject.js');
      await saveCanvasImage(record.imageId,img.blob,record.imageMeta);
    }
  }
  // Last mutating step: never overwrite a working photo preview on failure.
  writeTrackStudioWorkingCopy(vectorOnly?VECTOR_STORAGE_KEY:STORAGE_KEY,JSON.stringify(record));
  return record;
}

function toRowSpans(edge,worldH){
  const pts=sampleShapeEdge(edge,true,14);
  const rowCount=Math.ceil(worldH)+1;
  const buckets=Array.from({length:rowCount},()=>[]);
  for(let i=0;i<pts.length;i++){
    const p=pts[i],q=pts[(i+1)%pts.length];
    if(!Number.isFinite(p.x)||!Number.isFinite(q.x)||!Number.isFinite(p.y)||!Number.isFinite(q.y)||
       Math.abs(p.y-q.y)<1e-6)continue;
    const lo=Math.max(0,Math.ceil(Math.min(p.y,q.y)-.5)),
          hi=Math.min(rowCount-1,Math.ceil(Math.max(p.y,q.y)-.5)-1);
    for(let y=lo;y<=hi;y++){
      const at=y+.5;
      if(at>=Math.min(p.y,q.y)&&at<Math.max(p.y,q.y))
        buckets[y].push(p.x+(at-p.y)*(q.x-p.x)/(q.y-p.y));
    }
  }
  buckets.forEach(b=>b.sort((a,b)=>a-b));
  return buckets;
}
function inside(row,x){
  let lo=0,hi=row?.length||0;
  while(lo<hi){const mid=(lo+hi)>>1;if(row[mid]<x)lo=mid+1;else hi=mid;}
  return !!(lo%2);
}
export function makeKartingShapeMask(shape,worldW,worldH){
  if(!shapeIsValid(shape)||!shape.closed)throw Error('Se requiere forma cerrada válida');
  const a=toRowSpans(shape.leftEdge,worldH),b=toRowSpans(shape.rightEdge,worldH);
  return {
    isOnTrack(x,y){
      if(!Number.isFinite(x)||!Number.isFinite(y)||x<0||x>=worldW||y<0||y>=worldH)return false;
      const row=Math.max(0,Math.min(a.length-1,Math.floor(y)));
      return inside(a[row],x)!==inside(b[row],x);
    },
    isGrass(x,y){
      return Number.isFinite(x)&&Number.isFinite(y)&&x>=0&&y>=0&&x<worldW&&y<worldH&&
        !this.isOnTrack(x,y);
    }
  };
}

// DEV technical camera: show the actual authored Bézier edges, never pretend
// the centerline ribbon matches the user's painted asphalt. One draw per race,
// not one canvas per frame. Cars/guide lines render over these boundaries.
export function mountKartingVectorTrackOutline(scene){
  if(scene?.trackKey!==LOCAL_STUDIO_VECTOR_PREVIEW_KEY)return null;
  const track=getLocalKartingPreview(scene.trackKey)?.track;
  if(!track||!shapeIsValid(track.trackShape))return null;
  const layer=scene.add.graphics().setDepth(14);
  const stroke=(edge,color)=>{
    const pts=sampleShapeEdge(edge,true,12);
    if(pts.length<3)return;
    layer.lineStyle(3,color,.95);
    layer.beginPath();
    layer.moveTo(pts[0].x,pts[0].y);
    for(let i=1;i<pts.length;i++)layer.lineTo(pts[i].x,pts[i].y);
    layer.closePath();layer.strokePath();
  };
  stroke(track.trackShape.leftEdge,0x36e5ef);
  stroke(track.trackShape.rightEdge,0xffc34d);
  scene.uiCam?.ignore?.(layer);
  scene.events.once('shutdown',()=>layer.destroy());
  return layer;
}

export function applyKartingPreviewPhysics(scene){
  const saved=getLocalKartingPreview(scene.trackKey);
  if(!saved)return false;
  const mask=makeKartingShapeMask(saved.track.trackShape,saved.track.worldW,saved.track.worldH);
  scene._tdrStudioMask=mask;
  scene._isOnTrack=(x,y)=>mask.isOnTrack(x,y);
  const original=scene._isInBand;
  scene._isInBand=(band,x,y)=>band===scene.track?.geom?.grass
    ?mask.isGrass(x,y)
    :typeof original==='function'&&original.call(scene,band,x,y);
  return true;
}
// The master image is the entire visual environment. The only retained
// race objects are logical gates, physics and the player's car/HUD.
export function clearImageNativeTrackOverlays(scene,{keepStageMarks=false}={}) {
  // Clean up a runtime beauty pass that may have been created before the
  // photograph finished decoding. Its geometry-mask road sits at depth 10.35
  // and otherwise paints over the hand-edited photographic asphalt.
  const pass=scene._exactRuntimeBeautyPass;
  if(pass){
    for(const obj of pass.masked||[])try{obj?.clearMask?.(false);}catch{}
    for(const obj of pass.objects||[])try{obj?.destroy?.();}catch{}
    try{pass.mask?.destroy?.();}catch{}
    try{pass.gfx?.destroy?.();}catch{}
    scene._exactRuntimeBeautyPass=null;
  }
  // Defensive cleanup: old Karting-specific layers could already have
  // placed sprites during a prior async load. The user PNG is the full scene.
  for (const layer of [
    '_ktPaddock', '_ktStructures', '_ktDenseVegetation',
    '_circuitEnvironment', '_authoredEnvironmentObjects'
  ]) {
    const objects=scene[layer];
    if (Array.isArray(objects)) for (const obj of objects) {
      try { obj?.destroy?.(); } catch {}
    }
    scene[layer]=[];
  }
  scene._authoredSurfaceZones=[];
  // No procedural track graphics may survive above the baked photo.
  // Their geometry is used by race timing/physics, not by these GameObjects.
  // The authored image already includes kerbs, finish paint and road edges.
  for (const name of [
    '_shoulderLeft','_shoulderRight','_curbOuter','_curbInner',
    '_borderLeft','_borderRight','_iosStageAsphalt',
    // Any procedural passes that may have survived an interrupted load.
    '_semiSimBrakeMarks','_environmentEdgeWear','_materialEdgeWear',
    // Premium longitudinal paint is a separate pass, unrelated to RaceScene's
    // legacy border/piano objects. Without these, kerbs stay doubled on iPhone.
    '_longitudinalAsphaltWear','_premiumShoulder','_edgeProbe','_cornerCurbs',
    'finishGfx','cpGfx','finishLineDebug','startLineDebug','gridDebug',
    'finishIntegratedGfx','cp1IntegratedGfx','cp2IntegratedGfx'
  ]) {
    if(keepStageMarks&&['finishGfx','cpGfx','startLineDebug'].includes(name))continue;
    try { scene[name]?.destroy?.(); } catch {}
    scene[name]=null;
  }
  // Sector UI remains active; its older paint-flash hook becomes a no-op.
  scene._flashSectorMarker=()=>{};
}

