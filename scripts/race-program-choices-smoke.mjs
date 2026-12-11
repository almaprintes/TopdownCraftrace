import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

// Evaluate the actual menu handlers with a minimal document. Heavy game
// imports (Phaser and Vite asset pipelines) are replaced with known stubs.
const src=readFileSync(new URL('../src/game/localDuel/duelUi.js',import.meta.url),'utf8')
  .replace(/^import .*$/gm,'').replace(/import\.meta\.env/g,'env').replace(/^export /gm,'');
class Node {
  constructor(tag='div'){
    this.tag=tag;this.children=[];this.dataset={};this.handlers={};this.isConnected=true;
    this.classList={add(){}};this.style={setProperty(){}};
  }
  append(...children){for(const node of children){node.parent=this;this.children.push(node);}}
  replaceChildren(...children){this.children=[];this.append(...children);}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this);this.isConnected=false;}
  setAttribute(){}
  addEventListener(event,fn){this.handlers[event]=fn;}
  querySelector(selector){
    const kind=/^\[data-kind="(.*)"\]$/.exec(selector)?.[1];
    return tree(this).find(n=>kind?n.dataset.kind===kind:n.tag===selector);
  }
  focus(){}
  click(){if(!this.disabled)this.handlers.click?.();}
  set value(v){this._value=v;}
  get value(){return this._value??tree(this).find(n=>n.tag==='option')?.value??'';}
}
const tree=n=>[n,...n.children.flatMap(tree)];
const body=new Node('body');
const storage=new Map();
const localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)};
let previewCar;
const launch=runInNewContext(src+'\nmountRaceProgram;',{
  env:{},document:{body,createElement:t=>new Node(t)},localStorage,getLanguage:()=>'es',
  getTrackPublicName:id=>id,duelTurn:()=>null,getPilotProfile:()=>({name:'Piloto'}),
  duelTrackGroups:()=>({circuits:['base','back','locked','jinamar'],rallies:[{name:'Rally',tracks:['stage']}]}),
  JINAMAR_NATIVE_TRACK:'jinamar',isDuelCourse:()=>true,isCircuitAlternate:id=>id==='back',isTrackUnlocked:id=>id!=='locked',
  devFullTrackAccessEnabled:()=>false,isDevSelectableStage:id=>id==='stage',
  circuitVariantParent:id=>id==='back'?'base':null,circuitVariantFor:id=>id==='base',
  saveCircuitDirection:(store,id,direction)=>store.setItem('direction:'+id,direction),
  selectedCircuitRaceId:(id,store)=>id==='base'&&store.getItem('direction:base')==='inverse'?'back':id,
  readDuels:()=>({pending:null,history:[]}),mountDuelVenueCard:()=>({root:new Node(),update(){},setPracticeCar:car=>{previewCar=car?.id;}}),
  practiceGarageCars:()=>[{id:'helix_spark',name:'HÉLIX SPARK'},{id:'avenir_gripline',name:'AVENIR Gripline'}],
  AI_ELO_PILOTS:[{id:'comet',name:'Vera Cometa'}],RALLY_EDITIONS:[{name:'Rally Guía de Isora'}],
  LOCAL_AI_PLAYER_START_ELO:1350,
  aiRaceEloBadge:change=>change?Object.assign(new Node('span'),{textContent:'Elo '+change.before+' → '+change.after+' (+'+change.delta+')'}):null,
  currentAiCareerScope:()=> 'active-pilot',
  readAiRaceHistory:scope=>{
    assert.equal(scope,'active-pilot');
    const player={id:'human',position:2,elapsedMs:62000,gapMs:2000,elo:{before:1350,after:1354,delta:4}};
    return [{id:'rally-test',track:'Rally Guía de Isora',at:1700000000000,player,
      standings:[{id:'comet',position:1,elapsedMs:60000,gapMs:0},player]}];
  },
  resultPortrait:()=>new Node(),formatRaceResultTime:ms=>ms/1000+'s',formatRaceResultGap:ms=>'+'+ms/1000+'s'
});
let action;
const lobby=new Node(),play=new Node(),scene={selectedCarId:'avenir_gripline',selectedTrackKey:'base',events:{once(){},off(){}},
  _startSelectedMode:(mode,opts)=>{action=[mode,localStorage.getItem('tdr2:trackKey'),localStorage.getItem('direction:base'),opts.practiceCarId];},
  _openOfflineFourSetup:(n,opts)=>{action=['circuits',n,opts.rated,opts.practiceCarId,opts.practiceTrackKey];},scene:{start:(key,data)=>{action=[key,JSON.stringify(data)];}}};
