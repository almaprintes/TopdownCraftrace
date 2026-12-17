import {mountClassicIllustratedBackdrop} from './classicIllustratedBackdrop.js';
// The original procedural catalogue, not the current photographic or stock-car
// venues. Explicit while old layouts are being restored; no effect on future art.
export const LEGACY_CIRCUIT_IDS=Object.freeze([
  'chicane-vale','f1-baku','f1-imola','f1-jeddah','f1-melbourne','f1-miami',
  'f1-monte-carlo','f1-sakhir','f1-shanghai','forest-endurance',
  'offroad-raven-hollow','switchback-park','technical-ridge'
]);
const legacyIds=new Set(LEGACY_CIRCUIT_IDS);
export const isLegacyCircuit=id=>legacyIds.has(id);
const dirtTrack=id=>id==='offroad-raven-hollow';
const xy=p=>Array.isArray(p)?{x:p[0],y:p[1]}:p;
const mix=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
const inset=(edge,center,amount)=>{
  const distance=Math.hypot(center.x-edge.x,center.y-edge.y);
  return mix(edge,center,distance?Math.min(.4,amount/distance):1);
};
const dot=(a,b)=>a.x*b.x+a.y*b.y;
const diff=(a,b)=>({x:a.x-b.x,y:a.y-b.y});

export function ensureLegacyMaterial(scene,key){
  if(scene.textures.exists(key))return true;
  const id=scene.trackKey,palette=dirtTrack(id)?{
    grass:['#455535','#52613a'],off:['#676149','#6d664d'],asphalt:['#8b6b4d','#8f7050']
  }:{
    grass:id==='forest-endurance'?['#365743','#405f47']:['#426847','#4a714d'],
    off:['#536046','#59654c'],asphalt:['#434b56','#49515c']
  };
  if(!palette[key])return false;
  const size=256,tex=scene.textures.createCanvas(key,size,size);
  if(!tex)return false;
  const ctx=tex.getContext(),[base,shade]=palette[key];
  ctx.fillStyle=base;ctx.fillRect(0,0,size,size);
  if(key==='grass'&&!dirtTrack(id)){
    // Two pairs of mown bands; seamless with the same paint on the tile edges.
    ctx.fillStyle=shade;
    ctx.fillRect(0,32,size,64);ctx.fillRect(0,160,size,64);
  }
  let seed=383951^key.charCodeAt(0);
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(let i=0;i<1150;i++){
    const x=rand()*size,y=rand()*size,alpha=.023+rand()*.035;
    ctx.fillStyle=i%4?'rgba(0,0,0,'+alpha+')':'rgba(255,255,255,'+alpha+')';
    ctx.fillRect(x,y,1,1);
  }
  tex.refresh();
  return true;
}

