import {rallyOriginalPhotoUrl} from '../tracks/rallyOriginalPhotoUrl.js';
const ATLAS_WORKERS=4;
const TILE_TIMEOUT_MS=14000;
const cleanDirectory=value=>typeof value==='string'&&/^[a-z0-9-]+$/.test(value)?value+'/':'';
const noAbort=()=>new DOMException('World capture cancelled','AbortError');

export function worldCaptureDimensions(worldW,worldH,maxEdge,maxPixels){
  const w=Math.max(1,Math.round(Number.isFinite(worldW)?worldW:1));
  const h=Math.max(1,Math.round(Number.isFinite(worldH)?worldH:1));
  const scale=Math.min(1,maxEdge/Math.max(w,h),Math.sqrt(maxPixels/(w*h)));
  const outW=Math.max(1,Math.floor(w*scale)),outH=Math.max(1,Math.floor(h*scale));
  return {worldW:w,worldH:h,scale,outW,outH};
}

export function buildWorldAtlasPlan(photos,assetRoot,offset,{worldW,worldH},style='rally'){
  if(!Number.isFinite(photos?.size)||photos.size<=0||!Array.isArray(photos.tiles))throw Error('Missing capture atlas');
  const paint=style==='rally'?cleanDirectory(photos.paintedDir):'';
  const fallback=paint?cleanDirectory(photos.paintedFallbackDir):'';
  const folders=[...new Set([paint,...(fallback?[fallback]:[]),''])];
  const tiles=[];
  const occupied=new Set();
  for(const [ix,iy,path] of photos.tiles){
    if(!Number.isInteger(ix)||!Number.isInteger(iy)||typeof path!=='string'||!/^[a-z0-9_.-]+\.webp$/i.test(path))throw Error('Invalid capture tile');
    const x=ix*photos.size+offset,y=iy*photos.size+offset,size=photos.size;
    if(x>=worldW||y>=worldH||x+size<=0||y+size<=0)continue;
    const key=`${ix}:${iy}`;
    if(occupied.has(key))throw Error('Duplicate capture tile');
    occupied.add(key);
    tiles.push({x,y,size,urls:folders.map(dir=>dir?assetRoot+dir+path:rallyOriginalPhotoUrl(assetRoot,path))});
  }
  if(!tiles.length)throw Error('Empty capture atlas');
  return tiles;
}

async function loadTileImage(url,signal){
  if(signal?.aborted)throw noAbort();
  const controller=new AbortController();
  const abort=()=>controller.abort();
  signal?.addEventListener('abort',abort,{once:true});
  const timer=setTimeout(abort,TILE_TIMEOUT_MS);
  try{
    const response=await fetch(url,{signal:controller.signal});
    if(!response.ok)throw Error('Missing capture tile: '+response.status);
    const blob=await response.blob();
    if(typeof createImageBitmap==='function'){
      try{
        const bitmap=await createImageBitmap(blob);
        if(controller.signal.aborted){bitmap.close();throw noAbort();}
        return {image:bitmap,dispose:()=>bitmap.close()};
      }catch(error){if(controller.signal.aborted)throw error;}
    }
    const local=URL.createObjectURL(blob),image=new Image();
    try{
      await new Promise((resolve,reject)=>{
        const clear=()=>{controller.signal.removeEventListener('abort',cancel);image.onload=image.onerror=null;};
        const cancel=()=>{clear();image.src='';reject(noAbort());};
        controller.signal.addEventListener('abort',cancel,{once:true});
        image.onload=()=>{clear();resolve();};
        image.onerror=()=>{clear();reject(Error('Unreadable capture tile'));};
        if(controller.signal.aborted)cancel();else image.src=local;
      });
      return {image,dispose:()=>{image.src='';URL.revokeObjectURL(local);}};
    }catch(error){URL.revokeObjectURL(local);throw error;}
  }finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
}

export async function paintWorldAtlas(ctx,plan,dimensions,{signal,onProgress,load=loadTileImage}={}){
  const {scale,outW,outH}=dimensions;
  let next=0,painted=0;
  let failure=null;
  async function drawTiles(){
    while(!failure&&next<plan.length&&!signal?.aborted){
      const tile=plan[next++];
      let resource;
      for(const url of tile.urls){
        if(signal?.aborted)break;
        try{resource=await load(url,signal);break;}catch{/* try the same tile from the fallback atlas */}
      }
      if(!resource){if(!signal?.aborted)failure=Error('A world capture tile could not be loaded');return;}
      try{
        if(signal?.aborted||failure)return;
        // Match neighbouring pixels at exact common boundaries; missing
        // tiles outside the authored atlas are left as neutral scenery.
        const x=Math.round(tile.x*scale),y=Math.round(tile.y*scale);
        const w=Math.round((tile.x+tile.size)*scale)-x;
        const h=Math.round((tile.y+tile.size)*scale)-y;
        if(w>0&&h>0&&x<outW&&y<outH&&x+w>0&&y+h>0)ctx.drawImage(resource.image,x,y,w,h);
        onProgress?.(++painted,plan.length);
      }catch(error){failure=error;}
      finally{resource.dispose();}
    }
  }
  await Promise.all(Array.from({length:Math.min(ATLAS_WORKERS,plan.length)},drawTiles));
  if(signal?.aborted)throw noAbort();
  if(failure||painted!==plan.length)throw failure||Error('World capture is incomplete');
  return painted;
}
