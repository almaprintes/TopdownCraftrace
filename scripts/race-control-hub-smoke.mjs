// Focused static smoke for RACE CONTROL 2.0 DEV integration.
// This protects entry routing and shipped asset paths, not visual/mobile quality.
import fs from 'node:fs';
import assert from 'node:assert/strict';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const exists=p=>fs.existsSync(new URL('../'+p,import.meta.url));
const game=read('src/game/game.js');
const scene=read('src/game/scenes/StatsRaceControlHubScene.js');
const hub=read('src/game/ui/raceControlHub.js');
const css=read('src/game/ui/raceControlHub.css');
assert.match(game,/StatsScene:\{load:\(\)=>IS_PROD_BUILD\?import\('\.\/scenes\/StatsTesterExchangeScene\.js'\):import\('\.\/scenes\/StatsRaceControlHubScene\.js'\)/,
  'Production must still load untouched StatsTesterExchangeScene');
assert.match(scene,/data\?\.onlineFromLobby===true/,'Lobby entry must be explicit');
assert.match(scene,/raceControlTrackId:''/,'Must suppress inherited delayed direct ranking render');
assert.match(scene,/this\._rc2PreferredTrack/,'Must preserve selected circuit from lobby');
assert.match(scene,/this\._showRaceControlHub\(\)/,'Lobby must open the new hub');
assert.match(scene,/this\._renderBroadcastRecords\(this\._rc2PreferredTrack\|\|null\)/,'Ranking must still use existing leaderboard');
assert.match(scene,/event\.stopImmediatePropagation\(\)/,'Back click handler must stop legacy navigation');
assert.match(scene,/this\.scene\.start\('season',\{returnRaceControl:/,'Seasons must navigate to the existing scene');
assert.doesNotMatch(hub,/supabase|createClient|fetch\(|WebSocket|setInterval|requestAnimationFrame/i,'Hub must not initiate background network or animation loops');
const directory=read('src/game/ui/raceControlDirectory.js');
assert.match(scene,/mountRaceControlDirectory\(this\._root/, 'Open the real directories');
assert.match(scene,/case 'circuits':/, 'Circuit archive must route correctly');
assert.match(hub,/type:'circuits'/, 'Cars must be replaced with Circuits');
assert.doesNotMatch(hub,/action:'cars'|type:'cars'/, 'No AI garage or fixed car tile');
assert.match(directory,/TRACK_REGISTRY/, 'Read actual registered tracks');
assert.match(directory,/AI_ELO_PILOTS/, 'Show exactly the current AI roster');
assert.match(directory,/seedAiWeekendChampionship/, 'Show the approved seven-race bracket');
assert.match(directory,/onTrack\?\.\(t\.id\)/, 'Registered tracks must open actual records');
assert.doesNotMatch(directory,/supabase|createClient|fetch\(|setInterval|WebSocket/i, 'Preview directories must not claim server results');

for(const action of ['rankings','ghosts','multiplayer','events','pilots','circuits','seasons','exit'])
  assert.match(hub,new RegExp('(?:action:|data-rc2-action=)[\\x27\\x22]?'+action),'Missing '+action+' action');
for(const file of [
  'public/assets/logo.webp',
  'public/assets/ui/race-control/live-grid.webp',
  'public/assets/ui/race-control/on-track.webp',
  'public/assets/ui/race-control/race-pack.webp',
  'public/assets/ui/race-control/rankings.webp',
  'public/assets/ui/race-control/pilots.webp',
  'public/assets/ui/race-control/circuits.webp',
  'public/assets/ui/race-control/seasons.webp'
])assert.ok(exists(file),'Missing real game asset: '+file);
assert.match(css,/\.rc2-board\s*\{[^}]*grid-template-columns:/s,'Hub must retain asymmetric columns');
assert.match(css,/env\(safe-area-inset-/,'Hub must respect screen cutouts');
assert.match(css,/prefers-reduced-motion/,'Hub must respect reduced motion');
// LIVE multiplayer has one clear entry: the playable Race Control panel.
const lobby=read('src/game/ui/LobbyDomUi.js');
const lobbyCss=read('src/game/ui/lobby-dom.css');
const live=read('src/game/ui/craftraceLiveLobby.js');
assert.doesNotMatch(lobby,/tdr-lobby-live-entry|LIVE LAB|openCrafRaceLiveLobby/,'Duplicate lobby header button removed');
assert.doesNotMatch(lobbyCss,/tdr-lobby-live-entry/,'Remove unused lobby header CSS');
assert.match(lobby,/liveCarId:scene.selectedCarId/,'Selected car carried into hub');
assert.match(lobby,/liveTrackId:selectedCircuitRaceId/,'Exact normal or inverse variant carried into hub');
assert.match(scene,/const legacyLiveEnabled=false/,'Other DEV online circuits remain paused while Jinámar is prepared');
assert.match(scene,/if\(legacyLiveEnabled&&onlineEntry&&data\?\.live4RematchRoom\?\.id\)/,'No new legacy room through a remembered rematch');
assert.match(hub,/action:'multiplayer',disabled:!legacyLiveEnabled/,'Disabled panel cannot open an unrelated live grid');
assert.match(scene,/if\(action==='multiplayer'\)\{\s*if\(!legacyLiveEnabled\)return/,'Guard the callback as well as the panel');
assert.match(hub,/BETA · EN PRUEBAS/,'Disclose the beta before opening the lobby');
assert.match(hub,/descriptionId:'rc2-live-beta'/,'Include beta status in the accessible description');
assert.match(hub,/BETA TEST/,'Keep the English disclosure');
assert.doesNotMatch(hub,/beauty-preview|rc2-multi-cars|rc2-ghost-cars|rc2-side-car/,'Use only the selected in-game art');
assert.match(css,/\.rc2-beta\{[^}]*#a51222/s,'Use a visible dark red beta label');
assert.match(scene,/if\(action==='multiplayer'\)/,'Route live from Race Control');
assert.match(scene,/import\('\.\.\/ui\/craftraceLiveLobby\.js'\)/,'Reuse LIVE dialog');
assert.match(scene,/openCrafRaceLiveLobby\(this,\{/,'Open LIVE with hub scene');
assert.match(scene,/trackId:this\._rc2LiveTrack\|\|this\._rc2PreferredTrack\|\|null/);
assert.match(scene,/carId:this\._rc2LiveCar\|\|null/);
assert.ok(scene.indexOf("if(action==='multiplayer')")<
  scene.indexOf("this._disposeRaceControlHub();\n        switch(action)"),
  'Leave hub interactive below dialog so closing LIVE returns to Race Control');
assert.match(live,/export function openCrafRaceLiveLobby\(scene,\{carId=null,trackId=null,classic=false\}=\{\}\)/,
  'LIVE 4 must be the default in DEV while keeping the explicit LIVE 2 fallback');
assert.match(live,/if\(devAllowed&&!classic\)/,'The LIVE 4 route must remain opt-in to browser DEV');
assert.match(live,/onOpenClassic:\(\)=>openCrafRaceLiveLobby\(scene,\{carId,trackId,classic:true\}\)/,
  'Classic LIVE 2 must remain reachable from LIVE 4');
assert.match(live,/trackId:localTrackId/);
assert.match(live,/carId:localCarId/);
assert.match(live,/carId=localCarId\|\|room.car_id/);

console.log('OK RACE CONTROL 2.0 static routing/assets smoke (not device E2E).');

// Keep device-local results isolated from online rankings.
await import('./ai-pilot-career-smoke.mjs');

await import('./ai-elo-ranking-pdf-smoke.mjs');
