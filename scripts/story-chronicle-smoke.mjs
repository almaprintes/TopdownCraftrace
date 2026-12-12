import assert from 'node:assert/strict';
import {storyChronicle} from '../src/game/story/storyChronicle.js';

const human={id:'human',generation:1,name:'Piloto QA'};
const iris={id:'iris',name:'Iris Sprint'},vera={id:'vera',name:'Vera Cometa'},alex={id:'alex',name:'Álex Falcón'};
const ms=[34000,34210,34255,35160];
const rows=[vera,iris,human,alex].map((p,i)=>({...p,place:i+1,ms:ms[i]}));
const gp={event:0,slot:0,season:1,generation:1,track:'track01',rows,facts:{
 grid:[iris,vera,alex,human].map((p,i)=>({id:p.id,lapMs:11000+i*80})),
 laps:[{id:'iris',times:[11200,11200,11810]},{id:'vera',times:[11300,11400,11300]},
       {id:'human',times:[11200,11200,11855]},{id:'alex',times:[11960,11800,11400]}],
 humanContacts:2
}};
const state={eventNumber:1,human,grid:[iris,vera,alex],lineage:[],legends:[],results:[gp]};
const story=storyChronicle(state,gp,{venue:'Karting Américas'});
assert.match(story.headline,/Vera.*0,210 s/);
assert.match(story.lead,/0:34.000.*Iris Sprint/);
assert.match(story.paragraphs.join(' '),/Iris Sprint consiguió la pole.*terminó en el puesto 2/);
// Here Iris and the player tie on cumulative after lap two, so don't invent an intermediate leader.
assert.doesNotMatch(story.paragraphs.join(' '),/El orden cambió/);
assert.match(story.paragraphs.join(' '),/diferencia más ajustada.*0,045 s.*Piloto QA/);
assert.match(story.paragraphs.join(' '),/ganó 1 puesto.*2 contactos.*al frente del campeonato con 25 puntos/);
assert.equal(story.report.player.grid,4);

const decisive={...gp,facts:{...gp.facts,laps:gp.facts.laps.map(r=>r.id==='iris'?{...r,times:[11180,11180,11850]}:r)}};
assert.match(storyChronicle(state,decisive,{venue:'Atlántico',language:'en'}).paragraphs.join(' '),
 /Iris Sprint led on cumulative time after 2 laps. The order changed on the final lap/);

const rally={...gp,track:'rally-test',facts:{
 rallyOrder:['alex','iris','human','vera'],penaltyMs:1000,humanSplits:[11000,11000,12255-1000],
 rallySplits:[{id:'iris',times:[10800,21500,34210]},{id:'vera',times:[11200,21800,34000]},
   {id:'human',times:[11000,22000,33255]},{id:'alex',times:[11200,22900,35160]}]
}};
const r=storyChronicle({...state,results:[rally]},rally,{venue:'Recalvi',kind:'rally'});
assert.match(r.paragraphs.join(' '),/Iris Sprint mandaba en el segundo parcial.*0,300 s.*primero en la clasificación oficial/);
assert.match(r.paragraphs.join(' '),/turno 3 de 4.*1,000 s de penalización/);
assert.doesNotMatch(r.paragraphs.join(' '),/pole/);

const old=storyChronicle(state,{...gp,facts:undefined},{venue:'Atlántico'});
assert(old.paragraphs.length>=2);
assert.doesNotMatch([old.headline,old.lead,...old.paragraphs].join(' '),/pole|contactos|cambió en la última vuelta/);
const malformed=storyChronicle(state,{...gp,facts:{grid:[null,null,null,null],laps:[null]}},{venue:'Atlántico'});
assert.deepEqual(malformed.paragraphs,old.paragraphs);
assert.equal(storyChronicle(state,{...gp,rows:[]},{venue:'Atlántico'}),null);
const tieRows=rows.map((r,i)=>i===1?{...r,ms:rows[0].ms,place:1}:r);
const tie={...gp,rows:tieRows,facts:undefined};
const equal=storyChronicle({...state,results:[tie]},tie,{venue:'Atlántico'});
assert.match(equal.headline,/Empate por la victoria/);
assert.match(equal.lead,/Vera Cometa e Iris Sprint compartieron la victoria/);
console.log('PASS Campaign chronicle: official race, tie, rally splits/penalty, grid, decisive lap, championship, sparse and malformed history.');
