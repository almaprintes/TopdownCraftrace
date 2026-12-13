import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync,readFileSync,readdirSync,statSync,writeFileSync,unlinkSync} from 'node:fs';
import {resolve,join} from 'node:path';

const atlasRoot='src/game/tracks/library';
const tilePattern=/^hd_-?\d+_-?\d+\.webp$/;
const folderPattern=/^rally-[a-z0-9-]+$/;
const paintPattern=/^painted-v\d+$/;
const sourceName=(b)=>createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
const photoPath=(id,file)=>'assets/tracks/'+id+'/'+file;

function gather(){
 const groups=new Map();
 for(const entry of readdirSync(atlasRoot,{withFileTypes:true})){
  const id=entry.name,manifest=join(atlasRoot,id,'photos.json');
  if(!entry.isDirectory()||!folderPattern.test(id)||!existsSync(manifest))continue;
  const meta=JSON.parse(readFileSync(manifest,'utf8')),atlas=meta.assetStageId||id;
  if(!folderPattern.test(atlas)||!Array.isArray(meta.tiles))continue;
  const group=groups.get(atlas)||{tiles:new Map(),eligible:true};
  if(!paintPattern.test(meta.paintedDir||''))group.eligible=false;
  for(const [,,file] of meta.tiles){
   if(!tilePattern.test(file))continue;
   if(!group.tiles.has(file))group.tiles.set(file,new Set());
   group.tiles.get(file).add(meta.paintedDir);
  }
  groups.set(atlas,group);
 }
 return groups;
}
const fileExists=path=>existsSync(path)&&statSync(path).isFile()&&statSync(path).size>0;
const sha=()=>execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();

function prepare(file){
 const pin=sha(),entries=execFileSync('git',['ls-tree','-rz','HEAD','--','public/assets/tracks'],{encoding:'utf8',maxBuffer:12*1024*1024})
  .split('\0').filter(Boolean);
 const tracked=new Map(entries.map(line=>{
  const [record,name]=line.split('\t');return [name,record.split(' ')[2]];
 }));
 const atlases={};
 for(const [atlas,group] of gather()){
  if(!group.eligible||!group.tiles.size)continue;
  const selected={};
  for(const [file,art] of group.tiles){
   const path='public/'+photoPath(atlas,file),hash=tracked.get(path);
   if(!hash||!fileExists(path)||sourceName(readFileSync(path))!==hash||
     ![...art].every(dir=>fileExists('public/'+photoPath(atlas,dir+'/'+file))))break;
   selected[file]={hash,art:[...art]};
  }
  // All or nothing per atlas: leave its local paths unchanged when any
  // byte differs from the public Git object or art coverage is incomplete.
  if(Object.keys(selected).length===group.tiles.size)atlases[atlas]=selected;
 }
 const list=Object.keys(atlases).sort().join(',');
 if(!list)throw Error('No eligible source atlases; keep the existing deploy intact.');
 writeFileSync(file,JSON.stringify({pin,atlases}));
 process.stdout.write(list);
}

function prune(file,output){
 const {pin,atlases}=JSON.parse(readFileSync(file,'utf8'));
 if(pin!==sha())throw Error('Pages atlas Git revision changed after build');
 const dist=resolve(output),remove=[];
 for(const [atlas,tiles] of Object.entries(atlases)){
  if(!folderPattern.test(atlas))throw Error('Invalid Pages atlas');
  for(const [file,config] of Object.entries(tiles)){
   if(!tilePattern.test(file)||!Array.isArray(config.art)||!config.art.length||
      !config.art.every(x=>paintPattern.test(x)&&fileExists(join(dist,photoPath(atlas,x+'/'+file)))))
    throw Error('Missing playable rally tile: '+atlas+'/'+file);
   const path=join(dist,photoPath(atlas,file));
   if(!fileExists(path)||sourceName(readFileSync(path))!==config.hash)throw Error('Pages source changed: '+path);
   remove.push(path);
  }
 }
 if(!remove.length)throw Error('No reference originals to move');
 const bytes=remove.reduce((total,x)=>total+statSync(x).size,0);
 for(const path of remove)unlinkSync(path);
 console.log('Pages: '+remove.length+' verified photo originals remain at their immutable repository URL; saved '+Math.round(bytes/1048576)+' MiB in the deploy. Playable art unchanged.');
}

const [mode,file,dist]=process.argv.slice(2);
if(mode==='prepare'&&file)prepare(file);
else if(mode==='prune'&&file&&dist)prune(file,dist);
else throw Error('Usage: pages-rally-originals.mjs prepare <manifest> | prune <manifest> <dist>');