const open=()=>launch(scene,lobby,()=>{action=['legacy'];},play);
const kind=id=>tree(body).find(n=>n.dataset.kind===id);
const byLabel=s=>tree(body).find(n=>n.tag==='button'&&n.textContent===s);
open();
assert.deepEqual(tree(body).filter(n=>n.dataset.kind).map(n=>n.dataset.kind),['practice','ai','duel','online']);
assert.equal(kind('online').disabled,true);kind('online').click();assert.equal(action,undefined);
kind('practice').click();
const [select,carSelect]=tree(body).filter(n=>n.tag==='select');
assert.deepEqual(tree(carSelect).filter(n=>n.tag==='option').map(n=>n.value),['helix_spark','avenir_gripline']);
assert.equal(carSelect.value,'avenir_gripline');assert.equal(previewCar,'avenir_gripline');
carSelect.value='helix_spark';carSelect.handlers.change();assert.equal(previewCar,'helix_spark');
assert.deepEqual(tree(select).filter(n=>n.tag==='option').map(n=>n.value),['base','back','stage']);
select.value='back';byLabel('Entrar en pista').click();
assert.deepEqual(action,['timeattack','base','inverse','helix_spark']);assert.equal(lobby.inert,false);assert.equal(scene.selectedCarId,'avenir_gripline');
open();kind('practice').click();byLabel('Modos clásicos').click();assert.deepEqual(action,['legacy']);
open();kind('practice').click();byLabel('Practicar contra la IA').click();assert.deepEqual(action,['circuits',4,false,'avenir_gripline','back']);
open();kind('ai').click();kind('ai').click();assert.deepEqual(action,['circuits',4,true,undefined,undefined]);
open();kind('ai').click();kind('duel').click();
assert.deepEqual(action,['TrackGarageScene','{"mode":"player","localAiRallyMode":true}']);
open();kind('duel').click();assert.ok(tree(body).some(n=>n.tag==='h1'&&n.textContent==='Duelo por turnos'));
byLabel('Volver').click();byLabel('Palmarés · Duelos por turnos').click();
assert.ok(tree(body).some(n=>n.tag==='h1'&&n.textContent==='Palmarés'));
byLabel('Volver').click();byLabel('Volver').click();assert.equal(lobby.inert,false);
open();byLabel('Mis carreras IA').click();
assert.ok(tree(body).some(n=>n.tag==='h1'&&n.textContent==='Mis carreras IA'));
const race=tree(body).find(n=>n.className==='tdr-ai-archive-row');assert.ok(race);
assert.ok(tree(race).some(n=>n.textContent==='P2 / 2'));race.click();
assert.ok(tree(body).some(n=>n.tag==='h1'&&n.textContent==='Rally Guía de Isora'));
assert.ok(tree(body).some(n=>n.textContent==='Vera Cometa'));
assert.ok(tree(body).some(n=>n.textContent==='Elo 1350 → 1354 (+4)'));
assert.ok(tree(body).some(n=>n.textContent==='+2s'));byLabel('Volver').click();
assert.ok(tree(body).find(n=>n.textContent==='Mis carreras IA'));
byLabel('Volver').click();kind('ai').click();byLabel('Mis carreras IA').click();byLabel('Volver').click();
assert.ok(tree(body).find(n=>n.textContent==='Contra la IA'));
// Test the real departure handler, including race data and untouched garage selection.
const menu=readFileSync(new URL('../src/game/scenes/MenuGameModesScene.js',import.meta.url),'utf8')
  .replace(/^import .*$/gm,'').replace(/^export /gm,'');
let animated=0,departed;
const Menu=runInNewContext(menu+'\nMenuScene;',{
  CurrentMenuScene:class {},isSoloRallyTrack:id=>id==='stage',localStorage,
  recordModeStart(){},selectedCircuitRaceId:(id,store)=>id==='base'&&store.getItem('direction:base')==='inverse'?'back':id,
  IS_PROD_BUILD:false,runLobbyRaceDeparture:(_scene,launch)=>{animated++;launch();}
});
const menuScene=new Menu();menuScene.selectedCarId='avenir_gripline';menuScene.selectedTrackKey='base';
menuScene.scene={start:(name,data)=>{departed=[name,data.carId,data.trackKey,data.gameMode];}};
menuScene._startSelectedMode('timeattack',{practiceCarId:'helix_spark'});
assert.deepEqual(departed,['race','helix_spark','back','timeattack']);
assert.equal(localStorage.getItem('tdr2:carId'),'avenir_gripline');assert.equal(animated,0);
menuScene._startSelectedMode('timeattack');
assert.deepEqual(departed,['race','avenir_gripline','back','timeattack']);assert.equal(animated,1);
const wideSource=readFileSync(new URL('../src/game/scenes/RaceWideCameraPreviewScene.js',import.meta.url),'utf8')
  .replace(/^import .*$/gm,'').replace(/^export /gm,'');
const wideParent=/class RaceScene extends (\w+)/.exec(wideSource)[1];
const Wide=runInNewContext(wideSource+'\nRaceScene;',{
  [wideParent]:class{init(data){this.carId=data.carId;this.trackKey=data.trackKey;}},localStorage,
  hasTrack:()=>true,isPhotoRallyStage:()=>false,JINAMAR_NATIVE_TRACK:'jinamar'
});
const practiceRace=Object.create(Wide.prototype);
practiceRace.init({carId:'helix_spark',trackKey:'back'});
assert.equal(practiceRace.ttCarBestKey,'tdr2:ttBestCar:back:helix_spark');
console.log('PASS race programme: four choices, unlocked practice and reverse, classics, AI circuit/rally, local duel, archive and blocked online.');
