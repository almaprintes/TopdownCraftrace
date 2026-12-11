import {CAR_SPECS} from './carSpecs.js';
import {devFullCarAccessEnabled,loadCarUnlocks} from './carUnlocks.js';
import {hasPublishedCarArt} from '../skins/carSkins.js';

const LEGACY_IDS=new Set(['stock','touring','power']);

// Match the player garage: a published model must be unlocked unless the
// existing DEV full-access option is enabled. Never grant a new unlock here.
export function practiceGarageCars(){
  const full=devFullCarAccessEnabled();
  const owned=new Set(loadCarUnlocks().unlocked);
  return Object.values(CAR_SPECS).filter(({id})=>
    !LEGACY_IDS.has(id)&&hasPublishedCarArt(id)&&(full||owned.has(id)));
}
