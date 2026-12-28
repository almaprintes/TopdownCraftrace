import {readCurrentPlayerAiElo} from '../src/game/ai/aiPilotCareer.js';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {calculateAiRaceElo} from '../src/game/ai/craftraceAiEloLeague.js';
import {aiCareerKey,readAiCareer,saveAiCareerRace,saveRatedAiCareerRace,readAiRaceElo,buildAiPilotCareers,readAiRaceHistory} from '../src/game/ai/aiPilotCareer.js';
const db=new Map(),storage={getItem:k=>db.get(k),setItem:(k,v)=>db.set(k,v)};
const a=aiCareerKey('account-a','local'),b=aiCareerKey('account-b','local'),guest=aiCareerKey(null,'local');
const trial={id:'race-1',at:Date.UTC(2026,11,10),track:'Karting Canarias',finishers:[
 {id:'human',elapsedMs:61000},{id:'nova',elapsedMs:60000},{id:'falcon',elapsedMs:66000},{id:'grip',elapsedMs:64000}]};
assert.equal(saveAiCareerRace(a,trial,storage),true);
assert.equal(saveAiCareerRace(a,trial,storage),false);
assert.equal(saveAiCareerRace(a,{...trial,id:'wrong',finishers:[trial.finishers[0],null]},storage),false);
assert.equal(saveAiCareerRace(a,{...trial,id:'unclassified',finishers:[trial.finishers[0],{id:'comet',elapsedMs:null}]},storage),false);
assert.equal(saveAiCareerRace(a,{...trial,id:'only-ai',finishers:trial.finishers.slice(1)},storage),false);
assert.deepEqual(readAiCareer(b,storage),[]);assert.deepEqual(readAiCareer(guest,storage),[]);
const byId=id=>buildAiPilotCareers(readAiCareer(a,storage)).find(p=>p.id===id);
assert.equal(byId('nova').wins,1);assert.equal(byId('nova').podiums,1);
assert.ok(byId('nova').elo>900);assert.ok(byId('falcon').elo<1800);
assert.equal(byId('falcon').results[0].position,4);
const duel={...trial,id:'race-2',finishers:trial.finishers.slice(0,2)};
const previous=byId('nova').elo;
assert.equal(saveAiCareerRace(a,duel,storage),true);
assert.equal(byId('nova').elo,previous);assert.equal(byId('nova').wins,2);
assert.equal(byId('nova').results[1].rated,false);
assert.equal(buildAiPilotCareers(readAiCareer(b,storage))[0].elo,1800);
assert.deepEqual(readAiRaceHistory(b,storage),[]);
const late={...trial,id:'later',at:trial.at+1000,finishers:[
 {id:'human',elapsedMs:61000},{id:'nova',elapsedMs:60000},{id:'falcon',elapsedMs:61000},{id:'grip',elapsedMs:64000}]};
assert.equal(saveAiCareerRace(a,late,storage),true);
const before=storage.getItem(a),history=readAiRaceHistory(a,storage);
assert.equal(history[0].id,'later');assert.equal(history[0].player.position,2);
assert.deepEqual(history[0].standings.map(r=>[r.position,r.gapMs]),[[1,0],[2,1000],[2,1000],[4,4000]]);
assert.equal(storage.getItem(a),before);
// The previous human had no Elo; the first rated finish starts at 1350.
assert.equal(history[0].player.elo,null);
assert.ok(history[0].standings[0].elo);
const duelNow={...duel,id:'rated-1',at:late.at+1000,finishers:[
 {id:'human',elapsedMs:60000},{id:'falcon',elapsedMs:61000}]};
assert.equal(saveRatedAiCareerRace(a,duelNow,storage),true);
assert.equal(saveRatedAiCareerRace(a,duelNow,storage),false);
assert.deepEqual(readAiRaceElo(a,duelNow.id,storage).get('human'),{before:1350,after:1372,delta:22});
assert.ok(readAiRaceElo(a,duelNow.id,storage).get('falcon').delta<0);
const multi={...trial,id:'rated-2',at:duelNow.at-200,finishers:trial.finishers};
assert.ok(saveRatedAiCareerRace(a,multi,storage));
assert.equal(readAiRaceElo(a,multi.id,storage).get('human').before,1372);
assert.ok(Math.abs(readAiRaceElo(a,multi.id,storage).get('human').delta)<=24);
assert.ok(saveAiCareerRace(a,{...late,id:'late-import'},storage));
assert.equal(readAiRaceElo(a,duelNow.id,storage).get('human').before,1350);
assert.deepEqual(readAiRaceElo(a,'late-import',storage),new Map());
assert.equal(readAiRaceElo(b,duelNow.id,storage),null);

const careerBeforePractice=buildAiPilotCareers(readAiCareer(a,storage));
assert.equal(saveAiCareerRace(a,{...late,id:'practice',unrated:true,eloRule:1},storage),true);
assert.deepEqual(buildAiPilotCareers(readAiCareer(a,storage)),careerBeforePractice);
const practice=readAiRaceHistory(a,storage).find(r=>r.id==='practice');
assert.equal(practice.unrated,true);
assert.ok(practice.standings.every(f=>f.elo===null));

// The driver card shows the rating from the last applied rated race, not
// the most recent date: wall-clock jumps must not change the displayed Elo.
const storedRating=readAiRaceElo(a,multi.id,storage).get('human').after;
assert.equal(readCurrentPlayerAiElo(a,storage),storedRating);
assert.equal(readCurrentPlayerAiElo(b,storage),1350);
assert.equal(readCurrentPlayerAiElo(guest,storage),1350);
assert.equal(readCurrentPlayerAiElo(null,storage),1350);

const equal={id:'equal',elo:1350};
const scored=(opponents,ownMs=1000,otherMs=2000)=>calculateAiRaceElo(
  [equal,...opponents],[{id:equal.id,elapsedMs:ownMs},...opponents.map(p=>({id:p.id,elapsedMs:otherMs}))],
  {k:24,ratingDifferenceCap:400});
const roster=Array.from({length:16},(_,i)=>({id:'r'+i,elo:1350}));
assert.equal(scored(roster.slice(0,1)).delta.equal,12);
assert.equal(scored(roster).delta.equal,12);
assert.equal(scored(roster,1000,1000).delta.equal,0);
assert.ok(Math.abs(Object.values(scored(roster).delta).reduce((a,b)=>a+b,0))<1e-10);
const against=(elo,win)=>scored([{id:'rival',elo}],win?1000:2000,win?2000:1000).delta.equal;
assert.ok(against(1700,true)>against(1000,true));
assert.ok(against(1000,false)<against(1700,false));
assert.equal(against(1750,true),against(2500,true));

const src=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
assert.doesNotMatch(src('src/game/social/cloudProgress.js'),/aiGarageCareer/);
const dossier=src('src/game/ui/pilotDossier.js');
assert.match(dossier,/Elo local/);
assert.match(dossier,/data-pd-elo[^\n]+readCurrentPlayerAiElo\(currentAiCareerScope\(\)\)/);
assert.match(src('src/game/ai/offlineFourRaceBridge.js'),/if\(allFinished\)[\s\S]*?persistAiCareerRace\(careerScope,config.rated/);
assert.doesNotMatch(src('src/game/online/craftraceLiveV2RaceBridge.js'),/saveAiCareerRace/);
assert.match(src('src/game/ui/raceControlDirectory.js'),/resultPortrait\(\{name:p.name,aiId:p.id\}\)/);
console.log('PASS AI career: account/device isolation, finalized races, duplicates, Elo, podiums, one-on-one archive and existing portraits.');

await import('./ai-career-persistence-smoke.mjs');
