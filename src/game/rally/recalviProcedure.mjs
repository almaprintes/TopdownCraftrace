export const RECALVI_PROCEDURE_TRACK='rally-adeje-karting-club-tenerife-recalvi-short';
export const RALLY_SLOT_MS=60_000;
export const RALLY_COUNTDOWN_MS=5_000;

// Untimed neutral link: don't drag the driver down when the STOP is
// still far away. This is a soft in-game assist, not a road-book limit.
export const RECALVI_STOP_BRAKING_METERS=60;
export function recalviStopSpeedLimit(metres){
  if(!Number.isFinite(metres)||metres>RECALVI_STOP_BRAKING_METERS)return null;
  return Math.sqrt(24**2+132*Math.max(0,metres));
}

export function procedureOrder(rivals,humanElo,reverse=false){
  const rows=[...rivals,{id:'human',elo:humanElo}]
    .sort((a,b)=>(b.elo-a.elo)||a.id.localeCompare(b.id));
  if(reverse)rows.reverse();
  return rows.map((row,index)=>({...row,index,startsAt:index*RALLY_SLOT_MS}));
}

// Release a reference only after it would have gone through the same gate
// on the simulated clock. Approach/countdown delays never advance that clock.
export function postedAt(rows,gate,nowMs){
  return rows.filter(r=>r.id!=='human'&&Number.isFinite(r.times?.[gate])&&
    r.startsAt+r.times[gate]<=nowMs)
    .map(r=>({id:r.id,elapsedMs:r.times[gate]}))
    .sort((a,b)=>a.elapsedMs-b.elapsedMs||a.id.localeCompare(b.id));
}


// Generic open stages keep the official procedure, even when there are no
// opponents. Only an explicitly rated entry may add the simulated field.
export function isSoloRallyProcedure(setup,entry){
 return !!setup&&setup.campaign!==true&&
  (setup.generic===true?entry?.rated!==true:setup.solo===true);
}
