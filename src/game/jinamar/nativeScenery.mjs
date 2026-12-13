// Display-only: this artist-authored layer never queries or overrides surface,
// collision geometry, gates, camera limits, vehicle handling or track scale.
const ROOT='assets/tracks/jinamar-historico-v1/painted-v1/';
const groundDepth=8;
const deckDepth=37;
// iOS online: at most 24 MiB of detailed GPU textures and one pending decode.
const iosOnlineDetailBudget=Object.freeze({resident:6,pending:1,maxDimension:1024});
const edge=.45; // overlap adjoining GPU quads by less than one world pixel
const imageFile=f=>typeof f==='string'&&/^[a-z0-9][a-z0-9-]*\.webp$/.test(f);
const finite=v=>typeof v==='number'&&Number.isFinite(v);
let run=0;

export function makeJinamarSceneryPlan(raw,base){
  const n=raw?.size,rows=raw?.tiles;
  if(!Number.isInteger(n)||n<800||n>3000||!Array.isArray(rows)||!rows.length||
     !imageFile(raw?.overview)||rows.length>128)return null;
  const seen=new Set(),tiles=[];
  for(const [ix,iy,file] of rows){
    if(![ix,iy].every(x=>Number.isInteger(x)&&x>=0&&x<=24)||!imageFile(file)||seen.has(ix+','+iy))return null;
    seen.add(ix+','+iy);
    tiles.push({file,x:ix*n,y:iy*n,width:n,height:n,id:ix+'-'+iy});
  }
  const deck=raw.deck;
  if(deck&&(!imageFile(deck.file)||![deck.x,deck.y,deck.width,deck.height].every(finite)||
     deck.x<0||deck.y<0||deck.width<=0||deck.height<=0))return null;
  return {version:String(raw.version||'v1'),tiles,overview:raw.overview,deck,
    decodeLimit:1408,root:base+ROOT};
}

export const useCompactJinamarOnlineArt=(online,device=globalThis.navigator)=>!!online&&
  (/iPad|iPhone|iPod/.test(device?.userAgent||'')||
    (device?.platform==='MacIntel'&&device?.maxTouchPoints>1));

