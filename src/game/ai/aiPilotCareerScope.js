import {aiCareerKey} from './aiPilotCareer.js';
import {getPilotProfile} from '../social/pilotProfile.js';
import {savedPermanentRaceControlIdentity} from '../online/raceControlOnline.js';

export function currentAiCareerScope(){
  // Same browser can host multiple accounts, but the history never syncs
  // between devices and is not part of the player's online progression.
  const owner=savedPermanentRaceControlIdentity();
  return aiCareerKey(owner,owner?null:getPilotProfile().id);
}
