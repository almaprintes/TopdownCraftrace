import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {beginRacePauseClock,resumeRacePauseClock} from '../src/game/ui/racePauseTiming.js';

const makeScene=()=>({
  timing:{started:true,lapStart:1000,s1:8000,s2:15000},
  _tdrSessionLapClockStart:1000,
  _ghostLapStartPerf:1000,
  _tdrPauseTimingStartedAt:NaN,
  _cpState:2,
  lapCount:3,
  ttHistory:[{lapMs:34833}]
});

const scene=makeScene();
const beforeElapsed=30000-scene.timing.lapStart;
assert.equal(beginRacePauseClock(scene,30000),true);
assert.equal(beginRacePauseClock(scene,47000),false,'rebuilt capture menu must not restart the pause');
assert.equal(resumeRacePauseClock(scene,120000),90000,'long pause excluded once');
assert.equal(scene.timing.lapStart,91000);
assert.equal(scene._tdrSessionLapClockStart,91000);
assert.equal(scene._ghostLapStartPerf,91000);
assert.equal(120000-scene.timing.lapStart,beforeElapsed,'same race lap elapsed on resume');
assert.equal(scene.timing.s1,8000,'captured sector offsets stay unchanged');
assert.equal(scene.timing.s2,15000);
assert.equal(scene._cpState,2,'pause cannot reset checkpoints');
assert.equal(scene.lapCount,3,'pause cannot change lap number');
assert.equal(scene.ttHistory.length,1,'pause cannot write a ghost lap');
assert.equal(resumeRacePauseClock(scene,121000),0,'duplicate CONTINUAR must not adjust clocks twice');
assert.equal(scene.timing.lapStart,91000);

assert.equal(beginRacePauseClock(scene,123000),true);
assert.equal(resumeRacePauseClock(scene,128000),5000);
assert.equal(scene.timing.lapStart,96000);
assert.equal(scene._tdrSessionLapClockStart,96000);
assert.equal(scene._ghostLapStartPerf,96000);

const rally=makeScene();
rally._virtualStageChicane={phaseUntil:30100,lowest:57,passed:true,penaltyMs:0};
rally._duelPlayer={armed:true,lastLapAt:22000,lapTimes:[4600]};
rally._duelCpu={armed:false,lastLapAt:0};
rally._tdrClutchReleaseAt=29800;
beginRacePauseClock(rally,30000);
resumeRacePauseClock(rally,36500);
assert.deepEqual(rally._virtualStageChicane,{phaseUntil:36600,lowest:57,passed:true,penaltyMs:0});
assert.deepEqual(rally._duelPlayer,{armed:true,lastLapAt:28500,lapTimes:[4600]});
assert.equal(rally._duelCpu.lastLapAt,0);
assert.equal(rally._tdrClutchReleaseAt,36300);

const beforeStart={timing:{started:false,lapStart:null},_tdrSessionLapClockStart:NaN,_ghostLapStartPerf:null};
assert.equal(beginRacePauseClock(beforeStart,0),true);
assert.equal(resumeRacePauseClock(beforeStart,180000),180000);
assert.equal(beforeStart.timing.lapStart,null,'pre-start pause must not invent a lap');
assert.ok(Number.isNaN(beforeStart._tdrSessionLapClockStart));
assert.equal(beforeStart._ghostLapStartPerf,null);
assert.equal(beginRacePauseClock(beforeStart,200000),true,'new pause works after a previous resume');

const experience=readFileSync('src/game/scenes/RaceExperienceScene.js','utf8');
const liveDelta=readFileSync('src/game/ui/liveDeltaReferenceRuntime.js','utf8');
assert.match(experience,/beginRacePauseClock\(this\)/,'shipping pause captures start');
assert.match(experience,/resumeRacePauseClock\(this\)/,'shipping pause excludes wall time on continue');
assert.match(experience,/this\._tdrPauseTimingStartedAt=NaN/,'fresh race resets paused time');
assert.match(liveDelta,/this\._tdrPauseMenuOpen\|\|this\._pauseMenuOpen/,'live delta must freeze during either pause overlay');
assert.doesNotMatch(liveDelta,/const startedAt=Number\(this\._tdrPauseTimingStartedAt\)/,'avoid duplicate DELTA correction in wrapper');
console.log('PASS: 90-second pause and multiple pauses/capture rebuilds exclude wall time once from lap, DELTA and ghost while checkpoints and records remain intact.');

const {startRaceResumeCountdown}=await import('../src/game/ui/racePauseTiming.js');
function countdownHarness(){
  let now=30000,seq=0;
  const timers=new Map(), listeners=new Set();
  const visibility={hidden:false,
    addEventListener(_type,fn){listeners.add(fn);},
    removeEventListener(_type,fn){listeners.delete(fn);}};
  return {visibility,timers,listeners,
    now:()=>now,
    later(fn,ms){timers.set(++seq,{at:now+ms,fn});return seq;},
    clear:id=>timers.delete(id),
    advance(ms){
      const target=now+ms;
      while(timers.size){
        const [id,t]=[...timers].sort((a,b)=>a[1].at-b[1].at)[0];
        if(t.at>target)break;
        now=t.at;timers.delete(id);t.fn();
      }
      now=target;
    },
    setHidden(hidden){visibility.hidden=hidden;for(const fn of listeners)fn();}
  };
}

const clock=countdownHarness(),race=makeScene(),visible=[];
beginRacePauseClock(race,clock.now()-10000);
let resumeCount=0,physicsFrozen=true;
startRaceResumeCountdown({...clock,onCount:n=>visible.push(n),onDone:()=>{
  resumeCount++;
  physicsFrozen=false;
  resumeRacePauseClock(race,clock.now());
}});
assert.deepEqual(visible,[3]);assert.equal(physicsFrozen,true);
clock.advance(1000);assert.deepEqual(visible,[3,2]);
clock.advance(1000);assert.deepEqual(visible,[3,2,1]);
clock.advance(999);assert.equal(resumeCount,0);assert.equal(physicsFrozen,true);
clock.advance(1);assert.equal(resumeCount,1);assert.equal(physicsFrozen,false);
assert.equal(clock.now()-race.timing.lapStart,19000,'menu plus entire countdown do not affect lap time');
assert.equal(race._ghostLapStartPerf,race.timing.lapStart);
assert.equal(clock.listeners.size,0);

const background=countdownHarness(),interrupted=[];
const cancel=startRaceResumeCountdown({...background,onCount:n=>interrupted.push(n),
  onDone:()=>assert.fail('an interrupted/removed scene must not resume')});
background.advance(1000);background.setHidden(true);background.advance(18000);
assert.deepEqual(interrupted,[3,2]);
background.setHidden(false);assert.deepEqual(interrupted,[3,2,3]);
background.advance(1200);cancel();background.advance(10000);
assert.equal(background.timers.size,0);assert.equal(background.listeners.size,0);
assert.match(experience,/onContinue:\(\)=>this\._continuePauseMenu\(\)/);
assert.match(experience,/if\(this\._hasLivePausePolicy\(\)\)return this\._closePauseMenu\(true\)/);
assert.match(experience,/if\(this\._experienceResumeUi\?\.root===ui\.root\)this\._closePauseMenu\(true\)/);
console.log('PASS: offline 3–2–1 keeps the pause clock open, restarts on foreground, and cancels without stale callbacks.');
