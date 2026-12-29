import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const source=read('src/game/ui/FirstVisitTutorial.js').replace(/^import .*;$/gm,"const getLanguage=()=> 'es';");
let instance=0;
const stored=new Map();
let denied=false;
const storage={
 get length(){return stored.size;},
 key:i=>[...stored.keys()][i]??null,
 getItem:k=>{if(denied)throw Error('blocked');return stored.get(k)??null;},
 setItem:(k,v)=>{if(denied)throw Error('quota');stored.set(k,v);},
 removeItem:k=>stored.delete(k)
};
globalThis.localStorage=storage;
let modal=null,button=null;
globalThis.document={
 getElementById:()=>null,
 querySelector:()=>modal,
 createElement:()=>({dataset:{},querySelector:()=>({addEventListener:(_event,fn)=>button=fn}),remove(){modal=null;}}),
 head:{appendChild(){}},body:{appendChild(el){modal=el;}}
};
const load=()=>import('data:text/javascript;base64,'+Buffer.from(source+'\n// '+(++instance)).toString('base64'));
let m=await load();
const ids=m.FIRST_VISIT_SECTION_IDS;
assert.equal(ids.length,8);
// The real first-visit dialog still appears exactly once for a new player.
assert.equal(m.showFirstVisitTutorial('settings'),true);
assert.equal(modal.dataset.section,'settings');
button();
assert.equal(m.showFirstVisitTutorial('settings'),false);
assert.equal(m.skipFirstVisitTutorialsAfterRecovery(),false,'existing device preserves unseen sections');
assert.equal(m.hasSeenSectionTutorial('garage'),false);
// A private browsing context starts empty when its previous tab is closed.
stored.clear();
m=await load();
assert.equal(m.skipFirstVisitTutorialsAfterRecovery(),true);
for(const id of ids)assert.equal(m.showFirstVisitTutorial(id),false,id);
m=await load();
for(const id of ids)assert.equal(m.hasSeenSectionTutorial(id),true,id);
// Manual opt-in survives a reload and is not cancelled by cloud recovery.
m.resetFirstVisitTutorials();
m=await load();
assert.equal(m.skipFirstVisitTutorialsAfterRecovery(),false);
for(const id of ids){assert.equal(m.showFirstVisitTutorial(id),true,id);button();}
for(const id of ids)assert.equal(m.showFirstVisitTutorial(id),false,id);
// Storage quota/security failure: no repeated modal during same runtime.
stored.clear();denied=true;m=await load();
assert.equal(m.showFirstVisitTutorial('settings'),true);button();
assert.equal(m.showFirstVisitTutorial('settings'),false);
assert.equal(m.showFirstVisitTutorial('garage'),true);button();
m=await load();
assert.equal(m.skipFirstVisitTutorialsAfterRecovery(),true);
for(const id of ids)assert.equal(m.showFirstVisitTutorial(id),false,id);
// All routes call the helper only after successful recovery/comparison.
const welcome=read('src/game/social/driverWelcome.js');
assert.match(welcome,/await restoreCloudBackup\(\{expectedAccountId:id,expectedRevision:cloud\.revision\}\);\s*skipFirstVisitTutorialsAfterRecovery\(\)/);
assert.match(welcome,/await restoreCloudBackup\(\{expectedAccountId:id,expectedRevision:revision\}\);\s*skipFirstVisitTutorialsAfterRecovery\(\)/);
assert.match(welcome,/await markCloudConfirmed\(id,cloud\.revision,cloud\.snapshot\.data\);\s*skipFirstVisitTutorialsAfterRecovery\(\)/);
assert.match(read('src/game/social/cloudAccountUi.js'),/const result=await restoreCloudBackup\(\);\s*skipFirstVisitTutorialsAfterRecovery\(\)/);
console.log('PASS: eight contextual tutorials, fresh player, recovered account, explicit replay, storage unavailable.');
