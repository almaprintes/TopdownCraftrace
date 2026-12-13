import {normalizedProgramSetup} from '../navigation/gameNavigation.js';

export const PRACTICE_SELECTION_KEY='tdr2:ui:practiceSelection:v1';

// UI-only preference. Never write the chosen stock car or track to the garage.
export function readPracticeSelection(storage){
 try{
  const {trackKey,carId}=normalizedProgramSetup(JSON.parse(storage?.getItem(PRACTICE_SELECTION_KEY)||'null'));
  return {trackKey,carId};
 }catch{return {};}
}
export function rememberPracticeSelection(storage,selection){
 const {trackKey,carId}=normalizedProgramSetup(selection);
 if(!trackKey||!carId)return false;
 try{storage.setItem(PRACTICE_SELECTION_KEY,JSON.stringify({trackKey,carId}));return true;}catch{return false;}
}
