import assert from 'node:assert/strict';
import {AI_ELO_PILOTS} from '../src/game/ai/craftraceAiEloLeague.js';
import {aiCareerKey,aiRouteFamiliarity,AI_ROUTE_REPETITION_CAP,readAiRouteRepetitions,
 readCurrentPlayerAiElo,saveRatedAiCareerRace,saveAiCareerRace} from '../src/game/ai/aiPilotCareer.js';
import {offlineRatedDriverSkill,live4GCornerDecisions} from '../src/game/ai/craftraceLive4GDriverSkill.js';
import {jinamarPilotPlan} from '../src/game/ai/jinamarPilot.js';
const map=new Map(),storage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)};
const one=aiCareerKey('one'),two=aiCareerKey('two');
const stages=['rally-isora-aripe-chio','rally-isora-cueva-polvo','recalvi'];
const record=(id,bot='falcon',routes=stages)=>({id,at:1,track:'Rally',
 routes,finishers:[{id:'human',elapsedMs:240000},{id:bot,elapsedMs:239000}]});
const read=(scope=one)=>readAiRouteRepetitions(scope,stages,storage);
assert.deepEqual(read(),Object.fromEntries(stages.map(s=>[s,{}])));
assert.ok(saveRatedAiCareerRace(one,record('one'),storage));
assert.equal(saveRatedAiCareerRace(one,record('one'),storage),false);
assert.ok(saveAiCareerRace(one,{...record('practice','viper'),unrated:true},storage));
assert.ok(saveAiCareerRace(one,record('archive','viper'),storage));
assert.ok(saveRatedAiCareerRace(one,record('different','comet',['recalvi','recalvi']),storage));
assert.deepEqual(read(),{[stages[0]]:{falcon:1},[stages[1]]:{falcon:1},recalvi:{falcon:1,comet:1}});
assert.deepEqual(read(two),Object.fromEntries(stages.map(s=>[s,{}])));
assert.ok(saveRatedAiCareerRace(two,record('rated','falcon',[]),storage));
assert.ok(saveRatedAiCareerRace(one,record('rating-check','falcon',[]),storage));
const mirror=aiCareerKey('mirror');
for(const row of JSON.parse(storage.getItem(one))) {
  if(row.eloRule)saveRatedAiCareerRace(mirror,{...row,routes:[]},storage);
  else saveAiCareerRace(mirror,{...row,routes:[]},storage);
}
assert.equal(readCurrentPlayerAiElo(one,storage),readCurrentPlayerAiElo(mirror,storage));
for(let i=0;i<30;i++)assert.ok(saveRatedAiCareerRace(one,record('later-'+i,'falcon',['recalvi']),storage));
assert.equal(read().recalvi.falcon,AI_ROUTE_REPETITION_CAP);
assert.equal(read()[stages[0]].falcon,1);
assert.ok(aiRouteFamiliarity(1)>0&&aiRouteFamiliarity(3)>aiRouteFamiliarity(1));
assert.equal(aiRouteFamiliarity(90),1);
const pilot=AI_ELO_PILOTS.find(p=>p.id==='falcon');
for(const face of [1,6]){
  const cold=offlineRatedDriverSkill(pilot.elo,face),warm=offlineRatedDriverSkill(pilot.elo,face,1);
  assert.equal(warm.quality,cold.quality);
  assert.equal(warm.lineUncertainty,cold.lineUncertainty);
  assert.equal(warm.die,cold.die);
  assert.ok(warm.hesitation<cold.hesitation);
  assert.deepEqual(live4GCornerDecisions(warm,0),live4GCornerDecisions(cold,0));
}
const cold=jinamarPilotPlan(pilot,()=>.5),warm=jinamarPilotPlan(pilot,()=>.5,1);
assert.equal(warm.cornerSkill.die,cold.cornerSkill.die);
assert.ok(warm.cornerSkill.hesitation<cold.cornerSkill.hesitation);
assert.equal(warm.lateralAccel,cold.lateralAccel);
console.log('PASS AI route learning: per-rival, exact route and account, rated-only, capped with diminishing gains, no direct Elo or die changes.');
