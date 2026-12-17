// Local, transient navigation routes. Never persist these in progress or let
// an arbitrary scene ID through from UI state.
const PROGRAM=new Set(['modes','story','practice','circuit','clock','circuit-ai','online',
 'weekly-gp','rally-duel','circuit-duel','rally-history','circuit-history','rally-ai-history']);
const identifier=v=>typeof v==='string'&&/^[a-z0-9][a-z0-9_-]{0,95}$/i.test(v)?v:null;
export function programFromMenuData(data){
 const view=data?.openProgram;
 if(PROGRAM.has(view))return view;
 return data?.openWeeklyGp?'weekly-gp':data?.openStory?'story':
  data?.openPractice?'practice':null;
}
// Phaser reuses the last scene data when a caller starts 'menu' without data.
export function consumeMenuEntry(settings,data){
 const program=programFromMenuData(data);
 if(settings)settings.data={};
 return program;
}
export function normalizedProgramSetup(data){
 const out={},trackKey=identifier(data?.trackKey),carId=identifier(data?.carId);
 if(trackKey)out.trackKey=trackKey;
 if(carId)out.carId=carId;
 if([2,4,17].includes(data?.capacity))out.capacity=data.capacity;
 if([1,3,5,10,20].includes(data?.laps))out.laps=data.laps;
 if([1,2,3].includes(data?.difficulty))out.difficulty=data.difficulty;
 if(['ghost','soft','full'].includes(data?.contact))out.contact=data.contact;
 if(typeof data?.rated==='boolean')out.rated=data.rated;
 if(data?.fromClock===true)out.fromClock=true;
 return out;
}
export function profileReturn(data){
 if(data?.returnPilot!==true)return null;
 const scroll=Number(data.pilotScroll);
 return {returnPilot:true,pilotScroll:Number.isFinite(scroll)?Math.max(0,Math.min(100000,scroll)):0};
}
export function returnFromPilotChild(scene,context){
 const origin=profileReturn(context);
 return origin?scene.scene.start('menu',{openPilot:true,pilotScroll:origin.pilotScroll}):scene.scene.start('menu');
}
export function settingsReturn(data){
 return profileReturn(data)??(data?.settingsFrom==='modes'?{settingsFrom:'modes'}:null);
}
export function openModeSettings(scene){
 return scene.scene.start('SettingsScene',{settingsFrom:'modes'});
}
export function returnFromSettings(scene,context){
 if(settingsReturn(context)?.settingsFrom==='modes')
  return scene.scene.start('menu',{openProgram:'modes',focusModeSettings:true});
 return returnFromPilotChild(scene,context);
}
export function openOnlineProgram(scene,onlineRoom){
 return scene.scene.start('menu',{openProgram:'online',...(onlineRoom?{onlineRoom}:{})});
}
export function openRallyCatalogue(scene,detail={}){
 const rallyId=identifier(detail.rallyId),rallyTrack=identifier(detail.trackKey);
 return scene.scene.start('TrackGarageScene',{mode:'player',rallyCatalogOnly:true,
  ...(rallyId?{rallyCompetitionReturn:rallyId}:{}),...(rallyTrack?{rallyReturnTrack:rallyTrack}:{})});
}
export function returnFromRace(scene,{afterDuel=false}={}){
 const data=scene._raceEntryData||{};
 const cfg=scene._offlineFourRace;
 const menu=(openProgram,setup)=>scene.scene.start('menu',{openProgram,
  ...(setup?{programSetup:normalizedProgramSetup(setup)}:{})});
 // Keep editor/vehicle test routes on their established destinations.
 if(scene._testMode&&scene._returnSceneKey)
  return scene.scene.start(scene._returnSceneKey,scene._returnSceneData||{});
 if(scene._jinamarOnline||scene._friendlyOnlineCircuit)return openOnlineProgram(scene);
 if(scene._weeklyGpContext)return menu('weekly-gp');
 if(scene._storyJinamarContext&&scene._returnToStoryJinamar)return scene._returnToStoryJinamar();
 if(scene._storyRaceContext)return menu('story');
 if(scene._practiceSession)return menu('practice',{trackKey:scene.trackKey,carId:scene.carId});
 const rallyId=data.rallyCompetitionEntry?.rallyId||data.rallyNavigation?.rallyId;
 if(rallyId&&data.rallyFromCatalog)return openRallyCatalogue(scene,{rallyId,trackKey:scene.trackKey});
 if(data.rallyCompetitionEntry?.rallyId)
  return scene.scene.start('TrackGarageScene',{mode:'player',localAiRallyMode:data.rallyCompetitionEntry.rated===true,
   rallyCompetitionReturn:data.rallyCompetitionEntry.rallyId,rallyReturnTrack:scene.trackKey});
 if(scene._localDuelIsolation){
  const disc=scene._jinamarLocal||scene.track?.closed===false?'rally':'circuit';
  return menu(disc+(afterDuel?'-history':'-duel'));
 }
 if(data.rallyFromCatalog)return openRallyCatalogue(scene);
 if(cfg&&data.raceProgramOrigin==='circuit-ai')
  return menu('circuit-ai',{...cfg,
    // Draft runs are unrated, but were opened from the rated setup. Restore
    // that menu (and its full venue list), not an unrelated practice setup.
    rated:cfg.draftTest===true||cfg.rated===true,fromClock:data.offlineFromClock===true});
 // Explicit empty data clears Phaser's previous menu entry (e.g. boot's mode picker).
 return scene.scene.start('menu',{});
}

