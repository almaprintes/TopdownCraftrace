import { createTrackEnvironment } from '../tracks/environmentRegistry.js';
import {isPhotoRallyStage,photoRallyAssetTrackId} from '../tracks/rallyDrivingProfile.js';
import {paintIsoraTemporaryBarrier} from '../tracks/isoraStageObstacles.js';
import {physicalCircuitId} from '../tracks/trackReverseVariant.js';
import { isImageNativeTrackScene } from '../tracks/imageNativeTrackIdentity.js';
import {scaleKartingCanariasEnvironment} from '../tracks/kartingCanariasWorldScale.js';
import {scaleAtlanticoEnvironment} from '../tracks/atlanticoWorldScale.js';
import { pathPoint, pathLength } from '../environment/EditableSpline.js';
import { sampleCollisionLine } from '../environment/CollisionPenGeometry.js';
import { buildColliderSpatialIndex, nearbyColliders } from '../performance/colliderSpatialIndex.js';
import {compileCollisionZone,resolveCollisionZone} from '../environment/FreehandCollisionZones.js';
import { installRaceCaptureRuntime } from './raceCaptureRuntime.js';
import { campaignAssetUrl, TAS_DEFAULT_CAMPAIGN } from '../advertising/trackAdvertising.js';
import {normalizedCanopyZones} from '../environment/canopyOcclusionGeometry.js';

const BASE=import.meta.env.BASE_URL||'/';
const MATERIAL_TYPES=['asphalt','grass','offroad'];
const MATERIAL_DIR={asphalt:'materials/asphalt-pbr',grass:'materials/grass',offroad:'materials/offroad'};

