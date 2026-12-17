// Original, individually painted backdrops, registered to the authored world
// rectangle. Only approved classical circuits have entries. World art never
// supplies the collision, drivable ribbon, checkpoints, grid or timing.
export const CLASSIC_BACKDROP_REVISIONS=Object.freeze({
  'f1-imola':'apennine-park-verge',
  'f1-baku':'old-town-waterfront-verge',
  'f1-jeddah':'red-sea-corniche-verge',
  'f1-melbourne':'eucalyptus-park-verge',
  'f1-miami':'tropical-club-verge-grada',
  'f1-monte-carlo':'riviera-marina-orthographic',
  'f1-sakhir':'desert-courtyard-verge',
  'f1-shanghai':'water-garden-verge',
  'chicane-vale':'pastures-and-barns-verge',
  'forest-endurance':'evergreen-passage-verge',
  'offroad-raven-hollow':'sandstone-gorge-verge',
  'switchback-park':'alpine-foothills-verge',
  'technical-ridge':'slate-quarry-verge'
});
const hasBackdrop=id=>Object.hasOwn(CLASSIC_BACKDROP_REVISIONS,id);
const textureKey=id=>'classic-world-art:'+id;
export function queueClassicIllustratedBackdrop(scene,id){
  if(!hasBackdrop(id))return false;
  const key=textureKey(id);
  // One painted classic in memory at a time; the former scene's sprite is
  // already gone by preload. Do not remove any official or shared texture.
  for(const other of Object.keys(CLASSIC_BACKDROP_REVISIONS)){
    if(other!==id&&scene.textures.exists(textureKey(other)))scene.textures.remove(textureKey(other));
  }
  if(!scene.textures.exists(key))
    scene.load.image(key,`assets/tracks/illustrated-classics/${id}-${CLASSIC_BACKDROP_REVISIONS[id]}.webp`);
  return true;
}
export function mountClassicIllustratedBackdrop(scene){
  const id=scene.trackKey;
  if(!hasBackdrop(id)||!scene.worldW||!scene.worldH||!scene.textures?.exists(textureKey(id)))return null;
  // iOS uses nearest sampling by default. Switch only this scenery texture
  // to linear sampling; leave the car, markings and HUD untouched.
  scene.textures.get?.(textureKey(id))?.setFilter?.(0);
  const art=scene.add.image(0,0,textureKey(id)).setOrigin(0,0)
    .setDisplaySize(scene.worldW,scene.worldH).setScrollFactor(1).setDepth(-90);
  scene.uiCam?.ignore?.(art);
  return art;
}


