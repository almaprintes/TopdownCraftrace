import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {AI_ELO_PILOTS} from '../src/game/ai/craftraceAiEloLeague.js';
import {selectJinamarPilot,jinamarPilotPlan} from '../src/game/ai/jinamarPilot.js';

const draws=new Set(AI_ELO_PILOTS.map((_,i)=>selectJinamarPilot({rng:()=>(i+.5)/AI_ELO_PILOTS.length}).id));
assert.equal(draws.size,16);
for(const p of AI_ELO_PILOTS){
  assert.notEqual(selectJinamarPilot({previousId:p.id,rng:()=>0}).id,p.id);
  for(const roll of [0,.5,.999]){
    const plan=jinamarPilotPlan(p,()=>roll);
    assert.ok(plan.lateralAccel>=1400&&plan.lateralAccel<=1600);
    assert.ok(plan.minCornerSpeed>=122&&plan.minCornerSpeed<=128);
    assert.ok(plan.cornerRisk>=.24&&plan.cornerRisk<=.35);
  }
}
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const race=read('src/game/scenes/RaceDuelStandaloneScene.js');
assert.match(race,/this\._jinamarDuel\?selectJinamarPilot/);
assert.match(race,/live4GDriverSkill:this\._jinamarPilotPlan\?\.cornerSkill/);
assert.match(race,/name:rivalName,aiId:this\._jinamarPilot\?\.id/);
assert.match(race,/jinamarPreviousPilotId:this\._jinamarPilot\?\.id/);
const map=read('src/game/scenes/RaceStaticMinimapScene.js');
assert.match(map,/this\._jinamarDuel && this\._duelStandalone \? svgEl\('circle'/);
assert.match(map,/this\._duelBot\?\.plannerBody/);
assert.match(map,/ui\.ox \+ rivalBody\.x \* ui\.fitScale/);
assert.match(map,/ui\.oy \+ rivalBody\.y \* ui\.fitScale/);
console.log('PASS Jinámar roster, retained driver controller and minimap positioning');