function normalizeTrackKey(value){return String(value||'').trim().toLowerCase().replace(/_/g,'-');}
export function envFor(scene){
  const raceKey=normalizeTrackKey(scene?.trackKey);
  const physicalKey=normalizeTrackKey(physicalCircuitId(raceKey));
  // Las previsualizaciones locales siguen aisladas. El Karting Tenerife
  // fotográfico OFICIAL sí admite nuevas decoraciones/guardarraíles desde
  // Environment Studio, en coordenadas exactas del fondo, sin tocar la foto.
  // Official photo-native circuits and stages load only their own authored world-space collision data.
  // Keep local TrackStudio previews isolated from the published environment registry.
  if(isPhotoRallyStage(physicalKey)){
    const direct=scene?._isoraStudioTrack||scene?._testMode?null:createTrackEnvironment(physicalKey);
    const atlasId=photoRallyAssetTrackId(physicalKey);
    // Shared, virtually identical coordinates: reuse only real roadside geometry,
    // never copy official timing rules or transient stage chicanes.
    if(!direct&&atlasId!==physicalKey&&!scene?._isoraStudioTrack&&!scene?._testMode){
      const inherited=createTrackEnvironment(atlasId);
      if(inherited)return {...inherited,trackId:physicalKey,
        collisionZones:(inherited.collisionZones||[]).filter(x=>x.appearance!=='rally-chicane'&&!x.approximation)};
    }
    return direct;
  }
  if(isImageNativeTrackScene(scene)&&!['karting-tenerife','santa-cruz','karting-americas','karting-canarias','karting-canarias-4096','rally-arafo-los-loros'].includes(physicalKey)&&physicalKey!=='siete-picos'&&physicalKey!=='karting-canarias-narrow70'&&physicalKey!=='circuito-atlantico')return null;
  const narrow=physicalKey==='karting-canarias-narrow70';
  // Phaser reuses the same RaceScene instance. Before its base create()
  // replaces scene.track, that object can still describe the PREVIOUS circuit.
  // Never infer an environment from scene.track or its meta here: otherwise
  // playing Canarias 4096 then switching to Tenerife/Americas can install
  // Canarias walls for one race, and a restart appears to fix the collisions.
  // The freshly resolved scene.trackKey (set in init) is authoritative for
  // preload AND create. The selected 4096 circuit has its own race key.
  // Legacy narrow70 explicitly reuses the old Canarias authored environment.
  const candidates=(narrow?['karting-canarias']:[physicalKey])
    .map(normalizeTrackKey).filter(Boolean);
  for(const key of candidates){
    const env=createTrackEnvironment(key);
    if(!env)continue;
    // Environment Studio exports are kept in original 2048x3072 photo pixels.
    // Project the new Canarias barriers into the same x2.5 world as its race
    // track and tiled background. Each registry fetch is a fresh clone.
    if(key==='circuito-atlantico'){
      // Only future author-painted collisions are wanted. The now-empty
      // original environment must not queue images, textures or material work.
      if(!(env.collisionLines?.length||env.collisionZones?.length||
           env.environment?.length||env.linearBarriers?.length||env.canopyZones?.length))return null;
      // New Studio exports already match the 70%-scaled photo in its canvas.
      // Preserve compatibility with external original-source-photo projects.
      return env.coordinateSpace==='race-world'?env:scaleAtlanticoEnvironment(env);
    }
    return key==='karting-canarias'&&(physicalKey==='karting-canarias'||narrow)
      ?scaleKartingCanariasEnvironment(env):env;
  }
  return null;
}
function textureKey(asset){return `race-env:${asset}`;}
function materialTextureKey(type,fileName){return `race-env-material:${type}:${String(fileName||'').replace(/[^a-z0-9_.-]+/gi,'_')}`;}
function materialUrl(type,fileName){return `${BASE}assets/${MATERIAL_DIR[type]}/${encodeURIComponent(String(fileName||''))}`;}
function materialConfig(env,type){const m=env?.materials?.[type];return m&&m.fileName?m:null;}
function ensureLoadingOverlay(scene){if(typeof document==='undefined')return null;let root=document.getElementById('tdr-track-loading');if(root)return root;root=document.createElement('div');root.id='tdr-track-loading';root.style.cssText='position:fixed;inset:0;z-index:999999;display:flex;align-items:center;justify-content:center;background:#07101b;color:#fff;font-family:system-ui,-apple-system,Segoe UI,sans-serif;letter-spacing:.12em;font-weight:800;pointer-events:auto;';root.innerHTML='<div style="text-align:center;padding:24px"><div data-title style="font-size:18px">CARGANDO CIRCUITO</div><div data-p style="margin-top:10px;font-size:12px;opacity:.75">0%</div></div>';document.body.appendChild(root);const update=(value)=>{const p=root.querySelector('[data-p]');if(p)p.textContent=`${Math.round((Number(value)||0)*100)}%`;};scene._tdrEnvLoadProgress=update;scene.load?.on?.('progress',update);return root;}
function showLoadingFailure(scene,missing=[]){const root=ensureLoadingOverlay(scene);if(!root)return;const title=root.querySelector('[data-title]'),status=root.querySelector('[data-p]');if(title)title.textContent='ERROR CARGANDO CIRCUITO';if(status){status.style.letterSpacing='normal';status.textContent=missing.length?'Faltan recursos del circuito. Vuelve a intentarlo.':'No se pudo preparar el circuito. Vuelve a intentarlo.';}}
function removeLoadingOverlay(scene){try{if(scene?._tdrEnvLoadProgress)scene.load?.off?.('progress',scene._tdrEnvLoadProgress);}catch{}scene._tdrEnvLoadProgress=null;try{document.getElementById('tdr-track-loading')?.remove?.();}catch{}}
function preloadEnvironment(scene,env){if(!env)return;ensureLoadingOverlay(scene);const assets=new Map();for(const item of env.environment||[])if(item?.asset&&item?.path)assets.set(item.asset,item.path);for(const barrier of env.linearBarriers||[])if(barrier?.asset&&barrier?.path)assets.set(barrier.asset,barrier.path);scene._tdrExpectedEnvironmentTextures=[...assets.keys()].map(textureKey);for(const [asset,path] of assets){const key=textureKey(asset);if(scene.textures?.exists?.(key))continue;scene.load.image(key,`${BASE}assets/${path}`);}const campaign=env?.advertising?.campaign||TAS_DEFAULT_CAMPAIGN;scene._tdrExpectedAdvertisingTextures=[];for(const slot of env?.advertising?.slots||[]){const type=String(slot?.type||'').toUpperCase();if(!type)continue;const key=`race-ad:${campaign}:${type}`;if(scene._tdrExpectedAdvertisingTextures.some(x=>x.key===key))continue;const file=`${type.toLowerCase()}.svg`;scene._tdrExpectedAdvertisingTextures.push({key,type,campaign});if(!scene.textures?.exists?.(key))scene.load.image(key,campaignAssetUrl(campaign,type,file));}scene._tdrExpectedMaterialTextures=[];for(const type of MATERIAL_TYPES){const cfg=materialConfig(env,type);if(!cfg)continue;const key=materialTextureKey(type,cfg.fileName);scene._tdrExpectedMaterialTextures.push({type,key,fileName:cfg.fileName});if(!scene.textures?.exists?.(key))scene.load.image(key,materialUrl(type,cfg.fileName));}}
function missingEnvironmentTextures(scene){return (scene?._tdrExpectedEnvironmentTextures||[]).filter(key=>!scene.textures?.exists?.(key));}
function xy(pt){return Array.isArray(pt)?{x:Number(pt[0]),y:Number(pt[1])}:{x:Number(pt?.x),y:Number(pt?.y)};}
function buildRibbonMask(scene,kind){const geom=scene?.track?.geom;if(!geom)return null;const left=kind==='grass'?geom?.grass?.left:geom?.left;const right=kind==='grass'?geom?.grass?.right:geom?.right;const count=Math.min(left?.length||0,right?.length||0);if(count<3)return null;const gfx=scene.add.graphics().setDepth(-10000).setScrollFactor(1);gfx.fillStyle(0xffffff,1);let quads=0;for(let i=0;i<count;i++){const j=(i+1)%count,l0=xy(left[i]),r0=xy(right[i]),r1=xy(right[j]),l1=xy(left[j]);if(![l0,r0,r1,l1].every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)))continue;gfx.fillPoints([l0,r0,r1,l1],true);quads++;}if(!quads){gfx.destroy();return null;}gfx.setVisible(false);scene.uiCam?.ignore?.(gfx);return{gfx,mask:gfx.createGeometryMask()};}
function applyMaterialScale(scene,sprite,key,cfg){const src=scene.textures?.get?.(key)?.getSourceImage?.();const repeat=Math.max(64,Number(cfg?.repeat)||512);sprite.tileScaleX=repeat/Math.max(1,Number(src?.width)||512);sprite.tileScaleY=repeat/Math.max(1,Number(src?.height)||512);const b=Math.max(.5,Math.min(1.5,Number(cfg?.brightness)||1)),c=Math.round(255*Math.min(1,b));sprite.setTint((c<<16)|(c<<8)|c);}
function spawnStudioMaterials(scene,env){const worldW=Math.max(1,Number(scene?.worldW)||Number(scene?.track?.meta?.worldW)||1),worldH=Math.max(1,Number(scene?.worldH)||Number(scene?.track?.meta?.worldH)||1);const objects=[],masks=[];let active=0;for(const type of MATERIAL_TYPES){const cfg=materialConfig(env,type);if(!cfg)continue;const key=materialTextureKey(type,cfg.fileName);if(!scene.textures?.exists?.(key)){console.warn(`[race-materials] ${type} unavailable`,cfg.fileName);continue;}let bundle=null;if(type!=='offroad')bundle=buildRibbonMask(scene,type);if(type!=='offroad'&&!bundle)continue;const depth=type==='offroad'?8.0:type==='grass'?9.0:10.7;const sprite=scene.add.tileSprite(0,0,worldW,worldH,key).setOrigin(0).setScrollFactor(1).setDepth(depth);applyMaterialScale(scene,sprite,key,cfg);if(bundle){sprite.setMask(bundle.mask);masks.push(bundle);}scene.uiCam?.ignore?.(sprite);objects.push(sprite);active++;if(type==='offroad'&&scene.bgOff)scene.bgOff.setVisible(false);if(type==='grass'&&scene.bgGrass)scene.bgGrass.setVisible(false);}if(!active)return;scene._environmentStudioMaterialsActive=true;scene._tdrStudioMaterials={objects,masks};scene.events.once('shutdown',()=>{const runtime=scene._tdrStudioMaterials;for(const obj of runtime?.objects||[])try{obj?.clearMask?.(false);obj?.destroy?.();}catch{}for(const bundle of runtime?.masks||[]){try{bundle?.mask?.destroy?.();}catch{}try{bundle?.gfx?.destroy?.();}catch{}}scene._tdrStudioMaterials=null;scene._environmentStudioMaterialsActive=false;});console.info('[race-materials] Environment Studio materials active',{track:env?.trackId,count:active});}
function addSegmentCollider(list,a,b,halfThickness=9,kind='generic'){const ax=Number(a?.x),ay=Number(a?.y),bx=Number(b?.x),by=Number(b?.y);if(![ax,ay,bx,by].every(Number.isFinite)||Math.hypot(bx-ax,by-ay)<1)return;list.push({ax,ay,bx,by,halfThickness:Math.max(4,Number(halfThickness)||9),kind});}
function addStandaloneInteraction(colliders,slowZones,item,img){if(!String(item?.path||'').includes('environment/barriers/'))return;const id=String(item?.asset||'');const width=Math.max(8,Number(item?.displayWidth)||Number(img?.displayWidth)||40);if(id==='tire_stack_compact_01'){slowZones.push({cx:Number(item.x),cy:Number(item.y),radius:Math.max(12,width*.40),kind:'tires'});return;}if(/stack|compact|curve/i.test(id)){colliders.push({cx:Number(item.x),cy:Number(item.y),radius:Math.max(8,width*.31)});return;}const r=Number(item?.rotation)||0,len=width*.88,dx=Math.cos(r)*len*.5,dy=Math.sin(r)*len*.5;addSegmentCollider(colliders,{x:Number(item.x)-dx,y:Number(item.y)-dy},{x:Number(item.x)+dx,y:Number(item.y)+dy},Math.max(7,width*.055));}
function linearBarrierHalfThickness(barrier){const type=String(barrier?.type||'').toLowerCase();if(type==='guardrail')return 8;if(type==='concrete')return 12;return 11;}
function linearBarrierCollisionPoints(barrier,kind){const authored=Array.isArray(barrier?.points)&&barrier.points.length>1?barrier.points:[{x:barrier?.x1,y:barrier?.y1},{x:barrier?.x2,y:barrier?.y2}];if(kind==='concrete'||authored.length<3)return authored;let len=0;try{len=pathLength(barrier,120);}catch{}if(!Number.isFinite(len)||len<1)return authored;const steps=Math.max(2,Math.min(160,Math.ceil(len/18))),sampled=[];for(let i=0;i<=steps;i++){const p=pathPoint(barrier,i/steps);if(Number.isFinite(Number(p?.x))&&Number.isFinite(Number(p?.y)))sampled.push({x:Number(p.x),y:Number(p.y)});}return sampled.length>1?sampled:authored;}
function visualSupportRadius(rig,nx,ny,fallback){const sprite=rig?.list?.find?.(child=>child&&Number.isFinite(Number(child.displayWidth))&&Number.isFinite(Number(child.displayHeight)));if(!sprite)return fallback;const hw=Math.max(1,Number(sprite.displayWidth)||0)*.5,hh=Math.max(1,Number(sprite.displayHeight)||0)*.5;const angle=(Number(rig.rotation)||0)+(Number(sprite.rotation)||0);const ux=Math.cos(angle),uy=Math.sin(angle),vx=-uy,vy=ux;const support=Math.abs(nx*ux+ny*uy)*hw+Math.abs(nx*vx+ny*vy)*hh;return Number.isFinite(support)?Math.max(fallback,support):fallback;}
function spawnAdvertising(scene,env){const campaign=env?.advertising?.campaign||TAS_DEFAULT_CAMPAIGN,objects=[];for(const slot of env?.advertising?.slots||[]){const type=String(slot?.type||'').toUpperCase(),key=`race-ad:${campaign}:${type}`;if(!scene.textures?.exists?.(key)){console.warn('[TAS] missing slot texture',{campaign,type,id:slot?.id});continue;}const img=scene.add.image(Number(slot.x)||0,Number(slot.y)||0,key).setRotation(Number(slot.rotation)||0).setDepth(Number.isFinite(Number(slot.z))?Number(slot.z):26).setScrollFactor(1);const targetW=Math.max(1,Number(slot.displayWidth)||img.width||1);if((img.width||0)>0)img.setDisplaySize(targetW,(img.height||1)*(targetW/(img.width||1)));scene.uiCam?.ignore?.(img);objects.push(img);}scene._tdrAdvertising={campaign,objects};scene.events.once('shutdown',()=>{for(const obj of scene._tdrAdvertising?.objects||[])try{obj?.destroy?.();}catch{}scene._tdrAdvertising=null;});}
function spawnEnvironment(scene,env){if(!env)return;const objects=[],colliders=[],slowZones=[];for(const item of env.environment||[]){const key=textureKey(item?.asset);if(!scene.textures?.exists?.(key))throw new Error(`Missing environment texture ${key}`);const img=scene.add.image(Number(item.x)||0,Number(item.y)||0,key).setRotation(Number(item.rotation)||0).setFlip(!!item.flipX,!!item.flipY).setDepth(Number.isFinite(Number(item.z))?Number(item.z):12).setScrollFactor(1);const targetW=Math.max(1,Number(item.displayWidth)||img.width||1);if((img.width||0)>0)img.setDisplaySize(targetW,(img.height||1)*(targetW/(img.width||1)));scene.uiCam?.ignore?.(img);objects.push(img);addStandaloneInteraction(colliders,slowZones,item,img);}for(const barrier of env.linearBarriers||[]){const thickness=linearBarrierHalfThickness(barrier),kind=String(barrier?.type||'generic').toLowerCase(),points=linearBarrierCollisionPoints(barrier,kind);for(let i=0;i<points.length-1;i++)addSegmentCollider(colliders,points[i],points[i+1],thickness,kind);}// Photo-native and classic scenes share the same invisible pen colliders.
  // They are world-space physics only and add no visual props to the image.
  for(const line of env.collisionLines||[]){
    const points=sampleCollisionLine(line,18),half=Math.max(4,Math.min(36,Number(line.halfThickness)||9));
    for(let i=1;i<points.length;i++)addSegmentCollider(colliders,points[i-1],points[i],half,'collision');
  }
  const solidZones=(env.collisionZones||[]).map(compileCollisionZone).filter(Boolean);
  if(isPhotoRallyStage(env.trackId)){
    for(const zone of env.collisionZones||[]){
      if(zone.appearance!=='rally-chicane'||!compileCollisionZone(zone))continue;
      const visual=paintIsoraTemporaryBarrier(scene,zone);
      if(visual)objects.push(visual);
    }
  }
  // Arafo's 190-node wall samples into >1200 physical segments. A smaller
  // spatial grid cuts the candidate list substantially on mobile. Restrict
  // this policy to the owner-authored rally: other circuits retain defaults.
  const rallyDenseWall=normalizeTrackKey(env.trackId)==='rally-arafo-los-loros' &&
    (env.collisionLines?.length||0)===1 && colliders.length>500;
  const colliderIndex=rallyDenseWall
    ?buildColliderSpatialIndex(colliders,128,40)
    :buildColliderSpatialIndex(colliders);
  scene._tdrCanopyZones=normalizedCanopyZones(env.canopyZones,scene.track?.worldW,scene.track?.worldH);scene._tdrRaceEnvironment={objects,colliders,colliderIndex,slowZones,solidZones};scene.events.once('shutdown',()=>{const runtime=scene._tdrRaceEnvironment;for(const obj of runtime?.objects||[])try{obj?.destroy?.();}catch{}scene._tdrRaceEnvironment=null;removeLoadingOverlay(scene);});}
