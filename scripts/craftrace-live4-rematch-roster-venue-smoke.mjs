// DEV LIVE 4: names from the permanent 16-driver roster, authorized
// rematches and host-editable venue. Protect LIVE 2 and prior race results.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {AI_ELO_PILOTS,eloDieProbabilities} from '../src/game/ai/craftraceAiEloLeague.js';
import {live4AiPilotForSeat,live4AiRoster} from '../src/game/online/craftraceLive4AiIdentity.js';
import {friendlyCourseFromRoom} from '../src/game/online/friendlyRoomCourse.js';
import {live4SeatName} from '../src/game/online/craftraceLiveV2PilotNames.js';
assert.equal(AI_ELO_PILOTS.length,16);
for(const seed of ['85f29db0-6134-4e2e-8577-5641c07ce070',
 '483e128b-1479-4c25-9ec5-5f3f9fd15d31']){
 const chosen=Array.from({length:4},(_,seat)=>live4AiPilotForSeat(seed,seat));
 assert.equal(new Set(chosen.map(p=>p.id)).size,4,'Four AI must all be distinct');
 for(let seat=0;seat<4;seat++){
  assert.equal(chosen[seat],live4AiPilotForSeat(seed,seat));
  assert.equal(live4SeatName({seat,kind:'ai',difficulty:3},[],seed),chosen[seat].name);
  assert.ok(chosen[seat].name.split(' ').length>=2,'Full pilot name');
 }
 const sub=live4AiRoster(seed,[{kind:'human',seat:0},{kind:'ai',seat:1},
  {kind:'human',seat:2},{kind:'ai',seat:3}]);
 assert.deepEqual(sub.map(x=>x.pilot.id),[chosen[1].id,chosen[3].id]);
}
assert.equal(live4SeatName({seat:1,kind:'ai',difficulty:3},[]),'IA EXPERTO · 2',
 'Legacy no-seed compatibility');
assert.equal(live4SeatName({seat:0,kind:'human',player_id:'x'},
 [{player_id:'x',nick:'HUGOFRESCO'}],'any'), 'HUGOFRESCO');
const rookie=eloDieProbabilities(900),ace=eloDieProbabilities(1800);
assert.ok(ace[5]>rookie[5]&&ace[0]<rookie[0],
 'High Elo should favour high dice results in experimental G');
const bridge=readFileSync('src/game/online/craftraceLiveV2RaceBridge.js','utf8');
assert.ok(bridge.includes('aiIdentitySeed:room.ai_identity_seed||room.id'));
assert.ok(bridge.includes('requestLiveV2Rematch(roomId)'));
assert.ok(bridge.includes('acceptLiveV2Rematch(roomId)'));
assert.ok(bridge.includes('rematchRoomId=s.rematch_room_id'));
assert.ok(bridge.includes('setLive4GuidedGForRoom(next.id,guidedGTrial)'));
const lobby=readFileSync('src/game/ui/craftraceLiveV2Lobby.js','utf8');
for(const key of ['data-select-track','data-select-car','data-join-car',
 'data-edit-track','data-edit-car','setLiveV2Venue(room.id',
 'trackId:$(',"carId:$(", 'initialRoom?.id']){
 assert.ok(lobby.includes(key),'Missing LIVE4 venue/rematch control: '+key);
}
const stats=readFileSync('src/game/scenes/StatsRaceControlHubScene.js','utf8');
assert.ok(stats.includes('live4RematchRoom')&&stats.includes('initialRoom:next'));
// Protect the exact destination from a black screen: no 'stats' scene exists.
// The real scene key is StatsScene, registered by the lazy loader.
const registry=readFileSync('src/game/game.js','utf8');
const baseStats=readFileSync('src/game/scenes/StatsScene.js','utf8');
assert.ok(registry.includes('StatsScene:{load:()'));
assert.ok(baseStats.includes("super('StatsScene')"));
const start=' const openRematchLobby=next=>{';
const end='\n const showResults=()=>{';
const startAt=bridge.indexOf(start),endAt=bridge.indexOf(end,startAt);
assert.ok(startAt>=0&&endAt>startAt,'Rematch navigation must be present');
const source=bridge.slice(startAt,endAt);
assert.ok(source.includes("scene.scene.start('StatsScene'"));
assert.ok(!source.includes("scene.scene.start('stats'"));
let navigation=null;
const sceneForTest={carId:'avenir',scene:{start:(key,data)=>{navigation={key,data};}}};
const priorRoom={members:[{player_id:'test-host',seat:0}]};
const onRematch=Function('scene','room','friendlyCourseFromRoom','openOnlineProgram',source+';return openRematchLobby;')(
  sceneForTest,priorRoom,friendlyCourseFromRoom,(scene,next)=>scene.scene.start('menu',{openProgram:'online',onlineRoom:next}));
const newRoom={id:'new-room',track_id:'karting-canarias-4096',car_id:'avenir',
 members:[{player_id:'test-host',seat:0}],state:'waiting'};
onRematch(newRoom);
assert.equal(navigation?.key,'StatsScene');
assert.equal(navigation.data.live4RematchRoom,newRoom,
 'Keep full server-authorized new room snapshot, not previous race results');
assert.equal(navigation.data.live4RematchExpectedHumans,1);
assert.equal(navigation.data.liveCarId,'avenir');
assert.equal(navigation.data.raceControlTrackId,'karting-canarias-4096');
const jinamarRoom={...newRoom,id:'d56a7880-20a0-4795-9168-e1fc135a8bef',
 track_id:'jinamar-historico-v1',car_id:'helix_spark',physics_version:1,
 direction:'forward',laps:1,capacity:2,fill_ai:false};
onRematch(jinamarRoom);
assert.deepEqual(navigation,{key:'menu',data:{openProgram:'online',onlineRoom:jinamarRoom}});
const friendlyRing={...jinamarRoom,track_id:'speed-ring',physics_version:2,laps:5};
onRematch(friendlyRing);
assert.deepEqual(navigation,{key:'menu',data:{openProgram:'online',onlineRoom:friendlyRing}});
assert.throws(()=>onRematch({id:'invalid-room'}),/Revancha sin sala autorizada/);
const director=readFileSync('src/game/online/craftraceLiveV2BotDirector.js','utf8');
assert.ok(director.includes('rollEloAiDie(bot.aiPilot.elo)'));
assert.ok(!bridge.includes('createLiveRoom('),'LIVE 2 transport untouched');
const sql=readFileSync('supabase/migrations/20261121_043_craftrace_live_v2_rematch_venue.sql','utf8');
assert.ok(sql.includes('v_finished<>v_total')&&sql.includes('rematch_room_id'));
assert.ok(sql.includes('on conflict (room_id,user_id) do update set last_seen=now()'));
assert.ok(sql.includes('revoke all on function public.craftrace_live_v2_accept_rematch'));
console.log('PASS LIVE 4: 16 stable AI full names, Elo G dice, editable venue, private rematch seats and no LIVE 2 change');
