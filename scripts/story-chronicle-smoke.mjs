import assert from 'node:assert/strict';
import {storyTitleOutlook} from '../src/game/story/storyLeague.js';
import {storyChronicle,storyChronicleTeaser} from '../src/game/story/storyChronicle.js';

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
// Match the reported 151–123 gap after nine rounds. This article is
// generated from the existing save, never by rewriting the old result.
const kai={id:'kai',name:'Kai Blaze'};
const withTable=(a,b)=>{
 const results=a.map((place,slot)=>({event:slot,slot,season:1,generation:1,track:'arafo',
  rows:[{...human,place,ms:399630},{...kai,place:b[slot],ms:403763}]}));
 return {...state,human,grid:[kai],eventNumber:results.length,results};
};
const played=[1,1,1,1,2,3,4,7,17],kaiPlayed=[4,6,7,8,1,1,1,2,16];
const locked=withTable(played,kaiPlayed);
const ninth=locked.results.at(-1),math=storyTitleOutlook(locked,ninth);
assert.equal(math.leader.points,151);
assert.equal(math.rivals[0].row.points,123);
assert.equal(math.rivals[0].max,148);
assert.equal(math.clinched,true);
assert.match(storyChronicleTeaser(ninth,{state:locked,venue:'Arafo'}).headline,/campeón a falta de una prueba/);
assert.match(storyChronicle(locked,ninth,{venue:'Arafo',kind:'rally'}).paragraphs[0],/campeón matemático con 151.*25 puntos.*123.*148/);
assert.match(storyChronicle(locked,ninth,{venue:'Arafo',language:'en'}).paragraphs[0],/secured the title on 151.*25.*123.*148/);
const alive=withTable(played,[...kaiPlayed.slice(0,8),3]);
const open=storyTitleOutlook(alive,alive.results.at(-1));
assert.equal(open.clinched,false);
assert.equal(open.guarantee,4,'P4 ties on points but wins the actual countback');
assert.match(storyChronicle(alive,alive.results.at(-1),{venue:'Arafo'}).paragraphs.at(-1),/título sigue abierto.*P4 o mejor/);
const exact=withTable(Array(9).fill(1),[...Array(8).fill(1),17]);
const shared=storyTitleOutlook(exact,exact.results.at(-1));
assert.equal(shared.clinched,false,'a perfect countback tie remains possible');
assert.equal(shared.guarantee,16);
const countback=withTable(played,[1,1,2,3,4,5,6,4,10]);
const count=storyTitleOutlook(countback,countback.results.at(-1));
assert.equal(count.rivals[0].max,151);
assert.equal(count.clinched,true,'equal attainable points cannot undo a superior countback');
const sparse={...locked,results:locked.results.slice(-2)};
assert.equal(storyTitleOutlook(sparse,ninth),null,'missing scores cannot certify a champion');
assert.equal(storyTitleOutlook(locked,{...ninth,slot:9}),null,'cannot certify a missing final round');
console.log('PASS Campaign chronicle: official race, tie, rally splits/penalty, grid, decisive lap, championship, sparse and malformed history.');
