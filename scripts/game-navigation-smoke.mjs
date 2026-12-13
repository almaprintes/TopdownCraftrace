import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {normalizedProgramSetup,programFromMenuData,consumeMenuEntry,profileReturn,
 returnFromPilotChild,openModeSettings,returnFromSettings,settingsReturn,returnFromRace,openRallyCatalogue,openOnlineProgram} from '../src/game/navigation/gameNavigation.js';
const action=(fn,extra={})=>{
 let result;
 const scene={...extra,scene:{start:(key,data)=>{result={key,data};}}};
 fn(scene);
 return result;
};
const menu=(openProgram,programSetup)=>({key:'menu',data:{openProgram,...(programSetup?{programSetup}:{})}});
assert.equal(programFromMenuData({openProgram:'circuit-ai'}),'circuit-ai');
assert.equal(programFromMenuData({openProgram:'car-editor'}),null);
// Phaser passes the previous settings.data on a start without a payload.
const reusedMenuSettings={data:{}};
const startMenu=data=>{
 if(data)reusedMenuSettings.data=data;
 return consumeMenuEntry(reusedMenuSettings,reusedMenuSettings.data);
};
const bootEntry={openProgram:'modes'};
assert.equal(startMenu(bootEntry),'modes');
assert.deepEqual(bootEntry,{openProgram:'modes'});
assert.equal(startMenu(),null);
assert.equal(startMenu({openProgram:'practice',programSetup:{carId:'helix_spark'}}),'practice');
assert.equal(startMenu(),null);
assert.equal(startMenu({openProgram:'modes',focusModeSettings:true}),'modes');
assert.equal(startMenu(),null);
assert.equal(startMenu({openPilot:true,pilotScroll:84}),null);
assert.deepEqual(reusedMenuSettings.data,{});

assert.equal(programFromMenuData({openWeeklyGp:true}),'weekly-gp');
assert.deepEqual(normalizedProgramSetup({trackKey:'../../data',carId:'helix_spark',capacity:17,laps:42}),{carId:'helix_spark',capacity:17});
assert.deepEqual(action(returnFromRace,{_storyRaceContext:{}}),menu('story'));
assert.deepEqual(action(returnFromRace,{_weeklyGpContext:{}}),menu('weekly-gp'));
assert.deepEqual(action(returnFromRace,{_practiceSession:true,trackKey:'jinamar-historico-v1',carId:'helix_spark'}),menu('practice',{trackKey:'jinamar-historico-v1',carId:'helix_spark'}));
assert.deepEqual(action(returnFromRace,{_raceEntryData:{raceProgramOrigin:'clock'},trackKey:'santa-cruz-inverso',carId:'helix_spark'}),{key:'menu',data:{}});
const aiSettings={trackKey:'santa-cruz-inverso',carId:'avenir_gripline',capacity:17,rated:true,laps:10,difficulty:3,contact:'soft'};
assert.deepEqual(action(returnFromRace,{_raceEntryData:{raceProgramOrigin:'circuit-ai',offlineFromClock:true},_offlineFourRace:aiSettings}),menu('circuit-ai',{...aiSettings,fromClock:true}));
assert.equal(programFromMenuData({openProgram:'online'}),'online');
assert.deepEqual(action(returnFromRace,{_jinamarOnline:{},_raceEntryData:{rallyFromCatalog:true}}),menu('online'));
const rematchRoom={id:'new-room',members:[]};
assert.deepEqual(action(s=>openOnlineProgram(s,rematchRoom)),{key:'menu',data:{openProgram:'online',onlineRoom:rematchRoom}});
const catalogue={key:'TrackGarageScene',data:{mode:'player',rallyCatalogOnly:true}};
assert.deepEqual(action(openRallyCatalogue),catalogue);
assert.deepEqual(action(returnFromRace,{_raceEntryData:{rallyFromCatalog:true}}),catalogue);
assert.deepEqual(action(returnFromRace,{_raceEntryData:{rallyFromCatalog:true,rallyCompetitionEntry:{rallyId:'adeje',rated:true}},trackKey:'rally-adeje-atogo'}),
 {...catalogue,data:{...catalogue.data,rallyCompetitionReturn:'adeje',rallyReturnTrack:'rally-adeje-atogo'}});
