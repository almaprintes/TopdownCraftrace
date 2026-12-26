import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {PHOTO_RALLY_STAGE_IDS} from '../src/game/tracks/rallyDrivingProfile.js';
import {RALLY_COMPETITION_STORAGE_KEY,RALLY_EDITIONS,createRallyCompetition,getRallyEdition,getEditionForStage}
  from '../src/game/rally/rallyCompetition.mjs';

const readTrack=id=>readFileSync(new URL('../src/game/tracks/library/'+id+'/track.json',import.meta.url));
const sha=raw=>createHash('sha256').update(raw).digest('hex').slice(0,16);
const stageIds=RALLY_EDITIONS.flatMap(e=>e.stages.map(s=>s.trackId));
assert.deepEqual([...stageIds].sort(),[...PHOTO_RALLY_STAGE_IDS].sort());
assert.equal(stageIds.length,new Set(stageIds).size);
assert.equal(getEditionForStage('rally-arafo-los-loros'),null);
assert.equal(getEditionForStage('rally-isla-arafo-los-loros').id,'isla');
assert.notEqual(getEditionForStage('rally-adeje-atogo'),getEditionForStage('rally-granadilla-atogo'));
assert.deepEqual(RALLY_EDITIONS.map(e=>[e.id,e.stages.length]),[
  ['isora',3],['granadilla',3],['laguna',6],['adeje',6],['norte',4],['isla',5]
]);
assert.deepEqual(getRallyEdition('adeje').stages.map(s=>s.tc),[1,2,6,7,8,9]);
assert.deepEqual(getRallyEdition('laguna').stages.map(s=>s.tc),[1,2,3,4,5,9]);
for(const edition of RALLY_EDITIONS){
  assert.ok(Object.isFrozen(edition)&&Object.isFrozen(edition.stages));
  let prev=0,total=0;
  let revSource='';
  for(const s of edition.stages){
    const raw=readTrack(s.trackId), track=JSON.parse(raw);
    assert.ok(s.tc>prev);prev=s.tc;
    assert.equal(s.name,track.name);
    assert.equal(track.raceType,'stage');
    assert.equal(track.closed,false);
    assert.ok(track.startLine&&track.finishLine&&track.checkpoints.length);
    assert.equal(s.distanceM,Math.round(track.meta.referenceDistanceKm*1000));
    const roadbookTc=String(track.meta.eventStage??'').match(/\bTC\s*(\d+)/i);
    if(roadbookTc)assert.equal(s.tc,+roadbookTc[1]);
    assert.equal(s.routeRevision,sha(raw),'Authored route changed: freeze a new edition revision before comparing new official times');
    revSource+=s.tc+':'+s.trackId+':'+s.routeRevision+';';
    total+=s.distanceM;
  }
  assert.equal(edition.distanceM,total);
  assert.match(edition.revision,new RegExp(sha(revSource)+'$'));
}

const values=new Map();
let denied=false;
const storage={getItem:k=>values.get(k)??null,setItem:(k,v)=>{
  if(denied)throw Error('fixture quota');
  values.set(k,v);
}};
let n=0,stamp=1000;
const driver=(ownerId='pilotA')=>createRallyCompetition({storage,ownerId,now:()=>stamp,randomId:()=>`token-${++n}`});
const contest=driver();
const wrong=(code)=> error=>error.code===code;
const valid=(context,elapsedMs=55000,splitsMs=[15000,39000])=>({
  valid:true,trackId:context.trackId,carId:context.carId,elapsedMs,splitsMs
});
assert.throws(()=>createRallyCompetition({storage}),wrong('pilot_required'));
assert.throws(()=>contest.begin('arafo','helix_spark'),wrong('unknown_rally'));
assert.equal(contest.getActive('isora'),null);
assert.throws(()=>contest.launch('isora'),wrong('no_active_attempt'));
assert.equal(contest.begin('isora','helix_spark').stageIndex,0);
assert.throws(()=>contest.begin('isora','b'),wrong('attempt_in_progress'));
assert.equal(driver('pilotB').getActive('isora'),null);
const replayable=contest.launch('isora');
const resumed=driver();
const first=resumed.launch('isora');
assert.equal(first.trackId,'rally-isora-cueva-polvo');
assert.equal(first.attemptId,replayable.attemptId);
assert.notEqual(first.entryId,replayable.entryId);
assert.throws(()=>contest.accept(replayable,valid(replayable)),wrong('stale_entry'));
assert.throws(()=>contest.accept({...first,stageIndex:1},valid(first)),wrong('stale_entry'));
assert.throws(()=>contest.accept({...first,revision:'old'},valid(first)),wrong('stale_entry'));
assert.throws(()=>contest.accept(first,{...valid(first),valid:false}),wrong('invalid_finish'));
assert.throws(()=>contest.accept(first,{...valid(first),carId:'another_car'}),wrong('invalid_finish'));
assert.throws(()=>contest.accept(first,{...valid(first),trackId:'rally-isora-aripe-chio'}),wrong('invalid_finish'));
assert.throws(()=>contest.accept(first,valid(first,Infinity)),wrong('invalid_time'));
assert.throws(()=>contest.accept(first,valid(first,55000,[19000,15000])),wrong('invalid_time'));
assert.throws(()=>contest.accept(first,valid(first,55000,[55000])),wrong('invalid_time'));
assert.throws(()=>contest.accept(first,valid(first,55000,['15000'])),wrong('invalid_time'));
assert.equal(contest.getActive('isora').stageIndex,0);
const before=contest.accept(first,valid(first,55000.43));
assert.deepEqual(before.stages[0].splitsMs,[15000,39000]);
assert.equal(before.totalMs,55000);
before.stages[0].elapsedMs=7; // Read results cannot change the stored attempt.
assert.equal(contest.getActive('isora').totalMs,55000);
assert.equal(contest.getActive('isora').stageIndex,1);
assert.deepEqual(contest.listResults('isora'),[]);
assert.throws(()=>resumed.accept(first,valid(first)),wrong('stale_entry'));
const second=resumed.launch('isora');
assert.equal(second.trackId,'rally-isora-aripe-chio');
assert.equal(resumed.accept(second,valid(second,49000,[])).stageIndex,2);
assert.deepEqual(resumed.listResults('isora'),[]);
const third=contest.launch('isora');
denied=true;
assert.throws(()=>contest.accept(third,valid(third,103450)),wrong('save_failed'));
assert.equal(contest.getActive('isora').stageIndex,2);
denied=false;stamp+=1000;
const final=resumed.accept(third,valid(third,103450));
assert.equal(final.totalMs,207450);
assert.equal(final.completed,true);
assert.equal(final.nextStage,null);
assert.equal(contest.getActive('isora'),null);
assert.deepEqual(contest.listResults('isora'),[final]);
assert.equal(driver('pilotB').listResults('isora').length,0);
assert.throws(()=>contest.accept(third,valid(third)),wrong('stale_entry'));
assert.equal(resumed.abandon('isora'),false);

