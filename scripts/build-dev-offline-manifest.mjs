import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,readdirSync,statSync} from 'node:fs';
import {resolve,join,relative} from 'node:path';
import {pathToFileURL} from 'node:url';

export function includeOfflineFile(p){
 return (p==='index.html'||p==='dev-build.txt'||p==='manifest.webmanifest'||/^(assets|tracks|fonts|icons)\//.test(p)||p==='community/car-overrides.json')
  &&!p.startsWith('assets/tutorials/')&&!p.startsWith('assets/intro/')&&!p.startsWith('assets/advertising/')
  &&/\.(?:html|txt|webmanifest|json|js|mjs|css|wasm|webp|png|jpe?g|svg|woff2?|ttf|ogg|mp3|wav|m4a|aac|flac|gif)$/i.test(p);
}
export function offlineGroup(p){
 const m=/^assets\/tracks\/([^/]+)\//.exec(p);
 return m?m[1]:'common';
}
export function buildOfflineManifest(dir,pin,version){
 if(!/^[a-f0-9]{40}$/.test(pin)||!/^DEV 1\.4\.\d+$/.test(version))throw Error('Invalid DEV offline release');
 const files=[];
 const walk=d=>{for(const entry of readdirSync(d,{withFileTypes:true})){
  const file=join(d,entry.name);if(entry.isDirectory())walk(file);
  else if(entry.isFile()){
   const p=relative(dir,file).replaceAll('\\','/');
   if(!includeOfflineFile(p))continue;
   const bytes=readFileSync(file);
   files.push([p,bytes.length,createHash('sha256').update(bytes).digest('hex'),offlineGroup(p)]);
  }
 }};
 walk(dir);files.sort((a,b)=>a[0].localeCompare(b[0]));
 if(!files.some(r=>r[0]==='index.html')||!files.some(r=>r[0]==='dev-build.txt')||!files.some(r=>/^assets\/.*\.js$/.test(r[0])))throw Error('Incomplete DEV offline bundle');
 const swPath=join(dir,'sw.js');
 const sw=readFileSync(swPath,'utf8');
 if(sw.split('__TDR_OFFLINE_RELEASE__').length!==2)throw Error('Expected exactly one offline worker release placeholder');
 writeFileSync(swPath,sw.replace('__TDR_OFFLINE_RELEASE__',pin));
 writeFileSync(join(dir,'offline-manifest.json'),JSON.stringify({schema:1,release:pin,version,files}));
 const sum=files.reduce((n,f)=>n+f[1],0);
 console.log('[offline-manifest] '+files.length+' files, '+Math.round(sum/1048576)+' MiB, '+version);
 return {schema:1,files,release:pin,version};
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const [dir,pin,...parts]=process.argv.slice(2);buildOfflineManifest(resolve(dir),pin,parts.join(' '));
}
