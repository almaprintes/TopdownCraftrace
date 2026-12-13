import {rallyOriginalPhotoUrl} from './rallyOriginalPhotoUrl.js';
import {makeIsoraTileWindow} from './isoraTileWindow.js';
import {createIsoraSceneryClient} from './isoraSceneryClient.js';
import {PHOTO_RALLY_STAGE_IDS,photoRallyAssetTrackId} from './rallyDrivingProfile.js';
const photoModules=import.meta.glob(['./library/rally-isora-*/photos.json','./library/rally-granadilla-*/photos.json','./library/rally-laguna-*/photos.json','./library/rally-adeje-*/photos.json','./library/rally-norte-*/photos.json','./library/rally-isla-*/photos.json'],{eager:true,import:'default'});

export function getIsoraPhotoManifest(trackId){
  if(!PHOTO_RALLY_STAGE_IDS.includes(trackId))return null;
  return photoModules['./library/'+trackId+'/photos.json']||null;
}
let sequence=0;
export const ISORA_PHOTO_TILE_LIMIT=6;

// Shared by the actual stage and the locked Track Studio reference. The
// viewport controls what downloads; never create a full-size map texture.
export function mountIsoraPhotoTiles(scene,{trackId,offset,view,ignoreCamera,depth=-100,onReady,style=null}){
  const photos=getIsoraPhotoManifest(trackId);
  if(!photos)return ()=>{};
  const assetId=photoRallyAssetTrackId(trackId);
  if(photos.assetStageId&&photos.assetStageId!==assetId)return ()=>{};
  const assetRoot=import.meta.env.BASE_URL+'assets/tracks/'+assetId+'/';
  // Baked illustration keeps the exact photo registration but removes the
  // real road's lateral mismatch and re-inks objects around the race ribbon.
  // Studio always displays the original photo for trace work.
  const artDir=style==='rally'&&!scene._isoraStudioTrack&&typeof photos.paintedDir==='string'&&/^[a-z0-9-]+$/.test(photos.paintedDir)
    ?photos.paintedDir+'/':'';

  const fallbackArtDir=artDir&&/^[a-z0-9-]+$/.test(photos.paintedFallbackDir||'')&&
    photos.paintedFallbackDir+'/'!==artDir?photos.paintedFallbackDir+'/':null;
  const id=++sequence, tiles=new Map();
  const controlTiles=scene._recalviProcedureSetup&&trackId==='rally-adeje-karting-club-tenerife-recalvi-short'
    ?[[2,-1,'control_2_-1.webp'],[4,0,'control_4_0.webp']]:[];
  const selectTiles=makeIsoraTileWindow(controlTiles.length?[...photos.tiles,...controlTiles]:photos.tiles,photos.size,offset);
  let active=true,last=-Infinity,lastLook=null;
  const scenery=artDir?null:(style==='rally'?createIsoraSceneryClient():null);
  function dispose(t){
    t.aborted=true;
    t.cancelPaint?.();
    if(t.image){t.image.onload=null;t.image.onerror=null;t.image.src='';}
    t.sprite?.destroy();
    if(scene.textures.exists(t.key))scene.textures.remove(t.key);
  }
  function load(ix,iy,path,rank){
    const key=`isora-${id}-${ix}-${iy}`;
    const t={key,image:new Image(),sprite:null,aborted:false,rank};
    function mount(scenic){
      if(!active||t.aborted)return;
      if(!scene.textures.exists(key)){
        if(scenic)scene.textures.addCanvas(key,scenic);
        else scene.textures.addImage(key,t.image);
      }
      scene.textures.get(key).setFilter(0); // LINEAR for the aerial image.
      t.sprite=scene.add.image(ix*photos.size+offset-.30,iy*photos.size+offset-.30,key)
        .setOrigin(0,0).setDisplaySize(photos.size+.60,photos.size+.60).setDepth(depth);
      ignoreCamera?.ignore(t.sprite);
      onReady?.(ix,iy,photos.size);
      t.image=null;
      t.cancelPaint=null;
    }
    t.image.onload=()=>{
      if(!active||t.aborted)return;
      if(scenery)t.cancelPaint=scenery.paint(t.image,mount,()=>t.rank);
      else mount(null);
    };
    const original=rallyOriginalPhotoUrl(assetRoot,path);
    if(original!==assetRoot+path)t.image.crossOrigin='anonymous';
    let useOriginal=!artDir,attemptedFallback=false;
    t.image.onerror=()=>{
      if(!active||t.aborted)return;
      if(!attemptedFallback&&fallbackArtDir){attemptedFallback=true;t.image.src=assetRoot+fallbackArtDir+path;return;}
      if(!useOriginal){useOriginal=true;t.image.src=original;return;}
      t.image=null;t.failedAt=performance.now();
    };
    t.image.src=artDir?assetRoot+artDir+path:original;
    return t;
  }
  function step(now){
    if(!active||now-last<90)return;
    last=now;
    const p=view();
    if(!p){
      for(const t of tiles.values())dispose(t);
      tiles.clear(); lastLook=null; return;
    }
    const {x,y,halfW,halfH}=p;
    if(![x,y,halfW,halfH].every(Number.isFinite))return;
    if(lastLook&&Math.abs(lastLook.x-x)<3&&Math.abs(lastLook.y-y)<3&&
      Math.abs(lastLook.halfW-halfW)<3&&Math.abs(lastLook.halfH-halfH)<3&&
      ![...tiles.values()].some(t=>t.failedAt))return;
    lastLook=p;
    const wanted=selectTiles(p,ISORA_PHOTO_TILE_LIMIT);
    const goal=new Set(wanted.map(e=>e.row[2]));
    for(const [key,t] of tiles){
      if(!goal.has(key)||(t.failedAt&&performance.now()-t.failedAt>2500)){
        dispose(t);tiles.delete(key);
      }
    }
    wanted.forEach(({row:[ix,iy,path]},rank)=>{
      const existing=tiles.get(path);
      if(existing)existing.rank=rank;
      else tiles.set(path,load(ix,iy,path,rank));
    });
  }
  function stop(){
    if(!active)return;
    active=false;
    scenery?.stop();
    scene.events.off('postupdate',step);
    scene.events.off('shutdown',stop);
    for(const t of tiles.values())dispose(t);
    tiles.clear();
  }
  scene.events.on('postupdate',step);
  scene.events.once('shutdown',stop);
  step(0);
  return stop;
}
