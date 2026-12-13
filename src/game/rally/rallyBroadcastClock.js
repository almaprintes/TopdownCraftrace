export const RALLY_CONTROL_WINDOW_MS=60000;
export const RALLY_STOP_LIMIT_MS=60000;
export const RALLY_VIEW_SPEEDS=Object.freeze([1,4,16]);

// All cars share one heat timeline. Viewer speed is strictly a presentation
// control and cannot run into the player's control window.
export function makeRallyBroadcastClock(humanStartsAt,rivalsEnd){
 const turnAt=humanStartsAt-RALLY_CONTROL_WINDOW_MS;
 return {ms:Math.min(0,turnAt),turnAt,lastEnd:rivalsEnd,speed:1,phase:'pre',humanStart:null,humanFinish:null,officialTimeMs:null};
}
// Penalties belong to the result, not to the physical finish or STOP window.
export function finishRallyBroadcastClock(clock,timedMs,officialMs=timedMs){
 if(clock.phase!=='run')return;
 clock.officialTimeMs=officialMs;
 clock.humanFinish=clock.humanStart+Math.max(0,timedMs);
 clock.ms=clock.humanFinish;clock.phase='stop';
}
export function advanceRallyBroadcast(clock,dt){
 if(!Number.isFinite(dt)||dt<0)return clock.ms;
 const speed=RALLY_VIEW_SPEEDS.includes(clock.speed)?clock.speed:1;
 if(clock.phase==='pre')clock.ms=Math.min(clock.turnAt,clock.ms+dt*speed);
 else if(clock.phase==='post'){
  if(clock.ms<clock.lastEnd)clock.ms=Math.min(clock.lastEnd,clock.ms+dt*speed);
 }else if(clock.phase==='control'||clock.phase==='stop')clock.ms+=dt;
 return clock.ms;
}
export function rallyBroadcastLineArrival(now,slot,countdown=5000){
 return Number.isFinite(now)&&Number.isFinite(slot)&&now<=slot-countdown?{readyAt:slot-countdown,greenAt:slot}:null;
}
export function rallyBroadcastStopExpired(now,finish){
 return Number.isFinite(finish)&&now-finish>=RALLY_STOP_LIMIT_MS;
}
