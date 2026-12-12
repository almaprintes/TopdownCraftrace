import {CAR_SPECS} from './carSpecs.js';
import {devFullCarAccessEnabled,loadCarUnlocks} from './carUnlocks.js';
import {hasPublishedCarArt} from '../skins/carSkins.js';

const LEGACY_IDS=new Set(['stock','touring','power']);

// Free practice can borrow the published line-up without touching unlocks.
// Ordinary time trials still use the player garage and existing DEV option.
export function practiceGarageCars({allPublished=false}={}){
  const full=allPublished||devFullCarAccessEnabled();
  const owned=full?null:new Set(loadCarUnlocks().unlocked);
  return Object.values(CAR_SPECS).filter(({id})=>
    !LEGACY_IDS.has(id)&&hasPublishedCarArt(id)&&(full||owned.has(id)));
}
