import assert from 'node:assert/strict';
import {paintLapChallengeCard} from '../src/game/social/lapChallengeCard.js';
import {readFileSync} from 'node:fs';
import {lapChallengeUrl,makeLapChallenge,encodeLapChallenge,decodeLapChallenge,challengeFromUrl,
  rememberIncomingLapChallenge,pendingLapChallenge,clearPendingLapChallenge,formatChallengeTime,bestLapForChallenge,CHALLENGE_HOME} from '../src/game/social/lapChallengeLink.js';
const challenge={trackId:'karting-americas-inverso',targetMs:28586,carId:'avenir_gripline'};
const href=lapChallengeUrl(challenge);
assert.deepEqual(challengeFromUrl(href),challenge);
assert.deepEqual(decodeLapChallenge(encodeLapChallenge(challenge)),challenge);
assert.equal(formatChallengeTime(28586),'0:28.586');
assert.equal(lapChallengeUrl(null),null);
assert.equal(makeLapChallenge({trackId:'import:my-local-track',targetMs:28586}),null);
assert.equal(decodeLapChallenge('v1.karting-americas.18000000.helix_spark'),null);
assert.equal(decodeLapChallenge('v1.karting-americas.28586.helix_spark.bad'),null);
assert.equal(challengeFromUrl(href+'&reto=v1.laps.1200.-'),null);
assert.equal(challengeFromUrl(href.replace('almaprintes.github.io','example.com')),null);
assert.equal(pendingLapChallenge('not a url',{}),null);
const map=new Map(),storage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
rememberIncomingLapChallenge(href,storage,1000);
assert.deepEqual(pendingLapChallenge(CHALLENGE_HOME,storage,1001),challenge,'Retain through OAuth redirect in the same tab');
assert.equal(pendingLapChallenge(CHALLENGE_HOME,storage,31*60*1000),null);
let replaced;
clearPendingLapChallenge(href+'&x=1',storage,{state:null,replaceState:(_s,_t,u)=>replaced=u});
assert.equal(replaced,'/TopdownCraftrace/dev/?x=1');
assert.equal(pendingLapChallenge(CHALLENGE_HOME,storage,1001),null);
assert.equal(bestLapForChallenge([{lapMs:27100,t:999},{lapMs:28000,t:1001},{lapMs:22000,t:1002,valid:false},
 {lapMs:20000,t:1003,invalid:true}],1000),28000);
assert.equal(bestLapForChallenge([{lapMs:28000,t:1001,tdrCleanLap:false}],1000),28000,'A non-clean but valid time-trial lap can match a personal-mark challenge');
assert.equal(bestLapForChallenge([],1000),null);
const ui=readFileSync('src/game/ui/lapChallengeUi.js','utf8');
assert.match(ui,/navigator\.share\(\{files:\[file\],text:caption\}\)/);
assert.match(ui,/const caption=text\+'\\n'\+url/);
assert.match(ui,/navigator\.clipboard\.writeText\(url\)/);
assert.match(ui,/download\.download=filename/);
const labels=[], moves=[], pictures=[];
const ctx=new Proxy({createLinearGradient:()=>({addColorStop(){}}),measureText:t=>({width:t.length*9}),
 fillText:text=>labels.push(text),lineTo:(x,y)=>moves.push([x,y]),drawImage:(...args)=>pictures.push(args)},
 {get:(target,key)=>target[key]??(()=>{})});
paintLapChallengeCard(ctx,{track:'Karting Américas · Inverso',time:'0:28.586',car:'AVENIR Gripline',
 points:[{x:0,y:20},{x:30,y:0},{x:60,y:30}],image:{naturalWidth:200,naturalHeight:150}});
assert.ok(labels.includes('0:28.586')&&labels.includes('Karting Américas · Inverso')&&labels.includes('AVENIR Gripline'));
assert.ok(moves.slice(-2).every(p=>p.every(Number.isFinite)));
assert.equal(pictures.length,1);
assert.match(ui,/if\(delta<0\)mountLapChallengeShare/);
assert.match(ui,/Te gané 😏 Hice/);
assert.match(ui,/¿Te atreves otra vez\?/);
assert.match(ui,/scene\.scene\.restart\(\{/);
assert.doesNotMatch(ui,/supabase|fetch\(/i);
assert.match(readFileSync('src/game/scenes/RaceSessionReportScene.js','utf8'),/const entry=this\._raceEntryData\|\|data/);
console.log('PASS friendly lap links: exact direction, tab-only handoff, valid racing times, consentful share and rematch.');