function resolveBodyAgainstColliders(scene,body,rig=null){if(!body?.body)return;const list=scene?._tdrRaceEnvironment?.colliders||[];if(!list.length)return;const physicsRadius=Math.max(8,Number(body.body.radius)||14);let px=Number(body.x),py=Number(body.y),vx=Number(body.body.velocity?.x)||0,vy=Number(body.body.velocity?.y)||0,hadContact=false;for(let pass=0;pass<2;pass++){for(const c of nearbyColliders(scene?._tdrRaceEnvironment?.colliderIndex,px,py,list,physicsRadius)){if(Number.isFinite(c.radius)){const dx=px-c.cx,dy=py-c.cy,d=Math.hypot(dx,dy),min=physicsRadius+c.radius;if(d>=min)continue;hadContact=true;const nx=d>1e-6?dx/d:1,ny=d>1e-6?dy/d:0,push=min-d+.75;px+=nx*push;py+=ny*push;const vn=vx*nx+vy*ny;if(vn<0){vx-=vn*1.18*nx;vy-=vn*1.18*ny;}continue;}// Broad-phase reject for potentially long traced spline walls on mobiles.
  const reach=physicsRadius+c.halfThickness+6;
  if(px<Math.min(c.ax,c.bx)-reach||px>Math.max(c.ax,c.bx)+reach||
     py<Math.min(c.ay,c.by)-reach||py>Math.max(c.ay,c.by)+reach)continue;
  const abx=c.bx-c.ax,aby=c.by-c.ay,len2=abx*abx+aby*aby;if(len2<1)continue;let t=((px-c.ax)*abx+(py-c.ay)*aby)/len2;t=Math.max(0,Math.min(1,t));const qx=c.ax+abx*t,qy=c.ay+aby*t,dx=px-qx,dy=py-qy,d=Math.hypot(dx,dy);let nx,ny;if(d>1e-6){nx=dx/d;ny=dy/d;}else{const inv=1/Math.sqrt(len2);nx=-aby*inv;ny=abx*inv;if(vx*nx+vy*ny>0){nx=-nx;ny=-ny;}}const vehicleRadius=c.kind==='concrete'?visualSupportRadius(rig,nx,ny,physicsRadius):physicsRadius;const min=vehicleRadius+c.halfThickness;if(d>=min)continue;hadContact=true;const push=min-d+.75;px+=nx*push;py+=ny*push;const vn=vx*nx+vy*ny;if(vn<0){vx-=vn*1.18*nx;vy-=vn*1.18*ny;}}}if(!hadContact)return;body.setPosition?.(px,py);if(body.body.velocity){body.body.velocity.x=vx;body.body.velocity.y=vy;}}
