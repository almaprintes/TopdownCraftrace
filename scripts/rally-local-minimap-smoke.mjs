import assert from 'node:assert/strict';
import { createLocalRallyRoute,localRallyFrame,broadcastRallyDistance } from '../src/game/ui/rallyLocalMinimap.js';

// A complete circular maneuver returns to its entry XY then exits onto a
// previously parallel branch; projection must follow ordered route distance.
const line=[{x:-80,y:0},{x:-20,y:0}];
for(let i=0;i<=180;i++){
  const a=Math.PI+i*2*Math.PI/180;
  line.push({x:20*Math.cos(a),y:20*Math.sin(a)});
}
line.push({x:-30,y:0},{x:-60,y:2},{x:-120,y:2},{x:-140,y:40});
function metrics(points){
  const cum=[0];
  for(let i=1;i<points.length;i++)cum.push(cum.at(-1)+Math.hypot(points[i].x-points[i-1].x,points[i].y-points[i-1].y));
  return {cum,stageFrom:0,stageTo:cum.at(-1)};
}
const m=metrics(line),route=createLocalRallyRoute(line,m,1),track=route.playerTracker([],5);
let d=0;
for(let i=1;i<line.length;i++){
  const prev=line[i-1],p=line[i],dist=m.cum[i]-m.cum[i-1];
  for(let j=1;j<=Math.ceil(dist);j++){
    const t=j/Math.ceil(dist);
    d=track({x:prev.x+(p.x-prev.x)*t,y:prev.y+(p.y-prev.y)*t,started:true});
    const expected=m.cum[i-1]+dist*t;
    assert.ok(Math.abs(d-expected)<3,`overlapping path: expected ${expected}, got ${d}`);
  }
}
assert.equal(track({finished:true}),route.to);
const frame=localRallyFrame(route.windowAt(100),1,184,112);
assert.ok([...frame.behind,...frame.ahead].every(p=>p.x>=0&&p.x<=184&&p.y>=0&&p.y<=112));
assert.ok(route.windowAt(0).start);
assert.ok(!route.windowAt(0).finish);
assert.ok(route.windowAt(route.to).finish);
assert.equal(route.windowAt(0).behind.length,1);
assert.equal(route.windowAt(route.to).ahead.length,1);
// Constant aspect ratio and scale even on narrow curves and stage boundaries.
const f1=localRallyFrame(route.windowAt(0),1,184,112);
assert.ok(Math.abs(Math.hypot(f1.ahead[1].x-f1.ahead[0].x,f1.ahead[1].y-f1.ahead[0].y)/60-92/190)<1e-10);
const camera={_rallyBroadcastFocus:{x:-20,y:0},_rallyBroadcast:{selected:'ai',clock:{ms:250},traffic:{drivers:[{id:'ai',startsAt:0,motion:{clock:[0,100,200,300,400],finish:400}}]}}};
assert.equal(broadcastRallyDistance(camera,route),route.to*.625);
camera._rallyBroadcast.clock.ms=400;
assert.equal(broadcastRallyDistance(camera,route),route.to);
camera._rallyBroadcastFocus=null;
assert.equal(broadcastRallyDistance(camera,route),null);
console.log('PASS rally local minimap: 360°, parallel overlap, route endpoints, fixed scale, spectator clock');

// Real catalogue, including the Boquerón 360° route. Simulate a continuous
// run on the authored line; every local frame and dot stays inside the panel.
import {readFileSync,readdirSync} from 'node:fs';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {resolve,dirname} from 'node:path';
const repo=process.env.TDR_MINIMAP_FIXTURE_REPO||resolve(dirname(fileURLToPath(import.meta.url)),'..');
const {isSoloRallyTrack,isoraGateDistance}=await import(pathToFileURL(resolve(repo,'src/game/tracks/rallyDrivingProfile.js')));
const {METERS_PER_PX}=await import(pathToFileURL(resolve(repo,'src/game/cars/speedUnits.js')));
let stages=0,frames=0;
for(const id of readdirSync(resolve(repo,'src/game/tracks/library')).filter(isSoloRallyTrack)){
  const meta=JSON.parse(readFileSync(resolve(repo,'src/game/tracks/library',id,'track.json'),'utf8'));
  const pts=meta.centerline.map(p=>({x:p.x??p[0],y:p.y??p[1]})),raw=metrics(pts);
  const from=isoraGateDistance(pts,raw.cum,meta.startLine),to=isoraGateDistance(pts,raw.cum,meta.finishLine);
  if(!Number.isFinite(from)||!Number.isFinite(to)||to<=from)continue;
  const unit=METERS_PER_PX/(id==='rally-arafo-los-loros'?40/144:1);
  const r=createLocalRallyRoute(pts,{...raw,stageFrom:from,stageTo:to},unit);
  const project=r.playerTracker((meta.checkpoints??[]).map(g=>isoraGateDistance(pts,raw.cum,g)),meta.trackWidth);
  stages++;
  let idx=0;
  for(let dist=from;dist<to;dist+=1/unit){
    while(idx<raw.cum.length-2&&raw.cum[idx+1]<dist)idx++;
    const [a,b]=[pts[idx],pts[idx+1]],t=(dist-raw.cum[idx])/Math.max(1e-6,raw.cum[idx+1]-raw.cum[idx]);
    const d=project({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,started:true});
    assert.ok(Math.abs(d-dist)*unit<3,id+': wrong arc segment at '+dist);
    if(frames++%19===0){
      const shape=localRallyFrame(r.windowAt(d),unit,184,112);
      for(const size of [[932,430],[780,360]]){
        const scale=Math.min(size[0]/932,size[1]/430);
        for(const p of [...shape.behind,...shape.ahead,shape.player]){
          assert.ok(p.x*scale>=5*scale&&p.x*scale<=179*scale&&p.y*scale>=5*scale&&p.y*scale<=107*scale,id+': clipped');
        }
      }
    }
  }
}
assert.ok(stages>=25,'Expected the rally catalogue');
console.log(`PASS ${stages} authored rally stages, ${frames} projected positions; 932×430 & 780×360 panel bounds`);

