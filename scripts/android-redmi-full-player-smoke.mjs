import assert from 'node:assert/strict';
import {existsSync,readFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {androidQaPlayerBuild} from '../src/game/androidQaPlayerBuild.mjs';
import {duelEnabled} from '../src/game/localDuel/duelState.js';
import {canOpenJinamarOnline} from '../src/game/online/jinamarOnlineRace.mjs';
const web={pathname:'/'},android={getPlatform:()=> 'android',isNativePlatform:()=>true};
assert.equal(androidQaPlayerBuild(android),false);
globalThis.__TDR_ANDROID_DEV_QA__=true;
try{
 assert.equal(duelEnabled(false,web,android),true);
 assert.equal(duelEnabled(true,web,android),false);
 assert.equal(canOpenJinamarOnline(false,web,android),true);
 assert.equal(canOpenJinamarOnline(true,web,android),false);
 assert.equal(androidQaPlayerBuild({...android,getPlatform:()=> 'ios'}),false);
 assert.equal(androidQaPlayerBuild({...android,isNativePlatform:()=>false}),false);
}finally{delete globalThis.__TDR_ANDROID_DEV_QA__;}
const gradle=readFileSync('android/app/build.gradle','utf8');
assert.match(gradle,/bridgeTest {\s*dimension 'environment'\s*applicationIdSuffix '\.bridgetest'[\s\S]*?ca-app-pub-3940256099942544\/5224354917/);
assert.match(gradle,/production \{[\s\S]*?TDR_ADS_SUSPENDED', 'true'/);
const root=process.argv[2];
if(root){
 const assets=join(root,'assets');
 const js=readdirSync(assets).filter(f=>f.endsWith('.js')).map(f=>readFileSync(join(assets,f),'utf8')).join('\n');
 for(const expected of ['Fin de temporada','Jinámar online','Elige cómo jugar','rally-isla-arafo-los-loros','Último podio'])
  assert.ok(js.includes(expected),expected+' missing from player APK');
 assert.ok(existsSync(join(assets,'tracks/jinamar-historico-v1/painted-v1/overview.webp')));
 assert.ok(!existsSync(join(root,'tool')));
}
console.log('PASS isolated Android QA enables the full player game and uses Google demo ads; Play is unchanged.');
