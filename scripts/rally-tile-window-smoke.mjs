import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PHOTO_RALLY_STAGE_IDS} from '../src/game/tracks/rallyDrivingProfile.js';
import {makeIsoraTileWindow} from '../src/game/tracks/isoraTileWindow.js';
const vanilla=(rows,size,offset,{x,y,halfW,halfH})=>rows.map(row=>{
  const tx=row[0]*size+offset,ty=row[1]*size+offset,ex=tx+size,ey=ty+size;
  return {row,visible:ex>=x-halfW&&tx<=x+halfW&&ey>=y-halfH&&ty<=y+halfH,
    dist:(Math.max(tx,Math.min(x,ex))-x)**2+(Math.max(ty,Math.min(y,ey))-y)**2};
}).filter(e=>e.visible||e.dist<2000**2).sort((a,b)=>Number(b.visible)-Number(a.visible)||a.dist-b.dist).slice(0,6).map(e=>e.row);
const read=(id,name)=>JSON.parse(readFileSync('src/game/tracks/library/'+id+'/'+name+'.json'));
let before=0,after=0,adeje;
for(const id of PHOTO_RALLY_STAGE_IDS){
  const {size,tiles}=read(id,'photos'),track=read(id,'track');
  const offset=track.meta.photoWorldOffset??0;
  const select=makeIsoraTileWindow(tiles,size,offset);
  let scoped=0,frames=0;
  for(const p of track.centerline.filter((_,i)=>i%4===0)){
    for(const [halfW,halfH] of [[830,385],[440,220],[2200,1400]]){
      const view={x:p.x,y:p.y,halfW,halfH};
      const current=select(view,6,()=>scoped++).map(e=>e.row);
      assert.deepEqual(current,vanilla(tiles,size,offset,view),id);
      frames++;
    }
  }
  for(const [ix,iy] of tiles.slice(0,8)){
    for(const [halfW,halfH] of [[0,0],[3600,3600],[65000,65000]]){
      const view={x:ix*size+offset,y:iy*size+offset,halfW,halfH};
      assert.deepEqual(select(view,6).map(e=>e.row),vanilla(tiles,size,offset,view),id+' tile boundaries');
    }
  }
  before+=tiles.length*frames;after+=scoped;
  if(id.includes('arona-san-miguel'))adeje=[tiles.length,+(scoped/frames).toFixed(2),frames];
}
assert.ok(after<before*.15);
console.log('PASS exact visible/prefetch tile priority on 27 stages; Arona–Vilaflor:',adeje,
 'candidates [before, after, views]; all routes',before,'→',after);
