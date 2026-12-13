import assert from 'node:assert/strict';
import {normalizedProgramSetup,programFromMenuData,profileReturn,
 returnFromPilotChild,openModeSettings,returnFromSettings,settingsReturn,returnFromRace,openRallyCatalogue} from '../src/game/navigation/gameNavigation.js';
const action=(fn,extra={})=>{
 let result;
 const scene={...extra,scene:{start:(key,data)=>{result={key,data};}}};
 fn(scene);
 return result;
};
const menu=(openProgram,programSetup)=>({key:'menu',data:{openProgram,...(programSetup?{programSetup}:{})}});
assert.equal(programFromMenuData({openProgram:'circuit-ai'}),'circuit-ai');
assert.equal(programFromMenuData({openProgram:'car-editor'}),null);
assert.equal(programFromMenuData({openWeeklyGp:true}),'weekly-gp');
assert.deepEqual(normalizedProgramSetup({trackKey:'../../data',carId:'helix_spark',capacity:17,laps:42}),{carId:'helix_spark',capacity:17});
assert.deepEqual(action(returnFromRace,{_storyRaceContext:{}}),menu('story'));
assert.deepEqual(action(returnFromRace,{_weeklyGpContext:{}}),menu('weekly-gp'));
assert.deepEqual(action(returnFromRace,{_practiceSession:true,trackKey:'jinamar-historico-v1',carId:'helix_spark'}),menu('practice',{trackKey:'jinamar-historico-v1',carId:'helix_spark'}));
assert.deepEqual(action(returnFromRace,{_raceEntryData:{raceProgramOrigin:'clock'},trackKey:'santa-cruz-inverso',carId:'helix_spark'}),menu('clock',{trackKey:'santa-cruz-inverso',carId:'helix_spark'}));
const aiSettings={trackKey:'santa-cruz-inverso',carId:'avenir_gripline',capacity:17,rated:true,laps:10,difficulty:3,contact:'soft'};
assert.deepEqual(action(returnFromRace,{_raceEntryData:{raceProgramOrigin:'circuit-ai',offlineFromClock:true},_offlineFourRace:aiSettings}),menu('circuit-ai',{...aiSettings,fromClock:true}));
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
assert.deepEqual(action(returnFromRace),{key:'menu',data:undefined});
console.log('PASS navigation: exact race origins, preserved selections, rally, duels, profile and editor fallback.');
