import assert from 'node:assert/strict';
import {storyHandling} from '../src/game/story/storyHandling.js';
import {createStory,finishStoryRound,storyRound,STORY_SKILLS} from '../src/game/story/storyState.js';
import {stepPlayerDrivetrain} from '../src/game/cars/playerDrivetrain.js';

function completed(state){
 const r=storyRound(state);
 // Always last: everyone who finishes gains skill regardless of Elo/result.
 return finishStoryRound(state,{token:r.token,track:r.key,finishers:[
  ...state.grid.map((p,i)=>({id:p.id,elapsedMs:88000+i*500})),{id:'human',elapsedMs:120000}],
  quality:{clean:true,consistent:true}});
}
let s=createStory('QA Novato',{},'handling-smoke');
const debut=storyHandling(s.human.skills),timeline=[debut];
for(let race=1;race<=210;race++){
 const prior=timeline.at(-1);
 s=completed(s);
 assert.ok(s);
 const next=storyHandling(s.human.skills);
 for(const axis of STORY_SKILLS)assert.ok(next[axis]>prior[axis],axis+' decreases');
 timeline.push(next);
}
const firstSeason=timeline[10],seasonFour=timeline[40],veteran=timeline[210];
for(const axis of STORY_SKILLS){
 assert.ok(debut[axis]<.87);
 assert.ok(firstSeason[axis]-debut[axis]>.03);
 assert.ok(seasonFour[axis]>firstSeason[axis]);
 assert.ok(veteran[axis]>1.03&&veteran[axis]<1.14);
 assert.ok(veteran[axis]-timeline[200][axis]<firstSeason[axis]-debut[axis]);
}
const car={accel:520,maxFwd:530,maxRev:100,brakeForce:720,engineBrake:200,linearDrag:.004,turnRate:2.4,
 carParams:{steering:{yawSpeedMin:12,steerSat:.45,lowSpeedSteer:.35,highSpeedLimit:.75,lateralGrip:6}}};
const stock={trazada:1,frenada:1,regularidad:1};
function exercise(h,options={}){
 const {trackKey='karting-canarias-4096',initial={x:270,y:0},up=false,down=false,left=false,right=false,frames=1}=options;
 const state={...car,car:{rotation:0},_surface:'TRACK',trackKey,track:{closed:!trackKey.startsWith('rally-')},
  _storyRaceContext:h?{handling:h}:null,_arafoBrakePilot:trackKey.startsWith('rally-')};
 const body={velocity:{...initial}};
 for(let i=0;i<frames;i++){
  const angle=state.car.rotation;
  stepPlayerDrivetrain.call(state,body,1/60,up,down,left,right,{stickX:0,stickY:0},
   Math.cos(angle),Math.sin(angle),Math.hypot(body.velocity.x,body.velocity.y));
 }
 return {vel:body.velocity,angle:state.car.rotation};
}
for(const trackKey of ['karting-canarias-4096','rally-adeje-karting-club-tenerife-recalvi-short']){
 const co={trackKey};
 const novice=exercise(debut,{...co,right:true}),experienced=exercise(veteran,{...co,right:true});
 assert.ok(novice.angle<exercise(null,{...co,right:true}).angle*.9);
 assert.ok(experienced.angle>novice.angle*1.22);
 const brake=h=>exercise(h,{...co,down:true,frames:9}).vel.x;
 assert.ok(brake(veteran)<brake(firstSeason)&&brake(firstSeason)<brake(debut));
 const slip=h=>exercise({...stock,regularidad:h},{...co,right:true,initial:{x:270,y:65}}).vel.y;
 assert.ok(slip(veteran.regularidad)<slip(debut.regularidad));
 const motor=h=>exercise(h,{...co,up:true,frames:240,initial:{x:0,y:0}});
 assert.deepEqual(motor(debut),motor(null));
 assert.deepEqual(motor(veteran),motor(null));
 const reverse=h=>exercise(h,{...co,down:true,frames:9,initial:{x:-20,y:0}});
 assert.deepEqual(reverse(debut),reverse(null));
 assert.deepEqual(reverse(veteran),reverse(null));
 assert.deepEqual(exercise(null,{...co,right:true,down:true}),exercise(stock,{...co,right:true,down:true}));
}
console.log('PASS Campaign handling: 210 finishes from last place, smoother lifelong XP growth, real steering/brake/slip on circuit & rally, no motor or reverse changes.');
