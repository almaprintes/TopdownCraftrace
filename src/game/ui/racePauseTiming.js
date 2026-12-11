// One wall-clock pause interval for the shipping race menu.
// The race scene stops advancing while its DOM pause menu is open, but
// performance.now() (used by lap timing, live DELTA and ghost samples) does not.
export function beginRacePauseClock(scene,now=performance.now()){
  if(!scene||Number.isFinite(scene._tdrPauseTimingStartedAt))return false;
  const start=Number(now);
  if(!Number.isFinite(start))return false;
  scene._tdrPauseTimingStartedAt=start;
  return true;
}

export function resumeRacePauseClock(scene,now=performance.now()){
  if(!scene)return 0;
  const startedAt=scene._tdrPauseTimingStartedAt;
  // Clear first: a second CONTINUAR/click must never compensate twice.
  scene._tdrPauseTimingStartedAt=NaN;
  if(!Number.isFinite(startedAt))return 0;
  const resumedAt=Number(now);
  if(!Number.isFinite(resumedAt)||resumedAt<startedAt)return 0;
  const excludedMs=resumedAt-startedAt;
  if(!(excludedMs>0))return 0;
  // The chicane penalty is position/speed based, but its on-screen cue has
  // a wall-clock expiry. Keep an unexpired cue visible for its remaining time.
  const chicane=scene._virtualStageChicane;
  if(Number.isFinite(chicane?.phaseUntil)&&chicane.phaseUntil>startedAt)
    chicane.phaseUntil+=excludedMs;
  // Preserve the short simulated clutch engagement if paused on green.
  const clutchAt=scene._tdrClutchReleaseAt;
  if(Number.isFinite(clutchAt)&&clutchAt>0&&startedAt-clutchAt<350)
    scene._tdrClutchReleaseAt+=excludedMs;
  // The legacy (non-Jinámar) local duel tracks each running lap independently.
  for(const driver of [scene._duelPlayer,scene._duelCpu]){
    if(driver?.armed&&Number.isFinite(driver.lastLapAt)&&driver.lastLapAt>0)
      driver.lastLapAt+=excludedMs;
  }
  // A paused pre-race countdown must not synthesize an active lap.
  if(!scene.timing?.started||!Number.isFinite(scene.timing?.lapStart))return excludedMs;

  scene.timing.lapStart+=excludedMs;
  // These independent clocks must stay aligned with the authoritative lap.
  if(Number.isFinite(scene._tdrSessionLapClockStart))
    scene._tdrSessionLapClockStart+=excludedMs;
  if(Number.isFinite(scene._ghostLapStartPerf))
    scene._ghostLapStartPerf+=excludedMs;
  return excludedMs;
}

// Timers must live outside Phaser's frozen Clock. Count only in the foreground:
// an interrupted countdown restarts when the player next sees the screen.
export function startRaceResumeCountdown({onCount,onDone,visibility=globalThis.document,
  later=(fn,ms)=>setTimeout(fn,ms),clear=id=>clearTimeout(id)}){
  let active=true,timer=null,left=3;
  const clearPending=()=>{if(timer!==null)clear(timer);timer=null;};
  const cancel=()=>{
    if(!active)return;
    active=false;clearPending();
    visibility?.removeEventListener?.('visibilitychange',sync);
  };
  const show=()=>{
    if(!active)return;
    onCount(left);
    timer=later(()=>{
      timer=null;
      if(visibility?.hidden)return;
      if(--left>0)show();
      else{cancel();onDone();}
    },1000);
  };
  function sync(){
    if(!active)return;
    clearPending();
    left=3;
    if(!visibility?.hidden)show();
  }
  visibility?.addEventListener?.('visibilitychange',sync);
  sync();
  return cancel;
}
