import { METERS_PER_PX } from '../cars/speedUnits.js';

const binSize=12/METERS_PER_PX;
const binId=(x,y)=>x+':'+y;
const indexByVenue=new WeakMap();

// Index every material, not just dirt. The paved apron must win over the
// nearest gravel where the two meet. Never change ribbon widths or station IDs.
function indexedMaterial(venue){
 let lanes=indexByVenue.get(venue);
 if(lanes)return lanes;
 lanes={};
 for(const [id,path] of Object.entries(venue.paths)){
  const bins=new Map();
  for(let i=1;i<path.length;i++){
   const a=path[i-1],b=path[i],dx=b.x-a.x,dy=b.y-a.y,len2=dx*dx+dy*dy;
   if(len2<1e-8)continue;
   const seg={a,b,dx,dy,len2};
   const half=Math.max(a.width,b.width)/2;
   for(let x=Math.floor((Math.min(a.x,b.x)-half)/binSize);x<=Math.floor((Math.max(a.x,b.x)+half)/binSize);x++)
    for(let y=Math.floor((Math.min(a.y,b.y)-half)/binSize);y<=Math.floor((Math.max(a.y,b.y)+half)/binSize);y++){
     const key=binId(x,y),bin=bins.get(key);
     if(bin)bin.push(seg);else bins.set(key,[seg]);
    }
  }
  lanes[id]=bins;
 }
 indexByVenue.set(venue,lanes);
 return lanes;
}

export function jinamarMaterialAt(venue,clock,x,y){
 if(!clock?.seat||!Number.isFinite(x)||!Number.isFinite(y))return null;
 const lane=clock.passes===0?clock.seat.firstLaneId:clock.seat.returnLaneId;
 const bin=indexedMaterial(venue)[lane]?.get(binId(Math.floor(x/binSize),Math.floor(y/binSize)));
 let distance=Infinity,material=null;
 for(const {a,b,dx,dy,len2} of bin??[]){
  const t=Math.max(0,Math.min(1,((x-a.x)*dx+(y-a.y)*dy)/len2));
  const d=(x-a.x-dx*t)**2+(y-a.y-dy*t)**2;
  const half=(a.width+(b.width-a.width)*t)/2;
  if(d<=half*half&&d<=distance){distance=d;material=t>=1?b.surface:a.surface;}
 }
 return material;
}

const tileSize=2048;
const blend=(a,b,t)=>a+(b-a)*t;
const mix=(a,b,t)=>({x:blend(a.x,b.x,t),y:blend(a.y,b.y,t)});
const outsideDeck=(a,b,deck)=>!deck||
 Math.max(a.x,b.x)<deck.x||Math.min(a.x,b.x)>deck.x+deck.width||
 Math.max(a.y,b.y)<deck.y||Math.min(a.y,b.y)>deck.y+deck.height;
let serial=0;

// Same centerline and surface boundaries as handling. Bake modest grains,
// compacted wheel lines and tonal variation once at scene entry; no per-frame
// texture work and no effects on route art or bridge compositing.
export function mountJinamarDirtDetail(scene,venue,deck,device=globalThis.navigator){
 // The transparent overlay is deliberately half-res on constrained devices:
 // thirteen 256² canvases are ~3.25 MiB, before the matching GPU textures.
 const compact=/Android|iPad|iPhone|iPod/.test(device?.userAgent||'')||
  (device?.platform==='MacIntel'&&device?.maxTouchPoints>1);
 const rasterScale=compact?.125:.25;
 const prefix='jinamar-dirt-detail-'+(++serial)+'-',tiles=new Map(),unavailable=new Set();
 let seed=0x65b12ac3;
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 function context(tx,ty){
  const key=prefix+binId(tx,ty);
  if(unavailable.has(key))return null;
  let tile=tiles.get(key);
  if(!tile){
   const texture=scene.textures.createCanvas(key,tileSize*rasterScale,tileSize*rasterScale);
   const ctx=texture?.getContext?.();
   if(!ctx){
    unavailable.add(key);
    if(texture&&scene.textures.exists(key))scene.textures.remove(key);
    return null;
   }
   ctx.setTransform(rasterScale,0,0,rasterScale,-tx*tileSize*rasterScale,-ty*tileSize*rasterScale);
   tile={key,tx,ty,texture,ctx};tiles.set(key,tile);
  }
  return tile.ctx;
 }
 for(const path of Object.values(venue.paths)){
  for(let i=1;i<path.length;i++){
   const a=path[i-1],b=path[i],dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy);
   if(a.surface!=='gravel'||length<1||!outsideDeck(a,b,deck))continue;
   const nx=-dy/length,ny=dx/length;
   const edge=(p,f)=>({x:p.x+nx*p.width*f,y:p.y+ny*p.width*f});
   const quad=(f,g)=>[edge(a,f),edge(a,g),edge(b,g),edge(b,f)];
   const min=Math.max(a.width,b.width)*.42;
   const wear=.1+.09*rand();
   const marks=[];
   for(let j=0;j<Math.ceil(length/4.5);j++){
    const f=(rand()-.5)*.8;
    marks.push({p:mix(edge(a,f),edge(b,f),rand()),r:1.75+rand()*2.2,light:rand()>.45});
   }
   for(let tx=Math.floor((Math.min(a.x,b.x)-min)/tileSize);tx<=Math.floor((Math.max(a.x,b.x)+min)/tileSize);tx++)
    for(let ty=Math.floor((Math.min(a.y,b.y)-min)/tileSize);ty<=Math.floor((Math.max(a.y,b.y)+min)/tileSize);ty++){
     const ctx=context(tx,ty);
     if(!ctx)continue;
     function fill(color,pts){
      ctx.fillStyle=color;ctx.beginPath();
      ctx.moveTo(pts[0].x,pts[0].y);for(const q of pts.slice(1))ctx.lineTo(q.x,q.y);
      ctx.closePath();ctx.fill();
     }
     fill('rgba(179,122,65,.24)',quad(-.42,.42));
     fill('rgba(102,65,41,'+wear+')',quad(-.26,-.14));
     fill('rgba(102,65,41,'+wear+')',quad(.14,.26));
     for(const m of marks){
      ctx.fillStyle=m.light?'rgba(234,197,143,.46)':'rgba(72,49,35,.44)';
      ctx.beginPath();ctx.arc(m.p.x,m.p.y,m.r,0,Math.PI*2);ctx.fill();
     }
    }
  }
 }
 for(const tile of tiles.values()){
  tile.texture.refresh();
  tile.sprite=scene.add.image(tile.tx*tileSize,tile.ty*tileSize,tile.key)
   .setOrigin(0,0).setDisplaySize(tileSize,tileSize).setDepth(8.15);
  scene.uiCam?.ignore?.(tile.sprite);
 }
 function dispose(){
  scene.events.off('shutdown',dispose);
  scene.events.off('destroy',dispose);
  for(const tile of tiles.values()){
   tile.sprite.destroy();
   if(scene.textures.exists(tile.key))scene.textures.remove(tile.key);
  }
  tiles.clear();
 }
 scene.events.once('shutdown',dispose);
 scene.events.once('destroy',dispose);
}
