import {JINAMAR_ONLINE_FORMAT,isJinamarOnlineRoom} from './jinamarOnlineRace.mjs';
import {CLOSED_CIRCUIT_VARIANTS,TENERIFE_LEGACY_ID} from '../tracks/trackReverseVariant.js';

export const FRIENDLY_LAPS=Object.freeze([1,3,5,10,20]);
// Separate negotiated online-circuit format, without changing driving code or
// touching existing LIVE4/Field Test rooms which also use this transport.
export const FRIENDLY_CIRCUIT_FORMAT=2;
const bases=['karting-tenerife','karting-americas','karting-canarias-4096','santa-cruz','circuito-atlantico','siete-picos','speed-ring'];
const variants=new Map(CLOSED_CIRCUIT_VARIANTS.map(v=>[v.base,v]));
export const FRIENDLY_COURSES=Object.freeze([JINAMAR_ONLINE_FORMAT.trackId,...bases]);
export function friendlyCourse(track,laps,direction){
 if(!FRIENDLY_COURSES.includes(track)||!FRIENDLY_LAPS.includes(laps)||!['forward','reverse'].includes(direction))return null;
 if(track===JINAMAR_ONLINE_FORMAT.trackId)
  return laps===1&&direction==='forward'?{track,laps,direction,trackId:track,physicsVersion:1}:null;
 const v=variants.get(track);
 if(!v&&direction==='reverse')return null;
 // Tenerife's alternate is its published normal direction.
 const useAlternate=track===TENERIFE_LEGACY_ID?direction==='forward':direction==='reverse';
 const trackId=v&&useAlternate?v.alternate:track;
 return {track,laps,direction,trackId,physicsVersion:FRIENDLY_CIRCUIT_FORMAT};
}
export function normalizeCourseProposal(value){return friendlyCourse(value?.track,value?.laps,value?.direction);}
export function canReverseFriendlyCourse(track){return variants.has(track)&&FRIENDLY_COURSES.includes(track);}
export function friendlyCourseFromRoom(room){
 if(isJinamarOnlineRoom(room))return friendlyCourse(room.track_id,1,'forward');
 if(room?.physics_version!==FRIENDLY_CIRCUIT_FORMAT||room?.capacity!==2||
  room?.fill_ai!==false||room?.car_id!==JINAMAR_ONLINE_FORMAT.carId||
  !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(room.id??''))return null;
 for(const track of bases){
  const cfg=friendlyCourse(track,room.laps,room.direction);
  if(cfg?.trackId===room.track_id)return cfg;
 }
 return null;
}
export function sameFriendlyCourse(a,b){
 return !!a&&!!b&&a.trackId===b.trackId&&a.laps===b.laps&&a.direction===b.direction;
}
