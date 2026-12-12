import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {rewardAmountLabel,stageToClient,rewardFlightFrames,playCoinRewardFlight,playDomCoinRewardFlight,animateDomCoinBalance,QUICK_STORE_REWARD_TIMING} from '../src/game/ui/coinRewardFlight.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
assert.equal(rewardAmountLabel(100),'+100 MONEDAS');
assert.equal(rewardAmountLabel(250,true),'+250 COINS');
const scene={scale:{width:800,height:400},game:{canvas:{getBoundingClientRect:()=>({left:25,top:50,width:400,height:200})}}};
assert.deepEqual(stageToClient(scene,400,200),{x:225,y:150});
assert.equal(stageToClient(null,400,200),null);
for(let i=0;i<10;i++){
  const frames=rewardFlightFrames({x:120,y:220},{x:650,y:50},i,10);
  assert.deepEqual(frames.map(x=>x.offset),[0,.18,.57,1]);
  assert.match(frames[3].transform,/translate\(530\.0px,-170\.0px\)/);
  assert.ok(frames.every(f=>!f.transform.includes('NaN')));
}
assert.equal(await playCoinRewardFlight(null,{amount:100}),false,'No DOM is harmless');
assert.equal(await playDomCoinRewardFlight(null,{amount:100}),false,'No DOM is harmless');
assert.equal(await animateDomCoinBalance(null,{from:0,to:100}),false,'No DOM is harmless');
assert.ok(QUICK_STORE_REWARD_TIMING.coinDurationMs+9*QUICK_STORE_REWARD_TIMING.coinStaggerMs<900);
assert.ok(QUICK_STORE_REWARD_TIMING.flightSafetyMs+QUICK_STORE_REWARD_TIMING.walletSafetyMs<=1500);
assert.ok(QUICK_STORE_REWARD_TIMING.labelDurationMs<450);
assert.match(read('src/game/ui/coinRewardFlight.js'),
  /delay:quick\?i\*QUICK_STORE_REWARD_TIMING.coinStaggerMs:140\+i\*40/,
  'Quick flight schedules its first coin without a delay');
const store=read('src/game/scenes/MenuRewardedAdsScene.js');
assert.match(store,/const result=isVideo\?claimRewardedCoins\(100\):claimDailyCoins\(250\)/);
const verify=store.indexOf('if(!rewardActionAllowed(ad))');
const persist=store.indexOf('const result=isVideo?claimRewardedCoins(100):claimDailyCoins(250)');
const animate=store.indexOf('await playCoinRewardFlight(this');
const refresh=store.indexOf("this._openStoreModal?.('rewards');",animate);
assert.ok(verify>=0&&persist>verify&&animate>persist&&refresh>animate,
  'verified ad or explicit promo -> durable grant -> flight -> header update');
