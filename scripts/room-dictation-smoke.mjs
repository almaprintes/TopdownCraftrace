import assert from 'node:assert/strict';
import {makeRoomDictation,appendRoomDictation} from '../src/game/online/roomDictation.mjs';
let id=0;
const jobs=new Map(),timeline=[],drafts=[],recognizers=[];
const clock={setTimeout(fn,ms){jobs.set(++id,{fn,ms});return id;},clearTimeout(i){jobs.delete(i);}};
class Engine{
 constructor(){recognizers.push(this);}
 start(){this.started=true;}
 stop(){this.stopped=true;}
 abort(){this.aborted=true;}
 result(text,final=true){const row=[{transcript:text}];row.isFinal=final;this.onresult?.({results:[row]});}
 triggerStart(){this.onstart?.();}
 end(){this.onend?.();}
}
const s=makeRoomDictation({Recognition:Engine,timer:clock,emit:m=>timeline.push(m),onDraft:t=>drafts.push(t)});
assert.ok(s.available);assert.equal(recognizers.length,0,'no microphone merely by opening the room');
assert.ok(s.start());assert.equal(s.start(),false);
const p=recognizers.at(-1);
assert.equal(p.lang,'es-ES');assert.equal(p.continuous,false);assert.equal(p.interimResults,false);
p.triggerStart();p.result('  Ahora\n  a boxes  ',false);assert.equal(drafts.length,0);
p.result('  Ahora\n  a boxes  ');s.stop();assert.ok(p.stopped);p.end();
assert.deepEqual(drafts,['Ahora a boxes']);assert.equal(s.busy,false);
assert.ok(s.start());const q=recognizers.at(-1);s.abort();q.result('No enviar');q.end();
assert.equal(q.aborted,true);assert.equal(drafts.length,1,'background/close cancels, even on a late reply');
assert.ok(s.start());
const missing=recognizers.at(-1);[...jobs.values()].find(x=>x.ms===12000).fn();
[...jobs.values()].find(x=>x.ms===3500).fn();
assert.equal(s.busy,false);assert.equal(missing.aborted,true);
assert.equal(timeline.at(-1).state,'timeout');
assert.ok(s.start());const denied=recognizers.at(-1);denied.onerror({error:'not-allowed'});
assert.deepEqual(timeline.at(-1),{state:'permission',busy:false});assert.equal(jobs.size,0);
assert.equal(appendRoomDictation('Hola','vamos'), 'Hola vamos');
assert.equal(appendRoomDictation('123','🏁',4), '123','do not insert an empty separator or split an emoji');
assert.equal(appendRoomDictation('123','🏁🏁',6), '123 🏁');
assert.equal(makeRoomDictation().available,false);
console.log('PASS room dictation: user gesture, final draft only, timeout, cancellation, fallback and Unicode cap');
