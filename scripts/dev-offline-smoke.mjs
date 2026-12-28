import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import vm from 'node:vm';
import {buildOfflineManifest,offlineGroup,includeOfflineFile} from './build-dev-offline-manifest.mjs';
import {createHash,webcrypto} from 'node:crypto';
const dir=mkdtempSync(join(tmpdir(),'tdr-offline-test-')),release='a'.repeat(40),version='DEV 1.4.435';
try{
 const write=(p,v)=>{mkdirSync(join(dir,p,'..'),{recursive:true});writeFileSync(join(dir,p),v)};
 const swSrc=readFileSync(new URL('../public/sw.js',import.meta.url),'utf8');
 write('sw.js',swSrc);write('index.html','INDEX');write('dev-build.txt','DEV_SOURCE_SHA='+release);write('assets/core.js','CORE');
 write('assets/tracks/karting-tenerife/road.webp','ROAD');write('assets/tracks/rally-adeje-karting-club-tenerife-recalvi-short/painted-v1/hd_0_0.webp','RALLY');
 write('assets/tracks/rally-norte-x/painted-v1/hd_0_0.webp','LONG');write('assets/tutorials/huge.mp4','TUTORIAL');write('assets/intro/welcome.mp4','INTRO');
 write('private-token.txt','NEVER');write('tool/index.html','ADMIN');
 const manifest=buildOfflineManifest(dir,release,version);
 assert.equal(manifest.files.length,6);assert.equal(manifest.files.find(f=>f[0]==='assets/core.js')[2],createHash('sha256').update('CORE').digest('hex'));
 assert.equal(offlineGroup('assets/tracks/route/file.webp'),'route');assert.equal(includeOfflineFile('tool/index.html'),false);
 const port=new Map(),saved=new Map(),events={},scope='https://example.test/TopdownCraftrace/dev/';let online=true,cacheKey;
 const ctx={URL,console,self:{registration:{scope},location:{origin:'https://example.test'},clients:{claim:async()=>{}},skipWaiting:async()=>{},addEventListener:(name,fn)=>events[name]=fn},fetch:async(req)=>{if(!online)throw Error('offline');return new Response('fresh '+req.url);},caches:{open:async(k)=>{cacheKey=k;return{match:async(k)=>saved.get(k)?.clone()}},keys:async()=>[],delete:async()=>{}},Response,Headers};
 vm.runInNewContext(readFileSync(join(dir,'sw.js'),'utf8'),ctx);
 events.message({data:{type:'tdr-offline-version'},ports:[{postMessage:x=>port.set('release',x.release)}]});assert.equal(port.get('release'),release);
 const request=(u,{method='GET',range=false}={})=>{let response;events.fetch({request:{url:u,method,headers:{get:k=>range&&k==='Range'?'bytes=0-2':null}},respondWith:p=>response=p});return response;};
 saved.set(scope+'index.html',new Response('prepared index'));saved.set(scope+'assets/core.js',new Response('prepared code'));saved.set(scope+'assets/tracks/karting-tenerife/road.webp',new Response('prepared road'));
 assert.match(await (await request(scope+'assets/core.js')).text(),/^fresh/);online=false;
 assert.equal(await (await request(scope+'?field002=1')).text(),'prepared index');
 assert.equal(await (await request(scope+'assets/core.js?cache=123')).text(),'prepared code');assert.equal(cacheKey,'craftrace-local-v1-'+release);
 assert.equal(await (await request(scope+'assets/tracks/karting-tenerife/road.webp')).text(),'prepared road');
 await assert.rejects(request(scope+'assets/missing.webp'));await assert.rejects(request(scope+'api/account'));
 assert.equal(request('https://api.example.test/player'),undefined);assert.equal(request(scope+'assets/core.js',{method:'POST'}),undefined);
 const partial=await request(scope+'assets/core.js',{range:true});assert.equal(partial.status,206);assert.equal(await partial.text(),'pre');
 // Verify actual downloader's manifest selection + cryptographic content check.
 const source=readFileSync(new URL('../src/game/ui/devOfflineDownload.js',import.meta.url),'utf8').replace('import.meta.env.BASE_URL','"/TopdownCraftrace/dev/"');
 const module=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
 assert.equal(module.validateOfflineManifest(manifest,version),manifest);
 assert.throws(()=>module.validateOfflineManifest(manifest,'DEV 1.4.999'));
 assert.equal(module.selectOfflineFiles(manifest,'quick').length,5);
 assert.equal(module.selectOfflineFiles(manifest,'circuits').length,4);
 assert.equal(module.selectOfflineFiles(manifest,'rallies').length,5);
 const file=manifest.files.find(f=>f[0]==='assets/core.js');
 if(!globalThis.crypto)globalThis.crypto=webcrypto;
 await module.checksumResponse(new Response('CORE'),file);await assert.rejects(module.checksumResponse(new Response('FAKE'),file));
 // Carry forward only identical, present and cryptographically verified resources.
 const prior={...manifest,release:'b'.repeat(40)},previous=new Map([
  [scope+'offline-manifest.json',new Response(JSON.stringify(prior))],
  [scope+'assets/core.js',new Response('CORE')],
  [scope+'index.html',new Response('INDEX')],
 ]);
 const previousCache={match:async k=>previous.get(k)?.clone(),keys:async()=>[...previous.keys()].map(url=>({url}))};
 const mockStorage={keys:async()=>['craftrace-local-v1-'+prior.release,'unrelated'],open:async()=>previousCache};
 const changed={...manifest,files:manifest.files.map(f=>f[0]==='index.html'?[f[0],5,'c'.repeat(64),f[3]]:f)};
 const reused=await module.findReusableOfflineEntries(mockStorage,changed,changed.files,p=>scope+p);
 assert.deepEqual([...reused.keys()],['assets/core.js']);
 let fetched=0;const get=async()=>{fetched++;return new Response('CORE')};
 assert.equal(await (await module.verifiedOfflineResponse(file,reused.get(file[0]),get,p=>scope+p)).text(),'CORE');assert.equal(fetched,0);
 previous.set(scope+'assets/core.js',new Response('FAKE'));
 assert.equal(await (await module.verifiedOfflineResponse(file,reused.get(file[0]),get,p=>scope+p)).text(),'CORE');assert.equal(fetched,1);
 console.log('[dev-offline-smoke] OK: opt-in revision-bound packs; no stale online/API fallback; offline shell/code/track; hash mismatch rejected.');
}finally{rmSync(dir,{recursive:true,force:true})}
