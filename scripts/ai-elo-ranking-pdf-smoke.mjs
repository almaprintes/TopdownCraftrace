import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {AI_ELO_PILOTS} from '../src/game/ai/craftraceAiEloLeague.js';
import {buildAiPilotCareers} from '../src/game/ai/aiPilotCareer.js';
import {buildEloRankingPdf,exportEloRankingPdf} from '../src/game/ui/aiEloRankingPdf.js';

const at=new Date(2026,11,10,23,55,0);
const rows=buildAiPilotCareers([{id:'fixture',at:+at,track:'Karting Canarias',finishers:[
 {id:'human',elapsedMs:80000},{id:'nova',elapsedMs:75000},{id:'falcon',elapsedMs:85000}]}],AI_ELO_PILOTS);
const pdf=buildEloRankingPdf(rows,{at});
assert.equal(pdf.name,'ranking-elo-ia-2026-12-10.pdf');
const original=new TextDecoder().decode(pdf.bytes);
assert.match(original,/^%PDF-1\.4/);
assert.match(original,/\/MediaBox \[0 0 595 842\]/);
assert.match(original,/Fecha de captura.*2026-12-10/);
assert.match(original,/\\301lex Falc\\363n/);
assert.match(original,/Leo \\323rbita/);
assert.match(original,/Sira Nova/);
for(const row of rows)assert.ok(original.includes('('+String(Math.round(row.elo))+') Tj'));
const offset=Number(/startxref\n(\d+)/.exec(original)[1]);
assert.equal(original.slice(offset,offset+4),'xref');
const entry=original.slice(offset).split('\n').slice(3,9);
entry.forEach((v,i)=>assert.ok(original.slice(Number(v.slice(0,10))).startsWith((i+1)+' 0 obj')));
assert.throws(()=>buildEloRankingPdf(rows.slice(1),{at}));

const originalNav=Object.getOwnPropertyDescriptor(globalThis,'navigator');
let shared=null;
Object.defineProperty(globalThis,'navigator',{configurable:true,value:{
 canShare:({files})=>files[0].type==='application/pdf',
 share:async o=>{shared=o}
}});
try{
 assert.equal(await exportEloRankingPdf(rows,{at}),'shared');
 assert.equal(shared.files[0].name,pdf.name);
 assert.deepEqual(new Uint8Array(await shared.files[0].arrayBuffer()),pdf.bytes);
 globalThis.navigator.share=async()=>{throw new DOMException('cancelled','AbortError');};
 assert.equal(await exportEloRankingPdf(rows,{at}),'cancelled');
}finally{
 if(originalNav)Object.defineProperty(globalThis,'navigator',originalNav);
 else delete globalThis.navigator;
}
if(process.argv[2])writeFileSync(process.argv[2],pdf.bytes);
console.log('PASS local rank PDF: 16 pilots, current Elo, capture date, accents, offsets and native file share.');
