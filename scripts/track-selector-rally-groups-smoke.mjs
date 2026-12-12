import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {currentPlayerTrackKey,partitionSelectorTracks,rallySelectorGroupId,selectRallyGroupIndex} from '../src/game/tracks/trackSelectorRallyGroups.js';

const tracks=[
  {key:'karting-tenerife'}, {key:'rally-isora-alcala-playa-san-juan'},
  {key:'rally-laguna-candelaria',meta:{eventStage:'TC9'}},
  {key:'rally-granadilla-la-cisnera'}, {id:'rally-arafo-los-loros'},
  {key:'rally-laguna-boqueron-valle-guerra',meta:{meta:{eventStage:'TC1'}}},
  {key:'rally-isora-cueva-polvo'}, {key:'karting-canarias'},
  {key:'rally-granadilla-atogo',meta:{eventStage:'TC1/4/7'}},
  {key:'rally-laguna-villa-tegueste',meta:{eventStage:'TC3/6'}},
  {key:'rally-isora-aripe-chio'},
  {key:'rally-norte-san-juan-de-la-rambla',meta:{eventStage:'TC4/7'}},
  {key:'rally-isla-la-esperanza-casas-altas',meta:{eventStage:'TC7/9'}},
  {key:'rally-isla-tabaiba-igueste',meta:{eventStage:'TC1'}},
  {key:'rally-isla-arafo-los-loros',meta:{eventStage:'TC6/8'}},
  {key:'rally-adeje-atogo',meta:{eventStage:'TC7/10'}},
  {key:'rally-adeje-karting-club-tenerife-recalvi-short',meta:{eventStage:'TC6'}},
  {key:'rally-adeje-costa-adeje',meta:{eventStage:'TC1/4'}},
  {key:'rally-isla-icor-fasnia',meta:{eventStage:'TC3/5'}},
  {key:'rally-isla-poris-arico-viejo',meta:{eventStage:'TC2/4'}},
];
const {groups,circuitIndices}=partitionSelectorTracks(tracks);
assert.deepEqual(circuitIndices,[0,7]);
assert.deepEqual(groups.map(g=>[g.name,g.indices]),[
  ['Rally Guía de Isora',[6,10,1]],['Rally Villa de Granadilla',[8,3]],
  ['Rally Ciudad de La Laguna',[5,9,2]],['Rally Villa de Adeje',[17,16,15]],['Rally Orvecame Norte',[11]],
  ['Rally Isla Tenerife',[13,19,18,14,12]], ['Arafo–Los Loros',[4]],
]);
assert(groups.at(-1).standalone);
const retiredArafo='rally-arafo-los-loros',islaArafo='rally-isla-arafo-los-loros';
assert.equal(currentPlayerTrackKey(retiredArafo,false),islaArafo);
assert.equal(currentPlayerTrackKey(retiredArafo,true),retiredArafo);
assert.equal(currentPlayerTrackKey(islaArafo,false),islaArafo);
const devTracks=tracks.filter(track=>{
  const id=track.key||track.id;
  return currentPlayerTrackKey(id,false)===id;
});
const devGroups=partitionSelectorTracks(devTracks).groups;
assert.ok(!devGroups.some(g=>g.id==='arafo'),'No standalone Arafo in the DEV selector');
assert.ok(devGroups.find(g=>g.id==='isla').indices.some(i=>devTracks[i].key===islaArafo));

assert.equal(rallySelectorGroupId({key:'santa-cruz'}),null);
assert.equal(rallySelectorGroupId({key:'rally-arafo-prototype'}),null);
assert.equal(partitionSelectorTracks([tracks[4]]).groups.length,1,'Arafo remains available standalone without the DEV rallies');
assert.equal(selectRallyGroupIndex(groups[2],2,()=>false),2,'Reenter at last chosen stage');
assert.equal(selectRallyGroupIndex(groups[2],2,i=>i===2||i===5),9,'Locked prior selection cannot supersede playable entries');
assert.equal(selectRallyGroupIndex(groups[2],2,()=>true),5,'All locked still shows correct masked details');
const progression=readFileSync('src/game/scenes/TrackGarageProgressionScene.js','utf8');
const touch=readFileSync('src/game/scenes/TrackGarageAndroidTouchScene.js','utf8');
assert.match(progression,/group\?\.indices\?\?circuitIndices/);
assert.match(touch,/this\._trackCategory=\(this\._localAiRallyMode\|\|this\._rallyCatalogOnly\)\?'rallies':'home'/,'Standard entry keeps both categories; rated rally entry opens the rally catalogue');
assert.match(progression,/allGroups\.filter\(g=>getRallyEdition\(g\.id\)\)/,'Rated entry shows only authored rally editions');
assert.match(progression,/categoryTile\('circuits',circuitLabel/);
assert.match(progression,/categoryTile\('rallies',rallyLabel/);
assert.match(progression,/const groupCards=category==='rallies'&&!group/);
assert.match(progression,/if\(!IS_PROD_BUILD&&category==='rallies'&&!group\)/,'Jinámar appears only in the Rally catalogue');
assert.match(progression,/onBack:\(\)=>this\._backTrackCategory\(\)/);
assert.match(progression,/if\(this\._trackRallyGroup\)\{this\._leaveTrackRallyGroup\(\);return;\}/);
assert.match(progression,/if\(this\._localAiRallyMode\|\|this\._rallyCatalogOnly\)\{this\.scene\.start\('menu',\{openProgram:'modes'\}\);return;\}/,'Both entry routes leave the selector via Jugar');
assert.match(touch,/Number\(card\.dataset\.index\)/);
assert.match(touch,/const index=railIndices\[ordinal\]/);
assert.match(touch,/const actionable=.*'\[data-index\],\.tdr-ts-select'/,'Only legacy stage/select actions synthesize touches; Back stays a native button');
console.log('PASS: all rally families, official TC order, standalone Arafo, canonical rail IDs, back and saved/locked behavior.');