assert.deepEqual(action(s=>returnFromRace(s,{afterDuel:true}),{_localDuelIsolation:true,_jinamarLocal:true}),menu('rally-history'));
assert.deepEqual(action(returnFromRace,{_localDuelIsolation:true,track:{closed:true}}),menu('circuit-duel'));
assert.deepEqual(profileReturn({returnPilot:true,pilotScroll:-5}),{returnPilot:true,pilotScroll:0});
assert.deepEqual(action(s=>returnFromPilotChild(s,{returnPilot:true,pilotScroll:133})),{key:'menu',data:{openPilot:true,pilotScroll:133}});
assert.deepEqual(action(openModeSettings),{key:'SettingsScene',data:{settingsFrom:'modes'}});
assert.deepEqual(action(s=>returnFromSettings(s,settingsReturn({settingsFrom:'modes'}))),{key:'menu',data:{openProgram:'modes',focusModeSettings:true}});
assert.deepEqual(action(s=>returnFromSettings(s,settingsReturn({settingsFrom:'modes',returnPilot:true,pilotScroll:84}))),{key:'menu',data:{openPilot:true,pilotScroll:84}});
assert.deepEqual(action(s=>returnFromSettings(s,settingsReturn({settingsFrom:'not-a-scene'}))),{key:'menu',data:undefined});
assert.deepEqual(action(returnFromRace,{_testMode:true,_returnSceneKey:'TrackStudioScene',_returnSceneData:{fromTrackStudioPreview:true}}),{key:'TrackStudioScene',data:{fromTrackStudioPreview:true}});
assert.deepEqual(action(returnFromRace),{key:'menu',data:{}});
console.log('PASS navigation: exact race origins, preserved selections, rally, duels, profile and editor fallback.');

const {recoverPracticeLoad,takePracticeRecovery,isRaceResourceLoadFailure}=await import('../src/game/localDuel/practiceLoadRecovery.js');
const session=new Map(),storage={getItem:k=>session.get(k),setItem:(k,v)=>session.set(k,v),removeItem:k=>session.delete(k)};
const loc={href:'https://almaprintes.github.io/TopdownCraftrace/dev/',replace(url){this.href=url;}};
assert.equal(isRaceResourceLoadFailure(new Error('Importing a module script failed.')),true);
assert.equal(isRaceResourceLoadFailure(new Error('Missing scene export RaceScene')),false);
assert.equal(recoverPracticeLoad({storage,location:loc,now:1800000000000}),true);
assert.match(loc.href,/practiceUpdate=1800000000000$/);
assert.equal(recoverPracticeLoad({storage,location:loc}),false);
assert.equal(takePracticeRecovery({storage,location:loc}),true);
assert.equal(takePracticeRecovery({storage,location:loc}),false);
assert.equal(recoverPracticeLoad({storage,location:{href:'https://almaprintes.github.io/TopdownCraftrace/beta/'}}),false);

const chrome=path=>readFileSync(new URL('../src/game/'+path,import.meta.url),'utf8');
assert.match(chrome('ui/app-header.css'),/button\.tdr-app-back\{[\s\S]+height:44px!important/);
assert.match(chrome('localDuel/duelUi.js'),/header\.append\(button\(msg\('Volver','Back'\)[\s\S]+?'tdr-app-back'\)\);[\s\S]+?header\.append\(identity\)/);
assert.match(chrome('scenes/SettingsDomScene.js'),/class="s2back tdr-app-back"/);
assert.doesNotMatch(chrome('ui/settings-racing-chooser.css'),/\.s2back\{order:3/);
assert.match(chrome('ui/TdrAppHeader.js'),/header\.append\(back,label,tools,/);
assert.match(chrome('ui/jinamarOnlineLobby.js'),/title\.append\(close,heading\)/);
console.log('PASS shared Back chrome: same 44-pixel control before title, without replacing navigation handlers.');