assert.match(store,/hit\.removeAllListeners\('pointerup'\)/,'remove original claim');
assert.match(store,/hit\.removeAllListeners\('pointerdown'\)/,'remove duplicate ad trigger');
assert.match(store,/if\(busy\)return/,'ignore repeated taps');
assert.match(store,/if\(!result\.ok\)/,'do not animate a refused claim');
assert.match(store,/finally\{\s*busy=false/,'reset state even after failure');
assert.match(store,/rewardModal===this\._storeModal/,'do not reopen a modal after screen switch');
assert.match(store,/_animateStoreCoinBalance\(Number\(result\.state\?\.coins\)-result\.amount/,'animate from pre-grant total');
assert.match(store,/this\.tweens\.addCounter/,'animate existing Phaser header number');
assert.match(store,/targets:icon/,'pulse existing store coin');
assert.match(store,/document\.hidden/,'hidden page skips optional visual count-up');
assert.match(store,/root\.once\('destroy'/,'stop tweens on store close');

// The shipping store is DOM: legacy Phaser-only checks cannot prove visibility.
const currentMenu=read('src/game/scenes/MenuDuelModeScene.js');
assert.match(currentMenu,/return openStoreDom\(this,section\)/,'real store reuses DOM and forwards rewards section');
const domStore=read('src/game/ui/StoreDomUi.js');
const verified=domStore.indexOf('if(!rewardActionAllowed(ad))');
const awarded=domStore.indexOf('const result=isVideo?claimRewardedCoins(100):claimDailyCoins(250)');
const flown=domStore.indexOf('await playDomCoinRewardFlight(scene');
const counted=domStore.indexOf('await animateDomCoinBalance(root');
assert.ok(verified>=0&&awarded>verified&&flown>awarded&&counted>flown,
  'SHIPPING DOM: authorised ad or promo -> durable award -> flight -> animated wallet');
assert.doesNotMatch(domStore,/toast\(root,\x60\+\$\{result\.amount\}/,
  'After the reward flight, DOM store must not add a green +100/+250 success banner');
assert.match(domStore,/toast\(root,getLanguage\(\)==='en'\?'VIDEO NOT COMPLETED'/,
  'Failed ad verification must still show its error message');
assert.match(domStore,/if\(!result\.ok\)\{if\(root\.isConnected\)toast\(root,result\.reason,false\)/,
  'Refused rewards must still show an error');
assert.doesNotMatch(store,/this\._toastStore\?\.\('\+'\+result\.amount/,
  'Legacy Phaser path must not show a duplicate green success toast');
assert.match(store,/this\._toastStore\?\.\(result\.reason,false\)/,
  'Legacy path retains failure notices');
assert.match(domStore,/if\(busy\|\|!root\.isConnected\)return/,'prevent duplicate taps in real store');
assert.match(domStore,/button\.disabled=busy\|\|!status\.available/,'do not reenable while playing ad');
assert.match(domStore,/card\.classList\.add\('is-claiming'\)/,'Tap acknowledgement is immediate');
assert.match(domStore,/card\.classList\.remove\('is-claiming'\)/,'Tap feedback always clears');
assert.match(domStore,/await playDomCoinRewardFlight\(scene,\{amount:result\.amount,root,card,english:getLanguage\(\)==='en',quick:true\}\)/,
  'Store flight uses short timing after verified grant');
assert.match(domStore,/english:getLanguage\(\)==='en',quick:true/,
  'Store wallet count-up also uses short timing');
assert.match(domStore,/root\.dispatchEvent\(new Event\('tdr:store-closed'\)\)/,'dismiss active flight');
const fx=read('src/game/ui/coinRewardFlight.js');
const shared=read('src/game/ui/TdrAppHeader.js');
assert.match(shared,/assets\/ui\/moneda-tdr\.webp/,'coin asset shared');
assert.match(shared,/export function createAppHeader/,'header factory');
assert.match(shared,/export function createAppWallet/,'wallet factory');
assert.match(domStore,/createAppHeader\(\{title:/,'store mounts shared header');
assert.match(read('src/game/ui/LobbyDomUi.js'),/createAppWallet\(\{className:'tdr-lobby-wallet'/,'lobby mounts shared wallet');
assert.match(read('src/game/garage/garageStore.js'),/tdr:garage-saved/,'broadcast on persisted grant');
assert.match(fx,/root\.appendChild\(layer\)/,'flight must stack within fullscreen store');
assert.match(fx,/zIndex:'70'/,'flight above shell');
assert.match(domStore,/root\.dataset\.tdrWalletPending='1'/,'freeze count during flight');

assert.match(domStore,/finally\{[\s\S]*?refreshBalance\(root\);update\(\)/,'always refresh wallet after interruptions');
assert.match(fx,/assets\/ui\/moneda-tdr\.webp/);
assert.match(fx,/a\.mute/,'honor mute');
assert.match(fx,/a\.effects/,'honor effect volume');
assert.match(fx,/prefers-reduced-motion/);
assert.match(fx,/Promise\.race/,'WebKit cancellation must not hang award');
assert.match(fx,/layer\.remove\(\)/,'dispose effect');
assert.doesNotMatch(fx,/localStorage\.setItem/,'visual effect must not grant currency');

// Visual cohesion contract: the shipping DOM shop owns eligibility and receipt.
const shopCss=read('src/game/ui/store-dom.css');
assert.match(domStore,/tdr-store-reward--\$\{kind\}/,
  'Reward-specific styling must distinguish gold gift from cyan video');
assert.match(domStore,/const actionSlot=el\('div','tdr-store-reward-action-slot'\)/);
assert.match(domStore,/halo\.setAttribute\('aria-hidden','true'\)/);
assert.match(domStore,/actionSlot\.append\(halo,button\)/,
  'Decorative glow must not become the clickable/rewarded action');
assert.match(domStore,/card\.classList\.toggle\('is-ready',status\.available&&!busy\)/,
  'Only genuinely available, not-being-claimed rewards may glow');
assert.match(domStore,/card\.classList\.toggle\('is-cooling',!status\.available\)/);
assert.match(shopCss,/--tdr-store-reward-accent:#70dfff/);
assert.match(shopCss,/--tdr-store-reward-accent:#ffd45b/);
assert.match(shopCss,/\.tdr-store-reward-action-halo\{[^}]*filter:blur\(11px\)/,
  'Neon halo blur must be applied to a separate parent (not its clipped polygon)');
assert.match(shopCss,/\.tdr-store-reward\.is-ready \.tdr-store-reward-action-halo\{/);
assert.match(shopCss,/@keyframes tdr-store-reward-halo-pulse\{\s*0%,100%\{opacity:\.02\}\s*32%,48%\{opacity:1\}/);
assert.match(shopCss,/\.tdr-store-reward\.is-ready \.tdr-store-reward-action-slot::before\{/);
assert.match(shopCss,/\.tdr-store-reward \.tdr-store-reward-action-slot > \.tdr-store-action:disabled\{/,
  'Cooldown rewards must look disabled without changing their eligibility');
assert.match(shopCss,/@media\(prefers-reduced-motion:reduce\)/);
assert.doesNotMatch(shopCss,/@keyframes tdr-store-reward-(?:halo|edge)-pulse[^}]*scale\(/,
  'Pulse opacity only; buttons must never grow or change touch bounds');
assert.match(domStore,/if\(!rewardActionAllowed\(ad\)\)/,
  'Do not bypass verified-ad or explicit promotional authorisation');
assert.match(domStore,/if\(!result\.ok\)\{/,
  'Do not bypass claim eligibility');
assert.match(domStore,/await playDomCoinRewardFlight\(scene/,'Keep coin flight unchanged');
assert.match(domStore,/await animateDomCoinBalance\(root/,'Keep wallet count unchanged');

console.log('Coin reward flight smoke: verified 100, daily 250, store neon/claim states, safe grants and header timing');

const header=read('src/game/ui/TdrAppHeader.js');
assert.match(header,/export function observeAppHeader/,'screens replace their DOM header safely');
assert.match(header,/export function mountSceneAppHeader/,'Phaser screens own a stable DOM header');
for(const p of ['src/game/scenes/StatsScene.js','src/game/scenes/SettingsDomScene.js','src/game/scenes/SeasonScene.js'])assert.match(read(p),/observeAppHeader\(/,'shared header on '+p);
for(const p of ['src/game/scenes/GarageScene.js','src/game/scenes/TrackGarageScene.js','src/game/scenes/UpgradeWorkshopCarUnlockScene.js'])assert.match(read(p),/mountSceneAppHeader\(/,'Phaser header on '+p);
assert.match(read('src/game/ui/WorkshopMobileDom.js'),/createAppWallet\(/,'factory mobile uses official coin');

assert.match(read('src/game/scenes/GarageDetailScene.js'),/mountSceneAppHeader\(/,'car details reuse the common header');
assert.match(read('src/game/ui/app-header.css'),/\.tdr-phaser-header\.tdr-app-header/,'Phaser header stays DOM fixed');
assert.match(read('src/game/ui/store-dom.css'),/z-index:2147482500/,'store stacking context is explicit');
const flightSegment=fx.slice(fx.indexOf('export async function playDomCoinRewardFlight'),fx.indexOf('export async function animateDomCoinBalance'));
assert.ok(flightSegment.indexOf('root.appendChild(layer)')>flightSegment.indexOf("zIndex:'70'"),'render overlay inside top store layer');
assert.doesNotMatch(flightSegment,/document\.body\.appendChild\(layer\)/,'never hide coins behind fullscreen store');

/* Verify player DOM paths, not just old Phaser scene headers. */
const playerGarage=read('src/game/scenes/GarageLazyCardsScene.js');
const playerSelector=read('src/game/scenes/TrackGarageProgressionScene.js');
assert.match(playerGarage,/const header=createAppHeader\(/,'live Garage DOM header');
assert.match(playerGarage,/root\.prepend\(header\)/,'Garage header inserted inside overlay');
assert.match(playerGarage,/disposeAppWallets\(this\._playerGarageDom\)/,'Garage wallet cleanup');
assert.match(playerSelector,/const header=createAppHeader\(/,'live Tracks DOM header');
assert.match(playerSelector,/classList\.add\('tdr-ts-back'\)/,'Android back target retained');
assert.match(playerSelector,/disposeAppWallets\(root\)/,'selector refresh cleans wallet');
assert.match(playerSelector,/onBack:\(\)=>this\._backTrackCategory\(\)/,'Native header uses the track hierarchy');
assert.match(playerSelector,/if\(this\._trackRallyGroup\)\{this\._leaveTrackRallyGroup\(\);return;\}/,
  'Back goes from stages to the rally list');
assert.match(playerSelector,/if\(this\._localAiRallyMode\|\|this\._rallyCatalogOnly\)\{this\.scene\.start\('menu',\{openProgram:'modes'\}\);return;\}[\s\S]*?this\._trackCategory='home'/,
  'Back goes from a standard category to the selector; the explicit rated-rallies entry exits directly');
assert.match(read('src/game/scenes/TrackGarageAndroidTouchScene.js'),/const actionable=.*'\[data-index\],\.tdr-ts-select'/,
  'Keep Android touch handling for stage/select, not a second synthetic Back');
assert.match(shared,/export const appBackLabel/,'localized back text');
assert.match(shared,/back\.textContent=backLabel/,'word label in new header');
assert.match(shared,/back\.textContent=appBackLabel\(\)/,'word label in existing headers');
assert.doesNotMatch(shared,/backLabel:'←'/,'avoid oversized arrow only labels');
assert.match(read('src/game/ui/app-header.css'),/font:900 clamp\(9px,1\.08vw,11px\)/,'compact back font');
assert.match(read('src/game/ui/WorkshopMobileDom.js'),/button\(appBackLabel\(\)/,'factory back text');

/* Season rewards: the existing grant remains canonical and synchronous. */
const season=read('src/game/scenes/SeasonScene.js');
const seasonEconomy=read('src/game/events/raceEvents.js');
assert.match(seasonEconomy,/garage\.coins=Math\.max\(0,Number\(garage\.coins\)\|\|0\)\+Math\.max\(0,Number\(event\.reward\?\.coins\)\|\|0\)/,'canonical season coins grant unchanged');
assert.match(season,/const result=claimCurrentRaceEvent\(\)/,'season persists reward normally');
assert.match(season,/if\(this\._claimInFlight\|\|!root\?\.isConnected\|\|!button\|\|button\.disabled\)return/,'season repeat taps ignored');
assert.ok(season.indexOf('const result=claimCurrentRaceEvent()')<season.indexOf('await playDomCoinRewardFlight(this'),'grant precedes flight');
assert.ok(season.indexOf('await playDomCoinRewardFlight(this')<season.indexOf('await animateDomCoinBalance(root'),'arrival precedes count');
assert.match(season,/const amount=Math\.max\(0,Math\.floor\(Number\(result\.event\?\.reward\?\.coins\)\|\|0\)\)/,'reward amount comes from claim result');
assert.match(season,/if\(amount>0\)/,'materials and cars do not cause coin flight');
assert.match(season,/root\.querySelector\('\.detail-reward \.loot\.coin img'\)/,'flight starts from reward art');
assert.match(season,/root\.dataset\.tdrWalletPending='1'/,'freeze number before canonical claim');
assert.match(season,/if\(this\._claimInFlight\)return;this\._selectedStage/,'no stages switch during flight');
assert.match(season,/dispatchEvent\(new Event\('tdr:season-closed'\)\)/,'close cancels optional visual');
assert.match(season,/finally\{[\s\S]*?delete root\.dataset\.tdrWalletPending;[\s\S]*?refreshAppWallets\(root\);/,'restore persisted wallet even when interrupted');
assert.match(fx,/closeEvent='tdr:store-closed'/,'store close remains default');
assert.match(fx,/root\.addEventListener\(closeEvent,onClose/,'screens use own close event');

/* The lobby adds entry points only. Store reward verification stays unique. */
const lobby=read('src/game/ui/LobbyDomUi.js');
const storeRoute=read('src/game/scenes/MenuDuelModeScene.js');
const liveStore=read('src/game/ui/StoreDomUi.js');
const lobbyCss=read('src/game/ui/lobby-dom.css');
assert.match(lobby,/makeRewardShortcut\('daily',scene\),play,makeRewardShortcut\('video',scene\)/,
  'daily and rewarded video flank the real Play button');
assert.match(lobby,/scene\._openStoreModal\?\.\('rewards'\)/,
  'reward CTA reuses existing store route rather than claiming directly');
assert.match(lobby,/const status=kind==='daily'\?dailyStatus\(\):rewardedStatus\(\)/,
  'both CTA statuses use canonical cooldown functions');
assert.match(lobby,/updateLobbyRewardShortcuts\(root\);/,
  'rewards update in the existing lobby countdown ticker');
assert.match(storeRoute,/_openStoreModal\(section='materials'\)/,
  'existing store navigation forwards requested section');
assert.match(storeRoute,/return openStoreDom\(this,section\)/,
  'do not create a new store implementation');
assert.match(liveStore,/if\(section==='rewards'\)/,
  'lobby rewards shortcut navigates by native horizontal scroll, no extra category tabs');
assert.match(liveStore,/scroller\.scrollLeft=Math\.max\(0,left-gutter\)/,
  'reward-focused entry retains the same strip and existing scroll position behavior');
assert.match(liveStore,/for\(const pack of MATERIAL_PACKS\)scroller\.append\(materialCard\(scene,root,pack\)\)/,
  'all four real packs remain in their original order');
assert.match(liveStore,/scroller\.append\(video\.card,daily\.card\)/,
  'video and daily gifts remain after the packs in one swipeable row');
assert.doesNotMatch(liveStore,/mountStoreNavigation|\.hidden=key|storeSection/,
  'no replacement tab/filter navigation is introduced for an intended swipe');
assert.match(liveStore,/const result=buyMaterialPack\(pack\.id\)/,
  'original purchase and price authority remains unchanged');
assert.match(liveStore,/tdr-store-material--\$\{pack\.id\}/);
assert.match(liveStore,/button\.append\(coin,el\('span','tdr-store-action-price'/);
const packCss=read('src/game/ui/store-dom.css');
assert.match(packCss,/\.tdr-store-scroller\{[^}]*overflow-x:auto/,
  'the original native horizontal swipe remains intact');
assert.match(packCss,/\.tdr-store-scroller\{[^}]*scroll-snap-type:x proximity/,
  'shop keeps original touch scroll and snapping');
assert.doesNotMatch(packCss,/tdr-store-section-nav|tdr-store-section-tab|tdr-store-page-arrow/,
  'unnecessary category tabs/arrows must not replace the original scrolling shop');
for(const name of ['chassis','technology','mixed'])assert.match(packCss,new RegExp('\\.tdr-store-material--'+name+'\\{'));
assert.match(packCss,/\.tdr-store-material \.tdr-store-action:not\(:disabled\)\{/);
assert.match(packCss,/\.tdr-store-action-coin\{/);
assert.match(packCss,/@media\(max-height:430px\)/);
assert.match(lobbyCss,/width:min\(66vw,970px\)/,
  'three actions form a shared, centered capsule');
assert.doesNotMatch(lobby,/claimRewardedCoins|claimDailyCoins|showRewardedAd/,
  'lobby never duplicates reward claiming or advertising');

/* Progressive fill + moving two-tone ink: no lobby clock and no washed-out text. */
assert.match(lobby,/getLanguage\(\)==='en'\?'PLAY':'JUGAR'/,
  'main action is compact JUGAR while retaining EN translation');
assert.match(lobby,/lane\?\.classList\.add\('tdr-lobby-action-capsule'\)/,
  'capsule is shared by all 3 independent actions');
assert.match(lobby,/const progress=ready\?1:Math\.max\(0,Math\.min\(1,1-remaining\/duration\)\)/,
  'fill reflects actual cooldown and is clamped to 0 to 100 percent');
assert.match(lobby,/DAILY_COIN_COOLDOWN_MS:REWARDED_COIN_COOLDOWN_MS/,
  'fill uses source-of-truth cooldown lengths from store economy');
assert.match(lobby,/button\.style\.setProperty\('--tdr-reward-progress'/,
  'real progress drives fill height');
assert.match(lobby,/button\.style\.setProperty\('--tdr-reward-empty'/,
  'same progress drives ink color clipping');
assert.match(lobby,/face\.setAttribute\('aria-hidden','true'\)/,
  'duplicated contrast layer is invisible to screen readers');
assert.match(lobby,/createRewardFace\(video\),createRewardFace\(video,true\)/,
  'text faces are aligned, one for filled region and one for empty');
assert.match(lobby,/button\.querySelectorAll\('\[data-reward-status\]'\)\.forEach/,
  'both contrast layers stay in sync when state changes');
assert.doesNotMatch(lobby,/const caption=ready\?action:`\$\{en\?'IN'/,
  'numeric cooldown removed from visible lobby text');
assert.match(lobbyCss,/height:var\(--tdr-reward-progress\)/,
  'reward fills from the bottom');
assert.match(lobbyCss,/clip-path:inset\(var\(--tdr-reward-empty\) 0 0 0\)/,
  'bright-fill dark-text boundary exactly tracks the fill line');
assert.match(lobbyCss,/color:#152026/,
  'dark ink is used over gold fill for contrast');
assert.match(lobbyCss,/color:#082536/,
  'dark ink is used over cyan fill for contrast');
assert.doesNotMatch(lobbyCss,/\.tdr-lobby-reward-cta\.is-cooling\{opacity:\.68/,
  'cooldown never fades text contrast');
const economy=read('src/game/store/storeEconomy.js');
assert.match(economy,/export const REWARDED_COIN_COOLDOWN_MS=4\*60\*60\*1000/);
assert.match(economy,/export const DAILY_COIN_COOLDOWN_MS=24\*60\*60\*1000/);

/* Only the ink changes color, never the original colorful reward art. */
const artJS=read('src/game/ui/LobbyDomUi.js');
const artCSS=read('src/game/ui/lobby-dom.css');
const appHtml=read('index.html');
assert.match(artJS,/icon\.className='tdr-lobby-reward-icon'/,'full-color icon has its own layer');
assert.match(artJS,/button\.append\(icon,createRewardFace\(video\),createRewardFace\(video,true\)\)/,'only one icon per CTA');
assert.doesNotMatch(artJS.slice(artJS.indexOf('function createRewardFace'),artJS.indexOf('function makeRewardShortcut')),/createElement\('img'\)/,'text layers have no tinted icons');
assert.match(artCSS,/\.tdr-lobby-reward-icon\{[\s\S]*?z-index:4/,'color icon stays above fill');
assert.doesNotMatch(artCSS,/\.tdr-lobby-reward-face--filled img|filter:brightness\(\.20\) saturate\(\.22\)/,'no dimming the gift or video');
assert.match(appHtml,/<meta name="tdr-dev-version" content="DEV \d+\.\d+\.\d+"/,'single current DEV version source');
assert.equal((appHtml.match(/data-tdr-dev-version/g)||[]).length,3,'both translations and one updater');
assert.doesNotMatch(appHtml,/DEV 1\.2\.91|<span>91<\/span>/,'no stale portrait label');
assert.match(appHtml,/document\.querySelectorAll\('\[data-tdr-dev-version\]'\)/,'live version sourced from meta');

/* Micro-joints and improved original icon alignment. No reward/color behavior changes. */
assert.match(artCSS,/\.tdr-lobby-dom \.tdr-lobby-action-capsule\{[\s\S]*?gap:1\.5px;/,
  'capsule joint space is halved, from 3px to 1.5px');
assert.match(artCSS,/\.tdr-lobby-reward-cta--daily\{[\s\S]*?calc\(100% - 7\.5px\)/,
  'left join notch is half depth');
assert.match(artCSS,/\.tdr-lobby-play\{[\s\S]*?calc\(100% - 7\.5px\)/,
  'center join notch is half depth');
assert.match(artCSS,/\.tdr-lobby-reward-cta--video\{[\s\S]*?7\.5px 50%/,
  'right join notch is half depth');
assert.match(artCSS,/left:clamp\(24px,5\.8vw,86px\)/,
  'gift and video icons move closer to their numbers on wide screens');
assert.match(artCSS,/left:clamp\(28px,6\.1vw,60px\)/,
  'mobile gift and video icons move closer to their numbers');
assert.match(artCSS,/width:clamp\(31px,4vw,47px\)/,
  'mobile reward icons are enlarged slightly');
assert.match(artCSS,/height:clamp\(31px,8vh,44px\)/,
  'short landscape devices also receive larger icons');
assert.match(artCSS,/clip-path:inset\(var\(--tdr-reward-empty\) 0 0 0\)/,
  'existing text contrast boundary still follows the fill');
assert.match(artJS,/scene\._openStoreModal\?\.\('rewards'\)/,
  'existing rewards navigation unchanged');