function resolveBodyAgainstSolidZones(scene,body){
  if(!body?.body)return;
  const zones=scene?._tdrRaceEnvironment?.solidZones||[];
  if(!zones.length)return;
  const radius=Math.max(8,Number(body.body.radius)||14);
  let x=Number(body.x),y=Number(body.y),vx=Number(body.body.velocity?.x)||0,vy=Number(body.body.velocity?.y)||0;
  let changed=false;
  for(let pass=0;pass<2;pass++){
    let didPush=false;
    for(const zone of zones){
      const hit=resolveCollisionZone(zone,{x,y},radius);
      if(!hit)continue;
      x=hit.x;y=hit.y;changed=didPush=true;
      const vn=vx*hit.nx+vy*hit.ny;
      if(vn<0){vx-=vn*1.18*hit.nx;vy-=vn*1.18*hit.ny;}
    }
    if(!didPush)break;
  }
  if(!changed)return;
  body.setPosition?.(x,y);
  if(body.body.velocity){body.body.velocity.x=vx;body.body.velocity.y=vy;}
}
function applySlowZones(scene,body,delta){if(!body?.body?.velocity)return;const zones=scene?._tdrRaceEnvironment?.slowZones||[];if(!zones.length)return;const px=Number(body.x),py=Number(body.y),physicsRadius=Math.max(8,Number(body.body.radius)||14);for(const zone of zones){const d=Math.hypot(px-zone.cx,py-zone.cy);if(d>zone.radius+physicsRadius)continue;const frame=Math.max(.25,Math.min(4,(Number(delta)||16.667)/16.667));const drag=Math.pow(.84,frame);body.body.velocity.x*=drag;body.body.velocity.y*=drag;}}
function applyBarrierCollisions(scene,delta){if(!scene?._tdrEnvironmentReady)return;const player=scene.carBody||scene.car;resolveBodyAgainstColliders(scene,player,scene.carRig);resolveBodyAgainstSolidZones(scene,player);applySlowZones(scene,player,delta);if(scene.carRig&&scene.carBody){scene.carRig.x=scene.carBody.x;scene.carRig.y=scene.carBody.y;}for(const ai of scene.gridCars||[]){resolveBodyAgainstColliders(scene,ai?.body,ai?.rig);resolveBodyAgainstSolidZones(scene,ai?.body);applySlowZones(scene,ai?.body,delta);if(ai?.rig&&ai?.body){ai.rig.x=ai.body.x;ai.rig.y=ai.body.y;}}}
export function installRaceEnvironmentRuntime(RaceSceneClass){installRaceCaptureRuntime(RaceSceneClass);const proto=RaceSceneClass?.prototype;if(!proto||proto.__tdrRaceEnvironmentInstalled)return;const originalPreload=proto.preload;proto.preload=function(...args){const result=originalPreload?.apply(this,args);try{preloadEnvironment(this,envFor(this));}catch(err){console.warn('[race-environment] preload failed',err);}return result;};const originalCreate=proto.create;proto.create=function(data){this._tdrCanopyZones=[];const env=envFor(this);if(!env)return originalCreate?.call(this,data);const result=originalCreate?.call(this,data);this._tdrEnvironmentReady=false;this.time.paused=true;try{const missing=missingEnvironmentTextures(this);if(missing.length){showLoadingFailure(this,missing);console.error('[race-environment] missing textures',missing);return result;}if(!isImageNativeTrackScene(this)&&!/Android/i.test(String(navigator?.userAgent||'')))spawnStudioMaterials(this,env);spawnEnvironment(this,env);spawnAdvertising(this,env);this._tdrEnvironmentReady=true;removeLoadingOverlay(this);this.time.paused=false;}catch(err){this._tdrEnvironmentReady=false;showLoadingFailure(this);console.error('[race-environment] create failed',err);}return result;};const originalUpdate=proto.update;proto.update=function(time,delta){const result=originalUpdate?.call(this,time,delta);try{applyBarrierCollisions(this,delta);}catch(err){if(!this._tdrBarrierCollisionWarned){this._tdrBarrierCollisionWarned=true;console.warn('[race-environment] collision failed',err);}}return result;};proto.__tdrRaceEnvironmentInstalled=true;}