contest.begin('isora','other_car');
for(let i=0;i<3;i++){
  const context=contest.launch('isora');
  contest.accept(context,valid(context,50000+i,[12000,27000]));
}
assert.deepEqual(contest.listResults('isora').map(r=>r.totalMs),[150003,207450]);
assert.equal(contest.listResults('isora',{carId:'helix_spark'})[0].totalMs,207450);
assert.equal(contest.getActive('isora'),null);
contest.begin('isora','helix_spark');
const forfeit=contest.launch('isora');
assert.equal(contest.abandon('isora'),true);
assert.equal(contest.getActive('isora'),null);
assert.throws(()=>contest.accept(forfeit,valid(forfeit)),wrong('stale_entry'));
assert.equal(contest.listResults('isora').length,2);

// A superseded route version preserves prior complete times for history but
// neither mixes them into the current classification nor resumes a stale run.
contest.begin('isora','helix_spark');
const stale=contest.launch('isora');
const key=RALLY_COMPETITION_STORAGE_KEY+':pilotA:isora';
const save=JSON.parse(values.get(key));
save.active.revision='2026-v0-superseded';
save.results[0].revision='2026-v0-superseded';
values.set(key,JSON.stringify(save));
assert.equal(contest.getActive('isora'),null);
assert.equal(contest.listResults('isora').length,2);
assert.equal(contest.listResults('isora',{currentOnly:true}).length,1);
assert.throws(()=>contest.accept(stale,valid(stale)),wrong('stale_entry'));
assert.equal(contest.begin('isora','helix_spark').stageIndex,0);

// Other editions are independent, and every full route can be walked by the
// controller without a car swap or importing personal practice bests.
for(const edition of RALLY_EDITIONS.filter(e=>e.id!=='isora')){
  assert.equal(contest.begin(edition.id,'helix_spark').carId,'helix_spark');
  for(const stage of edition.stages){
    const context=contest.launch(edition.id);
    assert.equal(context.trackId,stage.trackId);
    contest.accept(context,valid(context));
  }
  assert.equal(contest.listResults(edition.id)[0].totalMs,edition.stages.length*55000);
}
console.log('PASS rally competition: 6 editions / 27 stages, pinned revisions, safe resume/retry, exact sums, account isolation and history.');

await import('./local-ai-rally-smoke.mjs');

const {rallyClassification}=await import('../src/game/rally/rallyClassification.js');
const {RALLY_AI_IDS}=await import('../src/game/rally/localRallyAi.js');
const rivals1=Object.fromEntries(RALLY_AI_IDS.map((id,i)=>[id,50000+i*1000]));
const rivals2=Object.fromEntries(RALLY_AI_IDS.map((id,i)=>[id,120000-i*1000]));
const stage1={elapsedMs:50000,rivals:rivals1};
const stage2={elapsedMs:106000,rivals:rivals2};
const partial={rated:true,stages:[stage1,stage2],totalMs:156000};
assert.deepEqual(rallyClassification(partial,0).slice(0,2).map(row=>[row.position,row.gapMs]),[[1,0],[1,0]]);
assert.equal(rallyClassification(partial,1).find(row=>row.id==='human').position,2);
assert.equal(rallyClassification(partial,1).find(row=>row.id==='human').gapMs,1000);
assert.deepEqual(rallyClassification(partial).map(row=>row.elapsedMs),[156000,...Array(16).fill(170000)]);
assert.deepEqual(rallyClassification(partial,2),[]);
assert.deepEqual(rallyClassification({...partial,rated:false},0),[]);
assert.deepEqual(rallyClassification({...partial,stages:[stage1,{elapsedMs:82345}]},1),[]);
console.log('PASS rally stage and overall boards: persisted times only, proper ties/ranks/gaps, no solo or future results.');

await import('./mandatory-stage-turn-smoke.mjs');

await import('./rally-local-minimap-smoke.mjs');
await import('./rally-roundabout-asphalt-smoke.mjs');
