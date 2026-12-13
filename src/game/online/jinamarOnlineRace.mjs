import {androidQaPlayerBuild} from '../androidQaPlayerBuild.mjs';
import {JINAMAR_NATIVE_TRACK,makeJinamarClock,stepJinamarClock,routeGrade} from '../jinamar/nativeVenue.mjs';
import {liveV2Grid} from './craftraceLiveV2Roster.js';

const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const JINAMAR_ONLINE_FORMAT=Object.freeze({
  trackId:JINAMAR_NATIVE_TRACK,carId:'helix_spark',laps:1,physicsVersion:1,direction:'forward',
  capacity:2,fillWithAi:false,
});
export const canOpenJinamarOnline=(prod=false,location=globalThis.location,native=globalThis.Capacitor)=>
  !prod&&(androidQaPlayerBuild(native)||(!native?.isNativePlatform?.()&&location?.pathname?.includes('/dev/')===true));
export const isJinamarOnlineRoom=room=>!!room&&UUID.test(room.id||'')&&
  room.track_id===JINAMAR_ONLINE_FORMAT.trackId&&room.car_id===JINAMAR_ONLINE_FORMAT.carId&&room.laps===1&&room.physics_version===1&&
  room.direction==='forward'&&room.capacity===2&&room.fill_ai===false;

// Consume only an already authenticated member snapshot, not data from a URL
// or a Broadcast/Presence message. This adapter does not authorize room access.
export function makeJinamarOnlineHandoff(venue,room,localId){
  if(venue?.id!==JINAMAR_NATIVE_TRACK||!isJinamarOnlineRoom(room)||
    !['countdown','racing'].includes(room.state)||!UUID.test(localId||'')||
    !Array.isArray(room.locked_roster)||room.locked_roster.length!==2)
    throw Error('Sala Jinámar incompatible');
  const grid=liveV2Grid(room);
  if(!grid.started||grid.humanCount!==2||grid.aiCount!==0||grid.seats.some(s=>s.kind!=='human'))
    throw Error('Jinámar requiere dos pilotos humanos');
  const local=grid.seats.find(s=>s.playerId===localId);
  if(!local)throw Error('Piloto fuera de la sala Jinámar');
  const other=grid.seats[1-local.index];
  const seatId=local.index===0?'A':'B';
  const remoteSeatId=seatId==='A'?'B':'A';
  return Object.freeze({roomId:room.id,localId,remoteId:other.playerId,localIndex:local.index,
    seat:venue.seats[seatId],remoteSeat:venue.seats[remoteSeatId]});
}

// 'at' is the milliseconds since the shared synchronized race start.
// Advance only the local driver's ordered native timing gates; remote position
// packets render the competitor and must not be used to homologate their time.
export function makeJinamarOnlineLocalClock(venue,handoff){
  const seat=handoff?.seat;
  if(venue?.id!==JINAMAR_NATIVE_TRACK||!seat||seat!==venue.seats[seat.id])throw Error('Puesto Jinámar inválido');
  const clock=makeJinamarClock(seat);
  let prevAt=0,grade=0;
  function step(point,at,maxSpeed){
    if(!Number.isFinite(at)||at<prevAt||at>7200000||!point||
      !Number.isFinite(point.x)||!Number.isFinite(point.y)||
      !Number.isFinite(maxSpeed)||maxSpeed<=0||clock.elapsedMs!==null)return false;
    const dt=Math.min(100,at-prevAt);prevAt=at;
    stepJinamarClock(clock,point,at,dt,maxSpeed);
    grade=routeGrade(venue,clock,point);
    return true;
  }
  function position(){
    return {pass:clock.passes,grade,invalid:!!clock.invalid};
  }
  function result(){
    if(clock.passes!==2||clock.elapsedMs===null||clock.splitMs===null)return null;
    const elapsedMs=Math.round(clock.elapsedMs);
    if(elapsedMs<1000||elapsedMs>7200000)return null;
    // LIVE v2's one result cell is the complete two-pass duel, not two
    // independent laps. Keep native split for display only.
    return {elapsedMs,splitMs:Math.round(clock.splitMs),lapTimes:[elapsedMs]};
  }
  return Object.freeze({step,position,result});
}