export function nearbyJinamarTiles(tiles,{x,y,halfW,halfH},limit=12){
  if(![x,y,halfW,halfH].every(finite))return [];
  const visible=[],prefetch=[];
  for(const tile of tiles){
    const dx=Math.abs(tile.x+tile.width/2-x)-tile.width/2;
    const dy=Math.abs(tile.y+tile.height/2-y)-tile.height/2;
    const d=Math.hypot(Math.max(0,dx),Math.max(0,dy));
    const q={tile,d};
    if(dx<halfW+12&&dy<halfH+12)visible.push(q);
    else if(d<Math.max(halfW,halfH)+850)prefetch.push(q);
  }
  const cap=Math.min(limit,Math.max(6,visible.length+1));
  return [...visible.sort((a,b)=>a.d-b.d),...prefetch.sort((a,b)=>a.d-b.d)].slice(0,cap).map(q=>q.tile);
}
const key=(plan,file)=>'jinamar-painted-'+plan.version+'-'+file;
export function queueJinamarScenery(scene,plan){
  if(!plan)return;
  // A small ready-to-display overview guarantees a consistent material
  // under the moving viewport even if a high-resolution tile is late.
  for(const file of [plan.overview,plan.deck?.file]){
    if(file&&!scene.textures.exists(key(plan,file)))scene.load.image(key(plan,file),plan.root+file);
  }
}
export function jinamarSceneryAvailable(scene,plan){
  return !!plan&&scene.textures.exists(key(plan,plan.overview));
}
export function mountJinamarScenery(scene,plan,{iosOnline=false}={}){
  if(!jinamarSceneryAvailable(scene,plan))return null;
  const id=++run,entries=new Map(),fixed=[];
  const budget=iosOnline?iosOnlineDetailBudget:null;
  const renderer=scene.game?.renderer;
  const gl=renderer?.gl;
  const textureLimit=budget?Math.min(plan.decodeLimit,budget.maxDimension,gl?.getParameter(gl.MAX_TEXTURE_SIZE)||budget.maxDimension):plan.decodeLimit;
  let alive=true,last=-Infinity;
  const add=(texture,x,y,w,h,depth)=>{
    const sprite=scene.add.image(x,y,texture).setOrigin(0,0).setDisplaySize(w,h).setDepth(depth);
    scene.uiCam?.ignore?.(sprite);
    return sprite;
  };
  const art=scene._jinamarDuel?.artFrame;
  if(!art)return null;
  fixed.push(add(key(plan,plan.overview),art.x,art.y,art.width,art.height,groundDepth-.5));
  if(plan.deck&&scene.textures.exists(key(plan,plan.deck.file))){
    const d=plan.deck;
    scene._jinamarDeck=add(key(plan,d.file),d.x,d.y,d.width,d.height,deckDepth);
    fixed.push(scene._jinamarDeck);
  }
  function dispose(t){
    if(t.image){t.image.onload=null;t.image.onerror=null;t.image.removeAttribute('src');}
    t.sprite?.destroy();
    if(scene.textures.exists(t.key))scene.textures.remove(t.key);
  }
  function load(rect){
    const texture='jinamar-hd-'+id+'-'+rect.id;
    const img=new Image(),t={key:texture,image:img,rect,sprite:null,retryAt:0,started:performance.now()};
    entries.set(rect.id,t);
    img.decoding='async';
    const fail=()=>{t.retryAt=performance.now()+2400;t.image=null;};
    img.onerror=fail;
    img.onload=()=>{
      if(!alive||entries.get(rect.id)!==t)return;
      if(renderer?.contextLost||!img.naturalWidth||!img.naturalHeight||img.naturalWidth>textureLimit||img.naturalHeight>textureLimit){fail();return;}
      try {
        if(!scene.textures.addImage(texture,img)){fail();return;}
        t.sprite=add(texture,rect.x-edge,rect.y-edge,rect.width+2*edge,rect.height+2*edge,groundDepth);
      } catch {
        if(scene.textures.exists(texture))scene.textures.remove(texture);
        fail();
        return;
      }
      t.image=null;
    };
    img.src=plan.root+rect.file;
  }
  function step(now){
    if(!alive||renderer?.contextLost||now-last<90)return;
    last=now;
    const camera=scene.cameras?.main,car=scene.carBody;
    if(!camera||!car)return;
    const zoom=Math.max(.65,camera.zoom||1);
    const center=camera.worldView;
    const x=center?.width>1?center.centerX:car.x,y=center?.height>1?center.centerY:car.y;
    const wanted=nearbyJinamarTiles(plan.tiles,{x,y,halfW:camera.width/(2*zoom),halfH:camera.height/(2*zoom)},budget?.resident);
    const keys=new Set(wanted.map(t=>t.id)),at=performance.now();
    for(const [k,t] of entries)if(!keys.has(k)||(t.retryAt&&t.retryAt<at)||(budget&&t.image&&at-t.started>8000)){
      dispose(t);entries.delete(k);
    }
    let pending=budget?[...entries.values()].filter(t=>t.image).length:0;
    for(const t of wanted){
      if(budget&&pending>=budget.pending)break;
      if(!entries.has(t.id)){load(t);pending++;}
    }
  }
  function stop(){
    if(!alive)return;
    alive=false;
    scene.events.off('postupdate',step);
    scene.events.off('destroy',stop);
    scene.events.off('shutdown',stop);
    for(const t of entries.values())dispose(t);
    entries.clear();
    for(const sprite of fixed)sprite.destroy();
    for(const file of [plan.overview,plan.deck?.file])
      if(file&&scene.textures.exists(key(plan,file)))scene.textures.remove(key(plan,file));
    scene._jinamarDeck=null;
  }
  scene.events.on('postupdate',step);
  step(0);
  scene.events.once('destroy',stop);
  scene.events.once('shutdown',stop);
  return {stop,tiles:entries};
}