// Exercise the actual race scene DOM wrapper without Phaser/WebGL so the
// automated check can run on a CI worker. Device render still needs PWA QA.
const localSource=resolve(dirname(fileURLToPath(import.meta.url)),'../src/game/scenes/RaceStaticMinimapScene.js');
const sceneSource=readFileSync(localSource,'utf8')
  .replace("import { RaceScene as CurrentRaceScene } from './RaceNoDiagScene.js';","class CurrentRaceScene{create(){}}")
  .replace("'../tracks/rallyDrivingProfile.js'",JSON.stringify(pathToFileURL(resolve(repo,'src/game/tracks/rallyDrivingProfile.js')).href))
  .replace("'../cars/speedUnits.js'",JSON.stringify(pathToFileURL(resolve(repo,'src/game/cars/speedUnits.js')).href))
  .replace("'../ui/rallyLocalMinimap.js'",JSON.stringify(new URL('../src/game/ui/rallyLocalMinimap.js',import.meta.url).href));
const {RaceScene}=await import('data:text/javascript;base64,'+Buffer.from(sceneSource).toString('base64'));
class Element{
  constructor(tag){this.tagName=tag;this.attrs={};this.style={};this.children=[];this.isConnected=false;}
  setAttribute(k,v){this.attrs[k]=String(v);}
  appendChild(el){this.children.push(el);el.isConnected=true;}
  append(...els){els.forEach(el=>this.appendChild(el));}
  remove(){this.isConnected=false;}
}
globalThis.document={body:new Element('body'),createElement:n=>new Element(n),createElementNS:(_,n)=>new Element(n)};
for(const [w,h] of [[932,430],[780,360]]){
  for(const key of ['rally-isora-aripe-chio','karting-tenerife','roc-circuito-islas-canarias-jinamar']){
    const scene=new RaceScene();
    scene.trackKey=key;scene._jinamarDuel=key.startsWith('roc');scene._duelStandalone=scene._jinamarDuel;
    scene.track={meta:{centerline:line,trackWidth:5}};
    scene._ttCl=m;scene.scale={width:932,height:430};
    scene.carBody={x:line[0].x,y:line[0].y,rotation:0};
    scene.timing={started:true};scene.sys={isActive:()=>true};
    scene.game={canvas:{getBoundingClientRect:()=>({left:0,top:0,width:w,height:h})}};
    const shutdown=[];scene.events={once:(event,fn)=>shutdown.push(fn)};
    scene.create();
    const ui=scene._tdrStaticMinimap;
    assert.ok(ui.root.isConnected);
    if(isSoloRallyTrack(key)){
      assert.ok(ui.local&&ui.local.ahead.attrs.points&&ui.local.back.attrs.points);
      assert.ok(parseFloat(ui.root.style.left)+parseFloat(ui.root.style.width)<=w);
      assert.ok(parseFloat(ui.root.style.top)+parseFloat(ui.root.style.height)<=h);
      assert.ok(ui.marker.attrs.transform);
      scene._sessionReportOpen=true;scene._updateStaticDomMinimap();
      assert.equal(ui.root.style.display,'none');
    }else{
      assert.equal(ui.local,null);
      assert.equal(!!ui.rival,key.startsWith('roc'));
    }
    shutdown.forEach(fn=>fn());
    assert.equal(scene._tdrStaticMinimap,null);
    assert.equal(ui.root.isConnected,false);
  }
}
delete globalThis.document;
console.log('PASS actual scene wrapper mount/update/shutdown in both landscape sizes; circuit/Jinámar full-map path retained');