export function legacyStripeSegments(geom,accept=()=>true){
  const center=geom?.center, count=center?.length??0;
  if(count<12||geom.left?.length!==count||geom.right?.length!==count)return [];
  const samples=center.map(xy);
  const lines=[];
  for(const [side,edges] of [[1,geom.left],[-1,geom.right]]){
    const road=edges.map(xy);
    const inside=road.map((p,i)=>inset(p,samples[i],5));
    const deeper=road.map((p,i)=>inset(p,samples[i],12));
    let distance=0;
    for(let i=0;i<count;i++){
      const j=(i+1)%count,p=samples[i],q=samples[j];
      const delta=diff(q,p),length=Math.hypot(delta.x,delta.y);
      distance+=length;
      // Do not paint the degenerate inner boundary when a narrow ribbon
      // folds back at an apex. Cut the decoration, never change the road.
      if(length<.1||dot(diff(inside[j],inside[i]),delta)<=0)continue;
      if(![inside[i],mix(inside[i],inside[j],.5),inside[j]].every(p=>accept(p.x,p.y)))continue;
      const before=samples[(i-9+count)%count],after=samples[(i+9)%count];
      const ia=diff(p,before),oa=diff(after,p);
      const turn=Math.atan2(ia.x*oa.y-ia.y*oa.x,dot(ia,oa));
      const curb=side*turn>.14&&[deeper[i],deeper[j]].every(p=>accept(p.x,p.y));
      lines.push({a:inside[i],b:inside[j],innerA:deeper[i],innerB:deeper[j],curb,band:Math.floor(distance/19)%2});
    }
  }
  return lines;
}
export function paintLegacyCircuitMarkings(scene){
  if(dirtTrack(scene.trackKey))return; // Preserve the dirt identity, not karting paint on gravel.
  const lines=legacyStripeSegments(scene.track?.geom,(x,y)=>scene._isOnTrack?.(x,y)===true);
  if(!lines.length)return;
  const graphics=scene.add.graphics().setDepth(11.34).setScrollFactor(1);
  scene.uiCam?.ignore?.(graphics);
  for(const s of lines){
    if(!s.curb)continue;
    graphics.fillStyle(s.band?0xce403c:0xedeee9,1);
    graphics.fillPoints([s.a,s.b,s.innerB,s.innerA],true);
  }
  graphics.lineStyle(2.4,0xf2f1e8,1);
  for(const s of lines)graphics.lineBetween(s.a.x,s.a.y,s.b.x,s.b.y);
  scene._edgeProbe=graphics;
}

// Shallow ruts and scattered aggregate are drawn in the existing road
// Graphics. Sample each mark inside the same collision ribbon as the base.
function paintDirtRoad(road,geom){
  const count=geom.left.length;
  const edge=(i,f)=>mix(xy(geom.left[i]),xy(geom.right[i]),f);
  for(let i=0;i<count;i++){
    const j=(i+1)%count;
    const rut=(a,b)=>[edge(i,a),edge(i,b),edge(j,b),edge(j,a)];
    road.fillStyle(0x86552e,.32);
    road.fillPoints(rut(.22,.37),true);
    road.fillPoints(rut(.62,.77),true);
    const noise=(n)=>((Math.imul(i+1, 0x9e3779b1)>>>n)&255)/255;
    const f=.07+noise(4)*.86;
    const p=mix(edge(i,f),edge(j,f),.2+noise(15)*.6);
    road.fillStyle(i%3?0xe7bd85:0x684526,i%3?.38:.31);
    road.fillCircle(p.x,p.y,1+2*noise(22));
  }
}

// Rasterizing world-sized masked TileSprites on old tracks is costlier than
// the whole track's topology. Paint the asphalt quads once into one Graphics
// buffer, with no masks, textures or per-frame culling work. Physics still
// reads the original indexed quads.
export function mountLegacyCircuitGround(scene){
  const geom=scene.track?.geom;
  if(!geom?.cells?.size||!scene.worldW||!scene.worldH)return false;
  const dirt=dirtTrack(scene.trackKey),forest=scene.trackKey==='forest-endurance';
  const art=mountClassicIllustratedBackdrop(scene);
  const field=art||scene.add.graphics().setScrollFactor(1).setDepth(-90);
  if(!art){
    field.fillStyle(dirt?0x4c5937:forest?0x365743:0x426847,1);
    field.fillRect(0,0,scene.worldW,scene.worldH);
    if(!dirt){
      field.fillStyle(forest?0x3c5c46:0x496e4d,1);
      for(let y=72;y<scene.worldH;y+=144)
        field.fillRect(0,y,scene.worldW,Math.min(72,scene.worldH-y));
    }
  }
  const road=scene.add.graphics().setScrollFactor(1).setDepth(10);
  road.fillStyle(dirt?0xb38350:0x434b56,1);
  const seen=new Set();
  for(const cell of geom.cells.values())for(const poly of cell.polys){
    if(seen.has(poly))continue;
    seen.add(poly);
    road.fillPoints(poly.map(xy),true);
  }
  if(dirt)paintDirtRoad(road,geom);
  scene._legacyGroundObjects=[field,road];
  scene.uiCam?.ignore?.(scene._legacyGroundObjects);
  return true;
}
