import {LEGACY_CIRCUIT_IDS} from '../tracks/classicCircuitIds.js';
import {STOCK_CAR_CIRCUIT_IDS} from '../tracks/stockCarCircuitIds.js';
import {JINAMAR_ONLINE_FORMAT,isJinamarOnlineRoom} from './jinamarOnlineRace.mjs';
import {CLOSED_CIRCUIT_VARIANTS,TENERIFE_LEGACY_ID} from '../tracks/trackReverseVariant.js';

export const FRIENDLY_LAPS=Object.freeze([1,3,5,10,20]);
// Separate negotiated online-circuit format, without changing driving code or
// touching existing LIVE4/Field Test rooms which also use this transport.
export const FRIENDLY_CIRCUIT_FORMAT=2;
const bases=['karting-tenerife','karting-americas','karting-canarias-4096','santa-cruz','circuito-atlantico','siete-picos',...STOCK_CAR_CIRCUIT_IDS,...LEGACY_CIRCUIT_IDS];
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
 if(room?.physics_version!==FRIENDLY_CIRCUIT_FORMAT||![2,4].includes(room?.capacity)||
  typeof room?.fill_ai!=='boolean'||(room.capacity===2&&room.fill_ai)||room?.car_id!==JINAMAR_ONLINE_FORMAT.carId||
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


export const DEFAULT_FRIENDLY_CIRCUIT=Object.freeze({
 ...friendlyCourse('speed-ring',3,'forward'),carId:JINAMAR_ONLINE_FORMAT.carId,capacity:4,fillWithAi:false,aiDifficulty:2
});

export function friendlyGridCanStart(room,grid){
 return !!friendlyCourseFromRoom(room)&&room.state==='waiting'&&grid?.canStart===true&&
  grid.humanCount>=2&&(!isJinamarOnlineRoom(room)||grid.humanCount===2);
}

export function friendlyGridSeat(room,pilotId){
 const course=friendlyCourseFromRoom(room),roster=room?.locked_roster;
 if(!course||!['countdown','racing'].includes(room.state)||!Array.isArray(roster)||
  roster.length<2||roster.length>room.capacity||(room.fill_ai&&roster.length!==room.capacity))return null;
 const human=roster.filter(x=>x?.kind==='human');
 if(human.length<2||(!room.fill_ai&&human.length!==roster.length))return null;
 return human.find(x=>x.player_id===pilotId)??null;
}
