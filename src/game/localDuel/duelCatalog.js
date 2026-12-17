import {TRACK_REGISTRY,hasTrack} from '../tracks/trackRegistry.js';
import {PUBLISHED_TRACK_IDS,isDevSelectableCircuit} from '../tracks/trackUnlocks.js';
import {isPhotoRallyStage} from '../tracks/rallyDrivingProfile.js';
import {currentPlayerTrackKey,partitionSelectorTracks} from '../tracks/trackSelectorRallyGroups.js';
import {JINAMAR_NATIVE_TRACK} from '../jinamar/nativeVenue.mjs';

export function isDuelCourse(id){
  if(id===JINAMAR_NATIVE_TRACK)return hasTrack(id);
  return currentPlayerTrackKey(id,false)===id&&Object.hasOwn(TRACK_REGISTRY,id)&&
    !TRACK_REGISTRY[id].meta?.hiddenFromTrackSelect&&
    (PUBLISHED_TRACK_IDS.includes(id)||isDevSelectableCircuit(id)||isPhotoRallyStage(id));
}
export function duelTrackGroups(){
  const tracks=Object.values(TRACK_REGISTRY).filter(t=>isDuelCourse(t.id));
  const parts=partitionSelectorTracks(tracks);
  const circuits=parts.circuitIndices.map(i=>tracks[i].id).filter(id=>id!==JINAMAR_NATIVE_TRACK);
  const rallies=parts.groups.map(g=>({id:g.id,name:g.name,tracks:g.indices.map(i=>tracks[i].id)}));
  if(isDuelCourse(JINAMAR_NATIVE_TRACK))rallies.push({id:'jinamar',name:'Jinámar · Carrera de Campeones',tracks:[JINAMAR_NATIVE_TRACK]});
  return {circuits,rallies};
}
